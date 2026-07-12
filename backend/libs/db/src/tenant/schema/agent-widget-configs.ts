import { boolean, integer, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

import { agents } from './agents';

export const agentWidgetConfigs = pgTable('agent_widget_configs', {
  agentId: uuid('agent_id')
    .primaryKey()
    .references(() => agents.id, { onDelete: 'cascade' }),
  allowedOrigins: jsonb('allowed_origins').$type<string[]>().notNull().default([]),
  theme: jsonb('theme').$type<Record<string, unknown>>().notNull().default({}),
  rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(20),
  enabled: boolean('enabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
