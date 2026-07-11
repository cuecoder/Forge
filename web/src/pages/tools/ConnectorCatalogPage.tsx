import { IconPlugConnected } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ConnectorCatalogPage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Connector catalog"
        description="Ready-made integrations you can turn into tools in one step."
      />
      <EmptyState
        icon={<IconPlugConnected size={28} />}
        title="Catalog coming soon"
        description="Browse and install prebuilt connectors from here."
      />
    </div>
  )
}
