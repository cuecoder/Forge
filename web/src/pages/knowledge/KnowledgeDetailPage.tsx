import { IconFiles } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function KnowledgeDetailPage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Knowledge base"
        description="Documents, data sources and ingestion status."
      />
      <EmptyState
        icon={<IconFiles size={28} />}
        title="Nothing here yet"
        description="Documents and data sources for this knowledge base will appear here."
      />
    </div>
  )
}
