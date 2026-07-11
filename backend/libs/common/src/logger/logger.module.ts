import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { LoggerModule } from 'nestjs-pino';
import { EnvModule } from '../config/env.module';
import { EnvService } from '../config/env.service';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'password',
  'passwordHash',
  'apiKey',
  'api_key',
  'secrets',
  'secret',
  'accessToken',
  'refreshToken',
  'dbUrlEncrypted',
  '*.password',
  '*.passwordHash',
  '*.apiKey',
  '*.secrets',
  '*.secret',
  '*.accessToken',
  '*.refreshToken',
];

export const AppLoggerModule = LoggerModule.forRootAsync({
  imports: [EnvModule],
  inject: [EnvService],
  useFactory: (envService: EnvService) => {
    const { env } = envService;
    return {
      pinoHttp: {
        level: env.LOG_LEVEL,
        redact: {
          paths: REDACT_PATHS,
          remove: true,
        },
        autoLogging: {
          ignore: (req: IncomingMessage) => req.url === '/healthz',
        },
        genReqId: (req: IncomingMessage, res: ServerResponse) => {
          const existing = req.headers['x-request-id'];
          if (typeof existing === 'string' && existing.length > 0) {
            return existing;
          }
          const id = randomUUID();
          res.setHeader('x-request-id', id);
          return id;
        },
        transport:
          env.NODE_ENV === 'development'
            ? { target: 'pino-pretty', options: { singleLine: true } }
            : undefined,
      },
    };
  },
});
