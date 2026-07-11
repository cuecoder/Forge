import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const tenantMeta = pgTable('tenant_meta', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<unknown>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
