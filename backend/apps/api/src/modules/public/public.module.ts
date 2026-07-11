import { Module } from '@nestjs/common';
import { AgentModule } from '@app/agent';
import { SettingsModule } from '../settings/settings.module';
import { PublicController } from './public.controller';
import { PublicCorsInterceptor } from './public-cors.interceptor';
import { PublicTokenGuard } from './public-token.guard';
import { PublicRateLimitService } from './rate-limit.service';

/**
 * Public widget surface (`/api/v1/public/*`): config fetch and chat
 * streaming, authenticated by scoped `pub_` tokens with per-agent CORS and
 * per-token/per-IP rate limiting. `TenantConnectionManager` and `EnvService`
 * come from global modules.
 */
@Module({
  imports: [AgentModule, SettingsModule],
  controllers: [PublicController],
  providers: [PublicTokenGuard, PublicCorsInterceptor, PublicRateLimitService],
})
export class PublicModule {}
