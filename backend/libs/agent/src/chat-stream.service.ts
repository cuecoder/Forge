import { Injectable, Logger } from '@nestjs/common';
import { stepCountIs, streamText, type ModelMessage } from 'ai';
import { desc, eq, sql } from 'drizzle-orm';
import type { Response } from 'express';
import { newId, sseData, sseDone, startSseHeartbeat } from '@app/common';
import { tenantSchema, type TenantDb } from '@app/db';
import type {
  ChatEvent,
  Citation,
  ConversationSource,
  MessageUsage,
  ToolCallRecord,
} from '@forge/contracts';
import {
  AgentFactoryService,
  type AgentLlmCredentials,
  type AgentLlmDefaults,
} from './agent-factory.service';

const { agents, conversations, messages, usageDaily } = tenantSchema;

/** Number of prior messages replayed to the model each turn. */
const HISTORY_LIMIT = 30;
/** Conversation titles are the first user message, truncated. */
const TITLE_MAX_CHARS = 60;
/** Tool results larger than this (JSON bytes) are truncated before emit/persist. */
const MAX_TOOL_RESULT_BYTES = 4096;
/** Error messages surfaced to clients / persisted are capped at this length. */
const ERROR_MESSAGE_MAX_CHARS = 500;
/**
 * Widget visitors are anonymous third parties, so stream failures show them
 * this fixed text instead of the real error (which is still persisted and
 * shown on the admin surface).
 */
const WIDGET_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/** Stream failure with a stable wire code (emitted as the SSE `error` event). */
export class ChatStreamError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ChatStreamError';
  }
}

export interface ChatStreamParams {
  db: TenantDb;
  agentRow: tenantSchema.AgentRow;
  /** Omit to start a new conversation. */
  conversationId?: string;
  message: string;
  source: ConversationSource;
  userId?: string;
  endUserId?: string;
  /** SSE headers must already be flushed (controller calls `initSse`). */
  res: Response;
  abortSignal: AbortSignal;
  credentials: AgentLlmCredentials;
  defaults: AgentLlmDefaults;
  /**
   * When true, `tool_call_start` / `tool_call_result` events are not emitted
   * and `message_complete` omits its `toolCalls` array, so clients never see
   * tool names, arguments, or results (used by the public widget surface).
   * Full tool data is still persisted server-side, and `rag_sources` events
   * still stream because citations are part of the widget UX.
   */
  redactToolEvents?: boolean;
}

/** Stored alongside the assistant message in the `tool_results` jsonb column. */
interface StoredToolResult {
  toolCallId: string;
  toolName: string;
  result: unknown;
  isError: boolean;
}

function truncateTitle(message: string): string {
  return message.slice(0, TITLE_MAX_CHARS);
}

/** UTC calendar day (YYYY-MM-DD) for `usage_daily` bucketing. */
function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * Returns a JSON-safe clone of the value, truncated to a bounded preview when
 * its serialized form exceeds {@link MAX_TOOL_RESULT_BYTES}.
 */
function truncateToolResult(value: unknown): unknown {
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    json = undefined;
  }
  if (json === undefined) {
    json = JSON.stringify(String(value));
  }
  if (Buffer.byteLength(json, 'utf8') <= MAX_TOOL_RESULT_BYTES) {
    return JSON.parse(json) as unknown;
  }
  return { truncated: true, preview: json.slice(0, MAX_TOOL_RESULT_BYTES) };
}

/** Client-safe error text: message only (never a stack trace), length-capped. */
function safeErrorMessage(error: unknown): string {
  const message =
    error instanceof Error && error.message.length > 0
      ? error.message
      : 'The chat stream failed unexpectedly';
  return message.slice(0, ERROR_MESSAGE_MAX_CHARS);
}

/**
 * Runs one chat turn end to end: conversation bookkeeping, model streaming
 * with tools/retrieval, SSE emission following the frozen chat-events wire
 * protocol, and persistence of both message rows plus usage aggregates.
 */
@Injectable()
export class ChatStreamService {
  private readonly logger = new Logger(ChatStreamService.name);

  constructor(private readonly agentFactory: AgentFactoryService) {}

  async stream(params: ChatStreamParams): Promise<void> {
    const { db, agentRow, res, abortSignal } = params;
    const redactToolEvents = params.redactToolEvents === true;
    const startedAt = Date.now();
    const stopHeartbeat = startSseHeartbeat(res);
    const messageId = newId();

    let conversation: tenantSchema.ConversationRow | null = null;
    let conversationCreated = false;
    let modelId: string | null = null;
    let streamedText = '';
    const toolCalls: ToolCallRecord[] = [];
    const toolResults: StoredToolResult[] = [];
    const citations: Citation[] = [];
    let retrievalCount = 0;

    try {
      const resolved = await this.resolveConversation(params);
      conversation = resolved.conversation;
      conversationCreated = resolved.created;

      await this.insertMessage(db, {
        conversationId: conversation.id,
        role: 'user',
        content: params.message,
      });
      const history = await this.loadHistory(db, conversation.id);

      this.emit(res, {
        type: 'message_start',
        conversationId: conversation.id,
        messageId,
      });

      const built = await this.agentFactory.buildAgent({
        db,
        agentRow,
        credentials: params.credentials,
        defaults: params.defaults,
        onRetrieval: (batch) => {
          retrievalCount += 1;
          citations.push(...batch);
          this.emit(res, { type: 'rag_sources', citations: batch });
        },
      });
      modelId = built.modelId;

      const result = streamText({
        model: built.model,
        system: built.system.length > 0 ? built.system : undefined,
        messages: history,
        tools: built.tools,
        stopWhen: stepCountIs(agentRow.maxToolSteps),
        abortSignal,
        ...(agentRow.maxOutputTokens != null
          ? { maxOutputTokens: agentRow.maxOutputTokens }
          : {}),
      });

      let aborted = false;
      for await (const part of result.fullStream) {
        switch (part.type) {
          case 'text-delta':
            streamedText += part.text;
            this.emit(res, { type: 'token', delta: part.text });
            break;
          case 'tool-call': {
            const args = asRecord(part.input);
            toolCalls.push({ id: part.toolCallId, toolName: part.toolName, args });
            if (!redactToolEvents) {
              this.emit(res, {
                type: 'tool_call_start',
                toolCallId: part.toolCallId,
                toolName: part.toolName,
                args,
              });
            }
            break;
          }
          case 'tool-result': {
            const output = truncateToolResult(part.output);
            this.recordToolOutcome(toolCalls, toolResults, part, output, false);
            if (!redactToolEvents) {
              this.emit(res, {
                type: 'tool_call_result',
                toolCallId: part.toolCallId,
                toolName: part.toolName,
                result: output,
                isError: false,
              });
            }
            break;
          }
          case 'tool-error': {
            const output = truncateToolResult(safeErrorMessage(part.error));
            this.recordToolOutcome(toolCalls, toolResults, part, output, true);
            if (!redactToolEvents) {
              this.emit(res, {
                type: 'tool_call_result',
                toolCallId: part.toolCallId,
                toolName: part.toolName,
                result: output,
                isError: true,
              });
            }
            break;
          }
          case 'abort':
            aborted = true;
            break;
          case 'error':
            throw part.error instanceof Error
              ? part.error
              : new Error(safeErrorMessage(part.error));
          default:
            break;
        }
        if (aborted) {
          break;
        }
      }

      if (aborted || abortSignal.aborted) {
        await this.persistFailedTurn(params, conversation, {
          messageId,
          content: streamedText,
          toolCalls,
          toolResults,
          citations,
          modelId,
          finishReason: 'aborted',
          error: null,
          latencyMs: Date.now() - startedAt,
        });
        return;
      }

      const [finishReason, totalUsage] = await Promise.all([
        result.finishReason,
        result.totalUsage,
      ]);
      const usage: MessageUsage = {
        inputTokens: totalUsage.inputTokens ?? 0,
        outputTokens: totalUsage.outputTokens ?? 0,
      };

      await this.insertMessage(db, {
        id: messageId,
        conversationId: conversation.id,
        role: 'assistant',
        content: streamedText,
        toolCalls: toolCalls.length > 0 ? toolCalls : null,
        toolResults: toolResults.length > 0 ? toolResults : null,
        citations: citations.length > 0 ? citations : null,
        usage,
        model: modelId,
        finishReason,
        latencyMs: Date.now() - startedAt,
      });
      await this.bumpConversation(db, conversation, params.message);
      await this.recordAgentRun(db, agentRow.id);
      await this.upsertUsageDaily(db, {
        agentId: agentRow.id,
        source: params.source,
        conversationCreated,
        usage,
        toolCallsCount: toolCalls.length,
        retrievalCount,
      });

      this.emit(res, {
        type: 'message_complete',
        messageId,
        content: streamedText,
        ...(toolCalls.length > 0 && !redactToolEvents ? { toolCalls } : {}),
        ...(citations.length > 0 ? { citations } : {}),
        usage,
        finishReason,
      });
      sseDone(res);
    } catch (error) {
      const failure = {
        messageId,
        content: streamedText,
        toolCalls,
        toolResults,
        citations,
        modelId,
        latencyMs: Date.now() - startedAt,
      };
      if (abortSignal.aborted) {
        // Client went away: persist what we have and end without emitting.
        await this.persistFailedTurn(params, conversation, {
          ...failure,
          finishReason: 'aborted',
          error: null,
        });
        return;
      }
      const message = safeErrorMessage(error);
      if (error instanceof ChatStreamError) {
        this.logger.warn(`chat stream rejected: ${error.code} ${message}`);
      } else {
        this.logger.error(`chat stream failed: ${message}`);
      }
      await this.persistFailedTurn(params, conversation, {
        ...failure,
        finishReason: 'error',
        error: message,
      });
      this.emit(res, {
        type: 'error',
        code: error instanceof ChatStreamError ? error.code : 'CHAT_STREAM_ERROR',
        message: params.source === 'widget' ? WIDGET_ERROR_MESSAGE : message,
      });
      sseDone(res);
    } finally {
      stopHeartbeat();
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  // -------------------------------------------------------------------------
  // Persistence helpers (kept small and single-purpose so tests can stub the
  // narrow drizzle surface each one touches).
  // -------------------------------------------------------------------------

  private async resolveConversation(params: ChatStreamParams): Promise<{
    conversation: tenantSchema.ConversationRow;
    created: boolean;
  }> {
    const { db, agentRow } = params;
    if (params.conversationId) {
      const row = await this.findConversation(db, params.conversationId);
      if (!row || row.agentId !== agentRow.id) {
        throw new ChatStreamError(
          'CONVERSATION_NOT_FOUND',
          'Conversation not found for this agent',
        );
      }
      return { conversation: row, created: false };
    }
    const conversation = await this.createConversation(db, {
      agentId: agentRow.id,
      source: params.source,
      userId: params.userId ?? null,
      endUserId: params.endUserId ?? null,
      title: truncateTitle(params.message),
    });
    return { conversation, created: true };
  }

  private async findConversation(
    db: TenantDb,
    id: string,
  ): Promise<tenantSchema.ConversationRow | undefined> {
    const [row] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id))
      .limit(1);
    return row;
  }

  private async createConversation(
    db: TenantDb,
    values: tenantSchema.ConversationInsert,
  ): Promise<tenantSchema.ConversationRow> {
    const [row] = await db.insert(conversations).values(values).returning();
    return row;
  }

  private async insertMessage(
    db: TenantDb,
    values: tenantSchema.MessageInsert,
  ): Promise<void> {
    await db.insert(messages).values(values);
  }

  /**
   * Replays the last {@link HISTORY_LIMIT} turns as plain-text model messages.
   * Tool/system rows and assistant rows without content are skipped.
   */
  private async loadHistory(
    db: TenantDb,
    conversationId: string,
  ): Promise<ModelMessage[]> {
    const rows = await db
      .select({ role: messages.role, content: messages.content })
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.createdAt))
      .limit(HISTORY_LIMIT);

    const history: ModelMessage[] = [];
    for (const row of rows.reverse()) {
      if (row.content === null || row.content.length === 0) {
        continue;
      }
      if (row.role === 'user') {
        history.push({ role: 'user', content: row.content });
      } else if (row.role === 'assistant') {
        history.push({ role: 'assistant', content: row.content });
      }
    }
    return history;
  }

  private async bumpConversation(
    db: TenantDb,
    conversation: tenantSchema.ConversationRow,
    firstUserMessage: string,
  ): Promise<void> {
    const now = new Date();
    await db
      .update(conversations)
      .set({
        messageCount: sql`${conversations.messageCount} + 2`,
        lastMessageAt: now,
        updatedAt: now,
        ...(conversation.title === null
          ? { title: truncateTitle(firstUserMessage) }
          : {}),
      })
      .where(eq(conversations.id, conversation.id));
  }

  private async recordAgentRun(db: TenantDb, agentId: string): Promise<void> {
    const now = new Date();
    await db
      .update(agents)
      .set({
        runsCount: sql`${agents.runsCount} + 1`,
        lastRunAt: now,
        updatedAt: now,
      })
      .where(eq(agents.id, agentId));
  }

  private async upsertUsageDaily(
    db: TenantDb,
    opts: {
      agentId: string;
      source: ConversationSource;
      conversationCreated: boolean;
      usage: MessageUsage;
      toolCallsCount: number;
      retrievalCount: number;
    },
  ): Promise<void> {
    const newConversations = opts.conversationCreated ? 1 : 0;
    await db
      .insert(usageDaily)
      .values({
        day: utcDay(new Date()),
        agentId: opts.agentId,
        source: opts.source,
        conversationsCount: newConversations,
        messagesCount: 2,
        inputTokens: opts.usage.inputTokens,
        outputTokens: opts.usage.outputTokens,
        toolCallsCount: opts.toolCallsCount,
        retrievalCount: opts.retrievalCount,
      })
      .onConflictDoUpdate({
        target: [usageDaily.day, usageDaily.agentId, usageDaily.source],
        set: {
          conversationsCount: sql`${usageDaily.conversationsCount} + ${newConversations}`,
          messagesCount: sql`${usageDaily.messagesCount} + 2`,
          inputTokens: sql`${usageDaily.inputTokens} + ${opts.usage.inputTokens}`,
          outputTokens: sql`${usageDaily.outputTokens} + ${opts.usage.outputTokens}`,
          toolCallsCount: sql`${usageDaily.toolCallsCount} + ${opts.toolCallsCount}`,
          retrievalCount: sql`${usageDaily.retrievalCount} + ${opts.retrievalCount}`,
        },
      });
  }

  /**
   * Best-effort persistence of a partial assistant turn (abort or failure).
   * The conversation counters are still bumped so `messageCount` stays in
   * sync with the rows actually stored. Never throws.
   */
  private async persistFailedTurn(
    params: ChatStreamParams,
    conversation: tenantSchema.ConversationRow | null,
    partial: {
      messageId: string;
      content: string;
      toolCalls: ToolCallRecord[];
      toolResults: StoredToolResult[];
      citations: Citation[];
      modelId: string | null;
      finishReason: 'aborted' | 'error';
      error: string | null;
      latencyMs: number;
    },
  ): Promise<void> {
    if (!conversation) {
      return;
    }
    try {
      await this.insertMessage(params.db, {
        id: partial.messageId,
        conversationId: conversation.id,
        role: 'assistant',
        content: partial.content.length > 0 ? partial.content : null,
        toolCalls: partial.toolCalls.length > 0 ? partial.toolCalls : null,
        toolResults: partial.toolResults.length > 0 ? partial.toolResults : null,
        citations: partial.citations.length > 0 ? partial.citations : null,
        model: partial.modelId,
        finishReason: partial.finishReason,
        error: partial.error,
        latencyMs: partial.latencyMs,
      });
      await this.bumpConversation(params.db, conversation, params.message);
    } catch (persistError) {
      this.logger.warn(
        `failed to persist partial chat turn: ${safeErrorMessage(persistError)}`,
      );
    }
  }

  private recordToolOutcome(
    toolCalls: ToolCallRecord[],
    toolResults: StoredToolResult[],
    part: { toolCallId: string; toolName: string },
    result: unknown,
    isError: boolean,
  ): void {
    const call = toolCalls.find((candidate) => candidate.id === part.toolCallId);
    if (call) {
      call.result = result;
      call.isError = isError;
    }
    toolResults.push({
      toolCallId: part.toolCallId,
      toolName: part.toolName,
      result,
      isError,
    });
  }

  /** Single typed choke point: every SSE payload conforms to the contract. */
  private emit(res: Response, event: ChatEvent): void {
    sseData(res, event);
  }
}
