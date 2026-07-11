import type { Request } from 'express';
import type { SessionMeta } from './auth.service';
import { REFRESH_COOKIE } from './token.service';

type RequestWithCookies = Request & {
  cookies?: Record<string, string | undefined>;
};

/** Extracts the metadata stored alongside a refresh session. */
export function sessionMetaFrom(req: Request): SessionMeta {
  const userAgent = req.headers['user-agent'];
  return {
    userAgent: typeof userAgent === 'string' ? userAgent : undefined,
    ip: req.ip,
  };
}

/** Reads the raw refresh token from the request cookie, when present. */
export function refreshCookieFrom(req: Request): string | undefined {
  const value = (req as RequestWithCookies).cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
