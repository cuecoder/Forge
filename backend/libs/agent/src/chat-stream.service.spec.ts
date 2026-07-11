import { simulateReadableStream, tool, type LanguageModel } from 'ai';
import type { Response } from 'express';
import { z } from 'zod';
import { tenantSchema, type TenantDb } from '@app/db';
import { createFakeChatModel, FAKE_RESPONSE_PREFIX } from '@app/llm';
import { ChatEventSchema, type ChatEvent } from '@forge/contracts';
import type { AgentFactoryService, BuiltAgent } from './agent-factory.service';
import { ChatStreamService } from './chat-stream.service';

const AGENT_ID = '11111111-1111-4111-8111-111111111111';
const CONVERSATION_ID = '22222222-2222-4222-8222-222222222222';

// ---------------------------------------------------------------------------
// SSE capture
// ---------------------------------------------------------------------------

interface CapturedResponse {
  res: Response;
  /** Raw `data:` payload strings, in emission order. */
  dataLines(): string[];
  /** Parsed chat events (excluding the `[DONE]` sentinel). */
  events(): ChatEvent[];
}

function captureResponse(): CapturedResponse {
  const chunks: string[] = [];
  let ended = false;
  const res = {
    write: (chunk: string) => {
      chunks.push(chunk);
      return true;
    },
    end: () => {
      ended = true;
    },
    get writableEnded() {
      return ended;
    },
  } as unknown as Response;

  const dataLines = (): string[] =>
    chunks
      .join('')
      .split('\n')
      .filter((line) => line.startsWith('data: '))
      .map((line) => line.slice('data: '.length));

  return {
    res,
    dataLines,
    events: () =>
      dataLines()
        .filter((line) => line !== '[DONE]')
        .map((line) => ChatEventSchema.parse(JSON.parse(line))),
  };
}

// ---------------------------------------------------------------------------
// Drizzle stub: chainable select/insert/update recorder
// ---------------------------------------------------------------------------

interface RecordedWrite {
  op: 'insert' | 'update';
  table: unknown;
  values?: Record<string, unknown>;
  set?: Record<string, unknown>;
  onConflict?: unknown;
}

interface DbStub {
  db: TenantDb;
  writes: RecordedWrite[];
}

/**
 * Minimal in-memory stand-in for the drizzle chains the service touches.
 * Select calls resolve `selectResults` in order; inserts/updates are
 * recorded, with `returning()` echoing the inserted values plus an id.
 */
function createDbStub(selectResults: unknown[][]): DbStub {
  const writes: RecordedWrite[] = [];
  let selectIndex = 0;

  const selectChain = (): unknown => {
    const index = selectIndex;
    selectIndex += 1;
    const chain: Record<string, unknown> = {};
    for (const method of ['from', 'where', 'orderBy', 'limit', 'innerJoin', 'leftJoin']) {
      chain[method] = () => chain;
    }
    chain.then = (
      resolve: (rows: unknown[]) => unknown,
      reject: (error: unknown) => unknown,
    ) => Promise.resolve(selectResults[index] ?? []).then(resolve, reject);
    return chain;
  };

  const db = {
    select: () => selectChain(),
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => {
        const write: RecordedWrite = { op: 'insert', table, values };
        writes.push(write);
        return {
          returning: () =>
            Promise.resolve([{ id: CONVERSATION_ID, title: null, ...values }]),
          onConflictDoUpdate: (config: unknown) => {
            write.onConflict = config;
            return Promise.resolve();
          },
          then: (
            resolve: (value: unknown) => unknown,
            reject: (error: unknown) => unknown,
          ) => Promise.resolve(undefined).then(resolve, reject),
        };
      },
    }),
    update: (table: unknown) => ({
      set: (set: Record<string, unknown>) => {
        writes.push({ op: 'update', table, set });
        return { where: () => Promise.resolve() };
      },
    }),
  } as unknown as TenantDb;

  return { db, writes };
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeAgentRow(): tenantSchema.AgentRow {
  return {
    id: AGENT_ID,
    name: 'Test Agent',
    description: null,
    systemPrompt: '',
    provider: null,
    model: null,
    maxOutputTokens: null,
    retrievalEnabled: false,
    retrievalTopK: 6,
    maxToolSteps: 6,
    status: 'active',
    runsCount: 0,
    lastRunAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeFactory(built: Partial<BuiltAgent>): AgentFactoryService {
  return {
    buildAgent: jest.fn().mockResolvedValue({
      model: createFakeChatModel(),
      provider: 'fake',
      modelId: 'fake-chat',
      system: '',
      tools: {},
      ...built,
    }),
  } as unknown as AgentFactoryService;
}

function baseParams(db: TenantDb, res: Response) {
  return {
    db,
    agentRow: makeAgentRow(),
    message: 'Hello there',
    source: 'admin' as const,
    userId: '33333333-3333-4333-8333-333333333333',
    res,
    abortSignal: new AbortController().signal,
    credentials: {},
    defaults: {
      chatProvider: 'fake',
      chatModel: 'fake-chat',
      embeddingProvider: 'fake',
      embeddingModel: 'fake-embedding',
      embeddingDim: 64,
    },
  };
}

/** Two-step model: first a tool call, then a plain text answer. */
function createToolCallingModel(): LanguageModel {
  let call = 0;
  return {
    specificationVersion: 'v2',
    provider: 'fake',
    modelId: 'fake-tool-chat',
    supportedUrls: {},
    doGenerate: () => Promise.reject(new Error('doGenerate is not used')),
    doStream: () => {
      call += 1;
      const chunks: unknown[] =
        call === 1
          ? [
              { type: 'stream-start', warnings: [] },
              {
                type: 'tool-call',
                toolCallId: 'call-1',
                toolName: 'echo',
                input: '{"value":"hi"}',
              },
              {
                type: 'finish',
                finishReason: 'tool-calls',
                usage: { inputTokens: 5, outputTokens: 5, totalTokens: 10 },
              },
            ]
          : [
              { type: 'stream-start', warnings: [] },
              { type: 'text-start', id: 't1' },
              { type: 'text-delta', id: 't1', delta: 'Tool said hi' },
              { type: 'text-end', id: 't1' },
              {
                type: 'finish',
                finishReason: 'stop',
                usage: { inputTokens: 6, outputTokens: 3, totalTokens: 9 },
              },
            ];
      return Promise.resolve({
        stream: simulateReadableStream<unknown>({
          chunks,
          initialDelayInMs: null,
          chunkDelayInMs: null,
        }),
      });
    },
  } as unknown as LanguageModel;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('ChatStreamService', () => {
  it('streams a new conversation turn in exact protocol order and persists it', async () => {
    // Select order: only the history load (conversation is created, not found).
    const { db, writes } = createDbStub([
      [{ role: 'user', content: 'Hello there' }],
    ]);
    const captured = captureResponse();
    const service = new ChatStreamService(makeFactory({}));

    await service.stream({ ...baseParams(db, captured.res) });

    const events = captured.events();
    const lines = captured.dataLines();
    expect(lines[lines.length - 1]).toBe('[DONE]');

    // Exact event order: message_start → token(s) → message_complete.
    expect(events[0]).toMatchObject({
      type: 'message_start',
      conversationId: CONVERSATION_ID,
    });
    const middle = events.slice(1, -1);
    expect(middle.length).toBeGreaterThan(0);
    for (const event of middle) {
      expect(event.type).toBe('token');
    }
    const complete = events[events.length - 1];
    expect(complete.type).toBe('message_complete');
    if (complete.type !== 'message_complete') return;

    const expectedText = `${FAKE_RESPONSE_PREFIX}Hello there`;
    const streamed = middle
      .map((event) => (event.type === 'token' ? event.delta : ''))
      .join('');
    expect(streamed).toBe(expectedText);
    expect(complete.content).toBe(expectedText);
    expect(complete.finishReason).toBe('stop');
    expect(complete.usage?.inputTokens).toBeGreaterThan(0);
    expect(complete.usage?.outputTokens).toBeGreaterThan(0);
    const start = events[0];
    if (start.type === 'message_start') {
      expect(start.messageId).toBe(complete.messageId);
    }

    // Persistence: conversation insert, user + assistant message inserts,
    // conversation/agent counter updates, usage_daily upsert.
    const conversationInsert = writes.find(
      (write) => write.op === 'insert' && write.table === tenantSchema.conversations,
    );
    expect(conversationInsert?.values).toMatchObject({
      agentId: AGENT_ID,
      source: 'admin',
      title: 'Hello there',
    });

    const messageInserts = writes.filter(
      (write) => write.op === 'insert' && write.table === tenantSchema.messages,
    );
    expect(messageInserts).toHaveLength(2);
    expect(messageInserts[0].values).toMatchObject({
      conversationId: CONVERSATION_ID,
      role: 'user',
      content: 'Hello there',
    });
    expect(messageInserts[1].values).toMatchObject({
      conversationId: CONVERSATION_ID,
      role: 'assistant',
      content: expectedText,
      model: 'fake-chat',
      finishReason: 'stop',
    });

    expect(
      writes.some(
        (write) => write.op === 'update' && write.table === tenantSchema.conversations,
      ),
    ).toBe(true);
    expect(
      writes.some(
        (write) => write.op === 'update' && write.table === tenantSchema.agents,
      ),
    ).toBe(true);

    const usageUpsert = writes.find(
      (write) => write.op === 'insert' && write.table === tenantSchema.usageDaily,
    );
    expect(usageUpsert?.values).toMatchObject({
      agentId: AGENT_ID,
      source: 'admin',
      conversationsCount: 1,
      messagesCount: 2,
    });
    expect(usageUpsert?.onConflict).toBeDefined();
  });

  it('emits tool_call_start and tool_call_result around a tool round-trip', async () => {
    const { db, writes } = createDbStub([
      [{ role: 'user', content: 'use the tool' }],
    ]);
    const captured = captureResponse();
    const tools = {
      echo: tool({
        description: 'Echoes the value back',
        inputSchema: z.object({ value: z.string() }),
        execute: ({ value }) => Promise.resolve({ echoed: value }),
      }),
    };
    const service = new ChatStreamService(
      makeFactory({
        model: createToolCallingModel(),
        modelId: 'fake-tool-chat',
        tools,
      }),
    );

    await service.stream({
      ...baseParams(db, captured.res),
      message: 'use the tool',
    });

    const events = captured.events();
    const types = events.map((event) => event.type);
    expect(types[0]).toBe('message_start');
    expect(types).toContain('tool_call_start');
    expect(types).toContain('tool_call_result');
    expect(types.indexOf('tool_call_start')).toBeLessThan(
      types.indexOf('tool_call_result'),
    );
    expect(types[types.length - 1]).toBe('message_complete');

    const start = events.find((event) => event.type === 'tool_call_start');
    expect(start).toMatchObject({
      toolCallId: 'call-1',
      toolName: 'echo',
      args: { value: 'hi' },
    });
    const result = events.find((event) => event.type === 'tool_call_result');
    expect(result).toMatchObject({
      toolCallId: 'call-1',
      toolName: 'echo',
      result: { echoed: 'hi' },
      isError: false,
    });

    const complete = events[events.length - 1];
    if (complete.type !== 'message_complete') return;
    expect(complete.content).toBe('Tool said hi');
    expect(complete.toolCalls).toEqual([
      {
        id: 'call-1',
        toolName: 'echo',
        args: { value: 'hi' },
        result: { echoed: 'hi' },
        isError: false,
      },
    ]);

    const assistantInsert = writes.filter(
      (write) => write.op === 'insert' && write.table === tenantSchema.messages,
    )[1];
    expect(assistantInsert.values).toMatchObject({
      role: 'assistant',
      content: 'Tool said hi',
      finishReason: 'stop',
    });
    expect(assistantInsert.values?.toolCalls).toHaveLength(1);
    expect(assistantInsert.values?.toolResults).toHaveLength(1);

    const usageUpsert = writes.find(
      (write) => write.op === 'insert' && write.table === tenantSchema.usageDaily,
    );
    expect(usageUpsert?.values).toMatchObject({ toolCallsCount: 1 });
  });

  it('emits a terminal error event when the conversation does not exist', async () => {
    // Select order: conversation lookup returns no rows.
    const { db, writes } = createDbStub([[]]);
    const captured = captureResponse();
    const service = new ChatStreamService(makeFactory({}));

    await service.stream({
      ...baseParams(db, captured.res),
      conversationId: '44444444-4444-4444-8444-444444444444',
    });

    const events = captured.events();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'error',
      code: 'CONVERSATION_NOT_FOUND',
    });
    const lines = captured.dataLines();
    expect(lines[lines.length - 1]).toBe('[DONE]');
    expect(writes).toHaveLength(0);
  });
});
