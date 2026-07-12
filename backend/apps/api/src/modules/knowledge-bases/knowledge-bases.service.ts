import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, count, desc, eq, ilike, inArray } from 'drizzle-orm';
import { buildPage, EnvService, toOffset, type Page } from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import type {
  CreateKnowledgeBaseRequest,
  KnowledgeBase,
  OkResponse,
  PageQuery,
  UpdateKnowledgeBaseRequest,
} from '@forge/contracts';
import { unlink } from 'node:fs/promises';
import {
  escapeLikePattern,
  getKnowledgeBaseOr404,
  notFound,
  toKnowledgeBaseDto,
} from './kb-access';

const { knowledgeBases, documents, chunks } = tenantSchema;

/** Immutable once chunks exist; never updatable through the public contract. */
const EMBEDDING_FIELDS = [
  'embeddingProvider',
  'embeddingModel',
  'embeddingDim',
] as const;

const SORT_COLUMNS = {
  name: knowledgeBases.name,
  createdAt: knowledgeBases.createdAt,
  updatedAt: knowledgeBases.updatedAt,
};

interface KbCounts {
  documentCount: number;
  chunkCount: number;
}

@Injectable()
export class KnowledgeBasesService {
  constructor(
    private readonly tenants: TenantConnectionManager,
    private readonly envService: EnvService,
  ) {}

  private async db(): Promise<TenantDb> {
    const { tenantId } = tenantContext.require();
    return this.tenants.get(tenantId);
  }

  async list(query: PageQuery): Promise<Page<KnowledgeBase>> {
    const db = await this.db();
    const where = query.q
      ? ilike(knowledgeBases.name, `%${escapeLikePattern(query.q)}%`)
      : undefined;
    const sortColumn =
      SORT_COLUMNS[query.sort as keyof typeof SORT_COLUMNS] ??
      knowledgeBases.createdAt;

    const [rows, [{ value: total }]] = await Promise.all([
      db
        .select()
        .from(knowledgeBases)
        .where(where)
        .orderBy(query.order === 'asc' ? asc(sortColumn) : desc(sortColumn))
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize)),
      db.select({ value: count() }).from(knowledgeBases).where(where),
    ]);

    const counts = await this.countsFor(
      db,
      rows.map((row) => row.id),
    );
    return buildPage(
      rows.map((row) =>
        toKnowledgeBaseDto(
          row,
          counts[row.id] ?? { documentCount: 0, chunkCount: 0 },
        ),
      ),
      total,
      query.page,
      query.pageSize,
    );
  }

  async create(dto: CreateKnowledgeBaseRequest): Promise<KnowledgeBase> {
    const db = await this.db();
    const { env } = this.envService;
    const [row] = await db
      .insert(knowledgeBases)
      .values({
        name: dto.name,
        description: dto.description ?? null,
        chunkSize: dto.chunkSize ?? 1000,
        chunkOverlap: dto.chunkOverlap ?? 150,
        embeddingProvider: env.EMBEDDING_PROVIDER,
        embeddingModel: env.EMBEDDING_MODEL,
        embeddingDim: env.EMBEDDING_DIM,
      })
      .returning();
    return toKnowledgeBaseDto(row, { documentCount: 0, chunkCount: 0 });
  }

  async get(id: string): Promise<KnowledgeBase> {
    const db = await this.db();
    const row = await getKnowledgeBaseOr404(db, id);
    const counts = await this.countsFor(db, [id]);
    return toKnowledgeBaseDto(
      row,
      counts[id] ?? { documentCount: 0, chunkCount: 0 },
    );
  }

  async update(
    id: string,
    dto: UpdateKnowledgeBaseRequest,
    rawBody: Record<string, unknown>,
  ): Promise<KnowledgeBase> {
    const db = await this.db();
    let row = await getKnowledgeBaseOr404(db, id);

    const touchesEmbedding = EMBEDDING_FIELDS.some((field) =>
      Object.prototype.hasOwnProperty.call(rawBody, field),
    );
    if (touchesEmbedding) {
      const [{ value: chunkCount }] = await db
        .select({ value: count() })
        .from(chunks)
        .where(eq(chunks.knowledgeBaseId, id));
      if (chunkCount > 0) {
        throw new BadRequestException({
          code: 'EMBEDDING_CONFIG_LOCKED',
          message:
            'Embedding configuration is immutable once chunks exist for this knowledge base',
        });
      }
    }

    const patch: Partial<typeof knowledgeBases.$inferInsert> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.chunkSize !== undefined) patch.chunkSize = dto.chunkSize;
    if (dto.chunkOverlap !== undefined) patch.chunkOverlap = dto.chunkOverlap;

    if (Object.keys(patch).length > 0) {
      [row] = await db
        .update(knowledgeBases)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(knowledgeBases.id, id))
        .returning();
    }

    const counts = await this.countsFor(db, [id]);
    return toKnowledgeBaseDto(
      row,
      counts[id] ?? { documentCount: 0, chunkCount: 0 },
    );
  }

  async remove(id: string): Promise<OkResponse> {
    const db = await this.db();

    // Collect stored upload files before the cascade removes their rows.
    const storedFiles = await db
      .select({ storagePath: documents.storagePath })
      .from(documents)
      .where(eq(documents.knowledgeBaseId, id));

    const deleted = await db
      .delete(knowledgeBases)
      .where(eq(knowledgeBases.id, id))
      .returning({ id: knowledgeBases.id });
    if (deleted.length === 0) {
      throw notFound('KNOWLEDGE_BASE_NOT_FOUND', 'Knowledge base not found');
    }

    await Promise.all(
      storedFiles
        .map((file) => file.storagePath)
        .filter((path): path is string => path !== null)
        .map((path) => unlink(path).catch(() => undefined)),
    );

    return { ok: true };
  }

  private async countsFor(
    db: TenantDb,
    ids: string[],
  ): Promise<Record<string, KbCounts>> {
    if (ids.length === 0) {
      return {};
    }
    const [docCounts, chunkCounts] = await Promise.all([
      db
        .select({ id: documents.knowledgeBaseId, value: count() })
        .from(documents)
        .where(inArray(documents.knowledgeBaseId, ids))
        .groupBy(documents.knowledgeBaseId),
      db
        .select({ id: chunks.knowledgeBaseId, value: count() })
        .from(chunks)
        .where(inArray(chunks.knowledgeBaseId, ids))
        .groupBy(chunks.knowledgeBaseId),
    ]);

    const out: Record<string, KbCounts> = {};
    for (const id of ids) {
      out[id] = { documentCount: 0, chunkCount: 0 };
    }
    for (const row of docCounts) {
      out[row.id].documentCount = row.value;
    }
    for (const row of chunkCounts) {
      out[row.id].chunkCount = row.value;
    }
    return out;
  }
}
