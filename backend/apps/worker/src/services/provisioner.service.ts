import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { Pool } from 'pg';
import { CryptoService, EnvService } from '@app/common';
import {
  ControlDbService,
  provisioningJobs,
  runTenantMigrations,
  tenants,
  type ProvisioningJobRow,
  type TenantRow,
} from '@app/db';

/** Valid (unquoted) PostgreSQL identifier for a database name. */
const DB_NAME_PATTERN = /^[a-z_][a-z0-9_]{0,62}$/;

/** Dimension the tenant migrations declare for chunks.embedding. */
const DEFAULT_EMBEDDING_DIM = 1536;

/** Bumped when the tenant schema changes shape. */
const TENANT_SCHEMA_VERSION = 1;

const TENANT_META_UPSERT_SQL =
  'INSERT INTO tenant_meta (key, value) VALUES ($1, $2::jsonb) ' +
  'ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()';

const CLAIM_POOL_ROW_SQL =
  'UPDATE tenant_db_pool SET claimed_by_tenant_id = $1, claimed_at = now() ' +
  'WHERE id = (' +
  'SELECT id FROM tenant_db_pool WHERE claimed_by_tenant_id IS NULL ' +
  'ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED' +
  ') RETURNING db_name, db_url_encrypted';

const FIND_CLAIMED_POOL_ROW_SQL =
  'SELECT db_name, db_url_encrypted FROM tenant_db_pool ' +
  'WHERE claimed_by_tenant_id = $1 LIMIT 1';

/** Minimal query surface the provisioner needs from a pg pool. */
export interface SqlClient {
  query(
    queryText: string,
    values?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>;
  end(): Promise<void>;
}

type TenantDbPoolClaim = { db_name: string; db_url_encrypted: string };

type ProvisioningJobPatch = Partial<
  Pick<
    ProvisioningJobRow,
    'status' | 'attempt' | 'error' | 'startedAt' | 'finishedAt'
  >
>;

/**
 * Provisions a dedicated database for a tenant as a resumable step machine.
 * Each step records its status on the tenant's provisioning job before it
 * runs, and every step is idempotent, so a failed job can simply be retried
 * from the top: completed work is detected and skipped.
 */
@Injectable()
export class ProvisionerService {
  constructor(
    private readonly controlDb: ControlDbService,
    private readonly cryptoService: CryptoService,
    private readonly envService: EnvService,
  ) {}

  async provision(tenantId: string): Promise<void> {
    const tenant = await this.loadTenant(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} does not exist`);
    }
    if (tenant.status === 'active') {
      return;
    }

    const job = await this.ensureJob(tenantId);

    try {
      await this.updateJob(job.id, { status: 'creating_database' });
      const tenantDbUrl = await this.ensureTenantDatabase(tenant);

      await this.updateJob(job.id, { status: 'enabling_extension' });
      await this.enableVectorExtension(tenantDbUrl);

      await this.updateJob(job.id, { status: 'migrating' });
      await this.migrateTenantDatabase(tenantDbUrl);

      await this.updateJob(job.id, { status: 'finalizing' });
      await this.activateTenant(tenantId, tenantDbUrl);
      await this.updateJob(job.id, {
        status: 'completed',
        error: null,
        finishedAt: new Date(),
      });
    } catch (error) {
      await this.recordFailure(job.id, tenantId, error);
      throw error;
    }
  }

  /** Overridable seam so specs can substitute in-memory pools. */
  protected createPool(connectionString: string): SqlClient {
    return new Pool({ connectionString, max: 1 });
  }

  /** Overridable seam so specs can substitute a fake migration runner. */
  protected runMigrations(tenantDbUrl: string): Promise<void> {
    return runTenantMigrations(tenantDbUrl);
  }

  private async loadTenant(tenantId: string): Promise<TenantRow | undefined> {
    const [tenant] = await this.controlDb.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    return tenant;
  }

  /**
   * Finds the latest provisioning job for the tenant (creating one when the
   * queue payload arrived without a pre-created row), bumps the attempt
   * counter and stamps startedAt on the first attempt.
   */
  private async ensureJob(tenantId: string): Promise<ProvisioningJobRow> {
    const [existing] = await this.controlDb.db
      .select()
      .from(provisioningJobs)
      .where(eq(provisioningJobs.tenantId, tenantId))
      .orderBy(desc(provisioningJobs.createdAt))
      .limit(1);

    let job = existing;
    if (!job) {
      const inserted = await this.controlDb.db
        .insert(provisioningJobs)
        .values({ tenantId, status: 'queued' })
        .returning();
      job = inserted[0];
    }

    await this.updateJob(job.id, {
      attempt: job.attempt + 1,
      startedAt: job.startedAt ?? new Date(),
      error: null,
    });
    return job;
  }

  private async updateJob(
    jobId: string,
    patch: ProvisioningJobPatch,
  ): Promise<void> {
    await this.controlDb.db
      .update(provisioningJobs)
      .set(patch)
      .where(eq(provisioningJobs.id, jobId));
  }

  /** Step 'creating_database': returns the plain-text tenant database URL. */
  private async ensureTenantDatabase(tenant: TenantRow): Promise<string> {
    if (this.envService.env.TENANT_DB_CREATE_MODE === 'pre-created') {
      return this.claimPooledDatabase(tenant.id);
    }
    return this.createTenantDatabase(tenant);
  }

  /**
   * 'create' mode: creates the database via the admin connection when it does
   * not exist yet. Reuses the persisted dbName on retries so a re-run never
   * creates a second database.
   */
  private async createTenantDatabase(tenant: TenantRow): Promise<string> {
    const { env } = this.envService;
    const dbName =
      tenant.dbName ??
      `${env.TENANT_DB_PREFIX}${tenant.id.replace(/-/g, '').toLowerCase()}`;
    if (!DB_NAME_PATTERN.test(dbName)) {
      throw new Error(
        `Tenant database name "${dbName}" is not a valid PostgreSQL identifier`,
      );
    }

    const admin = this.createPool(env.TENANT_DB_ADMIN_URL);
    try {
      const existing = await admin.query(
        'SELECT 1 FROM pg_database WHERE datname = $1',
        [dbName],
      );
      if (existing.rows.length === 0) {
        // dbName is validated against DB_NAME_PATTERN above; identifiers
        // cannot be bound as parameters, so quote it explicitly.
        await admin.query(`CREATE DATABASE "${dbName}"`);
      }
    } finally {
      await admin.end();
    }

    if (tenant.dbName !== dbName) {
      await this.controlDb.db
        .update(tenants)
        .set({ dbName, updatedAt: new Date() })
        .where(eq(tenants.id, tenant.id));
    }

    // Same credentials/host as the admin URL, different database.
    const url = new URL(env.TENANT_DB_ADMIN_URL);
    url.pathname = `/${dbName}`;
    return url.toString();
  }

  /**
   * 'pre-created' mode: claims one unclaimed tenant_db_pool row (skipping rows
   * locked by concurrent workers). Retries reuse the row already claimed by
   * this tenant instead of claiming another.
   */
  private async claimPooledDatabase(tenantId: string): Promise<string> {
    const alreadyClaimed = await this.controlDb.pool.query<TenantDbPoolClaim>(
      FIND_CLAIMED_POOL_ROW_SQL,
      [tenantId],
    );

    let claim = alreadyClaimed.rows[0];
    if (!claim) {
      const claimed = await this.controlDb.pool.query<TenantDbPoolClaim>(
        CLAIM_POOL_ROW_SQL,
        [tenantId],
      );
      claim = claimed.rows[0];
    }
    if (!claim) {
      throw new Error(
        'No unclaimed database available in tenant_db_pool; seed more ' +
          'pre-created databases or set TENANT_DB_CREATE_MODE=create',
      );
    }

    await this.controlDb.db
      .update(tenants)
      .set({ dbName: claim.db_name, updatedAt: new Date() })
      .where(eq(tenants.id, tenantId));

    return this.cryptoService.decrypt(claim.db_url_encrypted);
  }

  /** Step 'enabling_extension'. */
  private async enableVectorExtension(tenantDbUrl: string): Promise<void> {
    const client = this.createPool(tenantDbUrl);
    try {
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
    } finally {
      await client.end();
    }
  }

  /**
   * Step 'migrating': applies tenant migrations, resizes the embedding column
   * when the configured dimension differs from the migration default, and
   * records embedding_dim/schema_version in tenant_meta.
   */
  private async migrateTenantDatabase(tenantDbUrl: string): Promise<void> {
    await this.runMigrations(tenantDbUrl);

    const dim = this.envService.env.EMBEDDING_DIM;
    if (!Number.isInteger(dim) || dim <= 0) {
      throw new Error(`Invalid EMBEDDING_DIM: ${dim}`);
    }

    const client = this.createPool(tenantDbUrl);
    try {
      if (dim !== DEFAULT_EMBEDDING_DIM) {
        await client.query('DROP INDEX IF EXISTS chunks_embedding_hnsw_idx');
        await client.query(
          `ALTER TABLE chunks ALTER COLUMN embedding TYPE vector(${dim})`,
        );
        await client.query(
          'CREATE INDEX chunks_embedding_hnsw_idx ON chunks ' +
            'USING hnsw (embedding vector_cosine_ops)',
        );
      }
      await client.query(TENANT_META_UPSERT_SQL, [
        'embedding_dim',
        JSON.stringify(dim),
      ]);
      await client.query(TENANT_META_UPSERT_SQL, [
        'schema_version',
        JSON.stringify(TENANT_SCHEMA_VERSION),
      ]);
    } finally {
      await client.end();
    }
  }

  /** Step 'finalizing': stores the encrypted URL and activates the tenant. */
  private async activateTenant(
    tenantId: string,
    tenantDbUrl: string,
  ): Promise<void> {
    await this.controlDb.db
      .update(tenants)
      .set({
        dbUrlEncrypted: this.cryptoService.encrypt(tenantDbUrl),
        status: 'active',
        provisioningError: null,
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, tenantId));
  }

  private async recordFailure(
    jobId: string,
    tenantId: string,
    error: unknown,
  ): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    try {
      await this.updateJob(jobId, {
        status: 'failed',
        error: message,
        finishedAt: new Date(),
      });
      await this.controlDb.db
        .update(tenants)
        .set({
          status: 'failed',
          provisioningError: message,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, tenantId));
    } catch {
      // Best effort: the original provisioning error is rethrown by the
      // caller so BullMQ still retries even if bookkeeping fails.
    }
  }
}
