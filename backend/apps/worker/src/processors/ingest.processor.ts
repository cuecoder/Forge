import { readFile } from 'node:fs/promises';

import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job, Queue } from 'bullmq';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';

import {
  IngestPayloadSchema,
  QUEUE_EMBED,
  QUEUE_INGEST,
  type EmbedPayload,
  type IngestPayload,
} from '@app/common';
import { TenantConnectionManager, tenantSchema, type TenantDb } from '@app/db';
import { chunkText, extractText } from '@app/rag';

import { bumpRunCounter, releaseSyncingDataSource } from './run-progress';

const { chunks, documents, ingestionRuns, knowledgeBases } = tenantSchema;

type DocumentRow = typeof documents.$inferSelect;
type KnowledgeBaseRow = typeof knowledgeBases.$inferSelect;

/** Chunk rows inserted per statement to keep bind-parameter counts bounded. */
const CHUNK_INSERT_BATCH = 200;

/**
 * Consumes the ingest queue: extracts and chunks each document of a run,
 * then hands the document to the embed queue. Documents are processed
 * sequentially; a single bad document never fails the whole run.
 */
@Processor(QUEUE_INGEST, { concurrency: 4 })
export class IngestProcessor extends WorkerHost {
  constructor(
    private readonly tenants: TenantConnectionManager,
    @InjectQueue(QUEUE_EMBED)
    private readonly embedQueue: Queue<EmbedPayload>,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(IngestProcessor.name);
  }

  async process(job: Job): Promise<void> {
    const payload = IngestPayloadSchema.parse(job.data);
    const { tenantId, dataSourceId, runId } = payload;
    const db = await this.tenants.get(tenantId);

    // Idempotent: only a queued run flips to running (retries keep startedAt).
    await db
      .update(ingestionRuns)
      .set({ status: 'running', startedAt: new Date() })
      .where(
        and(eq(ingestionRuns.id, runId), eq(ingestionRuns.status, 'queued')),
      );

    const docs = await this.loadDocuments(db, payload);

    await db
      .update(ingestionRuns)
      .set({ documentsTotal: docs.length })
      .where(
        and(eq(ingestionRuns.id, runId), eq(ingestionRuns.documentsTotal, 0)),
      );

    if (docs.length === 0) {
      await db
        .update(ingestionRuns)
        .set({ status: 'completed', finishedAt: new Date() })
        .where(
          and(eq(ingestionRuns.id, runId), eq(ingestionRuns.status, 'running')),
        );
      await releaseSyncingDataSource(db, dataSourceId);
      return;
    }

    const kbCache = new Map<string, KnowledgeBaseRow>();
    let failedCount = 0;

    for (const doc of docs) {
      // On a job re-attempt, documents a previous attempt already handed to
      // the embed queue (or finished) must not be processed — and counted —
      // again.
      if (doc.status === 'embedding' || doc.status === 'ready') {
        continue;
      }
      try {
        await this.ingestDocument(db, doc, kbCache, tenantId, runId);
      } catch (error) {
        failedCount += 1;
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          { queueJobId: job.id, tenantId, runId, documentId: doc.id, err: error },
          'document ingestion failed',
        );
        await db
          .update(documents)
          .set({ status: 'failed', error: message, updatedAt: new Date() })
          .where(eq(documents.id, doc.id));
        // A document that never reaches the embed queue still counts toward
        // run completion, otherwise the run hangs in 'running' once every
        // embedded sibling has already been tallied.
        await bumpRunCounter(db, runId, 'failed');
      }
    }

    if (failedCount === docs.length) {
      await db
        .update(ingestionRuns)
        .set({
          status: 'failed',
          error: 'All documents failed to ingest',
          finishedAt: new Date(),
        })
        .where(eq(ingestionRuns.id, runId));
      await releaseSyncingDataSource(db, dataSourceId);
      return;
    }

    // The run stays 'running'; the embed processor completes it once every
    // enqueued document has been embedded (or has failed).
    this.logger.info(
      {
        queueJobId: job.id,
        tenantId,
        runId,
        dataSourceId,
        documents: docs.length,
        failed: failedCount,
      },
      'documents chunked and handed to the embed queue',
    );
  }

  private async loadDocuments(
    db: TenantDb,
    payload: IngestPayload,
  ): Promise<DocumentRow[]> {
    if (payload.documentIds) {
      if (payload.documentIds.length === 0) {
        return [];
      }
      return db
        .select()
        .from(documents)
        .where(
          and(
            eq(documents.dataSourceId, payload.dataSourceId),
            inArray(documents.id, payload.documentIds),
          ),
        )
        .orderBy(asc(documents.createdAt));
    }
    return db
      .select()
      .from(documents)
      .where(
        and(
          eq(documents.dataSourceId, payload.dataSourceId),
          inArray(documents.status, ['pending', 'failed']),
        ),
      )
      .orderBy(asc(documents.createdAt));
  }

  /** Extract → chunk → enqueue embedding for a single document. */
  private async ingestDocument(
    db: TenantDb,
    doc: DocumentRow,
    kbCache: Map<string, KnowledgeBaseRow>,
    tenantId: string,
    runId: string,
  ): Promise<void> {
    await db
      .update(documents)
      .set({ status: 'extracting', error: null, updatedAt: new Date() })
      .where(eq(documents.id, doc.id));

    if (!doc.storagePath) {
      throw new Error('Document has no stored file to extract');
    }
    const buffer = await readFile(doc.storagePath);
    const extracted = await extractText({
      buffer,
      mimeType: doc.mimeType,
      filename: doc.sourceUri,
    });

    await db
      .update(documents)
      .set({ status: 'chunking', updatedAt: new Date() })
      .where(eq(documents.id, doc.id));

    await db.delete(chunks).where(eq(chunks.documentId, doc.id));

    const kb = await this.knowledgeBaseFor(db, kbCache, doc.knowledgeBaseId);
    const pieces = chunkText(extracted.text, {
      chunkSize: kb.chunkSize,
      chunkOverlap: kb.chunkOverlap,
    });
    const title = extracted.title ?? doc.title;

    for (let start = 0; start < pieces.length; start += CHUNK_INSERT_BATCH) {
      const batch = pieces.slice(start, start + CHUNK_INSERT_BATCH);
      await db.insert(chunks).values(
        batch.map((content, offset) => ({
          documentId: doc.id,
          knowledgeBaseId: doc.knowledgeBaseId,
          chunkIndex: start + offset,
          content,
          metadata: { sourceUri: doc.sourceUri, title },
        })),
      );
    }

    await db
      .update(documents)
      .set({ status: 'embedding', updatedAt: new Date() })
      .where(eq(documents.id, doc.id));

    // The job id is scoped to the run so a re-sync never collides with a
    // still-active embed job from an earlier run. Within the same run, a
    // stale completed/failed embed job under this id (left by a previous
    // ingest attempt) would silently swallow the new enqueue; drop it first
    // (best effort).
    const jobId = `embed-${doc.id}-${runId}`;
    await this.embedQueue.remove(jobId).catch(() => undefined);
    await this.embedQueue.add(
      QUEUE_EMBED,
      { tenantId, documentId: doc.id, runId },
      { jobId },
    );
  }

  private async knowledgeBaseFor(
    db: TenantDb,
    cache: Map<string, KnowledgeBaseRow>,
    knowledgeBaseId: string,
  ): Promise<KnowledgeBaseRow> {
    const cached = cache.get(knowledgeBaseId);
    if (cached) {
      return cached;
    }
    const [kb] = await db
      .select()
      .from(knowledgeBases)
      .where(eq(knowledgeBases.id, knowledgeBaseId))
      .limit(1);
    if (!kb) {
      throw new Error(`Knowledge base ${knowledgeBaseId} does not exist`);
    }
    cache.set(knowledgeBaseId, kb);
    return kb;
  }
}
