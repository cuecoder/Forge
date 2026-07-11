import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tenants } from './tenants';

/**
 * Pool of pre-created tenant databases (used when TENANT_DB_CREATE_MODE is
 * 'pre-created'). Rows are claimed by tenants during provisioning.
 */
export const tenantDbPool = pgTable('tenant_db_pool', {
  id: uuid('id').primaryKey().defaultRandom(),
  dbName: text('db_name').notNull().unique(),
  dbUrlEncrypted: text('db_url_encrypted').notNull(),
  claimedByTenantId: uuid('claimed_by_tenant_id').references(() => tenants.id),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
