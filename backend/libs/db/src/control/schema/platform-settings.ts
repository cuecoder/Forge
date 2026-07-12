import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Free-form key/value platform settings stored as jsonb.
 */
export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
