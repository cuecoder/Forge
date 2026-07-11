import { IconUser } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ProfileSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Profile"
        description="Your name, email and password."
      />
      <EmptyState
        icon={<IconUser size={28} />}
        title="Profile settings"
        description="Account details and password management will live here."
      />
    </div>
  )
}
