import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { EnvService } from '@app/common';

/**
 * Per-route override for credential-accepting endpoints, e.g.
 * `@Throttle(LOGIN_THROTTLE)` on the login handler: 5 attempts per minute.
 */
export const LOGIN_THROTTLE: Record<string, { ttl: number; limit: number }> = {
  default: { ttl: 60_000, limit: 5 },
};

/**
 * Per-route override for the refresh endpoint: 20 rotations per minute is
 * ample for legitimate clients while still bounding brute-force attempts.
 */
export const REFRESH_THROTTLE: Record<string, { ttl: number; limit: number }> =
  {
    default: { ttl: 60_000, limit: 20 },
  };

/**
 * Redis-backed rate limiting: 300 requests per minute per client by default.
 * The integrator registers this module together with an
 * `{ provide: APP_GUARD, useClass: ThrottlerGuard }` provider; hot endpoints
 * tighten their limits with `@Throttle` (see {@link LOGIN_THROTTLE}).
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [EnvService],
      useFactory: (envService: EnvService) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }],
        storage: new ThrottlerStorageRedisService(envService.env.REDIS_URL),
      }),
    }),
  ],
  exports: [ThrottlerModule],
})
export class ThrottleModule {}
