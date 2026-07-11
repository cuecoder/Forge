import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import {
  EnvService,
  QUEUE_CRAWL,
  QUEUE_EMBED,
  QUEUE_INGEST,
  QUEUE_PROVISION_TENANT,
} from '@app/common';

interface RedisConnectionOptions {
  host: string;
  port: number;
  password?: string;
  db?: number;
}

function parseRedisUrl(redisUrl: string): RedisConnectionOptions {
  const url = new URL(redisUrl);
  const connection: RedisConnectionOptions = {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
  };
  if (url.password) {
    connection.password = decodeURIComponent(url.password);
  }
  const dbMatch = url.pathname.match(/^\/(\d+)$/);
  if (dbMatch) {
    connection.db = Number(dbMatch[1]);
  }
  return connection;
}

/**
 * Global BullMQ wiring for the API process. Feature modules inject producers
 * via `@InjectQueue(<queue name>)` without importing this module explicitly.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [EnvService],
      useFactory: (envService: EnvService) => ({
        connection: parseRedisUrl(envService.env.REDIS_URL),
        prefix: 'forge',
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUE_PROVISION_TENANT },
      { name: QUEUE_INGEST },
      { name: QUEUE_CRAWL },
      { name: QUEUE_EMBED },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
