import type { UserRole } from '@forge/contracts'
import { Badge } from '@/ui/components/Badge'

const ROLES: Record<UserRole, { label: string; variant: 'active' | 'invited' | 'default' }> = {
  owner: { label: 'Owner', variant: 'active' },
  admin: { label: 'Admin', variant: 'invited' },
  member: { label: 'Member', variant: 'default' },
}

export function RoleBadge({ role }: { role: UserRole }) {
  const { label, variant } = ROLES[role]
  return <Badge variant={variant}>{label}</Badge>
}
