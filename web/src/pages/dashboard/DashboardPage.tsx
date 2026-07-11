import { IconLayoutGrid } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function DashboardPage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Dashboard"
        description="Activity and usage across your workspace."
      />
      <EmptyState
        icon={<IconLayoutGrid size={28} />}
        title="No activity yet"
        description="Stats will appear here once your agents start handling conversations."
      />
    </div>
  )
}
