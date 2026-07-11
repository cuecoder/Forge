import { z } from 'zod';
import { UserRoleSchema, zUuid } from './common';

/** Roles assignable through team management ('owner' is reserved for the tenant creator). */
export const InviteRoleSchema = z.enum(['admin', 'member']);
export type InviteRole = z.infer<typeof InviteRoleSchema>;

export const TeamMemberSchema = z.object({
  id: zUuid,
  email: z.email(),
  name: z.string(),
  role: UserRoleSchema,
  status: z.enum(['active', 'invited']),
  lastLoginAt: z.iso.datetime().nullable().optional(),
  createdAt: z.iso.datetime(),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

export const UpdateUserRequestSchema = z.object({
  role: InviteRoleSchema.optional(),
  name: z.string().min(1).optional(),
});
export type UpdateUserRequest = z.infer<typeof UpdateUserRequestSchema>;

export const InviteSchema = z.object({
  id: zUuid,
  email: z.email(),
  role: InviteRoleSchema,
  invitedBy: zUuid.nullable(),
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type Invite = z.infer<typeof InviteSchema>;

export const CreateInviteRequestSchema = z.object({
  email: z.email(),
  role: InviteRoleSchema,
});
export type CreateInviteRequest = z.infer<typeof CreateInviteRequestSchema>;

export const InviteResponseSchema = InviteSchema.extend({
  /** Full invite token — returned exactly once at creation; only a hash is stored. */
  inviteToken: z.string(),
});
export type InviteResponse = z.infer<typeof InviteResponseSchema>;
