import { z } from 'zod';
import { HttpMethodSchema, zUuid } from './common';

/**
 * Tool authentication descriptor. Secret VALUES never travel in this object —
 * they are written through SetToolSecretsRequest and only surfaced as the
 * boolean `hasSecrets` flag on the Tool.
 */
export const ToolAuthSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({
    type: z.literal('api_key'),
    /** Where the key is injected on outgoing requests. */
    in: z.enum(['header', 'query']),
    /** Header or query-parameter name carrying the key. */
    name: z.string().min(1),
  }),
  z.object({ type: z.literal('bearer') }),
  z.object({ type: z.literal('basic') }),
]);
export type ToolAuth = z.infer<typeof ToolAuthSchema>;

export const ToolInputFieldSchema = z.object({
  name: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
  type: z.enum(['string', 'number', 'boolean', 'enum']),
  description: z.string(),
  required: z.boolean().default(true),
  /** Allowed values when type is 'enum'. */
  enumValues: z.array(z.string()).optional(),
});
export type ToolInputField = z.infer<typeof ToolInputFieldSchema>;

export const KeyValuePairSchema = z.object({
  name: z.string(),
  value: z.string(),
});
export type KeyValuePair = z.infer<typeof KeyValuePairSchema>;

/** Machine name in snake_case, exposed to the model as the tool identifier. */
const zToolName = z.string().regex(/^[a-z][a-z0-9_]*$/);

export const ToolSchema = z.object({
  id: zUuid,
  name: zToolName,
  displayName: z.string(),
  description: z.string(),
  method: HttpMethodSchema,
  /** URL with `{{placeholders}}` resolved from input args, e.g. `https://api.example.com/users/{{userId}}`. */
  urlTemplate: z.string(),
  headers: z.array(KeyValuePairSchema),
  queryParams: z.array(KeyValuePairSchema),
  bodyTemplate: z.string().nullable(),
  auth: ToolAuthSchema,
  inputFields: z.array(ToolInputFieldSchema),
  /** Subset-JSONPath expression applied to the response body, e.g. `$.data.items`. */
  responseMapping: z.string().nullable(),
  timeoutMs: z.number().int().default(10000),
  /** Set when the tool was instantiated from a connector template. */
  connectorSlug: z.string().nullable(),
  enabled: z.boolean(),
  /** True when secret values have been stored for this tool. */
  hasSecrets: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Tool = z.infer<typeof ToolSchema>;

export const CreateToolRequestSchema = z.object({
  name: zToolName,
  displayName: z.string().min(1),
  description: z.string(),
  method: HttpMethodSchema,
  urlTemplate: z.string().min(1),
  headers: z.array(KeyValuePairSchema).default([]),
  queryParams: z.array(KeyValuePairSchema).default([]),
  bodyTemplate: z.string().nullable().optional(),
  auth: ToolAuthSchema.default({ type: 'none' }),
  inputFields: z.array(ToolInputFieldSchema).default([]),
  responseMapping: z.string().nullable().optional(),
  timeoutMs: z.number().int().min(1).max(120000).default(10000),
  enabled: z.boolean().default(true),
});
export type CreateToolRequest = z.infer<typeof CreateToolRequestSchema>;

export const UpdateToolRequestSchema = CreateToolRequestSchema.partial();
export type UpdateToolRequest = z.infer<typeof UpdateToolRequestSchema>;

/** Write-only: secret values are stored encrypted and never returned by the API. */
export const SetToolSecretsRequestSchema = z.object({
  secrets: z.record(z.string(), z.string()),
});
export type SetToolSecretsRequest = z.infer<typeof SetToolSecretsRequestSchema>;

export const TestToolRequestSchema = z.object({
  args: z.record(z.string(), z.unknown()),
});
export type TestToolRequest = z.infer<typeof TestToolRequestSchema>;

export const TestToolResponseSchema = z.object({
  /** HTTP status code returned by the upstream endpoint. */
  status: z.number().int(),
  durationMs: z.number(),
  request: z.object({
    method: HttpMethodSchema,
    url: z.string(),
    /** Outgoing headers with secret values masked. */
    headers: z.record(z.string(), z.string()),
  }),
  rawBody: z.unknown(),
  mappedResult: z.unknown(),
  error: z.string().optional(),
});
export type TestToolResponse = z.infer<typeof TestToolResponseSchema>;
