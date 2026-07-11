import { z } from 'zod';
import { zSlug } from './common';
import { ToolSchema } from './tools';

/** Tool definition carried by a connector template (no id/hasSecrets/timestamps yet). */
export const ConnectorToolTemplateSchema = ToolSchema.omit({
  id: true,
  hasSecrets: true,
  createdAt: true,
  updatedAt: true,
});
export type ConnectorToolTemplate = z.infer<typeof ConnectorToolTemplateSchema>;

export const ConnectorRequiredSecretSchema = z.object({
  key: z.string(),
  label: z.string(),
  help: z.string().optional(),
});
export type ConnectorRequiredSecret = z.infer<
  typeof ConnectorRequiredSecretSchema
>;

export const ConnectorTemplateSchema = z.object({
  slug: zSlug,
  name: z.string(),
  description: z.string(),
  category: z.string(),
  icon: z.string(),
  tool: ConnectorToolTemplateSchema,
  requiredSecrets: z.array(ConnectorRequiredSecretSchema),
});
export type ConnectorTemplate = z.infer<typeof ConnectorTemplateSchema>;

export const ConnectorCatalogResponseSchema = z.object({
  templates: z.array(ConnectorTemplateSchema),
});
export type ConnectorCatalogResponse = z.infer<
  typeof ConnectorCatalogResponseSchema
>;

export const InstantiateConnectorRequestSchema = z.object({
  slug: zSlug,
  name: z.string().min(1),
  /** Write-only: values for the template's requiredSecrets. Never returned by the API. */
  secrets: z.record(z.string(), z.string()),
  /** Template-specific parameters substituted into the tool definition. */
  params: z.record(z.string(), z.string()).optional(),
});
export type InstantiateConnectorRequest = z.infer<
  typeof InstantiateConnectorRequestSchema
>;
