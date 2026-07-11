import { z } from 'zod';
import { LlmProviderSchema } from './common';

export const LlmProviderSettingSchema = z.object({
  provider: LlmProviderSchema,
  enabled: z.boolean(),
  baseUrl: z.string().nullable(),
  /** Masked display value, e.g. `sk-ant-...4f2a`. The real key is never returned. */
  apiKeyMasked: z.string().nullable(),
  hasApiKey: z.boolean(),
});
export type LlmProviderSetting = z.infer<typeof LlmProviderSettingSchema>;

export const LlmSettingsSchema = z.object({
  defaultChatProvider: LlmProviderSchema,
  defaultChatModel: z.string(),
  embeddingProvider: LlmProviderSchema,
  embeddingModel: z.string(),
  embeddingDim: z.number().int(),
  providers: z.array(LlmProviderSettingSchema),
});
export type LlmSettings = z.infer<typeof LlmSettingsSchema>;

export const UpdateLlmSettingsRequestSchema = z.object({
  defaultChatProvider: LlmProviderSchema.optional(),
  defaultChatModel: z.string().optional(),
  embeddingProvider: LlmProviderSchema.optional(),
  embeddingModel: z.string().optional(),
  providers: z
    .array(
      z.object({
        provider: LlmProviderSchema,
        /** Write-only: stored encrypted, never returned by the API. */
        apiKey: z.string().optional(),
        baseUrl: z.string().optional(),
        enabled: z.boolean().optional(),
      }),
    )
    .optional(),
});
export type UpdateLlmSettingsRequest = z.infer<
  typeof UpdateLlmSettingsRequestSchema
>;

export const LlmTestRequestSchema = z.object({
  provider: LlmProviderSchema,
});
export type LlmTestRequest = z.infer<typeof LlmTestRequestSchema>;

export const LlmTestResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
  latencyMs: z.number().optional(),
});
export type LlmTestResponse = z.infer<typeof LlmTestResponseSchema>;
