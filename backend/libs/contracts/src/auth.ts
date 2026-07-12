import { z } from 'zod';
import {
  OkResponseSchema,
  TenantStatusSchema,
  UserRoleSchema,
  zSlug,
  zUuid,
} from './common';

export const LoginRequestSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const AuthUserSchema = z.object({
  id: zUuid,
  email: z.email(),
  name: z.string(),
  role: UserRoleSchema,
  tenantId: zUuid,
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const LoginResponseSchema = z.object({
  accessToken: z.string(),
  user: AuthUserSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const RefreshResponseSchema = z.object({
  accessToken: z.string(),
});
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>;

export const MeResponseSchema = z.object({
  user: AuthUserSchema,
  tenant: z.object({
    id: zUuid,
    name: z.string(),
    slug: zSlug,
    status: TenantStatusSchema,
  }),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const AcceptInviteRequestSchema = z.object({
  token: z.string(),
  name: z.string().min(1),
  password: z.string().min(8),
});
export type AcceptInviteRequest = z.infer<typeof AcceptInviteRequestSchema>;

export const LogoutResponseSchema = OkResponseSchema;
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;
