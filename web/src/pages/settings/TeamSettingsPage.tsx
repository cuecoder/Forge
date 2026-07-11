import { IconUsers } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function TeamSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Team"
        description="Members, roles and pending invites."
      />
      <EmptyState
        icon={<IconUsers size={28} />}
        title="Team management"
        description="Invite teammates and manage their roles from here."
      />
    </div>
  )
}
