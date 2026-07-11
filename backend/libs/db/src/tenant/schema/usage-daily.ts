import { bigint, date, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const usageDaily = pgTable(
  'usage_daily',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    day: date('day').notNull(),
    /** No FK so aggregates survive agent deletion. */
    agentId: uuid('agent_id'),
    source: text('source').notNull(),
    conversationsCount: integer('conversations_count').notNull().default(0),
    messagesCount: integer('messages_count').notNull().default(0),
    inputTokens: bigint('input_tokens', { mode: 'number' }).notNull().default(0),
    outputTokens: bigint('output_tokens', { mode: 'number' }).notNull().default(0),
    toolCallsCount: integer('tool_calls_count').notNull().default(0),
    retrievalCount: integer('retrieval_count').notNull().default(0),
  },
  (t) => [uniqueIndex('usage_daily_day_agent_source_uq').on(t.day, t.agentId, t.source)],
);
