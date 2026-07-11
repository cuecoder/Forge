import { IconBook2 } from '@tabler/icons-react'
import { PageHeader } from '@/ui/components/PageHeader'
import { EmptyState } from '@/ui/components/EmptyState'

export function KnowledgePage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Knowledge"
        description="Knowledge bases your agents can search when answering."
      />
      <EmptyState
        icon={<IconBook2 size={28} />}
        title="No knowledge bases yet"
        description="Create a knowledge base and add documents to ground your agents."
      />
    </div>
  )
}
