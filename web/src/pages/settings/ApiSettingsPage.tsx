import { IconKey } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function ApiSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="API"
        description="Tokens and embed settings for programmatic access."
      />
      <EmptyState
        icon={<IconKey size={28} />}
        title="API settings"
        description="Public tokens and widget embed snippets will live here."
      />
    </div>
  )
}
