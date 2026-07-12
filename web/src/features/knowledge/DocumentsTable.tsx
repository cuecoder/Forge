import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { IconDots, IconFileText, IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import type { Document, DocumentStatus } from '@forge/contracts'
import { documentsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { useTableState } from '@/hooks/useTableState'
import { formatBytes, formatRelativeTime } from '@/lib/format'
import { ConfirmDialog } from '@/ui/components/Dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuDestructiveItem,
  DropdownMenuTrigger,
} from '@/ui/components/DropdownMenu'
import { EmptyState } from '@/ui/components/EmptyState'
import { DataTable, TablePagination, type Column } from '@/ui/components/Table'
import { useToast } from '@/ui/components/Toast'
import { DocumentStatusBadge } from './DocumentStatusBadge'

const ACTIVE_STATUSES: ReadonlySet<DocumentStatus> = new Set([
  'pending',
  'extracting',
  'chunking',
  'embedding',
])

const MIME_LABELS: Record<string, string> = {
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/msword': 'DOC',
  'text/html': 'HTML',
  'text/plain': 'Text',
  'text/markdown': 'Markdown',
  'application/json': 'JSON',
  'text/csv': 'CSV',
}

function mimeLabel(mimeType: string): string {
  const known = MIME_LABELS[mimeType]
  if (known) return known
  const subtype = mimeType.split('/')[1] ?? mimeType
  return subtype.replace(/^x-/, '').toUpperCase()
}

interface DocumentsTableProps {
  kbId: string
}

export function DocumentsTable({ kbId }: DocumentsTableProps) {
  const table = useTableState()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [deleteTarget, setDeleteTarget] = useState<Document | null>(null)

  const documentsQuery = useQuery({
    queryKey: qk.kb.documents(kbId, table.params),
    queryFn: () => documentsApi.listByKb(kbId, table.params),
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      query.state.data?.items.some((doc) => ACTIVE_STATUSES.has(doc.status))
        ? 4000
        : false,
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentsApi.remove(id),
    onSuccess: () => {
      toast('Document deleted', 'success')
      setDeleteTarget(null)
      void queryClient.invalidateQueries({ queryKey: qk.kb.root })
    },
  })

  const columns: Column<Document>[] = [
    {
      key: 'title',
      header: 'Title',
      sortable: true,
      cell: (doc) => (
        <div className="flex min-w-0 max-w-[360px] flex-col py-2">
          <span className="truncate font-medium text-fg-primary">{doc.title}</span>
          <span className="truncate text-xs text-fg-tertiary">{doc.sourceUri}</span>
        </div>
      ),
    },
    {
      key: 'mimeType',
      header: 'Type',
      width: '110px',
      cell: (doc) => (
        <span className="text-sm text-fg-secondary">{mimeLabel(doc.mimeType)}</span>
      ),
    },
    {
      key: 'sizeBytes',
      header: 'Size',
      width: '100px',
      cell: (doc) => (
        <span className="text-sm text-fg-secondary">
          {doc.sizeBytes === null ? '—' : formatBytes(doc.sizeBytes)}
        </span>
      ),
    },
    {
      key: 'chunkCount',
      header: 'Chunks',
      width: '90px',
      align: 'right',
      cell: (doc) => (
        <span className="text-sm text-fg-secondary">
          {doc.chunkCount.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '130px',
      cell: (doc) => <DocumentStatusBadge status={doc.status} error={doc.error} />,
    },
    {
      key: 'createdAt',
      header: 'Added',
      sortable: true,
      width: '140px',
      cell: (doc) => (
        <span className="whitespace-nowrap text-sm text-fg-secondary">
          {formatRelativeTime(doc.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '56px',
      align: 'right',
      cell: (doc) => (
        <DropdownMenu>
          <DropdownMenuTrigger>
            <button
              type="button"
              aria-label={`Actions for ${doc.title}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-pill text-fg-tertiary transition-colors duration-100 hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-focus"
            >
              <IconDots size={16} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuDestructiveItem onSelect={() => setDeleteTarget(doc)}>
              <IconTrash size={14} />
              Delete
            </DropdownMenuDestructiveItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  const data = documentsQuery.data

  return (
    <>
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        isLoading={documentsQuery.isPending}
        rowKey={(doc) => doc.id}
        sort={table.sort}
        order={table.order}
        onSortChange={table.setSort}
        emptyState={
          <EmptyState
            icon={<IconFileText size={28} />}
            title="Upload documents to get started"
            description="Add files or connect a source from the sources tab to fill this knowledge base."
          />
        }
        footer={
          data && data.total > 0 ? (
            <TablePagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={table.setPage}
            />
          ) : undefined
        }
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete document"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" and its chunks will be removed from this knowledge base.`
            : undefined
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </>
  )
}
