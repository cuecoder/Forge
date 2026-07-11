import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { desc, eq } from 'drizzle-orm';
import {
  QUEUE_PROVISION_TENANT,
  type ProvisionTenantPayload,
} from '@app/common';
import {
  ControlDbService,
  provisioningJobs,
  tenantContext,
  TenantConnectionManager,
  tenants,
  type ProvisioningJobRow,
  type TenantRow,
} from '@app/db';
import type {
  CreateTenantRequest,
  OkResponse,
  ProvisioningStep,
  Tenant,
  TenantStatus,
  UpdateTenantRequest,
} from '@forge/contracts';

@Injectable()
export class TenantsService {
  constructor(
    private readonly controlDb: ControlDbService,
    private readonly tenantManager: TenantConnectionManager,
    @InjectQueue(QUEUE_PROVISION_TENANT)
    private readonly provisionQueue: Queue<ProvisionTenantPayload>,
  ) {}

  async getTenant(id: string): Promise<Tenant> {
    const ctx = tenantContext.require();
    if (id !== ctx.tenantId && ctx.role !== 'owner') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Insufficient permissions',
      });
    }
    const tenant = await this.findTenant(id);
    return this.toTenant(tenant, await this.latestJob(id));
  }

  async updateTenant(id: string, dto: UpdateTenantRequest): Promise<Tenant> {
    const tenant = await this.findTenant(id);

    if (dto.name === undefined) {
      return this.toTenant(tenant, await this.latestJob(id));
    }

    const [updated] = await this.controlDb.db
      .update(tenants)
      .set({ name: dto.name, updatedAt: new Date() })
      .where(eq(tenants.id, tenant.id))
      .returning();
    return this.toTenant(updated, await this.latestJob(id));
  }

  async createTenant(dto: CreateTenantRequest): Promise<Tenant> {
    const db = this.controlDb.db;

    const [slugTaken] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, dto.slug))
      .limit(1);
    if (slugTaken) {
      throw new ConflictException({
        code: 'SLUG_TAKEN',
        message: 'A tenant with this slug already exists',
      });
    }

    const { tenant, job } = await db.transaction(async (tx) => {
      const [createdTenant] = await tx
        .insert(tenants)
        .values({
          name: dto.name,
          slug: dto.slug,
          status: 'provisioning',
          dbName: null,
        })
        .returning();
      const [createdJob] = await tx
        .insert(provisioningJobs)
        .values({
          tenantId: createdTenant.id,
          status: 'queued',
          queueJobId: `provision-${createdTenant.id}`,
        })
        .returning();
      return { tenant: createdTenant, job: createdJob };
    });

    await this.provisionQueue.add(
      QUEUE_PROVISION_TENANT,
      { tenantId: tenant.id },
      { jobId: `provision-${tenant.id}` },
    );

    return this.toTenant(tenant, job);
  }

  async deleteTenant(id: string): Promise<OkResponse> {
    const ctx = tenantContext.require();
    if (id === ctx.tenantId) {
      throw new BadRequestException({
        code: 'CANNOT_DELETE_CURRENT_TENANT',
        message: 'You cannot delete the tenant you are signed in to',
      });
    }
    const tenant = await this.findTenant(id);

    // Suspend only: the tenant database itself is deliberately left in place
    // (no automated DROP DATABASE) so an operator can archive or restore it.
    await this.controlDb.db
      .update(tenants)
      .set({ status: 'suspended', updatedAt: new Date() })
      .where(eq(tenants.id, tenant.id));
    await this.tenantManager.evict(tenant.id);

    return { ok: true };
  }

  private async findTenant(id: string): Promise<TenantRow> {
    const [row] = await this.controlDb.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, id))
      .limit(1);
    if (!row) {
      throw new NotFoundException({
        code: 'TENANT_NOT_FOUND',
        message: 'Tenant does not exist',
      });
    }
    return row;
  }

  private async latestJob(
    tenantId: string,
  ): Promise<ProvisioningJobRow | undefined> {
    const [row] = await this.controlDb.db
      .select()
      .from(provisioningJobs)
      .where(eq(provisioningJobs.tenantId, tenantId))
      .orderBy(desc(provisioningJobs.createdAt))
      .limit(1);
    return row;
  }

  private toTenant(row: TenantRow, job: ProvisioningJobRow | undefined): Tenant {
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.status as TenantStatus,
      provisioningStep: job ? (job.status as ProvisioningStep) : undefined,
      provisioningError: row.provisioningError ?? job?.error ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
