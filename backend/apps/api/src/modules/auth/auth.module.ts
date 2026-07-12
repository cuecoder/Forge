import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EnvService } from '@app/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { parseTtlMs, TokenService } from './token.service';
import { TenantContextInterceptor } from './tenant-context.interceptor';

@Module({
  imports: [
    // Registered globally so JwtAuthGuard (@app/common) can inject JwtService
    // from any feature module without importing JwtModule itself.
    JwtModule.registerAsync({
      global: true,
      inject: [EnvService],
      useFactory: (envService: EnvService) => ({
        secret: envService.env.JWT_SECRET,
        signOptions: {
          // jsonwebtoken interprets a numeric expiresIn as seconds.
          expiresIn: Math.floor(
            parseTtlMs(envService.env.JWT_ACCESS_TTL) / 1000,
          ),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, TenantContextInterceptor],
  exports: [AuthService, TokenService],
})
export class AuthModule {}
