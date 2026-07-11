import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { tenantContext } from './tenant-context';

interface AuthedRequest extends Request {
  user?: { sub: string; tid: string; role: string };
}

/**
 * Binds the tenant context from the verified JWT payload (attached by
 * JwtAuthGuard) for the remainder of the request. Public/widget routes set
 * their context explicitly from the parsed public token instead.
 */
@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  use(req: AuthedRequest, _res: Response, next: NextFunction): void {
    const user = req.user;
    if (user?.tid) {
      tenantContext.run({ tenantId: user.tid, userId: user.sub, role: user.role }, next);
      return;
    }
    next();
  }
}
