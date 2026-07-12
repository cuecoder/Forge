import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { dataSources } from './data-sources';

export const ingestionRuns = pgTable('ingestion_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  dataSourceId: uuid('data_source_id')
    .notNull()
    .references(() => dataSources.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  queueJobId: text('queue_job_id'),
  status: text('status').notNull().default('queued'),
  documentsTotal: integer('documents_total').notNull().default(0),
  documentsDone: integer('documents_done').notNull().default(0),
  documentsFailed: integer('documents_failed').notNull().default(0),
  error: text('error'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
