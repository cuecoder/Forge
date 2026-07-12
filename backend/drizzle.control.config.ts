import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './libs/db/src/control/schema/index.ts',
  out: './libs/db/src/control/migrations',
  dbCredentials: {
    // A real URL is only needed for push/introspect; generate works offline.
    url:
      process.env.CONTROL_DATABASE_URL ??
      'postgres://localhost:5432/forge_control',
  },
});
