import { boolean, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const agents = pgTable('agents', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  systemPrompt: text('system_prompt').notNull().default(''),
  provider: text('provider'),
  model: text('model'),
  maxOutputTokens: integer('max_output_tokens'),
  retrievalEnabled: boolean('retrieval_enabled').notNull().default(true),
  retrievalTopK: integer('retrieval_top_k').notNull().default(6),
  maxToolSteps: integer('max_tool_steps').notNull().default(6),
  status: text('status').notNull().default('draft'),
  runsCount: integer('runs_count').notNull().default(0),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
