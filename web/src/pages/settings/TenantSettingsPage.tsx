import { IconBuilding } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function TenantSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Workspace"
        description="Workspace name, slug and other tenant-wide options."
      />
      <EmptyState
        icon={<IconBuilding size={28} />}
        title="Workspace settings"
        description="Tenant-wide configuration will live here."
      />
    </div>
  )
}
