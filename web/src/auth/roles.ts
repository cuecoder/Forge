import type { UserRole } from '@forge/contracts'
import { useAuth } from './useAuth'

export type Permission =
  | 'team.manage'
  | 'settings.providers'
  | 'settings.tenant'
  | 'agents.write'
  | 'agents.delete'
  | 'tools.write'
  | 'kb.write'
  | 'conversations.delete'

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  owner: [
    'team.manage',
    'settings.providers',
    'settings.tenant',
    'agents.write',
    'agents.delete',
    'tools.write',
    'kb.write',
    'conversations.delete',
  ],
  admin: [
    'team.manage',
    'settings.providers',
    'agents.write',
    'agents.delete',
    'tools.write',
    'kb.write',
    'conversations.delete',
  ],
  // Members get read + chat only.
  member: [],
}

export function can(
  role: UserRole | null | undefined,
  permission: Permission,
): boolean {
  if (!role) return false
  return ROLE_PERMISSIONS[role].includes(permission)
}

export function useCan(permission: Permission): boolean {
  const { user } = useAuth()
  return can(user?.role, permission)
}
