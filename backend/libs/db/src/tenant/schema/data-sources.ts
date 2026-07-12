import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { knowledgeBases } from './knowledge-bases';

/** type: 'upload' | 'url_crawl' | 's3' | 'sharepoint' */
export const dataSources = pgTable('data_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  knowledgeBaseId: uuid('knowledge_base_id')
    .notNull()
    .references(() => knowledgeBases.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  name: text('name').notNull(),
  config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  secretsEncrypted: text('secrets_encrypted'),
  status: text('status').notNull().default('idle'),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
  lastError: text('last_error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
