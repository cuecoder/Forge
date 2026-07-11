import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { IconDotsVertical, IconLock, IconTool } from '@tabler/icons-react'
import type { Tool } from '@forge/contracts'
import { toolsApi } from '@/api/endpoints'
import type { Paginated } from '@/api/http'
import { qk } from '@/api/queryKeys'
import { AUTH_TYPE_LABELS } from '@/features/tools/lib'
import { useTableState } from '@/hooks/useTableState'
import { Badge } from '@/ui/components/Badge'
import { Button } from '@/ui/components/Button'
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
import { Switch } from '@/ui/components/Switch'
import { DataTable, TablePagination, type Column } from '@/ui/components/Table'
import { useToast } from '@/ui/components/Toast'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/ui/components/Tooltip'

export function ToolsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const table = useTableState()
  const [deleteTarget, setDeleteTarget] = useState<Tool | null>(null)

  const listKey = qk.tools.list(table.params)
  const listQuery = useQuery({
    queryKey: listKey,
    queryFn: () => toolsApi.list(table.params),
    placeholderData: keepPreviousData,
  })

  const toggleEnabled = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      toolsApi.update(id, { enabled }),
    onMutate: async ({ id, enabled }) => {
      await queryClient.cancelQueries({ queryKey: qk.tools.root })
      const previous = queryClient.getQueryData<Paginated<Tool>>(listKey)
      queryClient.setQueryData<Paginated<Tool>>(listKey, (old) =>
        old
          ? {
              ...old,
              items: old.items.map((tool) =>
                tool.id === id ? { ...tool, enabled } : tool
              ),
            }
          : old
      )
      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(listKey, context.previous)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.tools.root })
    },
  })

  const deleteTool = useMutation({
    mutationFn: (id: string) => toolsApi.remove(id),
    onSuccess: () => {
      toast('Tool deleted', 'success')
      setDeleteTarget(null)
      void queryClient.invalidateQueries({ queryKey: qk.tools.root })
    },
  })

  const columns: Column<Tool>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (tool) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-fg-primary">{tool.displayName}</span>
          <span className="truncate font-mono text-xs text-fg-tertiary">{tool.name}</span>
        </div>
      ),
    },
    {
      key: 'endpoint',
      header: 'Endpoint',
      cell: (tool) => (
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="default" className="shrink-0 font-mono uppercase">
            {tool.method}
          </Badge>
          <span className="max-w-[320px] truncate font-mono text-sm text-fg-secondary">
            {tool.urlTemplate}
          </span>
        </div>
      ),
    },
    {
      key: 'auth',
      header: 'Auth',
      width: '110px',
      cell: (tool) => <Badge variant="default">{AUTH_TYPE_LABELS[tool.auth.type]}</Badge>,
    },
    {
      key: 'secrets',
      header: 'Secrets',
      width: '80px',
      cell: (tool) =>
        tool.hasSecrets ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex text-fg-tertiary">
                <IconLock size={16} />
              </span>
            </TooltipTrigger>
            <TooltipContent>Secrets configured</TooltipContent>
          </Tooltip>
        ) : (
          <span aria-hidden="true" className="text-fg-tertiary">
            &mdash;
          </span>
        ),
    },
    {
      key: 'enabled',
      header: 'Enabled',
      width: '90px',
      cell: (tool) => (
        <Switch
          checked={tool.enabled}
          onCheckedChange={(enabled) => toggleEnabled.mutate({ id: tool.id, enabled })}
          aria-label={tool.enabled ? `Disable ${tool.displayName}` : `Enable ${tool.displayName}`}
        />
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '56px',
      align: 'right',
      cell: (tool) => (
        <DropdownMenu>
          <DropdownMenuTrigger>
            <button
              type="button"
              aria-label={`Actions for ${tool.displayName}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-pill text-fg-tertiary transition-colors duration-100 hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-focus"
            >
              <IconDotsVertical size={16} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => navigate(`/tools/${tool.id}/edit`)}>
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate(`/tools/${tool.id}/edit?tab=test`)}>
              Test
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuDestructiveItem onSelect={() => setDeleteTarget(tool)}>
              Delete
            </DropdownMenuDestructiveItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ]

  const emptyState = (
    <div className="flex flex-col items-center">
      <EmptyState
        icon={<IconTool size={28} />}
        title="No tools yet"
        description="Build a tool from scratch or start from the connector catalog."
      />
      <div className="-mt-12 flex items-center gap-3 pb-2">
        <Button variant="ghost" onClick={() => navigate('/tools/catalog')}>
          Browse catalog
        </Button>
        <Button variant="primary" onClick={() => navigate('/tools/new')}>
          New tool
        </Button>
      </div>
    </div>
  )

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-6 px-6 py-6">
        <PageHeader
          title="Tools"
          description="HTTP tools your agents can call during a conversation."
          action={
            <div className="flex items-center gap-3">
              <Button variant="ghost" onClick={() => navigate('/tools/catalog')}>
                Browse catalog
              </Button>
              <Button variant="brand" onClick={() => navigate('/tools/new')}>
                New tool
              </Button>
            </div>
          }
        />
        <DataTable
          columns={columns}
          data={listQuery.data?.items ?? []}
          isLoading={listQuery.isPending}
          rowKey={(tool) => tool.id}
          emptyState={emptyState}
          footer={
            listQuery.data && listQuery.data.total > listQuery.data.pageSize ? (
              <TablePagination
                page={table.page}
                pageSize={table.pageSize}
                total={listQuery.data.total}
                onPageChange={table.setPage}
              />
            ) : undefined
          }
        />
      </div>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete tool"
        description={
          deleteTarget
            ? `"${deleteTarget.displayName}" will be removed from every agent that uses it. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleteTool.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteTool.mutate(deleteTarget.id)
        }}
      />
    </TooltipProvider>
  )
}
