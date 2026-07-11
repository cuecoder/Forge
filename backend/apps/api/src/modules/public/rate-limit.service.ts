import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { EnvService } from '@app/common';

/** Per-IP ceiling across all tokens, guarding against token-rotation abuse. */
const IP_LIMIT_PER_MINUTE = 60;
/** Counter keys outlive their minute window slightly so INCR never races TTL. */
const WINDOW_TTL_SECONDS = 65;

/**
 * Fixed-window rate limiter for the public widget surface, backed by a
 * dedicated lazy redis connection. Counters live under
 * `forge:pubrl:<scope>:<unix minute>` and expire shortly after their window
 * closes. Redis outages fail open (the request is allowed and a warning is
 * logged) so a cache blip does not take every customer widget down.
 */
@Injectable()
export class PublicRateLimitService implements OnModuleDestroy {
  private readonly logger = new Logger(PublicRateLimitService.name);
  private redis: Redis | undefined;

  constructor(private readonly envService: EnvService) {}

  /** True when the token still has budget in the current minute window. */
  allow(tokenId: string, limitPerMinute: number): Promise<boolean> {
    return this.consume(`forge:pubrl:${tokenId}`, limitPerMinute);
  }

  /** True when the client IP still has budget in the current minute window. */
  allowIp(ip: string, limitPerMinute = IP_LIMIT_PER_MINUTE): Promise<boolean> {
    return this.consume(`forge:pubrl:ip:${ip}`, limitPerMinute);
  }

  onModuleDestroy(): void {
    this.redis?.disconnect();
  }

  private async consume(prefix: string, limit: number): Promise<boolean> {
    const minute = Math.floor(Date.now() / 60_000);
    const key = `${prefix}:${minute}`;
    try {
      const client = this.client();
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, WINDOW_TTL_SECONDS);
      }
      return count <= limit;
    } catch (error) {
      this.logger.warn(
        `rate limit check failed open: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return true;
    }
  }

  /** Lazily created singleton client; ioredis reconnects on its own. */
  private client(): Redis {
    this.redis ??= new Redis(this.envService.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
    return this.redis;
  }
}
