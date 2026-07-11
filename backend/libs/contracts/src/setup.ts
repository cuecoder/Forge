import { z } from 'zod';
import { AuthUserSchema } from './auth';
import { TenantStatusSchema, zSlug, zUuid } from './common';

export const SetupStatusResponseSchema = z.object({
  needsSetup: z.boolean(),
});
export type SetupStatusResponse = z.infer<typeof SetupStatusResponseSchema>;

export const SetupRequestSchema = z.object({
  adminName: z.string().min(1),
  email: z.email(),
  password: z.string().min(8),
  tenantName: z.string().min(1),
  tenantSlug: zSlug,
});
export type SetupRequest = z.infer<typeof SetupRequestSchema>;

export const SetupResponseSchema = z.object({
  accessToken: z.string(),
  user: AuthUserSchema,
  tenant: z.object({
    id: zUuid,
    slug: zSlug,
    status: TenantStatusSchema,
  }),
});
export type SetupResponse = z.infer<typeof SetupResponseSchema>;
