import { boolean, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const tools = pgTable('tools', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  displayName: text('display_name').notNull(),
  description: text('description').notNull(),
  method: text('method').notNull(),
  urlTemplate: text('url_template').notNull(),
  headers: jsonb('headers').$type<unknown[]>().notNull().default([]),
  queryParams: jsonb('query_params').$type<unknown[]>().notNull().default([]),
  bodyTemplate: text('body_template'),
  authType: text('auth_type').notNull().default('none'),
  authConfig: jsonb('auth_config').$type<Record<string, unknown>>(),
  inputFields: jsonb('input_fields').$type<unknown[]>().notNull().default([]),
  responseMapping: text('response_mapping'),
  timeoutMs: integer('timeout_ms').notNull().default(10000),
  connectorSlug: text('connector_slug'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
