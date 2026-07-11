import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import * as argon2 from 'argon2';
import { Queue } from 'bullmq';
import { count, eq } from 'drizzle-orm';
import {
  QUEUE_PROVISION_TENANT,
  type ProvisionTenantPayload,
} from '@app/common';
import { ControlDbService, provisioningJobs, tenants, users } from '@app/db';
import type {
  SetupRequest,
  SetupResponse,
  SetupStatusResponse,
  TenantStatus,
  UserRole,
} from '@forge/contracts';
import { AuthService, type SessionMeta } from '../auth/auth.service';

@Injectable()
export class SetupService {
  constructor(
    private readonly controlDb: ControlDbService,
    private readonly authService: AuthService,
    @InjectQueue(QUEUE_PROVISION_TENANT)
    private readonly provisionQueue: Queue<ProvisionTenantPayload>,
  ) {}

  async status(): Promise<SetupStatusResponse> {
    const [row] = await this.controlDb.db
      .select({ value: count() })
      .from(users);
    return { needsSetup: (row?.value ?? 0) === 0 };
  }

  async runSetup(
    dto: SetupRequest,
    meta: SessionMeta,
  ): Promise<{ body: SetupResponse; refreshToken: string }> {
    const db = this.controlDb.db;

    const [slugTaken] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, dto.tenantSlug))
      .limit(1);
    if (slugTaken) {
      throw new ConflictException({
        code: 'SLUG_TAKEN',
        message: 'A tenant with this slug already exists',
      });
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const { tenant, owner } = await db.transaction(async (tx) => {
      // Re-check inside the transaction to close the race with a concurrent
      // setup request that slipped past SetupGuard.
      const [existing] = await tx.select({ value: count() }).from(users);
      if ((existing?.value ?? 0) > 0) {
        throw new ForbiddenException({
          code: 'SETUP_ALREADY_COMPLETE',
          message: 'Setup has already been completed',
        });
      }

      const [createdTenant] = await tx
        .insert(tenants)
        .values({
          name: dto.tenantName,
          slug: dto.tenantSlug,
          status: 'provisioning',
          dbName: null,
        })
        .returning();

      const [createdOwner] = await tx
        .insert(users)
        .values({
          tenantId: createdTenant.id,
          email: dto.email,
          name: dto.adminName,
          passwordHash,
          role: 'owner',
        })
        .returning();

      await tx.insert(provisioningJobs).values({
        tenantId: createdTenant.id,
        status: 'queued',
        queueJobId: `provision-${createdTenant.id}`,
      });

      return { tenant: createdTenant, owner: createdOwner };
    });

    await this.provisionQueue.add(
      QUEUE_PROVISION_TENANT,
      { tenantId: tenant.id },
      { jobId: `provision-${tenant.id}` },
    );

    const issued = await this.authService.issueSession(owner, meta);
    return {
      body: {
        accessToken: issued.accessToken,
        user: {
          id: owner.id,
          email: owner.email,
          name: owner.name,
          role: owner.role as UserRole,
          tenantId: owner.tenantId,
        },
        tenant: {
          id: tenant.id,
          slug: tenant.slug,
          status: tenant.status as TenantStatus,
        },
      },
      refreshToken: issued.refreshToken,
    };
  }
}
