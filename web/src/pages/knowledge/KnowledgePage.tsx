import { useQuery } from '@tanstack/react-query'
import { IconBook2, IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { knowledgeApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { CreateKbDialog } from '@/features/knowledge/CreateKbDialog'
import { KbCard } from '@/features/knowledge/KbCard'
import { Button } from '@/ui/components/Button'
import { Card } from '@/ui/components/Card'
import { EmptyState } from '@/ui/components/EmptyState'
import { PageHeader } from '@/ui/components/PageHeader'
import { Skeleton } from '@/ui/components/Skeleton'

const GRID_CLASSES = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'

export function KnowledgePage() {
  const [createOpen, setCreateOpen] = useState(false)

  const listQuery = useQuery({
    queryKey: qk.kb.list(),
    queryFn: () => knowledgeApi.list({ pageSize: 100 }),
  })

  const items = listQuery.data?.items ?? []
  const isEmpty = !listQuery.isPending && items.length === 0

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Knowledge"
        description="Knowledge bases your agents can search when answering."
        action={
          !isEmpty ? (
            <Button variant="brand" onClick={() => setCreateOpen(true)}>
              <IconPlus size={16} />
              New knowledge base
            </Button>
          ) : undefined
        }
      />

      {listQuery.isPending && (
        <div className={GRID_CLASSES}>
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index}>
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-3 h-3 w-full" />
              <Skeleton className="mt-2 h-3 w-4/5" />
              <Skeleton className="mt-6 h-3 w-1/2" />
            </Card>
          ))}
        </div>
      )}

      {isEmpty && (
        <EmptyState
          icon={<IconBook2 size={28} />}
          title="No knowledge bases yet"
          description="Create a knowledge base and add documents to ground your agents' answers."
          action={{ label: 'New knowledge base', onClick: () => setCreateOpen(true) }}
        />
      )}

      {items.length > 0 && (
        <div className={GRID_CLASSES}>
          {items.map((kb) => (
            <KbCard key={kb.id} kb={kb} />
          ))}
        </div>
      )}

      <CreateKbDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  )
}
