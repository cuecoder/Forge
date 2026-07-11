import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppLoggerModule, EnvModule } from '@app/common';
import { ControlDbModule, TenantDbModule } from '@app/db';
import { LlmModule } from '@app/llm';
import { HealthModule } from './modules/health/health.module';
import { QueueModule } from './modules/queue/queue.module';
import { ThrottleModule } from './modules/throttle/throttle.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenantContextInterceptor } from './modules/auth/tenant-context.interceptor';
import { SetupModule } from './modules/setup/setup.module';
import { UsersModule } from './modules/users/users.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { KnowledgeBasesModule } from './modules/knowledge-bases/knowledge-bases.module';
import { DataSourcesModule } from './modules/data-sources/data-sources.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ToolsModule } from './modules/tools/tools.module';
import { ConnectorsModule } from './modules/connectors/connectors.module';
import { SettingsModule } from './modules/settings/settings.module';
import { AgentsModule } from './modules/agents/agents.module';
import { ChatModule } from './modules/chat/chat.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { PublicModule } from './modules/public/public.module';

@Module({
  imports: [
    EnvModule,
    AppLoggerModule,
    ControlDbModule,
    TenantDbModule,
    QueueModule,
    ThrottleModule,
    HealthModule,
    AuthModule,
    SetupModule,
    UsersModule,
    TenantsModule,
    JobsModule,
    KnowledgeBasesModule,
    DataSourcesModule,
    DocumentsModule,
    ToolsModule,
    ConnectorsModule,
    SettingsModule,
    AgentsModule,
    ChatModule,
    ConversationsModule,
    DashboardModule,
    PublicModule,
    LlmModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: TenantContextInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
