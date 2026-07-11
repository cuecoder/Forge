import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';
import { EnvService, sha256Hex, type AccessTokenPayload } from '@app/common';

/** Name of the httpOnly refresh-token cookie. */
export const REFRESH_COOKIE = 'forge_refresh';

/** Cookie is scoped to the auth routes only (matches the global prefix). */
const REFRESH_COOKIE_PATH = '/api/v1/auth';

const TTL_UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** Parses TTL strings like '15m', '30d', '12h', '45s' into milliseconds. */
export function parseTtlMs(ttl: string): number {
  const match = /^(\d+)\s*(ms|s|m|h|d)$/.exec(ttl.trim());
  if (!match) {
    throw new Error(`Invalid TTL string: "${ttl}" (expected e.g. '15m', '30d')`);
  }
  return Number(match[1]) * TTL_UNIT_MS[match[2]];
}

export interface RefreshTokenPair {
  /** The raw token handed to the client (never stored). */
  token: string;
  /** sha256 hex digest persisted in the sessions table. */
  hash: string;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly envService: EnvService,
  ) {}

  async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return this.jwtService.signAsync(
      { sub: payload.sub, tid: payload.tid, role: payload.role },
      {
        secret: this.envService.env.JWT_SECRET,
        // jsonwebtoken interprets a numeric expiresIn as seconds.
        expiresIn: Math.floor(
          parseTtlMs(this.envService.env.JWT_ACCESS_TTL) / 1000,
        ),
      },
    );
  }

  newRefreshToken(): RefreshTokenPair {
    const token = randomBytes(48).toString('base64url');
    return { token, hash: sha256Hex(token) };
  }

  refreshTtlMs(): number {
    return parseTtlMs(this.envService.env.JWT_REFRESH_TTL);
  }

  setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, {
      ...this.refreshCookieOptions(),
      maxAge: this.refreshTtlMs(),
    });
  }

  clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
  }

  private refreshCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.envService.env.NODE_ENV === 'production',
      path: REFRESH_COOKIE_PATH,
    };
  }
}
