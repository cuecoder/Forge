import { Injectable } from '@nestjs/common';
import { envSchema, type AppEnv } from './env.schema';

/**
 * Parses and validates process.env once at construction time so the
 * application fails fast at boot when configuration is invalid.
 */
@Injectable()
export class EnvService {
  readonly env: AppEnv;

  constructor() {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const lines = result.error.issues.map((issue) => {
        const path =
          issue.path.length > 0
            ? issue.path.map((part) => part.toString()).join('.')
            : '(root)';
        return `  ${path}: ${issue.message}`;
      });
      throw new Error(
        `Environment validation failed:\n${lines.join('\n')}`,
      );
    }
    this.env = result.data;
  }
}
