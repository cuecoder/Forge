import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { dataSources } from './data-sources';
import { knowledgeBases } from './knowledge-bases';

/** status: 'pending' | 'extracting' | 'chunking' | 'embedding' | 'ready' | 'failed' */
export const documents = pgTable(
  'documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    knowledgeBaseId: uuid('knowledge_base_id')
      .notNull()
      .references(() => knowledgeBases.id, { onDelete: 'cascade' }),
    dataSourceId: uuid('data_source_id').references(() => dataSources.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    sourceUri: text('source_uri').notNull(),
    mimeType: text('mime_type').notNull(),
    contentHash: text('content_hash').notNull(),
    status: text('status').notNull().default('pending'),
    error: text('error'),
    chunkCount: integer('chunk_count').notNull().default(0),
    sizeBytes: bigint('size_bytes', { mode: 'number' }),
    storagePath: text('storage_path'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('documents_kb_status_idx').on(t.knowledgeBaseId, t.status),
    uniqueIndex('documents_data_source_content_hash_uq').on(t.dataSourceId, t.contentHash),
  ],
);
