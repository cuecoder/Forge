import { Module } from '@nestjs/common';
import { AppLoggerModule, EnvModule } from '@app/common';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    EnvModule,
    AppLoggerModule,
    HealthModule,
    // feature modules are registered here as they land
  ],
})
export class AppModule {}
