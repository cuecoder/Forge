import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { UserRole } from '@forge/contracts';
import { EnvService } from '../config/env.service';

export interface AccessTokenPayload {
  /** User id. */
  sub: string;
  /** Tenant id. */
  tid: string;
  role: UserRole;
}

export type RequestWithUser = Request & { user?: AccessTokenPayload };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly envService: EnvService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw this.unauthorized();
    }
    let payload: AccessTokenPayload & Record<string, unknown>;
    try {
      payload = await this.jwtService.verifyAsync<
        AccessTokenPayload & Record<string, unknown>
      >(token, { secret: this.envService.env.JWT_SECRET });
    } catch {
      throw this.unauthorized();
    }
    request.user = {
      sub: payload.sub,
      tid: payload.tid,
      role: payload.role,
    };
    return true;
  }

  private extractBearerToken(request: RequestWithUser): string | undefined {
    const header = request.headers.authorization;
    if (typeof header !== 'string') {
      return undefined;
    }
    const [scheme, token] = header.split(' ');
    return scheme === 'Bearer' && token ? token : undefined;
  }

  private unauthorized(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'UNAUTHORIZED',
      message: 'Invalid or missing token',
    });
  }
}
