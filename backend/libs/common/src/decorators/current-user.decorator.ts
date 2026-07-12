import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type {
  AccessTokenPayload,
  RequestWithUser,
} from '../guards/jwt-auth.guard';

/**
 * Injects the authenticated user attached by JwtAuthGuard. Returns undefined
 * on routes where the guard did not run.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AccessTokenPayload | undefined => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    return request.user;
  },
);
