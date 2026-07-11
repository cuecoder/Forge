import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';

/**
 * Reflects the request origin on public widget responses. Interceptors run
 * after guards, so by the time this executes {@link PublicTokenGuard} has
 * already rejected disallowed origins — any origin still present here is
 * either explicitly allowed or unrestricted (empty allowlist). Requests
 * without an `Origin` header (server-to-server, curl) need no CORS headers.
 *
 * `Vary: Origin` keeps shared caches from serving one origin's
 * `Access-Control-Allow-Origin` to another.
 */
@Injectable()
export class PublicCorsInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const origin = request.headers.origin;
    if (typeof origin === 'string' && origin.length > 0) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.vary('Origin');
    }
    return next.handle();
  }
}
