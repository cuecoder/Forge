import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import {
  CryptoService,
  buildPage,
  toOffset,
  type Page,
} from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import { ToolExecutorService } from '@app/tools';
import type {
  CreateToolRequest,
  HttpMethod,
  OkResponse,
  PageQuery,
  SetToolSecretsRequest,
  TestToolRequest,
  TestToolResponse,
  Tool,
  UpdateToolRequest,
} from '@forge/contracts';
import {
  authToRow,
  isUniqueViolation,
  toExecutableTool,
  toToolResponse,
} from './tool-mapper';

const { tools, toolSecrets } = tenantSchema;

type ToolRow = tenantSchema.ToolRow;

const SORTABLE_COLUMNS = {
  name: tools.name,
  displayName: tools.displayName,
  createdAt: tools.createdAt,
  updatedAt: tools.updatedAt,
} as const;

@Injectable()
export class ToolsService {
  constructor(
    private readonly tenantManager: TenantConnectionManager,
    private readonly crypto: CryptoService,
    private readonly executor: ToolExecutorService,
  ) {}

  private async db(): Promise<TenantDb> {
    const { tenantId } = tenantContext.require();
    return this.tenantManager.get(tenantId);
  }

  async list(query: PageQuery): Promise<Page<Tool>> {
    const db = await this.db();
    const where = query.q
      ? or(
          ilike(tools.name, `%${query.q}%`),
          ilike(tools.displayName, `%${query.q}%`),
        )
      : undefined;
    const sortColumn =
      SORTABLE_COLUMNS[(query.sort ?? '') as keyof typeof SORTABLE_COLUMNS] ??
      tools.createdAt;
    const orderBy = query.order === 'asc' ? asc(sortColumn) : desc(sortColumn);

    const [rows, [{ total }]] = await Promise.all([
      db
        .select()
        .from(tools)
        .where(where)
        .orderBy(orderBy)
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize)),
      db.select({ total: count() }).from(tools).where(where),
    ]);

    const withSecrets = new Set<string>();
    if (rows.length > 0) {
      const secretRows = await db
        .selectDistinct({ toolId: toolSecrets.toolId })
        .from(toolSecrets)
        .where(
          inArray(
            toolSecrets.toolId,
            rows.map((row) => row.id),
          ),
        );
      for (const secretRow of secretRows) {
        withSecrets.add(secretRow.toolId);
      }
    }

    return buildPage(
      rows.map((row) => toToolResponse(row, withSecrets.has(row.id))),
      total,
      query.page,
      query.pageSize,
    );
  }

  async get(id: string): Promise<Tool> {
    const db = await this.db();
    const row = await this.findRow(db, id);
    return toToolResponse(row, await this.hasSecrets(db, id));
  }

  async create(dto: CreateToolRequest): Promise<Tool> {
    const db = await this.db();
    try {
      const [row] = await db
        .insert(tools)
        .values({
          name: dto.name,
          displayName: dto.displayName,
          description: dto.description,
          method: dto.method,
          urlTemplate: dto.urlTemplate,
          headers: dto.headers,
          queryParams: dto.queryParams,
          bodyTemplate: dto.bodyTemplate ?? null,
          ...authToRow(dto.auth),
          inputFields: dto.inputFields,
          responseMapping: dto.responseMapping ?? null,
          timeoutMs: dto.timeoutMs,
          enabled: dto.enabled,
        })
        .returning();
      return toToolResponse(row, false);
    } catch (error) {
      throw this.mapWriteError(error, dto.name);
    }
  }

  async update(id: string, dto: UpdateToolRequest): Promise<Tool> {
    const db = await this.db();
    const values: Partial<typeof tools.$inferInsert> = {};
    if (dto.name !== undefined) values.name = dto.name;
    if (dto.displayName !== undefined) values.displayName = dto.displayName;
    if (dto.description !== undefined) values.description = dto.description;
    if (dto.method !== undefined) values.method = dto.method;
    if (dto.urlTemplate !== undefined) values.urlTemplate = dto.urlTemplate;
    if (dto.headers !== undefined) values.headers = dto.headers;
    if (dto.queryParams !== undefined) values.queryParams = dto.queryParams;
    if (dto.bodyTemplate !== undefined) values.bodyTemplate = dto.bodyTemplate;
    if (dto.auth !== undefined) Object.assign(values, authToRow(dto.auth));
    if (dto.inputFields !== undefined) values.inputFields = dto.inputFields;
    if (dto.responseMapping !== undefined) {
      values.responseMapping = dto.responseMapping;
    }
    if (dto.timeoutMs !== undefined) values.timeoutMs = dto.timeoutMs;
    if (dto.enabled !== undefined) values.enabled = dto.enabled;

    if (Object.keys(values).length === 0) {
      const row = await this.findRow(db, id);
      return toToolResponse(row, await this.hasSecrets(db, id));
    }

    values.updatedAt = new Date();
    let row: ToolRow | undefined;
    try {
      [row] = await db
        .update(tools)
        .set(values)
        .where(eq(tools.id, id))
        .returning();
    } catch (error) {
      throw this.mapWriteError(error, dto.name ?? '');
    }
    if (!row) {
      throw this.notFound();
    }
    return toToolResponse(row, await this.hasSecrets(db, id));
  }

  async remove(id: string): Promise<OkResponse> {
    const db = await this.db();
    const deleted = await db
      .delete(tools)
      .where(eq(tools.id, id))
      .returning({ id: tools.id });
    if (deleted.length === 0) {
      throw this.notFound();
    }
    return { ok: true };
  }

  /** Write-only secret upsert: values are encrypted and never read back out. */
  async setSecrets(id: string, dto: SetToolSecretsRequest): Promise<OkResponse> {
    const db = await this.db();
    await this.findRow(db, id);
    const entries = Object.entries(dto.secrets);
    for (const [key, value] of entries) {
      await db
        .insert(toolSecrets)
        .values({ toolId: id, key, valueEncrypted: this.crypto.encrypt(value) })
        .onConflictDoUpdate({
          target: [toolSecrets.toolId, toolSecrets.key],
          set: {
            valueEncrypted: this.crypto.encrypt(value),
            updatedAt: new Date(),
          },
        });
    }
    return { ok: true };
  }

  /**
   * Executes the tool against its live endpoint. Executor failures surface as
   * a 200 response with the `error` field set, not as a 5xx.
   */
  async test(id: string, dto: TestToolRequest): Promise<TestToolResponse> {
    const db = await this.db();
    const row = await this.findRow(db, id);
    const secrets = await this.decryptSecrets(db, id);
    const startedAt = Date.now();
    try {
      const result = await this.executor.execute({
        tool: toExecutableTool(row),
        args: dto.args,
        secrets,
      });
      return {
        status: result.status,
        durationMs: result.durationMs,
        request: {
          method: result.request.method as HttpMethod,
          url: result.request.url,
          headers: result.request.headers,
        },
        rawBody: result.rawBody,
        mappedResult: result.mappedResult,
      };
    } catch (error) {
      return {
        status: 0,
        durationMs: Date.now() - startedAt,
        // The stored template (not the rendered URL) is safe to echo: secret
        // values only ever appear post-render.
        request: {
          method: row.method as HttpMethod,
          url: row.urlTemplate,
          headers: {},
        },
        rawBody: null,
        mappedResult: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private async decryptSecrets(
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

  private async findRow(db: TenantDb, id: string): Promise<ToolRow> {
    const [row] = await db
      .select()
      .from(tools)
      .where(eq(tools.id, id))
      .limit(1);
    if (!row) {
      throw this.notFound();
    }
    return row;
  }

  private async hasSecrets(db: TenantDb, toolId: string): Promise<boolean> {
    const [row] = await db
      .select({ total: count() })
      .from(toolSecrets)
      .where(eq(toolSecrets.toolId, toolId));
    return row.total > 0;
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      code: 'TOOL_NOT_FOUND',
      message: 'Tool does not exist',
    });
  }

  private mapWriteError(error: unknown, name: string): unknown {
    if (isUniqueViolation(error)) {
      return new ConflictException({
        code: 'TOOL_NAME_TAKEN',
        message: `A tool named "${name}" already exists`,
      });
    }
    return error;
  }
}
