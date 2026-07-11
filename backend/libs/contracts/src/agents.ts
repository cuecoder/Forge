import { z } from 'zod';
import {
  AgentStatusSchema,
  LlmProviderSchema,
  paginated,
  zPublicToken,
  zUuid,
} from './common';

export const WidgetPositionSchema = z.enum(['bottom-right', 'bottom-left']);
export type WidgetPosition = z.infer<typeof WidgetPositionSchema>;

export const WidgetThemeSchema = z.object({
  /** Hex color, e.g. `#0ea5e9` or `#fff`. */
  primaryColor: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
    .optional(),
  position: WidgetPositionSchema.default('bottom-right'),
  title: z.string().optional(),
  welcomeMessage: z.string().optional(),
  inputPlaceholder: z.string().optional(),
});
export type WidgetTheme = z.infer<typeof WidgetThemeSchema>;

export const WidgetConfigSchema = z.object({
  enabled: z.boolean(),
  /** Origins allowed to embed the widget (CORS allowlist). */
  allowedOrigins: z.array(z.url()),
  theme: WidgetThemeSchema,
  rateLimitPerMinute: z.number().int().min(1).max(600).default(20),
});
export type WidgetConfig = z.infer<typeof WidgetConfigSchema>;

export const AgentSchema = z.object({
  id: zUuid,
  name: z.string(),
  description: z.string().nullable(),
  systemPrompt: z.string(),
  /** Null means "use the tenant default provider/model from LLM settings". */
  provider: LlmProviderSchema.nullable(),
  model: z.string().nullable(),
  retrievalEnabled: z.boolean(),
  retrievalTopK: z.number().int(),
  maxToolSteps: z.number().int(),
  status: AgentStatusSchema,
  knowledgeBaseIds: z.array(zUuid),
  toolIds: z.array(zUuid),
  /** Displayable prefix of the public token; the full token is shown only once at publish. */
  publicTokenPrefix: z.string().nullable(),
  widgetConfig: WidgetConfigSchema.nullable(),
  runsCount: z.number().int(),
  lastRunAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Agent = z.infer<typeof AgentSchema>;

export const CreateAgentRequestSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  systemPrompt: z.string().default(''),
  provider: LlmProviderSchema.nullable().optional(),
  model: z.string().nullable().optional(),
  retrievalEnabled: z.boolean().default(true),
  retrievalTopK: z.number().int().min(1).default(6),
  maxToolSteps: z.number().int().min(1).default(6),
  knowledgeBaseIds: z.array(zUuid).default([]),
  toolIds: z.array(zUuid).default([]),
  status: AgentStatusSchema.default('draft'),
});
export type CreateAgentRequest = z.infer<typeof CreateAgentRequestSchema>;

export const UpdateAgentRequestSchema = CreateAgentRequestSchema.partial();
export type UpdateAgentRequest = z.infer<typeof UpdateAgentRequestSchema>;

export const PublishAgentResponseSchema = z.object({
  /** Full public token — returned exactly once at publish; only a hash is stored. */
  publicToken: zPublicToken,
  publicTokenPrefix: z.string(),
});
export type PublishAgentResponse = z.infer<typeof PublishAgentResponseSchema>;

export const UpdateWidgetConfigRequestSchema = WidgetConfigSchema.partial();
export type UpdateWidgetConfigRequest = z.infer<
  typeof UpdateWidgetConfigRequestSchema
>;

export const AgentListResponseSchema = paginated(AgentSchema);
export type AgentListResponse = z.infer<typeof AgentListResponseSchema>;
