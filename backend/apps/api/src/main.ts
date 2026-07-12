import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type {
  CorsOptions,
  CorsOptionsDelegate,
} from '@nestjs/common/interfaces/external/cors-options.interface';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { json, type Express, type Request } from 'express';
import { EnvService, HttpExceptionFilter } from '@app/common';
import { AppModule } from './app.module';

/** Public widget routes manage their own per-agent CORS (see PublicModule). */
const PUBLIC_ROUTE_PREFIX = '/api/v1/public/';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const logger = app.get(Logger);
  app.useLogger(logger);

  const { env } = app.get(EnvService);

  // Behind a reverse proxy (the bundled nginx), req.ip / secure cookies must
  // be derived from X-Forwarded-* headers of the trusted hop(s).
  const expressApp = app.getHttpAdapter().getInstance() as Express;
  expressApp.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.use(json({ limit: '1mb' }));

  app.setGlobalPrefix('api/v1', { exclude: ['healthz', 'readyz'] });
  const adminCors: CorsOptions = {
    origin: env.PUBLIC_WEB_ORIGIN.split(','),
    credentials: true,
  };
  // Public widget routes embed on arbitrary customer sites, so the admin-web
  // origin list must not apply to them: the CORS layer sets no headers there
  // and passes their OPTIONS preflight through (`preflightContinue`) to the
  // public controller, which answers it permissively. Per-agent origin
  // allowlists are enforced on the actual request by PublicTokenGuard.
  const corsDelegate: CorsOptionsDelegate<Request> = (req, callback) => {
    callback(
      null,
      req.url.startsWith(PUBLIC_ROUTE_PREFIX)
        ? { origin: false, preflightContinue: true }
        : adminCors,
    );
  };
  app.enableCors(corsDelegate);
  app.useGlobalFilters(new HttpExceptionFilter(logger));
  app.enableShutdownHooks();

  await app.listen(env.API_PORT);
}

void bootstrap();
