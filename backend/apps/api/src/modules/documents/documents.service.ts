import { unlink } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
} from 'drizzle-orm';
import { buildPage, toOffset } from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import {
  DocumentStatusSchema,
  type Document,
  type DocumentListResponse,
  type IngestionStatusResponse,
  type OkResponse,
} from '@forge/contracts';
import {
  escapeLikePattern,
  getDocumentOr404,
  getKnowledgeBaseOr404,
  notFound,
  toDocumentDto,
  toIngestionRunDto,
} from '../knowledge-bases/kb-access';
import type { ListDocumentsQuery } from './list-documents.query';

const { documents, dataSources, ingestionRuns } = tenantSchema;

const SORT_COLUMNS = {
  title: documents.title,
  status: documents.status,
  createdAt: documents.createdAt,
  updatedAt: documents.updatedAt,
};

@Injectable()
export class DocumentsService {
  constructor(private readonly tenants: TenantConnectionManager) {}

  private async db(): Promise<TenantDb> {
    const { tenantId } = tenantContext.require();
    return this.tenants.get(tenantId);
  }

  async listForKnowledgeBase(
    kbId: string,
    query: ListDocumentsQuery,
  ): Promise<DocumentListResponse> {
    const db = await this.db();
    await getKnowledgeBaseOr404(db, kbId);

    const conditions = [eq(documents.knowledgeBaseId, kbId)];
    if (query.status) {
      conditions.push(eq(documents.status, query.status));
    }
    if (query.q) {
      conditions.push(
        ilike(documents.title, `%${escapeLikePattern(query.q)}%`),
      );
    }
    const where = and(...conditions);
    const sortColumn =
      SORT_COLUMNS[query.sort as keyof typeof SORT_COLUMNS] ??
      documents.createdAt;

    const [rows, [{ value: total }]] = await Promise.all([
      db
        .select()
        .from(documents)
        .where(where)
        .orderBy(query.order === 'asc' ? asc(sortColumn) : desc(sortColumn))
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize)),
      db.select({ value: count() }).from(documents).where(where),
    ]);

    return buildPage(
      rows.map(toDocumentDto),
      total,
      query.page,
      query.pageSize,
    );
  }

  async get(id: string): Promise<Document> {
    const db = await this.db();
    const row = await getDocumentOr404(db, id);
    return toDocumentDto(row);
  }

  async remove(id: string): Promise<OkResponse> {
    const db = await this.db();
    // Chunks cascade via FK; the stored file is unlinked best-effort.
    const [deleted] = await db
      .delete(documents)
      .where(eq(documents.id, id))
      .returning({ storagePath: documents.storagePath });
    if (!deleted) {
      throw notFound('DOCUMENT_NOT_FOUND', 'Document not found');
    }
    if (deleted.storagePath) {
      await unlink(deleted.storagePath).catch(() => undefined);
    }
    return { ok: true };
  }

  async ingestionStatus(kbId: string): Promise<IngestionStatusResponse> {
    const db = await this.db();
    await getKnowledgeBaseOr404(db, kbId);

    const [byStatus, activeRuns] = await Promise.all([
      db
        .select({ status: documents.status, value: count() })
        .from(documents)
        .where(eq(documents.knowledgeBaseId, kbId))
        .groupBy(documents.status),
      db
        .select(getTableColumns(ingestionRuns))
        .from(ingestionRuns)
        .innerJoin(dataSources, eq(ingestionRuns.dataSourceId, dataSources.id))
        .where(
          and(
            eq(dataSources.knowledgeBaseId, kbId),
            inArray(ingestionRuns.status, ['queued', 'running']),
          ),
        )
        .orderBy(desc(ingestionRuns.createdAt)),
    ]);

    const documentsByStatus: Record<string, number> = {};
    for (const status of DocumentStatusSchema.options) {
      documentsByStatus[status] = 0;
    }
    for (const row of byStatus) {
      documentsByStatus[row.status] = row.value;
    }

    return {
      documentsByStatus,
      activeRuns: activeRuns.map(toIngestionRunDto),
    };
  }
}
