import { z } from 'zod';

/** Canonical UUID (any RFC 4122 version). */
export const zUuid = z.uuid();

/** Public widget token: `pub_` prefix followed by at least 20 url-safe characters. */
export const zPublicToken = z.string().regex(/^pub_[A-Za-z0-9_-]{20,}$/);

/**
 * URL-safe slug: lowercase alphanumerics separated by single or repeated
 * hyphens, no leading/trailing hyphen, 1-48 characters.
 */
export const zSlug = z
  .string()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/);

// ---------------------------------------------------------------------------
// Shared enums
// ---------------------------------------------------------------------------

export const UserRoleSchema = z.enum(['owner', 'admin', 'member']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const TenantStatusSchema = z.enum([
  'provisioning',
  'active',
  'failed',
  'suspended',
]);
export type TenantStatus = z.infer<typeof TenantStatusSchema>;

export const AgentStatusSchema = z.enum(['draft', 'active', 'archived']);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const DocumentStatusSchema = z.enum([
  'pending',
  'extracting',
  'chunking',
  'embedding',
  'ready',
  'failed',
]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const DataSourceTypeSchema = z.enum([
  'upload',
  'url_crawl',
  's3',
  'sharepoint',
]);
export type DataSourceType = z.infer<typeof DataSourceTypeSchema>;

export const DataSourceStatusSchema = z.enum(['idle', 'syncing', 'error']);
export type DataSourceStatus = z.infer<typeof DataSourceStatusSchema>;

export const LlmProviderSchema = z.enum(['anthropic', 'openai', 'ollama']);
export type LlmProvider = z.infer<typeof LlmProviderSchema>;

export const HttpMethodSchema = z.enum([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
]);
export type HttpMethod = z.infer<typeof HttpMethodSchema>;

export const ToolAuthTypeSchema = z.enum(['none', 'api_key', 'bearer', 'basic']);
export type ToolAuthType = z.infer<typeof ToolAuthTypeSchema>;

export const MessageRoleSchema = z.enum(['system', 'user', 'assistant', 'tool']);
export type MessageRole = z.infer<typeof MessageRoleSchema>;

export const ConversationSourceSchema = z.enum(['admin', 'widget']);
export type ConversationSource = z.infer<typeof ConversationSourceSchema>;

export const IngestionRunStatusSchema = z.enum([
  'queued',
  'running',
  'completed',
  'failed',
  'partial',
]);
export type IngestionRunStatus = z.infer<typeof IngestionRunStatusSchema>;

export const ProvisioningStepSchema = z.enum([
  'queued',
  'creating_database',
  'enabling_extension',
  'migrating',
  'finalizing',
  'completed',
  'failed',
]);
export type ProvisioningStep = z.infer<typeof ProvisioningStepSchema>;

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export const PageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
  q: z.string().optional(),
});
export type PageQuery = z.infer<typeof PageQuerySchema>;

/** Wraps an item schema in the standard paginated list envelope. */
export function paginated<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  });
}

// ---------------------------------------------------------------------------
// Generic responses
// ---------------------------------------------------------------------------

export const ApiErrorSchema = z.object({
  statusCode: z.number(),
  code: z.string(),
  message: z.string(),
  /** Field-level validation errors keyed by field path. */
  details: z.record(z.string(), z.array(z.string())).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const OkResponseSchema = z.object({ ok: z.literal(true) });
export type OkResponse = z.infer<typeof OkResponseSchema>;
