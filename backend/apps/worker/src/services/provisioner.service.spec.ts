import type { CryptoService, EnvService } from '@app/common';
import {
  provisioningJobs,
  tenants,
  type ControlDbService,
  type ProvisioningJobRow,
  type TenantRow,
} from '@app/db';
import { ProvisionerService, type SqlClient } from './provisioner.service';

const ADMIN_URL = 'postgres://admin:secret@db.internal:5432/postgres';
const TENANT_ID = '0b7f8c9a-1111-4222-8333-444455556666';
const TENANT_ID_HEX = TENANT_ID.replace(/-/g, '');
const EXPECTED_DB_NAME = `forge_t_${TENANT_ID_HEX}`;
const EXPECTED_TENANT_URL = `postgres://admin:secret@db.internal:5432/${EXPECTED_DB_NAME}`;

interface RecordedQuery {
  text: string;
  params?: unknown[];
}

interface PoolRow {
  dbName: string;
  dbUrlEncrypted: string;
  claimedByTenantId: string | null;
}

interface FakeState {
  tenant: TenantRow;
  job: ProvisioningJobRow | null;
  jobStatusHistory: string[];
  poolRows: PoolRow[];
}

function makeTenant(overrides: Partial<TenantRow> = {}): TenantRow {
  return {
    id: TENANT_ID,
    name: 'Acme',
    slug: 'acme',
    status: 'provisioning',
    dbName: null,
    dbUrlEncrypted: null,
    provisioningError: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeState(overrides: Partial<FakeState> = {}): FakeState {
  return {
    tenant: makeTenant(),
    job: null,
    jobStatusHistory: [],
    poolRows: [],
    ...overrides,
  };
}

/**
 * In-memory stand-in for ControlDbService covering exactly the drizzle chains
 * and raw pool queries the provisioner issues. Where-clauses are ignored: the
 * fixture holds a single tenant and a single job.
 */
function makeControlDb(state: FakeState): ControlDbService {
  const rowsFor = (table: unknown): unknown[] => {
    if (table === tenants) {
      return [state.tenant];
    }
    if (table === provisioningJobs) {
      return state.job ? [state.job] : [];
    }
    throw new Error('unexpected table in select');
  };

  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          const limit = (): Promise<unknown[]> =>
            Promise.resolve(rowsFor(table));
          return { limit, orderBy: () => ({ limit }) };
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (value: Record<string, unknown>) => ({
        returning: (): Promise<unknown[]> => {
          if (table !== provisioningJobs) {
            throw new Error('unexpected table in insert');
          }
          state.job = {
            id: 'job-1',
            tenantId: value.tenantId as string,
            queueJobId: null,
            status: (value.status as string) ?? 'queued',
            attempt: 0,
            error: null,
            startedAt: null,
            finishedAt: null,
            createdAt: new Date(),
          };
          return Promise.resolve([state.job]);
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, unknown>) => ({
        where: (): Promise<void> => {
          if (table === tenants) {
            Object.assign(state.tenant, patch);
          } else if (table === provisioningJobs) {
            if (!state.job) {
              throw new Error('no provisioning job to update');
            }
            if (typeof patch.status === 'string') {
              state.jobStatusHistory.push(patch.status);
            }
            Object.assign(state.job, patch);
          } else {
            throw new Error('unexpected table in update');
          }
          return Promise.resolve();
        },
      }),
    }),
  };

  const pool = {
    query: jest.fn((text: string, params?: unknown[]) => {
      if (text.startsWith('UPDATE tenant_db_pool')) {
        const candidate = state.poolRows.find(
          (row) => row.claimedByTenantId === null,
        );
        if (!candidate) {
          return Promise.resolve({ rows: [], rowCount: 0 });
        }
        candidate.claimedByTenantId = params?.[0] as string;
        return Promise.resolve({
          rows: [
            {
              db_name: candidate.dbName,
              db_url_encrypted: candidate.dbUrlEncrypted,
            },
          ],
          rowCount: 1,
        });
      }
      if (text.includes('WHERE claimed_by_tenant_id = $1')) {
        const row = state.poolRows.find(
          (candidate) => candidate.claimedByTenantId === params?.[0],
        );
        return Promise.resolve({
          rows: row
            ? [{ db_name: row.dbName, db_url_encrypted: row.dbUrlEncrypted }]
            : [],
          rowCount: row ? 1 : 0,
        });
      }
      throw new Error(`unexpected control pool query: ${text}`);
    }),
  };

  return { db, pool } as unknown as ControlDbService;
}

function makeEnv(overrides: Record<string, unknown> = {}): EnvService {
  return {
    env: {
      TENANT_DB_ADMIN_URL: ADMIN_URL,
      TENANT_DB_CREATE_MODE: 'create',
      TENANT_DB_PREFIX: 'forge_t_',
      EMBEDDING_DIM: 1536,
      ...overrides,
    },
  } as unknown as EnvService;
}

const fakeCrypto = {
  encrypt: (value: string) => `enc:${value}`,
  decrypt: (value: string) => value.replace(/^enc:/, ''),
} as unknown as CryptoService;

type FakeClient = SqlClient & { ended: boolean };

class TestProvisioner extends ProvisionerService {
  existingDatabases = new Set<string>();
  adminQueries: RecordedQuery[] = [];
  tenantQueries: RecordedQuery[] = [];
  migratedUrls: string[] = [];
  migrationFailures = 0;
  openClients: FakeClient[] = [];

  protected override createPool(connectionString: string): SqlClient {
    const isAdmin = connectionString === ADMIN_URL;
    const record = isAdmin ? this.adminQueries : this.tenantQueries;
    const client: FakeClient = {
      ended: false,
      query: (text: string, params?: unknown[]) => {
        record.push({ text, params });
        if (isAdmin && text.includes('pg_database')) {
          const name = params?.[0] as string;
          return Promise.resolve(
            this.existingDatabases.has(name)
              ? { rows: [{ exists: 1 }], rowCount: 1 }
              : { rows: [], rowCount: 0 },
          );
        }
        if (isAdmin && text.startsWith('CREATE DATABASE')) {
          const name = /"([^"]+)"/.exec(text)?.[1] ?? '';
          this.existingDatabases.add(name);
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      },
      end: () => {
        client.ended = true;
        return Promise.resolve();
      },
    };
    this.openClients.push(client);
    return client;
  }

  protected override runMigrations(tenantDbUrl: string): Promise<void> {
    if (this.migrationFailures > 0) {
      this.migrationFailures -= 1;
      return Promise.reject(new Error('migration blew up'));
    }
    this.migratedUrls.push(tenantDbUrl);
    return Promise.resolve();
  }
}

function makeProvisioner(
  state: FakeState,
  envOverrides: Record<string, unknown> = {},
): TestProvisioner {
  return new TestProvisioner(
    makeControlDb(state),
    fakeCrypto,
    makeEnv(envOverrides),
  );
}

describe('ProvisionerService', () => {
  it('runs every step in order, recording statuses, and activates the tenant', async () => {
    const state = makeState();
    const provisioner = makeProvisioner(state);

    await provisioner.provision(TENANT_ID);

    expect(state.jobStatusHistory).toEqual([
      'creating_database',
      'enabling_extension',
      'migrating',
      'finalizing',
      'completed',
    ]);
    expect(state.job?.status).toBe('completed');
    expect(state.job?.attempt).toBe(1);
    expect(state.job?.startedAt).toBeInstanceOf(Date);
    expect(state.job?.finishedAt).toBeInstanceOf(Date);
    expect(state.job?.error).toBeNull();

    expect(state.tenant.status).toBe('active');
    expect(state.tenant.dbName).toBe(EXPECTED_DB_NAME);
    expect(state.tenant.dbUrlEncrypted).toBe(`enc:${EXPECTED_TENANT_URL}`);
    expect(state.tenant.provisioningError).toBeNull();

    const createStatements = provisioner.adminQueries.filter((query) =>
      query.text.startsWith('CREATE DATABASE'),
    );
    expect(createStatements).toEqual([
      { text: `CREATE DATABASE "${EXPECTED_DB_NAME}"`, params: undefined },
    ]);

    expect(
      provisioner.tenantQueries.some(
        (query) => query.text === 'CREATE EXTENSION IF NOT EXISTS vector',
      ),
    ).toBe(true);
    expect(provisioner.migratedUrls).toEqual([EXPECTED_TENANT_URL]);
    expect(
      provisioner.tenantQueries.filter((query) =>
        query.text.startsWith('INSERT INTO tenant_meta'),
      ),
    ).toHaveLength(2);

    expect(provisioner.openClients.length).toBeGreaterThan(0);
    expect(provisioner.openClients.every((client) => client.ended)).toBe(true);
  });

  it('resumes after a failure at migrating without re-creating the database', async () => {
    const state = makeState();
    const provisioner = makeProvisioner(state);
    provisioner.migrationFailures = 1;

    await expect(provisioner.provision(TENANT_ID)).rejects.toThrow(
      'migration blew up',
    );

    expect(state.job?.status).toBe('failed');
    expect(state.job?.error).toBe('migration blew up');
    expect(state.tenant.status).toBe('failed');
    expect(state.tenant.provisioningError).toBe('migration blew up');
    expect(state.jobStatusHistory).toEqual([
      'creating_database',
      'enabling_extension',
      'migrating',
      'failed',
    ]);
    expect(provisioner.openClients.every((client) => client.ended)).toBe(true);

    await provisioner.provision(TENANT_ID);

    expect(state.job?.status).toBe('completed');
    expect(state.job?.attempt).toBe(2);
    expect(state.tenant.status).toBe('active');
    expect(state.tenant.provisioningError).toBeNull();

    // The database was created exactly once across both attempts: the retry
    // sees the persisted dbName and the existing pg_database row.
    const createStatements = provisioner.adminQueries.filter((query) =>
      query.text.startsWith('CREATE DATABASE'),
    );
    expect(createStatements).toHaveLength(1);
    expect(provisioner.migratedUrls).toEqual([EXPECTED_TENANT_URL]);
  });

  it('claims exactly one pool row in pre-created mode', async () => {
    const state = makeState({
      poolRows: [
        {
          dbName: 'pool_db_1',
          dbUrlEncrypted: 'enc:postgres://tenant:pw@db.internal:5432/pool_db_1',
          claimedByTenantId: null,
        },
        {
          dbName: 'pool_db_2',
          dbUrlEncrypted: 'enc:postgres://tenant:pw@db.internal:5432/pool_db_2',
          claimedByTenantId: null,
        },
      ],
    });
    const provisioner = makeProvisioner(state, {
      TENANT_DB_CREATE_MODE: 'pre-created',
    });

    await provisioner.provision(TENANT_ID);

    const claimedRows = state.poolRows.filter(
      (row) => row.claimedByTenantId !== null,
    );
    expect(claimedRows).toHaveLength(1);
    expect(claimedRows[0]).toMatchObject({
      dbName: 'pool_db_1',
      claimedByTenantId: TENANT_ID,
    });

    expect(state.tenant.status).toBe('active');
    expect(state.tenant.dbName).toBe('pool_db_1');
    expect(state.tenant.dbUrlEncrypted).toBe(
      'enc:postgres://tenant:pw@db.internal:5432/pool_db_1',
    );
    expect(provisioner.migratedUrls).toEqual([
      'postgres://tenant:pw@db.internal:5432/pool_db_1',
    ]);
    // No admin connection is opened in pre-created mode.
    expect(provisioner.adminQueries).toHaveLength(0);
  });

  it('fails with a clear error when the pool has no unclaimed databases', async () => {
    const state = makeState();
    const provisioner = makeProvisioner(state, {
      TENANT_DB_CREATE_MODE: 'pre-created',
    });

    await expect(provisioner.provision(TENANT_ID)).rejects.toThrow(
      /No unclaimed database available in tenant_db_pool/,
    );
    expect(state.job?.status).toBe('failed');
    expect(state.tenant.status).toBe('failed');
  });

  it('returns early without touching the job when the tenant is already active', async () => {
    const state = makeState({ tenant: makeTenant({ status: 'active' }) });
    const provisioner = makeProvisioner(state);

    await provisioner.provision(TENANT_ID);

    expect(state.job).toBeNull();
    expect(state.jobStatusHistory).toEqual([]);
    expect(provisioner.openClients).toHaveLength(0);
  });
});
