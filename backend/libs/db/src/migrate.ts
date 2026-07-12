import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

export type MigrationKind = 'control' | 'tenant';

const MAX_WALK_UP_LEVELS = 8;

/**
 * Resolves the on-disk folder containing the SQL migrations for the given
 * database kind.
 *
 * Resolution order:
 * 1. `FORGE_MIGRATIONS_DIR` env override — expected to contain `control/`
 *    and `tenant/` subfolders.
 * 2. Walk up from `__dirname` (max 8 levels) looking for
 *    `<ancestor>/libs/db/src/<kind>/migrations`. This covers both the
 *    source layout (`backend/libs/db/src`) and nested dist layouts
 *    (`backend/dist/apps/<app>/libs/db/src`).
 */
export function resolveMigrationsDir(kind: MigrationKind): string {
  const override = process.env.FORGE_MIGRATIONS_DIR;
  if (override) {
    return join(override, kind);
  }

  const checked: string[] = [];
  let current = __dirname;
  for (let level = 0; level <= MAX_WALK_UP_LEVELS; level++) {
    const candidate = join(current, 'libs', 'db', 'src', kind, 'migrations');
    if (existsSync(candidate)) {
      return candidate;
    }
    checked.push(candidate);
    const parent = dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  throw new Error(
    `Could not locate ${kind} migrations folder. ` +
      `Set FORGE_MIGRATIONS_DIR to a directory containing '${kind}/' migrations. ` +
      `Checked:\n${checked.join('\n')}`,
  );
}

/**
 * Applies control-database migrations using an existing pool. Idempotent —
 * drizzle tracks applied migrations in the __drizzle_migrations table.
 */
export async function runControlMigrations(pool: Pool): Promise<void> {
  const db = drizzle(pool);
  await migrate(db, { migrationsFolder: resolveMigrationsDir('control') });
}

/**
 * Applies tenant-database migrations against the given connection URL.
 * Opens a short-lived pool and always closes it, even on failure.
 */
export async function runTenantMigrations(url: string): Promise<void> {
  const pool = new Pool({ connectionString: url });
  try {
    const db = drizzle(pool);
    await migrate(db, { migrationsFolder: resolveMigrationsDir('tenant') });
  } finally {
    await pool.end();
  }
}
