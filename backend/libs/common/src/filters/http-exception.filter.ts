import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Logger } from 'nestjs-pino';
import type { Response } from 'express';

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

function toUpperSnake(exceptionName: string): string {
  const base = exceptionName.replace(/Exception$/, '');
  const snake = base
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toUpperCase();
  return snake || 'HTTP_ERROR';
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger?: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = this.buildHttpExceptionBody(exception, status);
      response.status(status).json(body);
      return;
    }

    this.logUnhandled(exception);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    } satisfies ErrorBody);
  }

  private buildHttpExceptionBody(
    exception: HttpException,
    status: number,
  ): ErrorBody {
    const raw = exception.getResponse();
    const fallbackCode = toUpperSnake(exception.constructor.name);

    if (typeof raw === 'string') {
      return { statusCode: status, code: fallbackCode, message: raw };
    }

    const obj = raw as Record<string, unknown>;
    const code = typeof obj.code === 'string' ? obj.code : fallbackCode;
    const message =
      typeof obj.message === 'string'
        ? obj.message
        : Array.isArray(obj.message)
          ? obj.message.map(String).join('; ')
          : exception.message;

    const body: ErrorBody = { statusCode: status, code, message };
    if (obj.details !== undefined) {
      body.details = obj.details as Record<string, string[]>;
    }
    return body;
  }

  private logUnhandled(exception: unknown): void {
    const description =
      exception instanceof Error
        ? (exception.stack ?? exception.message)
        : String(exception);
    if (this.logger) {
      this.logger.error(description, HttpExceptionFilter.name);
      return;
    }
    if (process.env.NODE_ENV !== 'test') {
      console.error(exception);
    }
  }
}
