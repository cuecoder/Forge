import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import type { RequestWithUser } from '@app/common';
import { tenantContext } from '@app/db';

/**
 * Binds the AsyncLocalStorage tenant context from the JWT payload attached by
 * JwtAuthGuard. Guards run before interceptors, so unlike a middleware this
 * reliably sees `req.user`. Registered by the app module as APP_INTERCEPTOR;
 * downstream services call `tenantContext.require()`.
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user?.tid) {
      return next.handle();
    }
    const ctx = { tenantId: user.tid, userId: user.sub, role: user.role };
    // Subscribe inside `run` so the route handler itself (invoked lazily on
    // subscription) executes within the stored context.
    return new Observable<unknown>((subscriber) => {
      const subscription = tenantContext.run(ctx, () =>
        next.handle().subscribe(subscriber),
      );
      return () => subscription.unsubscribe();
    });
  }
}
