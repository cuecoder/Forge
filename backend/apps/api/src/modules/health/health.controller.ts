import {
  Controller,
  Get,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { EnvService } from '@app/common';
import { ControlDbService, TenantConnectionManager } from '@app/db';

/** Budget for each dependency check before it is reported as down. */
const READY_CHECK_TIMEOUT_MS = 2_000;

export interface ReadyzResponse {
  status: 'ok';
  db: boolean;
  redis: boolean;
  tenantPools: number;
}

@Controller()
export class HealthController implements OnModuleDestroy {
  private redis: Redis | undefined;

  constructor(
    private readonly envService: EnvService,
    private readonly controlDb: ControlDbService,
    private readonly tenantManager: TenantConnectionManager,
  ) {}

  /** Liveness probe; excluded from the global `api/v1` prefix. */
  @Get('healthz')
  check(): { status: string } {
    return { status: 'ok' };
  }

  /**
   * Readiness probe; excluded from the global `api/v1` prefix. Verifies the
   * control database and redis; answers 503 naming the failing components.
   */
  @Get('readyz')
  async ready(): Promise<ReadyzResponse> {
    const [db, redis] = await Promise.all([this.checkDb(), this.checkRedis()]);
    if (!db || !redis) {
      const failing = [db ? null : 'db', redis ? null : 'redis']
        .filter((name): name is string => name !== null)
        .join(', ');
      throw new ServiceUnavailableException({
        code: 'NOT_READY',
        message: `Dependencies unavailable: ${failing}`,
      });
    }
    return {
      status: 'ok',
      db: true,
      redis: true,
      tenantPools: this.tenantManager.activePoolCount,
    };
  }

  onModuleDestroy(): void {
    this.redis?.disconnect();
  }

  private checkDb(): Promise<boolean> {
    return succeedsWithin(
      this.controlDb.pool.query('SELECT 1'),
      READY_CHECK_TIMEOUT_MS,
    );
  }

  private checkRedis(): Promise<boolean> {
    return succeedsWithin(this.redisClient().ping(), READY_CHECK_TIMEOUT_MS);
  }

  /** Lazily created, then reused across probes; ioredis reconnects itself. */
  private redisClient(): Redis {
    this.redis ??= new Redis(this.envService.env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: READY_CHECK_TIMEOUT_MS,
    });
    return this.redis;
  }
}

/** True when `operation` settles successfully within `ms`; never rejects. */
async function succeedsWithin(
  operation: Promise<unknown>,
  ms: number,
): Promise<boolean> {
  const guarded = operation.then(
    () => true,
    () => false,
  );
  const timeout = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(false), ms).unref?.();
  });
  return Promise.race([guarded, timeout]);
}
