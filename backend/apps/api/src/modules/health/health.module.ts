import { Module } from '@nestjs/common';
import { ControlDbModule, TenantDbModule } from '@app/db';
import { HealthController } from './health.controller';

@Module({
  imports: [ControlDbModule, TenantDbModule],
  controllers: [HealthController],
})
export class HealthModule {}
