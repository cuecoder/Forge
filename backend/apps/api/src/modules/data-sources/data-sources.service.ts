import { unlink } from 'node:fs/promises';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotImplementedException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { fromFile } from 'file-type';
import {
  CryptoService,
  newId,
  QUEUE_CRAWL,
  QUEUE_INGEST,
  type CrawlPayload,
  type IngestPayload,
} from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import type {
  CreateDataSourceRequest,
  DataSource,
  IngestionRun,
  OkResponse,
  UpdateDataSourceRequest,
  UploadResponse,
} from '@forge/contracts';
import {
  getDataSourceOr404,
  getKnowledgeBaseOr404,
  toDataSourceDto,
  toDocumentDto,
  toIngestionRunDto,
  type DataSourceRow,
  type DocumentRow,
} from '../knowledge-bases/kb-access';
import {
  decideUploadFile,
  normalizeMimeType,
  sha256File,
} from './upload-validation';

const { dataSources, documents, ingestionRuns } = tenantSchema;

/** Connector types that can be configured but cannot ingest yet. */
const UNIMPLEMENTED_SOURCE_TYPES = new Set(['s3', 'sharepoint']);
const NOT_IMPLEMENTED_MARKER =
  'Connector type not yet implemented; sync is unavailable';

export interface UploadRejection {
  fileName: string;
  reason: string;
}

interface CheckedUpload {
  file: Express.Multer.File;
  detectedMime: string | undefined;
  contentHash: string;
}

@Injectable()
export class DataSourcesService {
  constructor(
    private readonly tenants: TenantConnectionManager,
    private readonly crypto: CryptoService,
    @InjectQueue(QUEUE_INGEST)
    private readonly ingestQueue: Queue<IngestPayload>,
    @InjectQueue(QUEUE_CRAWL)
    private readonly crawlQueue: Queue<CrawlPayload>,
  ) {}

  private async db(): Promise<{ tenantId: string; db: TenantDb }> {
    const { tenantId } = tenantContext.require();
    return { tenantId, db: await this.tenants.get(tenantId) };
  }

  async listForKnowledgeBase(kbId: string): Promise<DataSource[]> {
    const { db } = await this.db();
    await getKnowledgeBaseOr404(db, kbId);
    const rows = await db
      .select()
      .from(dataSources)
      .where(eq(dataSources.knowledgeBaseId, kbId))
      .orderBy(desc(dataSources.createdAt));
    return rows.map(toDataSourceDto);
  }

  async create(
    kbId: string,
    dto: CreateDataSourceRequest,
  ): Promise<DataSource> {
    const { db } = await this.db();
    await getKnowledgeBaseOr404(db, kbId);

    const [row] = await db
      .insert(dataSources)
      .values({
        knowledgeBaseId: kbId,
        name: dto.name,
        type: dto.config.type,
        config: dto.config,
        secretsEncrypted: dto.secrets
          ? this.crypto.encrypt(JSON.stringify(dto.secrets))
          : null,
        // s3/sharepoint may be configured ahead of time but are marked as
        // not yet functional.
        lastError: UNIMPLEMENTED_SOURCE_TYPES.has(dto.config.type)
          ? NOT_IMPLEMENTED_MARKER
          : null,
      })
      .returning();
    return toDataSourceDto(row);
  }

  async update(id: string, dto: UpdateDataSourceRequest): Promise<DataSource> {
    const { db } = await this.db();
    const source = await getDataSourceOr404(db, id);

    if (dto.config && dto.config.type !== source.type) {
      throw new BadRequestException({
        code: 'DATA_SOURCE_TYPE_IMMUTABLE',
        message: `Data source type cannot change from '${source.type}' to '${dto.config.type}'`,
      });
    }

    const patch: Partial<typeof dataSources.$inferInsert> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.config !== undefined) patch.config = dto.config;
    if (dto.secrets !== undefined) {
      patch.secretsEncrypted = this.crypto.encrypt(JSON.stringify(dto.secrets));
    }

    if (Object.keys(patch).length === 0) {
      return toDataSourceDto(source);
    }

    const [row] = await db
      .update(dataSources)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(dataSources.id, id))
      .returning();
    return toDataSourceDto(row);
  }

  async remove(id: string): Promise<OkResponse> {
    const { db } = await this.db();
    await getDataSourceOr404(db, id);
    await db.delete(dataSources).where(eq(dataSources.id, id));
    return { ok: true };
  }

  async uploadFiles(
    sourceId: string,
    files: Express.Multer.File[],
  ): Promise<UploadResponse & { failed: UploadRejection[] }> {
    let tenantId: string;
    let db: TenantDb;
    let source: DataSourceRow;
    try {
      ({ tenantId, db } = await this.db());
      source = await getDataSourceOr404(db, sourceId);
      if (source.type !== 'upload') {
        throw new BadRequestException({
          code: 'INVALID_DATA_SOURCE_TYPE',
          message: "Only 'upload' data sources accept file uploads",
        });
      }
      if (files.length === 0) {
        throw new BadRequestException({
          code: 'NO_FILES',
          message: "No files were provided in the 'files' field",
        });
      }
    } catch (error) {
      // Multer has already persisted the files; do not leak them on failure.
      await this.removeFiles(files.map((file) => file.path));
      throw error;
    }

    try {
      const checks: CheckedUpload[] = [];
      for (const file of files) {
        const [detected, contentHash] = await Promise.all([
          fromFile(file.path),
          sha256File(file.path),
        ]);
        checks.push({ file, detectedMime: detected?.mime, contentHash });
      }

      const existing = await db
        .select({ contentHash: documents.contentHash })
        .from(documents)
        .where(
          and(
            eq(documents.dataSourceId, source.id),
            inArray(
              documents.contentHash,
              checks.map((check) => check.contentHash),
            ),
          ),
        );
      const knownHashes = new Set(existing.map((row) => row.contentHash));

      const accepted: CheckedUpload[] = [];
      const failed: UploadRejection[] = [];
      for (const check of checks) {
        const decision = decideUploadFile({
          claimedMime: check.file.mimetype,
          detectedMime: check.detectedMime,
          contentHash: check.contentHash,
          knownHashes,
        });
        if (decision.action === 'accept') {
          accepted.push(check);
          knownHashes.add(check.contentHash);
          continue;
        }
        await this.removeFiles([check.file.path]);
        if (decision.action === 'reject') {
          failed.push({
            fileName: check.file.originalname,
            reason: decision.reason,
          });
        }
      }

      if (accepted.length === 0 && failed.length === files.length) {
        const details: Record<string, string[]> = {};
        for (const rejection of failed) {
          (details[rejection.fileName] ??= []).push(rejection.reason);
        }
        throw new BadRequestException({
          code: 'UPLOAD_REJECTED',
          message: 'All uploaded files were rejected',
          details,
        });
      }

      // A concurrent upload may have inserted the same content between the
      // dedupe pre-check and here; the unique (dataSourceId, contentHash)
      // index resolves the race and the losers are treated as duplicates.
      const inserted =
        accepted.length > 0
          ? await db
              .insert(documents)
              .values(
                accepted.map(({ file, contentHash }) => ({
                  knowledgeBaseId: source.knowledgeBaseId,
                  dataSourceId: source.id,
                  title: file.originalname,
                  sourceUri: `upload://${encodeURIComponent(file.originalname)}`,
                  mimeType: normalizeMimeType(file.mimetype),
                  contentHash,
                  status: 'pending',
                  sizeBytes: file.size,
                  storagePath: file.path,
                })),
              )
              .onConflictDoNothing({
                target: [documents.dataSourceId, documents.contentHash],
              })
              .returning()
          : [];

      const duplicates: DocumentRow[] = [];
      if (inserted.length < accepted.length) {
        const insertedHashes = new Set(inserted.map((doc) => doc.contentHash));
        const conflicted = accepted.filter(
          (check) => !insertedHashes.has(check.contentHash),
        );
        await this.removeFiles(conflicted.map((check) => check.file.path));
        const rows = await db
          .select()
          .from(documents)
          .where(
            and(
              eq(documents.dataSourceId, source.id),
              inArray(
                documents.contentHash,
                conflicted.map((check) => check.contentHash),
              ),
            ),
          );
        duplicates.push(...rows);
      }

      const runId = newId();
      const now = new Date();
      await db.insert(ingestionRuns).values({
        id: runId,
        dataSourceId: source.id,
        kind: 'upload',
        status: inserted.length > 0 ? 'queued' : 'completed',
        documentsTotal: inserted.length,
        queueJobId: inserted.length > 0 ? `ingest-${runId}` : null,
        startedAt: inserted.length > 0 ? null : now,
        finishedAt: inserted.length > 0 ? null : now,
      });

      if (inserted.length > 0) {
        await this.ingestQueue.add(
          QUEUE_INGEST,
          {
            tenantId,
            dataSourceId: source.id,
            runId,
            documentIds: inserted.map((doc) => doc.id),
          },
          { jobId: `ingest-${runId}` },
        );
      }

      return {
        documents: [...inserted, ...duplicates].map(toDocumentDto),
        runId,
        failed,
      };
    } catch (error) {
      // Uploaded files must never outlive a failed request; already-removed
      // paths unlink as a no-op.
      await this.removeFiles(files.map((file) => file.path));
      throw error;
    }
  }

  async sync(sourceId: string): Promise<IngestionRun> {
    const { tenantId, db } = await this.db();
    const source = await getDataSourceOr404(db, sourceId);

    if (source.status === 'syncing') {
      throw new ConflictException({
        code: 'SYNC_IN_PROGRESS',
        message: 'A sync is already in progress for this data source',
      });
    }

    switch (source.type) {
      case 'url_crawl': {
        const runId = newId();
        const [run] = await db
          .insert(ingestionRuns)
          .values({
            id: runId,
            dataSourceId: source.id,
            kind: 'crawl',
            status: 'queued',
            queueJobId: `crawl-${runId}`,
          })
          .returning();
        await db
          .update(dataSources)
          .set({ status: 'syncing', updatedAt: new Date() })
          .where(eq(dataSources.id, source.id));
        await this.crawlQueue.add(
          QUEUE_CRAWL,
          { tenantId, dataSourceId: source.id, runId },
          { jobId: `crawl-${runId}` },
        );
        return toIngestionRunDto(run);
      }
      case 'upload': {
        const pendingDocs = await db
          .select({ id: documents.id })
          .from(documents)
          .where(
            and(
              eq(documents.dataSourceId, source.id),
              inArray(documents.status, ['pending', 'failed']),
            ),
          );
        if (pendingDocs.length === 0) {
          throw new BadRequestException({
            code: 'NO_DOCUMENTS_TO_INGEST',
            message:
              'This data source has no pending or failed documents to ingest',
          });
        }
        await db
          .update(documents)
          .set({ status: 'pending', error: null, updatedAt: new Date() })
          .where(
            and(
              eq(documents.dataSourceId, source.id),
              eq(documents.status, 'failed'),
            ),
          );
        const runId = newId();
        const [run] = await db
          .insert(ingestionRuns)
          .values({
            id: runId,
            dataSourceId: source.id,
            kind: 'upload',
            status: 'queued',
            documentsTotal: pendingDocs.length,
            queueJobId: `ingest-${runId}`,
          })
          .returning();
        await db
          .update(dataSources)
          .set({ status: 'syncing', updatedAt: new Date() })
          .where(eq(dataSources.id, source.id));
        await this.ingestQueue.add(
          QUEUE_INGEST,
          {
            tenantId,
            dataSourceId: source.id,
            runId,
            documentIds: pendingDocs.map((doc) => doc.id),
          },
          { jobId: `ingest-${runId}` },
        );
        return toIngestionRunDto(run);
      }
      default:
        throw new NotImplementedException({
          code: 'NOT_IMPLEMENTED',
          message: `Sync is not implemented for '${source.type}' data sources`,
        });
    }
  }

  private async removeFiles(paths: string[]): Promise<void> {
    await Promise.all(paths.map((path) => unlink(path).catch(() => undefined)));
  }
}
