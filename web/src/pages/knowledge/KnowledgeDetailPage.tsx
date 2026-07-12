import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconBook2,
  IconDots,
  IconLoader2,
  IconPencil,
  IconTrash,
} from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { knowledgeApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { CreateKbDialog } from '@/features/knowledge/CreateKbDialog'
import { DocumentsTable } from '@/features/knowledge/DocumentsTable'
import { SourcesList } from '@/features/knowledge/SourcesList'
import { Card } from '@/ui/components/Card'
import { ConfirmDialog } from '@/ui/components/Dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuDestructiveItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/ui/components/DropdownMenu'
import { EmptyState } from '@/ui/components/EmptyState'
import { PageHeader } from '@/ui/components/PageHeader'
import { Skeleton } from '@/ui/components/Skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/ui/components/Tabs'
import { useToast } from '@/ui/components/Toast'

export function KnowledgeDetailPage() {
  const { kbId = '' } = useParams<{ kbId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const kbQuery = useQuery({
    queryKey: qk.kb.detail(kbId),
    queryFn: () => knowledgeApi.get(kbId),
    enabled: kbId !== '',
  })

  const ingestionQuery = useQuery({
    queryKey: qk.kb.ingestion(kbId),
    queryFn: () => knowledgeApi.ingestionStatus(kbId),
    enabled: kbId !== '',
    refetchInterval: (query) =>
      (query.state.data?.activeRuns.length ?? 0) > 0 ? 4000 : false,
    meta: { silentError: true },
  })

  const deleteMutation = useMutation({
    mutationFn: () => knowledgeApi.remove(kbId),
    onSuccess: () => {
      toast('Knowledge base deleted', 'success')
      setDeleteOpen(false)
      void queryClient.invalidateQueries({ queryKey: qk.kb.root })
      navigate('/knowledge')
    },
  })

  const kb = kbQuery.data

  if (kbQuery.isPending) {
    return (
      <div className="flex flex-col gap-6 px-6 py-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-6 w-64 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-10 w-full max-w-md" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!kb) {
    return (
      <div className="flex flex-col gap-6 px-6 py-6">
        <EmptyState
          icon={<IconBook2 size={28} />}
          title="Knowledge base not found"
          description="It may have been deleted, or the link is wrong."
          action={{ label: 'Back to knowledge', onClick: () => navigate('/knowledge') }}
        />
      </div>
    )
  }

  const activeRuns = ingestionQuery.data?.activeRuns ?? []
  const documentsTotal = activeRuns.reduce((sum, run) => sum + run.documentsTotal, 0)
  const documentsDone = activeRuns.reduce((sum, run) => sum + run.documentsDone, 0)
  const documentsFailed = activeRuns.reduce((sum, run) => sum + run.documentsFailed, 0)

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title={kb.name}
        description={kb.description ?? undefined}
        action={
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                aria-label="Knowledge base actions"
                className="flex h-9 w-9 items-center justify-center rounded-pill border border-border-strong text-fg-secondary transition-colors duration-100 hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-focus"
              >
                <IconDots size={18} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                <IconPencil size={14} />
                Edit details
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuDestructiveItem onSelect={() => setDeleteOpen(true)}>
                <IconTrash size={14} />
                Delete knowledge base
              </DropdownMenuDestructiveItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      {activeRuns.length > 0 && (
        <Card className="flex items-center gap-3 border-brand/20 bg-brand-muted/40 px-4 py-3 hover:border-brand/20 hover:shadow-card">
          <IconLoader2 size={16} className="shrink-0 animate-pulse text-brand" />
          <p className="flex-1 text-sm text-fg-primary">
            Processing {documentsDone} of {documentsTotal}{' '}
            {documentsTotal === 1 ? 'document' : 'documents'}&hellip;
          </p>
          {documentsFailed > 0 && (
            <span className="shrink-0 text-xs text-danger">
              {documentsFailed} failed
            </span>
          )}
        </Card>
      )}

      <Tabs defaultValue="documents">
        <TabsList>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="sources">Sources</TabsTrigger>
        </TabsList>
        <TabsContent value="documents">
          <DocumentsTable kbId={kbId} />
        </TabsContent>
        <TabsContent value="sources">
          <SourcesList kbId={kbId} />
        </TabsContent>
      </Tabs>

      <CreateKbDialog open={editOpen} onOpenChange={setEditOpen} kb={kb} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete knowledge base"
        description={`This permanently deletes "${kb.name}", its documents, and its data sources. Agents using it will lose access.`}
        confirmLabel="Delete knowledge base"
        variant="danger"
        requireText={kb.name}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  )
}
