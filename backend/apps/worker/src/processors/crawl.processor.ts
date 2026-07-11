import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job, Queue } from 'bullmq';
import { and, eq } from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';

import {
  CrawlPayloadSchema,
  EnvService,
  guardedFetch,
  newId,
  QUEUE_CRAWL,
  QUEUE_INGEST,
  type IngestPayload,
} from '@app/common';
import { TenantConnectionManager, tenantSchema, type TenantDb } from '@app/db';
import {
  CrawlSource,
  type CrawlFetcher,
  type CrawlPageError,
  type CrawlSourceConfig,
  type RawDocument,
} from '@app/rag';
import { UrlCrawlDataSourceConfigSchema } from '@forge/contracts';

const { dataSources, documents, ingestionRuns } = tenantSchema;

type DataSourceRow = typeof dataSources.$inferSelect;

/** Per-page fetch budget: crawl targets are arbitrary public sites. */
const PAGE_TIMEOUT_MS = 10_000;
const PAGE_MAX_BYTES = 1_000_000;

/** How many failed page URLs are spelled out in the run's error note. */
const MAX_ERRORS_IN_NOTE = 5;

function formatCrawlErrors(errors: CrawlPageError[]): string {
  const listed = errors
    .slice(0, MAX_ERRORS_IN_NOTE)
    .map((entry) => `${entry.url} (${entry.error})`)
    .join('; ');
  const suffix = errors.length > MAX_ERRORS_IN_NOTE ? '; …' : '';
  return `${errors.length} page(s) failed to fetch: ${listed}${suffix}`;
}

/**
 * Consumes the crawl queue: walks a url_crawl data source with the
 * SSRF-guarded fetcher, persists new/changed pages as pending documents and
 * chains an ingest job for them. Unchanged pages (same content hash) are
 * skipped entirely.
 */
@Processor(QUEUE_CRAWL, { concurrency: 2 })
export class CrawlProcessor extends WorkerHost {
  constructor(
    private readonly tenants: TenantConnectionManager,
    private readonly envService: EnvService,
    @InjectQueue(QUEUE_INGEST)
    private readonly ingestQueue: Queue<IngestPayload>,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(CrawlProcessor.name);
  }

  async process(job: Job): Promise<void> {
    const { tenantId, dataSourceId, runId } = CrawlPayloadSchema.parse(
      job.data,
    );
    const db = await this.tenants.get(tenantId);

    // Idempotent: only a queued run flips to running (retries keep startedAt).
    await db
      .update(ingestionRuns)
      .set({ status: 'running', startedAt: new Date() })
      .where(
        and(eq(ingestionRuns.id, runId), eq(ingestionRuns.status, 'queued')),
      );

    try {
      const source = await this.loadSource(db, dataSourceId);
      const config = this.parseConfig(source);

      const fetcher: CrawlFetcher = async (url) => {
        const response = await guardedFetch(
          url,
          { headers: { 'user-agent': 'ForgeCrawler' } },
          { timeoutMs: PAGE_TIMEOUT_MS, maxBytes: PAGE_MAX_BYTES },
        );
        return {
          status: response.status,
          headers: response.headers,
          body: response.body,
        };
      };

      const crawl = new CrawlSource(config, { fetcher });
      const pages = await crawl.fetch();
      const errors = crawl.getErrors();
      const errorNote = errors.length > 0 ? formatCrawlErrors(errors) : null;

      const changedIds: string[] = [];
      const seenHashes = new Set<string>();
      for (const page of pages) {
        if (seenHashes.has(page.contentHash)) {
          continue;
        }
        seenHashes.add(page.contentHash);
        const documentId = await this.upsertDocument(db, source, tenantId, page);
        if (documentId) {
          changedIds.push(documentId);
        }
      }

      if (pages.length === 0 && errors.length > 0) {
        // Nothing succeeded at all: the crawl itself is a failure.
        await db
          .update(ingestionRuns)
          .set({ status: 'failed', error: errorNote, finishedAt: new Date() })
          .where(eq(ingestionRuns.id, runId));
      } else if (changedIds.length > 0) {
        await db
          .update(ingestionRuns)
          .set({ documentsTotal: changedIds.length, error: errorNote })
          .where(eq(ingestionRuns.id, runId));
        await this.ingestQueue.add(
          QUEUE_INGEST,
          { tenantId, dataSourceId, runId, documentIds: changedIds },
          { jobId: `ingest-${runId}` },
        );
      } else {
        // Every fetched page was unchanged: nothing new to ingest.
        await db
          .update(ingestionRuns)
          .set({
            status: 'completed',
            error: errorNote,
            finishedAt: new Date(),
          })
          .where(eq(ingestionRuns.id, runId));
      }

      await db
        .update(dataSources)
        .set({
          status: 'idle',
          lastSyncedAt: new Date(),
          lastError: errorNote,
          updatedAt: new Date(),
        })
        .where(eq(dataSources.id, dataSourceId));

      this.logger.info(
        {
          queueJobId: job.id,
          tenantId,
          runId,
          dataSourceId,
          pages: pages.length,
          changed: changedIds.length,
          pageErrors: errors.length,
        },
        'crawl finished',
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        { queueJobId: job.id, tenantId, runId, dataSourceId, err: error },
        'crawl failed',
      );
      try {
        await db
          .update(dataSources)
          .set({ status: 'error', lastError: message, updatedAt: new Date() })
          .where(eq(dataSources.id, dataSourceId));
        await db
          .update(ingestionRuns)
          .set({ status: 'failed', error: message, finishedAt: new Date() })
          .where(eq(ingestionRuns.id, runId));
      } catch {
        // Best effort: the original crawl error is rethrown below so BullMQ
        // still retries even if bookkeeping fails.
      }
      throw error;
    }
  }

  private async loadSource(
    db: TenantDb,
    dataSourceId: string,
  ): Promise<DataSourceRow> {
    const [source] = await db
      .select()
      .from(dataSources)
      .where(eq(dataSources.id, dataSourceId))
      .limit(1);
    if (!source) {
      throw new Error(`Data source ${dataSourceId} does not exist`);
    }
    if (source.type !== 'url_crawl') {
      throw new Error(
        `Data source ${dataSourceId} is '${source.type}', expected 'url_crawl'`,
      );
    }
    return source;
  }

  private parseConfig(source: DataSourceRow): CrawlSourceConfig {
    const parsed = UrlCrawlDataSourceConfigSchema.safeParse(source.config);
    if (!parsed.success) {
      throw new Error(
        `Data source ${source.id} has an invalid url_crawl config: ${parsed.error.issues
          .map((issue) => issue.message)
          .join('; ')}`,
      );
    }
    return {
      rootUrl: parsed.data.rootUrl,
      maxDepth: parsed.data.maxDepth,
      maxPages: parsed.data.maxPages,
      includePatterns: parsed.data.includePatterns,
      excludePatterns: parsed.data.excludePatterns,
    };
  }

  /**
   * Persists a crawled page. Returns null when a healthy document with the
   * same content already exists (unchanged page); a failed document with the
   * same content is reset to pending and re-ingested instead of being skipped
   * forever. Otherwise stores the page body on disk and inserts a new
   * document row or resets the existing row for the same URL back to pending
   * (dropping the superseded file). Returns the document id to ingest.
   */
  private async upsertDocument(
    db: TenantDb,
    source: DataSourceRow,
    tenantId: string,
    page: RawDocument,
  ): Promise<string | null> {
    const [sameContent] = await db
      .select({ id: documents.id, status: documents.status })
      .from(documents)
      .where(
        and(
          eq(documents.dataSourceId, source.id),
          eq(documents.contentHash, page.contentHash),
        ),
      )
      .limit(1);
    if (sameContent && sameContent.status !== 'failed') {
      return null;
    }
    if (sameContent) {
      await db
        .update(documents)
        .set({ status: 'pending', error: null, updatedAt: new Date() })
        .where(eq(documents.id, sameContent.id));
      return sameContent.id;
    }

    const dir = join(this.envService.env.UPLOAD_DIR, tenantId, 'crawl');
    await mkdir(dir, { recursive: true });
    const storagePath = join(dir, `${newId()}.html`);
    await writeFile(storagePath, page.content);

    const [existing] = await db
      .select({ id: documents.id, storagePath: documents.storagePath })
      .from(documents)
      .where(
        and(
          eq(documents.dataSourceId, source.id),
          eq(documents.sourceUri, page.sourceUri),
        ),
      )
      .limit(1);

    if (existing) {
      await db
        .update(documents)
        .set({
          title: page.title,
          mimeType: page.mimeType,
          contentHash: page.contentHash,
          sizeBytes: page.sizeBytes,
          storagePath,
          status: 'pending',
          error: null,
          updatedAt: new Date(),
        })
        .where(eq(documents.id, existing.id));
      if (existing.storagePath && existing.storagePath !== storagePath) {
        await unlink(existing.storagePath).catch(() => undefined);
      }
      return existing.id;
    }

    const [inserted] = await db
      .insert(documents)
      .values({
        knowledgeBaseId: source.knowledgeBaseId,
        dataSourceId: source.id,
        title: page.title,
        sourceUri: page.sourceUri,
        mimeType: page.mimeType,
        contentHash: page.contentHash,
        sizeBytes: page.sizeBytes,
        storagePath,
        status: 'pending',
      })
      .returning({ id: documents.id });
    return inserted.id;
  }
}
