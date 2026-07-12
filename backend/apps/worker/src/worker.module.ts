import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import {
  AppLoggerModule,
  CryptoService,
  EnvModule,
  EnvService,
  QUEUE_CRAWL,
  QUEUE_EMBED,
  QUEUE_INGEST,
  QUEUE_PROVISION_TENANT,
} from '@app/common';
import { ControlDbModule, TenantDbModule } from '@app/db';
import { LlmModule } from '@app/llm';
import { RagModule } from '@app/rag';
import { CrawlProcessor } from './processors/crawl.processor';
import { EmbedProcessor } from './processors/embed.processor';
import { IngestProcessor } from './processors/ingest.processor';
import { ProvisionTenantProcessor } from './processors/provision-tenant.processor';
import { ProvisionerService } from './services/provisioner.service';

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

@Module({
  imports: [
    EnvModule,
    AppLoggerModule,
    BullModule.forRootAsync({
      inject: [EnvService],
      useFactory: (envService: EnvService) => ({
        connection: parseRedisUrl(envService.env.REDIS_URL),
        prefix: 'forge',
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 500,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
        },
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUE_PROVISION_TENANT },
      { name: QUEUE_INGEST },
      { name: QUEUE_CRAWL },
      { name: QUEUE_EMBED },
    ),
    ControlDbModule,
    TenantDbModule,
    LlmModule,
    RagModule,
  ],
  providers: [
    CryptoService,
    ProvisionerService,
    ProvisionTenantProcessor,
    IngestProcessor,
    CrawlProcessor,
    EmbedProcessor,
  ],
})
export class WorkerModule {}
