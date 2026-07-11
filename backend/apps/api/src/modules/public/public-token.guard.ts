import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Request } from 'express';
import { parsePublicToken, sha256Hex } from '@app/common';
import {
  TenantConnectionManager,
  tenantSchema,
  type TenantDb,
} from '@app/db';

const { agentPublicTokens, agentWidgetConfigs, agents } = tenantSchema;

/** `lastUsedAt` is refreshed at most once per minute per token. */
const LAST_USED_REFRESH_MS = 60_000;

/** Everything the public controller needs, resolved once per request. */
export interface PublicRequestContext {
  tenantId: string;
  db: TenantDb;
  agent: tenantSchema.AgentRow;
  widgetConfig: tenantSchema.AgentWidgetConfigRow;
  tokenId: string;
}

export type RequestWithPublicCtx = Request & {
  publicCtx?: PublicRequestContext;
};

/**
 * Authenticates public widget requests with a scoped `pub_...` token carried
 * either as `Authorization: Bearer pub_...` or as a `?token=` query parameter
 * (for clients that cannot set headers). The token embeds the tenant id, so
 * the guard resolves the tenant database itself and attaches `req.publicCtx`
 * — no JWT, no AsyncLocalStorage tenant context.
 *
 * Origin enforcement also lives here: when the widget config declares
 * `allowedOrigins` and the request carries an `Origin` header, the origin
 * must match exactly. Requests without an `Origin` header (server-to-server,
 * curl) are allowed through — CORS is a browser protection, not a secret.
 * OPTIONS preflights never reach this guard (they carry no token by design);
 * see the permissive preflight handler on the public controller.
 */
@Injectable()
export class PublicTokenGuard implements CanActivate {
  private readonly logger = new Logger(PublicTokenGuard.name);

  constructor(private readonly tenants: TenantConnectionManager) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithPublicCtx>();

    const token = this.extractToken(request);
    if (!token) {
      throw this.invalidToken();
    }
    const parsed = parsePublicToken(token);
    if (!parsed) {
      throw this.invalidToken();
    }

    // A missing/suspended tenant is indistinguishable from a bad token to
    // callers so public probing cannot enumerate tenants.
    let db: TenantDb;
    try {
      db = await this.tenants.get(parsed.tenantId);
    } catch {
      throw this.invalidToken();
    }

    const tokenHash = sha256Hex(token);
    const [tokenRow] = await db
      .select()
      .from(agentPublicTokens)
      .where(
        and(
          eq(agentPublicTokens.tokenHash, tokenHash),
          eq(agentPublicTokens.status, 'active'),
        ),
      )
      .limit(1);
    if (!tokenRow) {
      throw this.invalidToken();
    }

    const [agentRow] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, tokenRow.agentId))
      .limit(1);
    const [widgetConfig] = await db
      .select()
      .from(agentWidgetConfigs)
      .where(eq(agentWidgetConfigs.agentId, tokenRow.agentId))
      .limit(1);
    if (!agentRow || !widgetConfig || !widgetConfig.enabled) {
      throw new ForbiddenException({
        code: 'WIDGET_DISABLED',
        message: 'The widget is not enabled for this agent',
      });
    }

    const origin = request.headers.origin;
    if (
      request.method !== 'OPTIONS' &&
      typeof origin === 'string' &&
      widgetConfig.allowedOrigins.length > 0 &&
      !widgetConfig.allowedOrigins.includes(origin)
    ) {
      throw new ForbiddenException({
        code: 'ORIGIN_NOT_ALLOWED',
        message: 'This origin is not allowed to use the widget',
      });
    }

    request.publicCtx = {
      tenantId: parsed.tenantId,
      db,
      agent: agentRow,
      widgetConfig,
      tokenId: tokenRow.id,
    };
    this.touchLastUsedAt(db, tokenRow);
    return true;
  }

  private extractToken(request: Request): string | undefined {
    const header = request.headers.authorization;
    if (typeof header === 'string') {
      const [scheme, token] = header.split(' ');
      if (scheme === 'Bearer' && token) {
        return token;
      }
    }
    const query = request.query?.token;
    return typeof query === 'string' && query.length > 0 ? query : undefined;
  }

  /** Fire-and-forget usage tracking, throttled to once per minute per token. */
  private touchLastUsedAt(
    db: TenantDb,
    tokenRow: tenantSchema.AgentPublicTokenRow,
  ): void {
    if (
      tokenRow.lastUsedAt &&
      Date.now() - tokenRow.lastUsedAt.getTime() < LAST_USED_REFRESH_MS
    ) {
      return;
    }
    void Promise.resolve(
      db
        .update(agentPublicTokens)
        .set({ lastUsedAt: new Date() })
        .where(eq(agentPublicTokens.id, tokenRow.id)),
    ).catch((error: unknown) => {
      this.logger.warn(
        `failed to update public token lastUsedAt: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    });
  }

  private invalidToken(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'INVALID_PUBLIC_TOKEN',
      message: 'Invalid or revoked public token',
    });
  }
}
