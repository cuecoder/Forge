import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { agents } from './agents';

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    agentId: uuid('agent_id')
      .notNull()
      .references(() => agents.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    /** Control-plane user id; no FK because users live in the control database. */
    userId: uuid('user_id'),
    endUserId: text('end_user_id'),
    title: text('title'),
    messageCount: integer('message_count').notNull().default(0),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('conversations_agent_last_message_idx').on(t.agentId, t.lastMessageAt.desc())],
);
