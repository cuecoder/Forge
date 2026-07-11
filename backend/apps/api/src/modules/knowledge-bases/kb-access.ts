import { NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { tenantSchema, type TenantDb } from '@app/db';
import type {
  DataSource,
  DataSourceConfig,
  DataSourceStatus,
  DataSourceType,
  Document,
  DocumentStatus,
  IngestionRun,
  IngestionRunStatus,
  KnowledgeBase,
  LlmProvider,
} from '@forge/contracts';

const { knowledgeBases, dataSources, documents } = tenantSchema;

export type KnowledgeBaseRow = typeof knowledgeBases.$inferSelect;
export type DataSourceRow = typeof dataSources.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type IngestionRunRow = typeof tenantSchema.ingestionRuns.$inferSelect;

/**
 * 404 with a stable machine-readable code. Tenant isolation is inherent (the
 * query already runs against the caller's tenant database), so a row that is
 * missing there is simply "not found" — including rows owned by other tenants.
 */
export function notFound(code: string, message: string): NotFoundException {
  return new NotFoundException({ code, message });
}

export async function getKnowledgeBaseOr404(
  db: TenantDb,
  id: string,
): Promise<KnowledgeBaseRow> {
  const [row] = await db
    .select()
    .from(knowledgeBases)
    .where(eq(knowledgeBases.id, id))
    .limit(1);
  if (!row) {
    throw notFound('KNOWLEDGE_BASE_NOT_FOUND', 'Knowledge base not found');
  }
  return row;
}

export async function getDataSourceOr404(
  db: TenantDb,
  id: string,
): Promise<DataSourceRow> {
  const [row] = await db
    .select()
    .from(dataSources)
    .where(eq(dataSources.id, id))
    .limit(1);
  if (!row) {
    throw notFound('DATA_SOURCE_NOT_FOUND', 'Data source not found');
  }
  return row;
}

export async function getDocumentOr404(
  db: TenantDb,
  id: string,
): Promise<DocumentRow> {
  const [row] = await db
    .select()
    .from(documents)
    .where(eq(documents.id, id))
    .limit(1);
  if (!row) {
    throw notFound('DOCUMENT_NOT_FOUND', 'Document not found');
  }
  return row;
}

/** Escapes `%`, `_` and `\` so user input is matched literally inside ILIKE. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function toKnowledgeBaseDto(
  row: KnowledgeBaseRow,
  counts: { documentCount: number; chunkCount: number },
): KnowledgeBase {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    chunkSize: row.chunkSize,
    chunkOverlap: row.chunkOverlap,
    embeddingProvider: row.embeddingProvider as LlmProvider,
    embeddingModel: row.embeddingModel,
    embeddingDim: row.embeddingDim,
    documentCount: counts.documentCount,
    chunkCount: counts.chunkCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toDataSourceDto(row: DataSourceRow): DataSource {
  return {
    id: row.id,
    knowledgeBaseId: row.knowledgeBaseId,
    name: row.name,
    type: row.type as DataSourceType,
    config: row.config as DataSourceConfig,
    status: row.status as DataSourceStatus,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toDocumentDto(row: DocumentRow): Document {
  return {
    id: row.id,
    knowledgeBaseId: row.knowledgeBaseId,
    dataSourceId: row.dataSourceId,
    title: row.title,
    sourceUri: row.sourceUri,
    mimeType: row.mimeType,
    status: row.status as DocumentStatus,
    error: row.error,
    chunkCount: row.chunkCount,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toIngestionRunDto(row: IngestionRunRow): IngestionRun {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status as IngestionRunStatus,
    documentsTotal: row.documentsTotal,
    documentsDone: row.documentsDone,
    documentsFailed: row.documentsFailed,
    error: row.error,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
  };
}
