import {
  Injectable,
  PipeTransform,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ZodError, type ZodType } from 'zod';

function flattenFieldErrors(error: ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key =
      issue.path.length > 0
        ? issue.path.map((part) => part.toString()).join('.')
        : '_root';
    (details[key] ??= []).push(issue.message);
  }
  return details;
}

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodType) {}

  transform(value: unknown): unknown {
    try {
      return this.schema.parse(value);
    } catch (error) {
      if (error instanceof ZodError) {
        throw new UnprocessableEntityException({
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: flattenFieldErrors(error),
        });
      }
      throw error;
    }
  }
}
