import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  IconArrowUpRight,
  IconDots,
  IconMessages,
  IconTrash,
} from '@tabler/icons-react'
import { conversationsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { useCan } from '@/auth/roles'
import { formatRelativeTime } from '@/lib/format'
import { Badge } from '@/ui/components/Badge'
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
import { DataTable, TablePagination, type Column } from '@/ui/components/Table'
import { useToast } from '@/ui/components/Toast'
import type { Conversation } from '@forge/contracts'

interface ConversationsTableProps {
  conversations: Conversation[]
  /** Fallback for rows whose `agentName` is not denormalized. */
  agentNameById: ReadonlyMap<string, string>
  isLoading: boolean
  sort: string
  order: 'asc' | 'desc'
  onSortChange: (key: string) => void
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

const SOURCE_LABELS = { admin: 'Admin', widget: 'Widget' } as const

export function SourceBadge({ source }: { source: Conversation['source'] }) {
  return (
    <Badge variant={source === 'widget' ? 'invited' : 'default'}>
      {SOURCE_LABELS[source]}
    </Badge>
  )
}

export function ConversationsTable({
  conversations,
  agentNameById,
  isLoading,
  sort,
  order,
  onSortChange,
  page,
  pageSize,
  total,
  onPageChange,
}: ConversationsTableProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const canDelete = useCan('conversations.delete')
  const [pendingDelete, setPendingDelete] = useState<Conversation | null>(null)

  const deleteMutation = useMutation({
    mutationFn: (id: string) => conversationsApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.conversations.root })
      toast('Conversation deleted', 'success')
      setPendingDelete(null)
    },
  })

  const columns: Column<Conversation>[] = [
    {
      key: 'agent',
      header: 'Agent',
      width: '200px',
      cell: (row) => (
        <span className="font-medium text-fg-primary">
          {row.agentName ?? agentNameById.get(row.agentId) ?? '—'}
        </span>
      ),
    },
    {
      key: 'title',
      header: 'Title',
      cell: (row) =>
        row.title ? (
          <span className="block max-w-[360px] truncate">{row.title}</span>
        ) : (
          <span className="text-fg-tertiary">Untitled conversation</span>
        ),
    },
    {
      key: 'source',
      header: 'Source',
      width: '110px',
      cell: (row) => <SourceBadge source={row.source} />,
    },
    {
      key: 'messageCount',
      header: 'Messages',
      width: '110px',
      sortable: true,
      cell: (row) => (
        <span className="text-fg-secondary">{row.messageCount.toLocaleString()}</span>
      ),
    },
    {
      key: 'lastMessageAt',
      header: 'Last activity',
      width: '150px',
      sortable: true,
      cell: (row) => (
        <span className="text-fg-secondary">
          {formatRelativeTime(row.lastMessageAt ?? row.createdAt) || '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      width: '48px',
      align: 'right',
      cell: (row) => (
        <DropdownMenu>
          <DropdownMenuTrigger>
            <button
              type="button"
              aria-label="Conversation actions"
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              className="inline-flex h-7 w-7 items-center justify-center rounded-pill text-fg-tertiary transition-colors duration-100 hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-focus"
            >
              <IconDots size={16} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => navigate(`/conversations/${row.id}`)}>
              <IconArrowUpRight size={14} className="text-fg-secondary" />
              Open
            </DropdownMenuItem>
            {canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuDestructiveItem onSelect={() => setPendingDelete(row)}>
                  <IconTrash size={14} />
                  Delete
                </DropdownMenuDestructiveItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  return (
    <>
      <DataTable
        columns={columns}
        data={conversations}
        isLoading={isLoading}
        rowKey={(row) => row.id}
        onRowClick={(row) => navigate(`/conversations/${row.id}`)}
        sort={sort}
        order={order}
        onSortChange={onSortChange}
        emptyState={
          <EmptyState
            icon={<IconMessages size={28} />}
            title="No conversations yet"
            description="Conversations will appear here once people start talking to your agents."
          />
        }
        footer={
          total > 0 ? (
            <TablePagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={onPageChange}
            />
          ) : undefined
        }
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title="Delete conversation"
        description={`This permanently deletes "${
          pendingDelete?.title || 'Untitled conversation'
        }" and its full transcript. This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id)
        }}
      />
    </>
  )
}
