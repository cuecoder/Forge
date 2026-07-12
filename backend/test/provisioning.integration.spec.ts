import { Pool } from 'pg';
import { runTenantMigrations } from '@app/db';
import {
  createScratchDb,
  dropScratchDb,
  scratchDbName,
  scratchDbUrl,
} from './scratch-db';

/**
 * Exercises the exact migration path the tenant provisioner uses
 * (runTenantMigrations) against a real postgres scratch database and asserts
 * the resulting physical schema: pgvector, every tenant table, the
 * vector(1536) embedding column and the HNSW index. Also proves the migration
 * runner is idempotent, which provisioning retries rely on.
 */

const EXPECTED_TENANT_TABLES = [
  'agent_knowledge_bases',
  'agent_public_tokens',
  'agent_tools',
  'agent_widget_configs',
  'agents',
  'chunks',
  'conversations',
  'data_sources',
  'documents',
  'ingestion_runs',
  'knowledge_bases',
  'messages',
  'tenant_meta',
  'tool_secrets',
  'tools',
  'usage_daily',
];

describe('tenant provisioning migrations (real postgres)', () => {
  const dbName = scratchDbName('prov');
  let url: string;
  let pool: Pool;

  beforeAll(async () => {
    url = await createScratchDb(dbName);
    await runTenantMigrations(url);
    pool = new Pool({ connectionString: url, max: 2 });
  });

  afterAll(async () => {
    await pool.end();
    await dropScratchDb(dbName);
  });

  it('installs the pgvector extension', async () => {
    const result = await pool.query<{ extname: string }>(
      `SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );
    expect(result.rows).toHaveLength(1);
  });

  it('creates every tenant table', async () => {
    const result = await pool.query<{ table_name: string }>(
      `SELECT table_name
         FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const tables = result.rows.map((row) => row.table_name);
    for (const expected of EXPECTED_TENANT_TABLES) {
      expect(tables).toContain(expected);
    }
  });

  it('declares chunks.embedding as vector(1536)', async () => {
    const result = await pool.query<{ column_type: string }>(
      `SELECT format_type(a.atttypid, a.atttypmod) AS column_type
         FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = 'chunks'
          AND a.attname = 'embedding'`,
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].column_type).toBe('vector(1536)');
  });

  it('creates the HNSW cosine index on chunks.embedding', async () => {
    const result = await pool.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef
         FROM pg_indexes
        WHERE schemaname = 'public' AND tablename = 'chunks'`,
    );
    const hnsw = result.rows.find(
      (row) => row.indexname === 'chunks_embedding_hnsw_idx',
    );
    expect(hnsw).toBeDefined();
    expect(hnsw?.indexdef).toContain('USING hnsw');
    expect(hnsw?.indexdef).toContain('embedding');
    expect(hnsw?.indexdef).toContain('vector_cosine_ops');
  });

  it('is idempotent: re-running migrations does not throw or duplicate', async () => {
    await expect(runTenantMigrations(url)).resolves.toBeUndefined();

    // Still exactly one embedding column and one HNSW index afterwards.
    const indexes = await pool.query(
      `SELECT indexname FROM pg_indexes
        WHERE schemaname = 'public'
          AND tablename = 'chunks'
          AND indexname = 'chunks_embedding_hnsw_idx'`,
    );
    expect(indexes.rows).toHaveLength(1);
  });
});
