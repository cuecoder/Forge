import { z } from 'zod';

export const ProvisionTenantPayloadSchema = z.object({
  tenantId: z.uuid(),
});
export type ProvisionTenantPayload = z.infer<
  typeof ProvisionTenantPayloadSchema
>;

export const IngestPayloadSchema = z.object({
  tenantId: z.uuid(),
  dataSourceId: z.uuid(),
  runId: z.uuid(),
  documentIds: z.array(z.uuid()).optional(),
});
export type IngestPayload = z.infer<typeof IngestPayloadSchema>;

export const CrawlPayloadSchema = z.object({
  tenantId: z.uuid(),
  dataSourceId: z.uuid(),
  runId: z.uuid(),
});
export type CrawlPayload = z.infer<typeof CrawlPayloadSchema>;

export const EmbedPayloadSchema = z.object({
  tenantId: z.uuid(),
  documentId: z.uuid(),
  runId: z.uuid().optional(),
});
export type EmbedPayload = z.infer<typeof EmbedPayloadSchema>;
