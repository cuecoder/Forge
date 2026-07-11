import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { and, count, asc, desc, eq, ilike, inArray, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import {
  buildPage,
  mintPublicToken,
  sha256Hex,
  toOffset,
  type Page,
} from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import {
  AgentStatusSchema,
  PageQuerySchema,
  WidgetThemeSchema,
  type Agent,
  type AgentStatus,
  type CreateAgentRequest,
  type LlmProvider,
  type OkResponse,
  type PublishAgentResponse,
  type UpdateAgentRequest,
  type UpdateWidgetConfigRequest,
  type WidgetConfig,
  type WidgetTheme,
} from '@forge/contracts';

const {
  agents,
  agentKnowledgeBases,
  agentTools,
  agentPublicTokens,
  agentWidgetConfigs,
  knowledgeBases,
  tools,
} = tenantSchema;

/** Standard page query plus an optional agent status filter. */
export const AgentListQuerySchema = PageQuerySchema.extend({
  status: AgentStatusSchema.optional(),
});
export type AgentListQuery = z.infer<typeof AgentListQuerySchema>;

const SORT_COLUMNS = {
  name: agents.name,
  lastRunAt: agents.lastRunAt,
  createdAt: agents.createdAt,
};

/**
 * Displayed characters of a freshly minted public token. Twelve characters
 * covers `pub_` plus a third of the tenant segment — enough to recognise a
 * token in the UI without weakening the 32-char random secret tail.
 */
const TOKEN_PREFIX_CHARS = 12;

/** Escapes `%`, `_` and `\` so user input is matched literally inside ILIKE. */
function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** Theme rows are admin-validated jsonb; unparseable values fall back to defaults. */
function parseTheme(theme: Record<string, unknown>): WidgetTheme {
  const parsed = WidgetThemeSchema.safeParse(theme);
  return parsed.success ? parsed.data : WidgetThemeSchema.parse({});
}

function toWidgetConfigDto(row: tenantSchema.AgentWidgetConfigRow): WidgetConfig {
  return {
    enabled: row.enabled,
    allowedOrigins: row.allowedOrigins,
    theme: parseTheme(row.theme),
    rateLimitPerMinute: row.rateLimitPerMinute,
  };
}

/** Join-table state for one agent, resolved in bulk for a page of agents. */
interface AgentRelations {
  knowledgeBaseIds: string[];
  toolIds: string[];
  publicTokenPrefix: string | null;
  widgetConfig: WidgetConfig | null;
}

function emptyRelations(): AgentRelations {
  return {
    knowledgeBaseIds: [],
    toolIds: [],
    publicTokenPrefix: null,
    widgetConfig: null,
  };
}

function toAgentDto(row: tenantSchema.AgentRow, rel: AgentRelations): Agent {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    systemPrompt: row.systemPrompt,
    provider: row.provider as LlmProvider | null,
    model: row.model,
    retrievalEnabled: row.retrievalEnabled,
    retrievalTopK: row.retrievalTopK,
    maxToolSteps: row.maxToolSteps,
    status: row.status as AgentStatus,
    knowledgeBaseIds: rel.knowledgeBaseIds,
    toolIds: rel.toolIds,
    publicTokenPrefix: rel.publicTokenPrefix,
    widgetConfig: rel.widgetConfig,
    runsCount: row.runsCount,
    lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class AgentsService {
  constructor(private readonly tenants: TenantConnectionManager) {}

  private async db(): Promise<TenantDb> {
    const { tenantId } = tenantContext.require();
    return this.tenants.get(tenantId);
  }

  async list(query: AgentListQuery): Promise<Page<Agent>> {
    const db = await this.db();
    const filters: SQL[] = [];
    if (query.q) {
      filters.push(ilike(agents.name, `%${escapeLikePattern(query.q)}%`));
    }
    if (query.status) {
      filters.push(eq(agents.status, query.status));
    }
    const where = filters.length > 0 ? and(...filters) : undefined;
    const sortColumn =
      SORT_COLUMNS[query.sort as keyof typeof SORT_COLUMNS] ?? agents.createdAt;

    const [rows, [{ value: total }]] = await Promise.all([
      db
        .select()
        .from(agents)
        .where(where)
        .orderBy(query.order === 'asc' ? asc(sortColumn) : desc(sortColumn))
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize)),
      db.select({ value: count() }).from(agents).where(where),
    ]);

    const relations = await this.relationsFor(
      db,
      rows.map((row) => row.id),
    );
    return buildPage(
      rows.map((row) => toAgentDto(row, relations[row.id] ?? emptyRelations())),
      total,
      query.page,
      query.pageSize,
    );
  }

  async create(dto: CreateAgentRequest): Promise<Agent> {
    const db = await this.db();
    await this.assertReferencesExist(db, dto.knowledgeBaseIds, dto.toolIds);

    const [row] = await db
      .insert(agents)
      .values({
        name: dto.name,
        description: dto.description ?? null,
        systemPrompt: dto.systemPrompt,
        provider: dto.provider ?? null,
        model: dto.model ?? null,
        retrievalEnabled: dto.retrievalEnabled,
        retrievalTopK: dto.retrievalTopK,
        maxToolSteps: dto.maxToolSteps,
        status: dto.status,
      })
      .returning();

    await this.replaceKnowledgeBases(db, row.id, dto.knowledgeBaseIds);
    await this.replaceTools(db, row.id, dto.toolIds);
    return this.get(row.id);
  }

  async get(id: string): Promise<Agent> {
    const db = await this.db();
    const row = await this.findAgentOr404(db, id);
    const relations = await this.relationsFor(db, [id]);
    return toAgentDto(row, relations[id] ?? emptyRelations());
  }

  async update(id: string, dto: UpdateAgentRequest): Promise<Agent> {
    const db = await this.db();
    await this.findAgentOr404(db, id);
    await this.assertReferencesExist(db, dto.knowledgeBaseIds, dto.toolIds);

    const patch: Partial<tenantSchema.AgentInsert> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.systemPrompt !== undefined) patch.systemPrompt = dto.systemPrompt;
    if (dto.provider !== undefined) patch.provider = dto.provider;
    if (dto.model !== undefined) patch.model = dto.model;
    if (dto.retrievalEnabled !== undefined) {
      patch.retrievalEnabled = dto.retrievalEnabled;
    }
    if (dto.retrievalTopK !== undefined) patch.retrievalTopK = dto.retrievalTopK;
    if (dto.maxToolSteps !== undefined) patch.maxToolSteps = dto.maxToolSteps;
    if (dto.status !== undefined) patch.status = dto.status;

    if (Object.keys(patch).length > 0) {
      await db
        .update(agents)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(agents.id, id));
    }

    if (dto.knowledgeBaseIds !== undefined) {
      await this.replaceKnowledgeBases(db, id, dto.knowledgeBaseIds);
    }
    if (dto.toolIds !== undefined) {
      await this.replaceTools(db, id, dto.toolIds);
    }
    return this.get(id);
  }

  async remove(id: string): Promise<OkResponse> {
    const db = await this.db();
    // Join rows, public tokens and the widget config cascade via FK.
    const deleted = await db
      .delete(agents)
      .where(eq(agents.id, id))
      .returning({ id: agents.id });
    if (deleted.length === 0) {
      throw this.notFound();
    }
    return { ok: true };
  }

  async publish(id: string): Promise<PublishAgentResponse> {
    const db = await this.db();
    await this.findAgentOr404(db, id);
    if (await this.hasActiveToken(db, id)) {
      throw new ConflictException({
        code: 'ALREADY_PUBLISHED',
        message:
          'Agent already has an active public token; rotate it to get a new one',
      });
    }
    const response = await this.mintToken(db, id);
    // Make sure a widget config exists so the agent is configurable right
    // away — but never auto-enable it.
    await db
      .insert(agentWidgetConfigs)
      .values({ agentId: id })
      .onConflictDoNothing();
    return response;
  }

  async rotateToken(id: string): Promise<PublishAgentResponse> {
    const db = await this.db();
    await this.findAgentOr404(db, id);
    await this.revokeActiveTokens(db, id);
    return this.mintToken(db, id);
  }

  async unpublish(id: string): Promise<OkResponse> {
    const db = await this.db();
    await this.findAgentOr404(db, id);
    await this.revokeActiveTokens(db, id);
    await db
      .update(agentWidgetConfigs)
      .set({ enabled: false, updatedAt: new Date() })
      .where(eq(agentWidgetConfigs.agentId, id));
    return { ok: true };
  }

  async updateWidget(
    id: string,
    dto: UpdateWidgetConfigRequest,
  ): Promise<WidgetConfig> {
    const db = await this.db();
    await this.findAgentOr404(db, id);

    if (dto.enabled === true && !(await this.hasActiveToken(db, id))) {
      throw new BadRequestException({
        code: 'NOT_PUBLISHED',
        message: 'Publish the agent before enabling the widget',
      });
    }

    const set: Partial<tenantSchema.AgentWidgetConfigInsert> = {
      updatedAt: new Date(),
    };
    if (dto.enabled !== undefined) set.enabled = dto.enabled;
    if (dto.allowedOrigins !== undefined) {
      set.allowedOrigins = dto.allowedOrigins;
    }
    if (dto.theme !== undefined) {
      set.theme = dto.theme as Record<string, unknown>;
    }
    if (dto.rateLimitPerMinute !== undefined) {
      set.rateLimitPerMinute = dto.rateLimitPerMinute;
    }

    const [row] = await db
      .insert(agentWidgetConfigs)
      .values({
        agentId: id,
        enabled: dto.enabled ?? false,
        allowedOrigins: dto.allowedOrigins ?? [],
        theme: (dto.theme ?? {}) as Record<string, unknown>,
        rateLimitPerMinute: dto.rateLimitPerMinute ?? 20,
      })
      .onConflictDoUpdate({ target: agentWidgetConfigs.agentId, set })
      .returning();
    return toWidgetConfigDto(row);
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  /**
   * Bulk-resolves join tables, the latest active public token and the widget
   * config for a page of agents — grouped `IN (...)` queries, no per-agent
   * round trips.
   */
  private async relationsFor(
    db: TenantDb,
    ids: string[],
  ): Promise<Record<string, AgentRelations>> {
    if (ids.length === 0) {
      return {};
    }
    const [kbRows, toolRows, tokenRows, widgetRows] = await Promise.all([
      db
        .select({
          agentId: agentKnowledgeBases.agentId,
          knowledgeBaseId: agentKnowledgeBases.knowledgeBaseId,
        })
        .from(agentKnowledgeBases)
        .where(inArray(agentKnowledgeBases.agentId, ids)),
      db
        .select({ agentId: agentTools.agentId, toolId: agentTools.toolId })
        .from(agentTools)
        .where(inArray(agentTools.agentId, ids)),
      db
        .select({
          agentId: agentPublicTokens.agentId,
          tokenPrefix: agentPublicTokens.tokenPrefix,
        })
        .from(agentPublicTokens)
        .where(
          and(
            inArray(agentPublicTokens.agentId, ids),
            eq(agentPublicTokens.status, 'active'),
          ),
        )
        .orderBy(desc(agentPublicTokens.createdAt)),
      db
        .select()
        .from(agentWidgetConfigs)
        .where(inArray(agentWidgetConfigs.agentId, ids)),
    ]);

    const out: Record<string, AgentRelations> = {};
    for (const id of ids) {
      out[id] = emptyRelations();
    }
    for (const row of kbRows) {
      out[row.agentId].knowledgeBaseIds.push(row.knowledgeBaseId);
    }
    for (const row of toolRows) {
      out[row.agentId].toolIds.push(row.toolId);
    }
    // Rows are ordered newest-first; the first hit per agent is the latest.
    for (const row of tokenRows) {
      out[row.agentId].publicTokenPrefix ??= row.tokenPrefix;
    }
    for (const row of widgetRows) {
      out[row.agentId].widgetConfig = toWidgetConfigDto(row);
    }
    return out;
  }

  /**
   * Rejects references to knowledge bases or tools that do not exist in this
   * tenant, mirroring the schema-validation envelope so clients can surface
   * the errors on the offending fields.
   */
  private async assertReferencesExist(
    db: TenantDb,
    knowledgeBaseIds?: string[],
    toolIds?: string[],
  ): Promise<void> {
    const details: Record<string, string[]> = {};

    if (knowledgeBaseIds !== undefined && knowledgeBaseIds.length > 0) {
      const found = await db
        .select({ id: knowledgeBases.id })
        .from(knowledgeBases)
        .where(inArray(knowledgeBases.id, knowledgeBaseIds));
      const foundIds = new Set(found.map((row) => row.id));
      const missing = knowledgeBaseIds.filter((kbId) => !foundIds.has(kbId));
      if (missing.length > 0) {
        details.knowledgeBaseIds = missing.map(
          (kbId) => `Unknown knowledge base id: ${kbId}`,
        );
      }
    }

    if (toolIds !== undefined && toolIds.length > 0) {
      const found = await db
        .select({ id: tools.id })
        .from(tools)
        .where(inArray(tools.id, toolIds));
      const foundIds = new Set(found.map((row) => row.id));
      const missing = toolIds.filter((toolId) => !foundIds.has(toolId));
      if (missing.length > 0) {
        details.toolIds = missing.map((toolId) => `Unknown tool id: ${toolId}`);
      }
    }

    if (Object.keys(details).length > 0) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details,
      });
    }
  }

  /** Diff-replaces the agent↔knowledge-base join rows against `ids`. */
  private async replaceKnowledgeBases(
    db: TenantDb,
    agentId: string,
    ids: string[],
  ): Promise<void> {
    const wanted = [...new Set(ids)];
    const existing = await db
      .select({ knowledgeBaseId: agentKnowledgeBases.knowledgeBaseId })
      .from(agentKnowledgeBases)
      .where(eq(agentKnowledgeBases.agentId, agentId));
    const existingIds = new Set(existing.map((row) => row.knowledgeBaseId));
    const wantedIds = new Set(wanted);

    const toRemove = [...existingIds].filter((kbId) => !wantedIds.has(kbId));
    const toAdd = wanted.filter((kbId) => !existingIds.has(kbId));

    if (toRemove.length > 0) {
      await db
        .delete(agentKnowledgeBases)
        .where(
          and(
            eq(agentKnowledgeBases.agentId, agentId),
            inArray(agentKnowledgeBases.knowledgeBaseId, toRemove),
          ),
        );
    }
    if (toAdd.length > 0) {
      await db
        .insert(agentKnowledgeBases)
        .values(toAdd.map((knowledgeBaseId) => ({ agentId, knowledgeBaseId })));
    }
  }

  /** Diff-replaces the agent↔tool join rows against `ids`. */
  private async replaceTools(
    db: TenantDb,
    agentId: string,
    ids: string[],
  ): Promise<void> {
    const wanted = [...new Set(ids)];
    const existing = await db
      .select({ toolId: agentTools.toolId })
      .from(agentTools)
      .where(eq(agentTools.agentId, agentId));
    const existingIds = new Set(existing.map((row) => row.toolId));
    const wantedIds = new Set(wanted);

    const toRemove = [...existingIds].filter((toolId) => !wantedIds.has(toolId));
    const toAdd = wanted.filter((toolId) => !existingIds.has(toolId));

    if (toRemove.length > 0) {
      await db
        .delete(agentTools)
        .where(
          and(
            eq(agentTools.agentId, agentId),
            inArray(agentTools.toolId, toRemove),
          ),
        );
    }
    if (toAdd.length > 0) {
      await db
        .insert(agentTools)
        .values(toAdd.map((toolId) => ({ agentId, toolId })));
    }
  }

  /**
   * Mints a fresh public token for the caller's tenant and stores only its
   * SHA-256 hash (the lookup key {@link PublicTokenGuard} uses) plus a short
   * displayable prefix. The full token is returned exactly once, here.
   */
  private async mintToken(
    db: TenantDb,
    agentId: string,
  ): Promise<PublishAgentResponse> {
    const { tenantId } = tenantContext.require();
    const publicToken = mintPublicToken(tenantId);
    const publicTokenPrefix = `${publicToken.slice(0, TOKEN_PREFIX_CHARS)}…`;
    await db.insert(agentPublicTokens).values({
      agentId,
      tokenHash: sha256Hex(publicToken),
      tokenPrefix: publicTokenPrefix,
    });
    return { publicToken, publicTokenPrefix };
  }

  private async hasActiveToken(db: TenantDb, agentId: string): Promise<boolean> {
    const [row] = await db
      .select({ id: agentPublicTokens.id })
      .from(agentPublicTokens)
      .where(
        and(
          eq(agentPublicTokens.agentId, agentId),
          eq(agentPublicTokens.status, 'active'),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  private async revokeActiveTokens(db: TenantDb, agentId: string): Promise<void> {
    await db
      .update(agentPublicTokens)
      .set({ status: 'revoked', revokedAt: new Date() })
      .where(
        and(
          eq(agentPublicTokens.agentId, agentId),
          eq(agentPublicTokens.status, 'active'),
        ),
      );
  }

  private async findAgentOr404(
    db: TenantDb,
    id: string,
  ): Promise<tenantSchema.AgentRow> {
    const [row] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, id))
      .limit(1);
    if (!row) {
      throw this.notFound();
    }
    return row;
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Agent not found',
    });
  }
}
