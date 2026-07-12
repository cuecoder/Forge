import type { AgentStatus } from '@forge/contracts'
import { Badge } from '@/ui/components/Badge'

const STATUS_CONFIG: Record<
  AgentStatus,
  { variant: 'active' | 'draft' | 'suspended'; label: string }
> = {
  active: { variant: 'active', label: 'Active' },
  draft: { variant: 'draft', label: 'Draft' },
  archived: { variant: 'suspended', label: 'Archived' },
}

export function AgentStatusBadge({ status }: { status: AgentStatus }) {
  const { variant, label } = STATUS_CONFIG[status]
  return <Badge variant={variant}>{label}</Badge>
}
