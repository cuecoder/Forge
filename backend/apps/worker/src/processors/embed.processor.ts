import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { and, eq, sql } from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';

import { CryptoService, EmbedPayloadSchema, QUEUE_EMBED } from '@app/common';
import {
  ControlDbService,
  llmProviderConfigs,
  TenantConnectionManager,
  tenantSchema,
  type TenantDb,
} from '@app/db';
import {
  LlmProviderNotConfiguredError,
  ProviderRegistryService,
  type ProviderCredentials,
} from '@app/llm';
import { EmbeddingService } from '@app/rag';

import { computeRunCompletion } from './run-progress';

const { chunks, documents, ingestionRuns, knowledgeBases } = tenantSchema;

type IngestionRunRow = typeof ingestionRuns.$inferSelect;

/**
 * Consumes the embed queue: embeds a document's pending chunks with the
 * knowledge base's configured embedding model (using platform credentials
 * from the control database) and closes out the ingestion run once every
 * document has been embedded or has failed.
 */
@Processor(QUEUE_EMBED, { concurrency: 4 })
export class EmbedProcessor extends WorkerHost {
  constructor(
    private readonly tenants: TenantConnectionManager,
    private readonly controlDb: ControlDbService,
    private readonly crypto: CryptoService,
    private readonly providerRegistry: ProviderRegistryService,
    private readonly embeddingService: EmbeddingService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(EmbedProcessor.name);
  }

  async process(job: Job): Promise<void> {
    const { tenantId, documentId, runId } = EmbedPayloadSchema.parse(job.data);
    const db = await this.tenants.get(tenantId);

    const [doc] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, documentId))
      .limit(1);
    if (!doc) {
      // The document was deleted while queued; count it against the run so
      // the run can still finish instead of hanging in 'running' forever.
      this.logger.warn(
        { queueJobId: job.id, tenantId, documentId, runId },
        'document disappeared before embedding',
      );
      if (runId) {
        await this.bumpRun(db, runId, 'failed');
      }
      return;
    }

    try {
      const [kb] = await db
        .select()
        .from(knowledgeBases)
        .where(eq(knowledgeBases.id, doc.knowledgeBaseId))
        .limit(1);
      if (!kb) {
        throw new Error(`Knowledge base ${doc.knowledgeBaseId} does not exist`);
      }

      const credentials = await this.loadCredentials();
      const embedder = this.providerRegistry.resolveEmbedding({
        provider: kb.embeddingProvider,
        model: kb.embeddingModel,
        dim: kb.embeddingDim,
        credentials,
      });

      await this.embeddingService.embedPendingChunks({
        db,
        documentId,
        embedder,
      });

      const chunkCount = await this.countChunks(db, documentId);
      await db
        .update(documents)
        .set({
          status: 'ready',
          error: null,
          chunkCount,
          updatedAt: new Date(),
        })
        .where(eq(documents.id, documentId));

      if (runId) {
        await this.bumpRun(db, runId, 'done');
      }

      this.logger.info(
        { queueJobId: job.id, tenantId, documentId, runId, chunkCount },
        'document embedded',
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const nonRetryable =
        error instanceof LlmProviderNotConfiguredError ||
        (error as { code?: unknown }).code === 'LLM_PROVIDER_NOT_CONFIGURED';
      const finalAttempt =
        nonRetryable || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

      this.logger.error(
        { queueJobId: job.id, tenantId, documentId, runId, err: error },
        'document embedding failed',
      );
      await db
        .update(documents)
        .set({ status: 'failed', error: message, updatedAt: new Date() })
        .where(eq(documents.id, documentId));

      // Count the failure against the run only when no retry will follow,
      // so BullMQ retries cannot inflate the counters.
      if (finalAttempt && runId) {
        await this.bumpRun(db, runId, 'failed');
      }

      if (nonRetryable) {
        // Retrying cannot help until an operator configures the provider;
        // the document stays failed and can be re-ingested afterwards.
        return;
      }
      throw error;
    }
  }

  /**
   * Atomically increments a run counter and, when the run is finished,
   * stamps the final status ('completed' or 'partial') and finishedAt.
   */
  private async bumpRun(
    db: TenantDb,
    runId: string,
    counter: 'done' | 'failed',
  ): Promise<void> {
    const patch =
      counter === 'done'
        ? { documentsDone: sql`${ingestionRuns.documentsDone} + 1` }
        : { documentsFailed: sql`${ingestionRuns.documentsFailed} + 1` };
    const updated = await db
      .update(ingestionRuns)
      .set(patch)
      .where(eq(ingestionRuns.id, runId))
      .returning();
    const run: IngestionRunRow | undefined = updated[0];
    if (!run) {
      return;
    }

    const completion = computeRunCompletion({
      total: run.documentsTotal,
      done: run.documentsDone,
      failed: run.documentsFailed,
    });
    if (completion) {
      await db
        .update(ingestionRuns)
        .set({ status: completion, finishedAt: new Date() })
        .where(
          and(eq(ingestionRuns.id, runId), eq(ingestionRuns.status, 'running')),
        );
    }
  }

  private async countChunks(db: TenantDb, documentId: string): Promise<number> {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(chunks)
      .where(eq(chunks.documentId, documentId));
    return row?.count ?? 0;
  }

  /**
   * Decrypted platform LLM credentials straight from the control database.
   * The worker has no settings module; this mirrors the API's
   * LlmSettingsService.getCredentials(): rows whose key cannot be decrypted
   * are skipped so the registry falls back to environment configuration.
   */
  private async loadCredentials(): Promise<
    Partial<Record<string, ProviderCredentials>>
  > {
    const rows = await this.controlDb.db.select().from(llmProviderConfigs);
    const credentials: Partial<Record<string, ProviderCredentials>> = {};
    for (const row of rows) {
      const entry: ProviderCredentials = {};
      if (row.apiKeyEncrypted) {
        try {
          entry.apiKey = this.crypto.decrypt(row.apiKeyEncrypted);
        } catch {
          continue;
        }
      }
      if (row.baseUrl) {
        entry.baseUrl = row.baseUrl;
      }
      if (entry.apiKey !== undefined || entry.baseUrl !== undefined) {
        credentials[row.provider] = entry;
      }
    }
    return credentials;
  }
}
