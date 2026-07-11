import { IconTool } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ToolsPage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Tools"
        description="HTTP tools your agents can call during a conversation."
      />
      <EmptyState
        icon={<IconTool size={28} />}
        title="No tools yet"
        description="Build a tool from scratch or start from the connector catalog."
      />
    </div>
  )
}
