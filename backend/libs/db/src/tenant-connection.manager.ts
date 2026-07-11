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

/** How often a draining (evicted) pool is checked for in-flight work. */
const DRAIN_POLL_MS = 5_000;
/** Hard deadline after which a draining pool is closed regardless. */
const DRAIN_FORCE_END_MS = 10 * 60 * 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms).unref());
}

@Injectable()
export class TenantConnectionManager implements OnModuleDestroy {
  private readonly cache: LRUCache<string, TenantEntry>;
  private readonly pending = new Map<string, Promise<TenantEntry>>();
  /** Evicted pools still waiting for their in-flight queries to finish. */
  private readonly draining = new Set<Pool>();
  /** Memoized pool.end() promises so a pool is never ended twice. */
  private readonly endings = new WeakMap<Pool, Promise<void>>();
  private destroyed = false;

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
        void this.drainPool(entry.pool);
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

  /**
   * Closes an evicted pool without severing its in-flight queries: waits
   * until every client is idle and nothing is queued, then ends the pool.
   * A hard deadline bounds how long an evicted pool can linger.
   */
  private async drainPool(pool: Pool): Promise<void> {
    if (this.draining.has(pool) || this.endings.has(pool)) {
      return;
    }
    this.draining.add(pool);
    try {
      const deadline = Date.now() + DRAIN_FORCE_END_MS;
      while (!this.destroyed && Date.now() < deadline) {
        if (pool.totalCount === pool.idleCount && pool.waitingCount === 0) {
          break;
        }
        await sleep(DRAIN_POLL_MS);
      }
      await this.endPool(pool);
    } finally {
      this.draining.delete(pool);
    }
  }

  /** Idempotent pool.end(): concurrent callers share one termination. */
  private endPool(pool: Pool): Promise<void> {
    let ending = this.endings.get(pool);
    if (!ending) {
      ending = pool.end().catch(() => undefined);
      this.endings.set(pool, ending);
    }
    return ending;
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    const pools = new Set<Pool>(this.draining);
    for (const entry of this.cache.values()) {
      pools.add(entry.pool);
    }
    this.cache.clear();
    await Promise.allSettled([...pools].map((pool) => this.endPool(pool)));
  }
}
