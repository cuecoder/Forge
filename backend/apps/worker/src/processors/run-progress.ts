import { and, eq, sql } from 'drizzle-orm';

import { tenantSchema, type TenantDb } from '@app/db';

const { dataSources, ingestionRuns } = tenantSchema;

type IngestionRunRow = typeof ingestionRuns.$inferSelect;

/** Counter snapshot of an ingestion run. */
export interface RunProgress {
  total: number;
  done: number;
  failed: number;
}

/**
 * Decides whether an ingestion run has finished based on its counters.
 * Returns 'completed' when every document succeeded, 'partial' when the run
 * finished with at least one failure, and null while documents are still
 * outstanding.
 */
export function computeRunCompletion(
  progress: RunProgress,
): 'completed' | 'partial' | null {
  const { total, done, failed } = progress;
  if (done + failed < total) {
    return null;
  }
  return failed > 0 ? 'partial' : 'completed';
}

/**
 * Atomically increments a run counter and, when the run is finished,
 * stamps the final status ('completed' or 'partial'), sets finishedAt, and
 * releases the data source if a sync had marked it 'syncing'.
 */
export async function bumpRunCounter(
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
    const finished = await db
      .update(ingestionRuns)
      .set({ status: completion, finishedAt: new Date() })
      .where(
        and(eq(ingestionRuns.id, runId), eq(ingestionRuns.status, 'running')),
      )
      .returning({ dataSourceId: ingestionRuns.dataSourceId });
    if (finished[0]) {
      await releaseSyncingDataSource(db, finished[0].dataSourceId);
    }
  }
}

/**
 * Flips a data source that a sync marked 'syncing' back to 'idle' once its
 * run reaches a terminal status. Sources in other states (e.g. 'error' set
 * by the crawl processor) are left untouched.
 */
export async function releaseSyncingDataSource(
  db: TenantDb,
  dataSourceId: string,
): Promise<void> {
  await db
    .update(dataSources)
    .set({ status: 'idle', lastSyncedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(dataSources.id, dataSourceId),
        eq(dataSources.status, 'syncing'),
      ),
    );
}
