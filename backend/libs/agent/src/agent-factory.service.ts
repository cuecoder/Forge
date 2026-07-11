import { Injectable } from '@nestjs/common';
import { tool as defineAiTool, type LanguageModel, type ToolSet } from 'ai';
import { and, asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { CryptoService } from '@app/common';
import { tenantSchema, type TenantDb } from '@app/db';
import { ProviderRegistryService, type LlmResolutionOptions } from '@app/llm';
import { RetrievalService } from '@app/rag';
import { ToolCompilerService, type ExecutableTool } from '@app/tools';
import {
  KeyValuePairSchema,
  ToolInputFieldSchema,
  type Citation,
} from '@forge/contracts';

const {
  agentKnowledgeBases,
  agentTools,
  knowledgeBases,
  tools: toolsTable,
  toolSecrets,
} = tenantSchema;

/** Machine name of the built-in retrieval tool exposed to the model. */
export const SEARCH_KNOWLEDGE_BASE_TOOL = 'search_knowledge_base';

/** Citation snippets are truncated to this many characters. */
const CITATION_SNIPPET_MAX_CHARS = 300;

const KeyValueListSchema = z.array(KeyValuePairSchema).catch([]);
const InputFieldListSchema = z.array(ToolInputFieldSchema).catch([]);

/** Decrypted per-provider credentials, as produced by the settings module. */
export type AgentLlmCredentials = LlmResolutionOptions['credentials'];

/** Effective platform LLM defaults, as produced by the settings module. */
export interface AgentLlmDefaults {
  chatProvider: string;
  chatModel: string;
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDim: number;
}

export interface BuildAgentParams {
  db: TenantDb;
  agentRow: tenantSchema.AgentRow;
  credentials: AgentLlmCredentials;
  defaults: AgentLlmDefaults;
  /**
   * Invoked with contract-shaped citations every time the retrieval tool
   * runs, while the model turn is still streaming — this is how the chat
   * stream surfaces `rag_sources` events as they happen.
   */
  onRetrieval?: (citations: Citation[]) => void;
}

export interface BuiltAgent {
  model: LanguageModel;
  provider: string;
  modelId: string;
  system: string;
  tools: ToolSet;
}

interface AttachedKnowledgeBase {
  id: string;
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDim: number;
}

/** Narrows a tenant `tools` row into the executor's tool definition. */
function toExecutableTool(row: tenantSchema.ToolRow): ExecutableTool {
  return {
    name: row.name,
    description: row.description,
    method: row.method,
    urlTemplate: row.urlTemplate,
    headers: KeyValueListSchema.parse(row.headers),
    queryParams: KeyValueListSchema.parse(row.queryParams),
    bodyTemplate: row.bodyTemplate,
    authType: row.authType,
    authConfig: row.authConfig,
    inputFields: InputFieldListSchema.parse(row.inputFields),
    responseMapping: row.responseMapping,
    timeoutMs: row.timeoutMs,
  };
}

/**
 * Assembles everything a chat turn needs from an agent row: the resolved
 * language model, the compiled dynamic API tools, and (when enabled and
 * knowledge bases are attached) the built-in knowledge-base retrieval tool.
 */
@Injectable()
export class AgentFactoryService {
  constructor(
    private readonly providerRegistry: ProviderRegistryService,
    private readonly toolCompiler: ToolCompilerService,
    private readonly retrieval: RetrievalService,
    private readonly crypto: CryptoService,
  ) {}

  async buildAgent(params: BuildAgentParams): Promise<BuiltAgent> {
    const { db, agentRow, credentials, defaults } = params;

    const resolved = this.providerRegistry.resolveChatModel({
      provider: agentRow.provider ?? defaults.chatProvider,
      // An agent with an explicit provider but no model falls back to that
      // provider's default model, not the platform default chat model.
      model: agentRow.model ?? (agentRow.provider ? undefined : defaults.chatModel),
      credentials,
    });

    const tools: ToolSet = {};
    for (const row of await this.loadEnabledTools(db, agentRow.id)) {
      const compiled = this.toolCompiler.compile({
        tool: toExecutableTool(row),
        // Lazy: secrets stay encrypted until the model actually calls the tool.
        getSecrets: () => this.decryptToolSecrets(db, row.id),
      });
      tools[compiled.name] = compiled.aiTool;
    }

    if (agentRow.retrievalEnabled) {
      const attached = await this.loadAttachedKnowledgeBases(db, agentRow.id);
      if (attached.length > 0) {
        tools[SEARCH_KNOWLEDGE_BASE_TOOL] = this.buildRetrievalTool(
          params,
          attached,
        );
      }
    }

    return {
      model: resolved.model,
      provider: resolved.provider,
      modelId: resolved.modelId,
      system: agentRow.systemPrompt,
      tools,
    };
  }

  private buildRetrievalTool(
    params: BuildAgentParams,
    attached: AttachedKnowledgeBase[],
  ): ToolSet[string] {
    const { db, agentRow, credentials, onRetrieval } = params;
    // All attached knowledge bases are searched together; the embedding
    // configuration of the first attachment embeds the query.
    const [first] = attached;

    return defineAiTool({
      description:
        'Search the connected knowledge bases for relevant information',
      inputSchema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        const embedder = this.providerRegistry.resolveEmbedding({
          provider: first.embeddingProvider,
          model: first.embeddingModel,
          dim: first.embeddingDim,
          credentials,
        });
        const results = await this.retrieval.search({
          db: db as unknown as NodePgDatabase<Record<string, unknown>>,
          embedder,
          query,
          knowledgeBaseIds: attached.map((kb) => kb.id),
          topK: agentRow.retrievalTopK,
        });
        onRetrieval?.(
          results.map(
            (result): Citation => ({
              documentId: result.documentId,
              documentTitle: result.documentTitle,
              chunkId: result.chunkId,
              snippet: result.content.slice(0, CITATION_SNIPPET_MAX_CHARS),
              score: result.score,
            }),
          ),
        );
        return {
          results: results.map((result) => ({
            documentTitle: result.documentTitle,
            content: result.content,
            score: result.score,
          })),
        };
      },
    });
  }

  private async loadEnabledTools(
    db: TenantDb,
    agentId: string,
  ): Promise<tenantSchema.ToolRow[]> {
    const rows = await db
      .select({ tool: toolsTable })
      .from(agentTools)
      .innerJoin(toolsTable, eq(agentTools.toolId, toolsTable.id))
      .where(and(eq(agentTools.agentId, agentId), eq(toolsTable.enabled, true)));
    return rows.map((row) => row.tool);
  }

  private async loadAttachedKnowledgeBases(
    db: TenantDb,
    agentId: string,
  ): Promise<AttachedKnowledgeBase[]> {
    return db
      .select({
        id: knowledgeBases.id,
        embeddingProvider: knowledgeBases.embeddingProvider,
        embeddingModel: knowledgeBases.embeddingModel,
        embeddingDim: knowledgeBases.embeddingDim,
      })
      .from(agentKnowledgeBases)
      .innerJoin(
        knowledgeBases,
        eq(agentKnowledgeBases.knowledgeBaseId, knowledgeBases.id),
      )
      .where(eq(agentKnowledgeBases.agentId, agentId))
      .orderBy(asc(knowledgeBases.createdAt));
  }

  private async decryptToolSecrets(
    db: TenantDb,
    toolId: string,
  ): Promise<Record<string, string>> {
    const rows = await db
      .select({ key: toolSecrets.key, valueEncrypted: toolSecrets.valueEncrypted })
      .from(toolSecrets)
      .where(eq(toolSecrets.toolId, toolId));
    const secrets: Record<string, string> = {};
    for (const row of rows) {
      secrets[row.key] = this.crypto.decrypt(row.valueEncrypted);
    }
    return secrets;
  }
}
