import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * A tenant of the platform. Each tenant gets its own dedicated database;
 * `status` tracks the provisioning lifecycle
 * (provisioning | active | failed | suspended).
 */
export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  status: text('status').notNull().default('provisioning'),
  dbName: text('db_name'),
  dbUrlEncrypted: text('db_url_encrypted'),
  provisioningError: text('provisioning_error'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
