import { Injectable, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import { CryptoService, EnvService } from '@app/common';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { LRUCache } from 'lru-cache';
import { Pool } from 'pg';
import { ControlDbService } from './control-db.service';
import { tenants } from './control/schema';
import * as tenantSchema from './tenant/schema';

export type TenantDb = NodePgDatabase<typeof tenantSchema>;

interface TenantEntry {
  pool: Pool;
  db: TenantDb;
}

const IDLE_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class TenantConnectionManager implements OnModuleDestroy {
  private readonly cache: LRUCache<string, TenantEntry>;
  private readonly pending = new Map<string, Promise<TenantEntry>>();

  constructor(
    private readonly controlDb: ControlDbService,
    private readonly crypto: CryptoService,
    env: EnvService,
  ) {
    this.cache = new LRUCache<string, TenantEntry>({
      max: env.env.TENANT_POOL_MAX,
      ttl: IDLE_TTL_MS,
      updateAgeOnGet: true,
      dispose: (entry) => {
        void entry.pool.end().catch(() => undefined);
      },
    });
  }

  /** Resolve (and cache) the Drizzle client for a tenant database. */
  async get(tenantId: string): Promise<TenantDb> {
    const cached = this.cache.get(tenantId);
    if (cached) return cached.db;

    const inFlight = this.pending.get(tenantId);
    if (inFlight) return (await inFlight).db;

    const create = this.connect(tenantId).finally(() => this.pending.delete(tenantId));
    this.pending.set(tenantId, create);
    const entry = await create;
    this.cache.set(tenantId, entry);
    return entry.db;
  }

  /** Evict and close a tenant's pool (after tenant deletion or credential rotation). */
  async evict(tenantId: string): Promise<void> {
    this.cache.delete(tenantId);
  }

  get activePoolCount(): number {
    return this.cache.size;
  }

  private async connect(tenantId: string): Promise<TenantEntry> {
    const [row] = await this.controlDb.db
      .select({ status: tenants.status, dbUrlEncrypted: tenants.dbUrlEncrypted })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    if (!row) {
      throw new NotFoundException({ code: 'TENANT_NOT_FOUND', message: 'Tenant does not exist' });
    }
    if (row.status !== 'active' || !row.dbUrlEncrypted) {
      throw new NotFoundException({
        code: 'TENANT_NOT_READY',
        message: `Tenant is not ready (status: ${row.status})`,
      });
    }

    const url = this.crypto.decrypt(row.dbUrlEncrypted);
    const pool = new Pool({ connectionString: url, max: 5 });
    const db = drizzle(pool, { schema: tenantSchema });
    return { pool, db };
  }

  async onModuleDestroy(): Promise<void> {
    const entries = [...this.cache.values()];
    this.cache.clear();
    await Promise.allSettled(entries.map((e) => e.pool.end()));
  }
}
