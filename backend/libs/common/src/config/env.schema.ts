import { z } from 'zod';

/**
 * Decodes SECRETS_ENCRYPTION_KEY into a 32-byte buffer.
 *
 * Accepts either 64 hex characters or a base64 string that decodes to exactly
 * 32 bytes. Returns null when the value matches neither form.
 */
export function decodeSecretsEncryptionKey(raw: string): Buffer | null {
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(raw) && raw.length % 4 === 0) {
    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === 32) {
      return decoded;
    }
  }
  return null;
}

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  API_PORT: z.coerce.number().int().default(3000),

  CONTROL_DATABASE_URL: z.string().min(1),
  TENANT_DB_ADMIN_URL: z.string().min(1),
  TENANT_DB_CREATE_MODE: z.enum(['create', 'pre-created']).default('create'),
  TENANT_DB_PREFIX: z.string().default('forge_t_'),
  TENANT_POOL_MAX: z.coerce.number().int().default(20),

  REDIS_URL: z.string().default('redis://localhost:6379'),

  JWT_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),

  SECRETS_ENCRYPTION_KEY: z
    .string()
    .refine((value) => decodeSecretsEncryptionKey(value) !== null, {
      message:
        'must be 64 hex characters or a base64 string decoding to 32 bytes',
    }),

  LLM_DEFAULT_PROVIDER: z
    .enum(['anthropic', 'openai', 'ollama', 'fake'])
    .default('anthropic'),
  LLM_DEFAULT_CHAT_MODEL: z.string().default('claude-opus-4-8'),
  EMBEDDING_PROVIDER: z.enum(['openai', 'ollama', 'fake']).default('openai'),
  EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EMBEDDING_DIM: z.coerce.number().int().default(1536),

  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OLLAMA_BASE_URL: z.string().optional(),

  PUBLIC_WEB_ORIGIN: z.string().default('http://localhost:5173'),
  PUBLIC_API_URL: z.string().default('http://localhost:3000'),

  UPLOAD_DIR: z.string().default('./uploads'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().default(26214400),

  TOOL_EGRESS_ALLOWLIST: z.string().optional(),

  LOG_LEVEL: z.string().default('info'),
});

export type AppEnv = z.infer<typeof envSchema>;
