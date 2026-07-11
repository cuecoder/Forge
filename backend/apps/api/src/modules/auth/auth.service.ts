import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { newId, sha256Hex } from '@app/common';
import {
  ControlDbService,
  invites,
  sessions,
  tenants,
  users,
  type UserRow,
} from '@app/db';
import type {
  AcceptInviteRequest,
  AuthUser,
  LoginRequest,
  LoginResponse,
  LogoutResponse,
  MeResponse,
  RefreshResponse,
  TenantStatus,
  UserRole,
} from '@forge/contracts';
import { TokenService } from './token.service';

/** Request metadata persisted with each refresh session. */
export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

export interface IssuedTokens {
  accessToken: string;
  /** Raw refresh token — the controller sets it as an httpOnly cookie. */
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly controlDb: ControlDbService,
    private readonly tokens: TokenService,
  ) {}

  async login(
    dto: LoginRequest,
    meta: SessionMeta,
  ): Promise<{ body: LoginResponse; refreshToken: string }> {
    const db = this.controlDb.db;
    const [user] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${dto.email.toLowerCase()}`)
      .limit(1);
    if (!user) {
      throw this.invalidCredentials();
    }

    let valid = false;
    try {
      valid = await argon2.verify(user.passwordHash, dto.password);
    } catch {
      valid = false;
    }
    if (!valid) {
      throw this.invalidCredentials();
    }

    await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    const issued = await this.issueSession(user, meta);
    return {
      body: { accessToken: issued.accessToken, user: this.toAuthUser(user) },
      refreshToken: issued.refreshToken,
    };
  }

  async refresh(
    refreshToken: string | undefined,
    meta: SessionMeta,
  ): Promise<{ body: RefreshResponse; refreshToken: string }> {
    if (!refreshToken) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Missing refresh token',
      });
    }
    const db = this.controlDb.db;
    const hash = sha256Hex(refreshToken);
    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.refreshTokenHash, hash))
      .limit(1);
    if (!session) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Invalid refresh token',
      });
    }

    if (session.revokedAt) {
      // A rotated (already-revoked) token was presented again: assume theft
      // and revoke the entire rotation family.
      await db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(sessions.familyId, session.familyId),
            isNull(sessions.revokedAt),
          ),
        );
      throw new UnauthorizedException({
        code: 'SESSION_REVOKED',
        message: 'Session has been revoked',
      });
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Session has expired',
      });
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);
    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Invalid refresh token',
      });
    }

    // Rotate: retire the presented token and mint a new one in the same family.
    await db
      .update(sessions)
      .set({ revokedAt: new Date(), lastUsedAt: new Date() })
      .where(eq(sessions.id, session.id));

    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      tid: user.tenantId,
      role: user.role as UserRole,
    });
    const pair = this.tokens.newRefreshToken();
    await this.createSession(user.id, session.familyId, pair.hash, meta);

    return { body: { accessToken }, refreshToken: pair.token };
  }

  async logout(refreshToken: string | undefined): Promise<LogoutResponse> {
    if (refreshToken) {
      await this.controlDb.db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(sessions.refreshTokenHash, sha256Hex(refreshToken)),
            isNull(sessions.revokedAt),
          ),
        );
    }
    return { ok: true };
  }

  async me(userId: string): Promise<MeResponse> {
    const db = this.controlDb.db;
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Invalid or missing token',
      });
    }
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, user.tenantId))
      .limit(1);
    if (!tenant) {
      throw new NotFoundException({
        code: 'TENANT_NOT_FOUND',
        message: 'Tenant does not exist',
      });
    }
    return {
      user: this.toAuthUser(user),
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status as TenantStatus,
      },
    };
  }

  async acceptInvite(
    dto: AcceptInviteRequest,
    meta: SessionMeta,
  ): Promise<{ body: LoginResponse; refreshToken: string }> {
    const db = this.controlDb.db;
    const tokenHash = sha256Hex(dto.token);
    const [invite] = await db
      .select()
      .from(invites)
      .where(eq(invites.tokenHash, tokenHash))
      .limit(1);
    if (
      !invite ||
      invite.acceptedAt !== null ||
      invite.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException({
        code: 'INVALID_INVITE',
        message: 'Invite is invalid or has expired',
      });
    }

    const [existing] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${invite.email.toLowerCase()}`)
      .limit(1);
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_IN_USE',
        message: 'A user with this email already exists',
      });
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    const user = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          tenantId: invite.tenantId,
          email: invite.email,
          name: dto.name,
          passwordHash,
          role: invite.role,
        })
        .returning();
      await tx
        .update(invites)
        .set({ acceptedAt: new Date() })
        .where(eq(invites.id, invite.id));
      return created;
    });

    const issued = await this.issueSession(user, meta);
    return {
      body: { accessToken: issued.accessToken, user: this.toAuthUser(user) },
      refreshToken: issued.refreshToken,
    };
  }

  /** Creates a brand-new session family for a user (login/setup/invite). */
  async issueSession(user: UserRow, meta: SessionMeta): Promise<IssuedTokens> {
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      tid: user.tenantId,
      role: user.role as UserRole,
    });
    const pair = this.tokens.newRefreshToken();
    await this.createSession(user.id, newId(), pair.hash, meta);
    return { accessToken, refreshToken: pair.token };
  }

  private async createSession(
    userId: string,
    familyId: string,
    refreshTokenHash: string,
    meta: SessionMeta,
  ): Promise<void> {
    await this.controlDb.db.insert(sessions).values({
      userId,
      refreshTokenHash,
      familyId,
      userAgent: meta.userAgent ?? null,
      ip: meta.ip ?? null,
      expiresAt: new Date(Date.now() + this.tokens.refreshTtlMs()),
    });
  }

  private toAuthUser(user: UserRow): AuthUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role as UserRole,
      tenantId: user.tenantId,
    };
  }

  private invalidCredentials(): UnauthorizedException {
    // Identical status/code/message for unknown email and wrong password so
    // the response does not leak which accounts exist.
    return new UnauthorizedException({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
  }
}
