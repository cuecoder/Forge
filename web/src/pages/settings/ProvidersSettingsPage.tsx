import { IconCpu } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ProvidersSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Providers"
        description="Model providers, default models and API keys."
      />
      <EmptyState
        icon={<IconCpu size={28} />}
        title="Provider settings"
        description="Configure providers and pick default models from here."
      />
    </div>
  )
}
