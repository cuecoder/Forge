import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  IconDots,
  IconMessage,
  IconPlus,
  IconRobot,
  IconSearch,
} from '@tabler/icons-react'
import type {
  Agent,
  AgentListResponse,
  CreateAgentRequest,
  LlmProvider,
} from '@forge/contracts'
import { agentsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { AgentStatusBadge } from '@/features/agents/AgentStatusBadge'
import { useDebouncedValue } from '@/hooks/useDebounce'
import { useTableState } from '@/hooks/useTableState'
import { formatRelativeTime } from '@/lib/format'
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
import { Input } from '@/ui/components/Input'
import { PageHeader } from '@/ui/components/PageHeader'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import { DataTable, TablePagination, type Column } from '@/ui/components/Table'
import { useToast } from '@/ui/components/Toast'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/ui/components/Tooltip'

const STATUS_FILTERS = ['all', 'draft', 'active', 'archived'] as const
type StatusFilter = (typeof STATUS_FILTERS)[number]

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  all: 'All statuses',
  draft: 'Draft',
  active: 'Active',
  archived: 'Archived',
}

const PROVIDER_LABELS: Record<LlmProvider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  ollama: 'Ollama',
}

function modelLabel(agent: Agent): string {
  const parts = [
    agent.provider ? PROVIDER_LABELS[agent.provider] : null,
    agent.model,
  ].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' · ') : 'Platform default'
}

function duplicatePayload(agent: Agent): CreateAgentRequest {
  return {
    name: `${agent.name} (copy)`,
    description: agent.description ?? undefined,
    systemPrompt: agent.systemPrompt,
    provider: agent.provider,
    model: agent.model,
    retrievalEnabled: agent.retrievalEnabled,
    retrievalTopK: agent.retrievalTopK,
    maxToolSteps: agent.maxToolSteps,
    knowledgeBaseIds: agent.knowledgeBaseIds,
    toolIds: agent.toolIds,
    status: agent.status,
  }
}

export function AgentsPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const table = useTableState()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawStatus = searchParams.get('status')
  const status: StatusFilter = STATUS_FILTERS.includes(rawStatus as StatusFilter)
    ? (rawStatus as StatusFilter)
    : 'all'

  const setStatus = (value: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value === 'all') next.delete('status')
        else next.set('status', value)
        next.delete('page')
        return next
      },
      { replace: true }
    )
  }

  const [search, setSearch] = useState(table.q)
  const debouncedSearch = useDebouncedValue(search)
  const { q, setQuery } = table
  useEffect(() => {
    if (debouncedSearch !== q) setQuery(debouncedSearch)
  }, [debouncedSearch, q, setQuery])

  const params = useMemo(
    () => ({
      ...table.params,
      status: status === 'all' ? undefined : status,
    }),
    [table.params, status]
  )

  const { data, isLoading } = useQuery({
    queryKey: qk.agents.list(params),
    queryFn: () => agentsApi.list(params),
    placeholderData: keepPreviousData,
  })

  const agents = data?.items ?? []
  const total = data?.total ?? 0

  const duplicateMutation = useMutation({
    mutationFn: (agent: Agent) => agentsApi.create(duplicatePayload(agent)),
    onSuccess: (created) => {
      toast(`Duplicated as "${created.name}"`, 'success')
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
    },
  })

  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null)

  const deleteMutation = useMutation({
    mutationFn: (id: string) => agentsApi.remove(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: qk.agents.root })
      const listFilter = { queryKey: qk.agents.list() }
      const previous = queryClient.getQueriesData<AgentListResponse>(listFilter)
      queryClient.setQueriesData<AgentListResponse>(listFilter, (old) =>
        old
          ? {
              ...old,
              items: old.items.filter((agent) => agent.id !== id),
              total: Math.max(0, old.total - 1),
            }
          : old
      )
      return { previous }
    },
    onError: (_error, _id, context) => {
      context?.previous.forEach(([key, value]) => {
        queryClient.setQueryData(key, value)
      })
    },
    onSuccess: () => {
      toast('Agent deleted', 'success')
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: qk.agents.root })
    },
  })

  const columns = useMemo<Column<Agent>[]>(
    () => [
      {
        key: 'name',
        header: 'Name',
        sortable: true,
        cell: (agent) => (
          <div className="flex max-w-[360px] min-w-0 flex-col py-2">
            <span className="truncate font-medium text-fg-primary">{agent.name}</span>
            {agent.description && (
              <span className="truncate text-sm text-fg-secondary">
                {agent.description}
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'model',
        header: 'Model',
        width: '200px',
        cell: (agent) => (
          <span className="text-sm text-fg-secondary">{modelLabel(agent)}</span>
        ),
      },
      {
        key: 'knowledge',
        header: 'Knowledge',
        width: '110px',
        cell: (agent) => <Badge>{agent.knowledgeBaseIds.length}</Badge>,
      },
      {
        key: 'tools',
        header: 'Tools',
        width: '90px',
        cell: (agent) => <Badge>{agent.toolIds.length}</Badge>,
      },
      {
        key: 'status',
        header: 'Status',
        width: '110px',
        cell: (agent) => <AgentStatusBadge status={agent.status} />,
      },
      {
        key: 'lastRunAt',
        header: 'Last run',
        sortable: true,
        width: '140px',
        cell: (agent) => (
          <span className="text-sm text-fg-tertiary">
            {agent.lastRunAt ? formatRelativeTime(agent.lastRunAt) : '—'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: '',
        width: '100px',
        align: 'right',
        cell: (agent) => (
          <div
            className="flex items-center justify-end gap-1"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Open chat"
                    disabled={agent.status === 'draft'}
                    onClick={() => navigate(`/agent/${agent.id}`)}
                  >
                    <IconMessage size={16} />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {agent.status === 'draft' ? 'Not available for drafts' : 'Open chat'}
              </TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Agent actions"
                >
                  <IconDots size={16} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem
                  onSelect={() => navigate(`/agents/${agent.id}/edit`)}
                >
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => duplicateMutation.mutate(agent)}
                >
                  Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuDestructiveItem
                  onSelect={() => setDeleteTarget(agent)}
                >
                  Delete
                </DropdownMenuDestructiveItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [navigate, duplicateMutation]
  )

  const hasFilters = table.q !== '' || status !== 'all'
  const showOnboarding = !isLoading && total === 0 && !hasFilters

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-6 px-6 py-6">
        <PageHeader
          title="Agents"
          description="Build, publish, and manage the agents in your workspace."
          action={
            showOnboarding ? undefined : (
              <Button variant="brand" onClick={() => navigate('/agents/new')}>
                <IconPlus size={16} />
                New agent
              </Button>
            )
          }
        />

        <div className="flex items-center gap-3">
          <div className="relative w-72">
            <IconSearch
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-fg-tertiary"
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search agents"
              aria-label="Search agents"
              className="pl-9"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((value) => (
                <SelectItem key={value} value={value}>
                  {STATUS_FILTER_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <DataTable
          columns={columns}
          data={agents}
          isLoading={isLoading}
          rowKey={(agent) => agent.id}
          onRowClick={(agent) => navigate(`/agents/${agent.id}/edit`)}
          sort={table.sort}
          order={table.order}
          onSortChange={table.setSort}
          emptyState={
            hasFilters ? (
              <EmptyState
                icon={<IconRobot size={28} />}
                title="No matching agents"
                description="Try a different search or status filter."
              />
            ) : (
              <EmptyState
                icon={<IconRobot size={28} />}
                title="No agents yet"
                description="Create your first agent and connect it to your knowledge and tools."
                action={{ label: 'New agent', onClick: () => navigate('/agents/new') }}
              />
            )
          }
          footer={
            total > 0 ? (
              <TablePagination
                page={table.page}
                pageSize={table.pageSize}
                total={total}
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
        title="Delete agent"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" and its configuration will be permanently removed.`
            : undefined
        }
        confirmLabel="Delete"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget.id)
            setDeleteTarget(null)
          }
        }}
      />
    </TooltipProvider>
  )
}
