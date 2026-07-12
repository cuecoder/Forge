import { z } from 'zod';
import {
  paginated,
  ProvisioningStepSchema,
  TenantStatusSchema,
  zSlug,
  zUuid,
} from './common';

export const TenantSchema = z.object({
  id: zUuid,
  name: z.string(),
  slug: zSlug,
  status: TenantStatusSchema,
  provisioningStep: ProvisioningStepSchema.optional(),
  provisioningError: z.string().nullable().optional(),
  createdAt: z.iso.datetime(),
});
export type Tenant = z.infer<typeof TenantSchema>;

export const CreateTenantRequestSchema = z.object({
  name: z.string().min(1),
  slug: zSlug,
});
export type CreateTenantRequest = z.infer<typeof CreateTenantRequestSchema>;

export const UpdateTenantRequestSchema = z
  .object({
    name: z.string().min(1),
  })
  .partial();
export type UpdateTenantRequest = z.infer<typeof UpdateTenantRequestSchema>;

export const TenantListResponseSchema = paginated(TenantSchema);
export type TenantListResponse = z.infer<typeof TenantListResponseSchema>;
