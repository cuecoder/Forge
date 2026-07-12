import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { sha256Hex } from '@app/common';
import {
  ControlDbService,
  invites,
  sessions,
  tenantContext,
  users,
  type InviteRow,
  type UserRow,
} from '@app/db';
import type {
  CreateInviteRequest,
  Invite,
  InviteResponse,
  InviteRole,
  OkResponse,
  TeamMember,
  UpdateUserRequest,
  UserRole,
} from '@forge/contracts';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class UsersService {
  constructor(private readonly controlDb: ControlDbService) {}

  async listMembers(): Promise<TeamMember[]> {
    const { tenantId } = tenantContext.require();
    const rows = await this.controlDb.db
      .select()
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .orderBy(asc(users.createdAt));
    return rows.map((row) => this.toTeamMember(row));
  }

  async updateUser(id: string, dto: UpdateUserRequest): Promise<TeamMember> {
    const ctx = tenantContext.require();
    const db = this.controlDb.db;
    const target = await this.findMember(id, ctx.tenantId);

    if (target.role === 'owner' && ctx.role !== 'owner') {
      throw new ForbiddenException({
        code: 'CANNOT_MODIFY_OWNER',
        message: 'Only an owner can modify an owner',
      });
    }

    if (dto.role !== undefined && target.role === 'owner') {
      // dto.role can only be admin|member, so this is always a demotion.
      const [owners] = await db
        .select({ value: count() })
        .from(users)
        .where(and(eq(users.tenantId, ctx.tenantId), eq(users.role, 'owner')));
      if ((owners?.value ?? 0) <= 1) {
        throw new BadRequestException({
          code: 'LAST_OWNER',
          message: 'Cannot demote the last owner of the tenant',
        });
      }
    }

    const changes: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (dto.role !== undefined) {
      changes.role = dto.role;
    }
    if (dto.name !== undefined) {
      changes.name = dto.name;
    }

    const [updated] = await db
      .update(users)
      .set(changes)
      .where(eq(users.id, target.id))
      .returning();
    return this.toTeamMember(updated);
  }

  async deleteUser(id: string): Promise<OkResponse> {
    const ctx = tenantContext.require();
    const db = this.controlDb.db;
    const target = await this.findMember(id, ctx.tenantId);

    if (target.id === ctx.userId) {
      throw new BadRequestException({
        code: 'CANNOT_DELETE_SELF',
        message: 'You cannot remove your own account',
      });
    }
    if (target.role === 'owner' && ctx.role !== 'owner') {
      throw new ForbiddenException({
        code: 'CANNOT_DELETE_OWNER',
        message: 'Only an owner can remove an owner',
      });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, target.id), isNull(sessions.revokedAt)));
      // Detach invites they created so the FK does not block deletion.
      await tx
        .update(invites)
        .set({ invitedBy: null })
        .where(eq(invites.invitedBy, target.id));
      await tx.delete(users).where(eq(users.id, target.id));
    });

    return { ok: true };
  }

  async listInvites(): Promise<Invite[]> {
    const { tenantId } = tenantContext.require();
    const rows = await this.controlDb.db
      .select()
      .from(invites)
      .where(
        and(
          eq(invites.tenantId, tenantId),
          isNull(invites.acceptedAt),
          gt(invites.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(invites.createdAt));
    return rows.map((row) => this.toInvite(row));
  }

  async createInvite(dto: CreateInviteRequest): Promise<InviteResponse> {
    const ctx = tenantContext.require();
    const db = this.controlDb.db;

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${dto.email.toLowerCase()}`)
      .limit(1);
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_IN_USE',
        message: 'A user with this email already exists',
      });
    }

    const token = randomBytes(32).toString('base64url');
    const [created] = await db
      .insert(invites)
      .values({
        tenantId: ctx.tenantId,
        email: dto.email,
        role: dto.role,
        tokenHash: sha256Hex(token),
        invitedBy: ctx.userId ?? null,
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      })
      .returning();

    // The raw token is returned exactly once; only its hash is stored.
    return { ...this.toInvite(created), inviteToken: token };
  }

  async deleteInvite(id: string): Promise<OkResponse> {
    const { tenantId } = tenantContext.require();
    const deleted = await this.controlDb.db
      .delete(invites)
      .where(and(eq(invites.id, id), eq(invites.tenantId, tenantId)))
      .returning({ id: invites.id });
    if (deleted.length === 0) {
      throw new NotFoundException({
        code: 'INVITE_NOT_FOUND',
        message: 'Invite does not exist',
      });
    }
    return { ok: true };
  }

  private async findMember(id: string, tenantId: string): Promise<UserRow> {
    const [row] = await this.controlDb.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), eq(users.tenantId, tenantId)))
      .limit(1);
    if (!row) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User does not exist',
      });
    }
    return row;
  }

  private toTeamMember(row: UserRow): TeamMember {
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role as UserRole,
      status: 'active',
      lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toInvite(row: InviteRow): Invite {
    return {
      id: row.id,
      email: row.email,
      role: row.role as InviteRole,
      invitedBy: row.invitedBy,
      expiresAt: row.expiresAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    };
  }
}
