import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle config for the per-tenant database schema.
 *
 * Used for `drizzle-kit generate` only. Tenant migrations are applied
 * programmatically against each tenant database, so the credentials below
 * are a placeholder and never used to connect.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './libs/db/src/tenant/schema/index.ts',
  out: './libs/db/src/tenant/migrations',
  dbCredentials: {
    url: 'postgresql://placeholder:placeholder@localhost:5432/tenant_placeholder',
  },
});
