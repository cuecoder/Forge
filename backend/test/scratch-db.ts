import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';

/**
 * Helpers for integration tests that need a throwaway postgres database on
 * the already-running dev cluster. Every scratch database is prefixed
 * `forge_itest_` so leftovers from crashed runs are easy to spot and sweep.
 */

const SCRATCH_PREFIX = 'forge_itest_';

/** Admin connection used to CREATE/DROP scratch databases. */
export function adminUrl(): string {
  return (
    process.env.TENANT_DB_ADMIN_URL ??
    'postgres://forge:forge@127.0.0.1:5432/postgres'
  );
}

/** Unique, prefixed database name safe to interpolate as an identifier. */
export function scratchDbName(label: string): string {
  if (!/^[a-z0-9_]+$/.test(label)) {
    throw new Error(`Scratch label must be [a-z0-9_]+, got: ${label}`);
  }
  return `${SCRATCH_PREFIX}${label}_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`;
}

/** Connection URL pointing at the scratch database on the same cluster. */
export function scratchDbUrl(name: string): string {
  const url = new URL(adminUrl());
  url.pathname = `/${name}`;
  return url.toString();
}

function assertScratchName(name: string): void {
  if (!name.startsWith(SCRATCH_PREFIX) || !/^[a-z0-9_]+$/.test(name)) {
    throw new Error(`Refusing to manage non-scratch database: ${name}`);
  }
}

export async function createScratchDb(name: string): Promise<string> {
  assertScratchName(name);
  const pool = new Pool({ connectionString: adminUrl(), max: 1 });
  try {
    // Identifiers cannot be parameterised; the name is validated above.
    await pool.query(`CREATE DATABASE "${name}"`);
  } finally {
    await pool.end();
  }
  return scratchDbUrl(name);
}

export async function dropScratchDb(name: string): Promise<void> {
  assertScratchName(name);
  const pool = new Pool({ connectionString: adminUrl(), max: 1 });
  try {
    await pool.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } finally {
    await pool.end();
  }
}
