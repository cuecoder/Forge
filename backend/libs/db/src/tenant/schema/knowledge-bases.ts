import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const knowledgeBases = pgTable('knowledge_bases', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  chunkSize: integer('chunk_size').notNull().default(1000),
  chunkOverlap: integer('chunk_overlap').notNull().default(150),
  embeddingProvider: text('embedding_provider').notNull(),
  embeddingModel: text('embedding_model').notNull(),
  embeddingDim: integer('embedding_dim').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
