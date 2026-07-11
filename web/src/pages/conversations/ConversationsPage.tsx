import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { agentsApi, conversationsApi } from '@/api/endpoints'
import type { ConversationListParams } from '@/api/endpoints/conversations'
import { qk } from '@/api/queryKeys'
import {
  ALL_FILTER,
  ConversationFilters,
  type SourceFilter,
} from '@/features/conversations/ConversationFilters'
import { ConversationsTable } from '@/features/conversations/ConversationsTable'
import { useDebouncedValue } from '@/hooks/useDebounce'
import { useTableState } from '@/hooks/useTableState'
import { PageHeader } from '@/ui/components/PageHeader'

const AGENT_PARAM = 'agent'
const SOURCE_PARAM = 'source'
const DEFAULT_SORT = 'lastMessageAt'

/** First page of agents, shared by the filter dropdown and name lookups. */
const AGENTS_PAGE_PARAMS = { page: 1, pageSize: 100 }

export function ConversationsPage() {
  const table = useTableState()
  const [searchParams, setSearchParams] = useSearchParams()

  const agentId = searchParams.get(AGENT_PARAM) ?? ALL_FILTER
  const rawSource = searchParams.get(SOURCE_PARAM)
  const source: SourceFilter =
    rawSource === 'admin' || rawSource === 'widget' ? rawSource : ALL_FILTER

  const setFilter = (key: string, value: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value === ALL_FILTER) next.delete(key)
        else next.set(key, value)
        next.delete('page')
        return next
      },
      { replace: true }
    )
  }

  // Search input is local state, debounced into the URL-backed query param.
  const [search, setSearch] = useState(table.q)
  const debouncedSearch = useDebouncedValue(search, 300)
  useEffect(() => {
    if (debouncedSearch !== table.q) table.setQuery(debouncedSearch)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch])

  // Default ordering is newest activity first until the user picks a sort.
  const sort = table.sort ?? DEFAULT_SORT
  const order = table.sort ? table.order : 'desc'

  const listParams = useMemo<ConversationListParams>(
    () => ({
      page: table.page,
      pageSize: table.pageSize,
      sort,
      order,
      q: table.q || undefined,
      agentId: agentId === ALL_FILTER ? undefined : agentId,
      source: source === ALL_FILTER ? undefined : source,
    }),
    [table.page, table.pageSize, sort, order, table.q, agentId, source]
  )

  const conversationsQuery = useQuery({
    queryKey: qk.conversations.list(listParams),
    queryFn: () => conversationsApi.list(listParams),
    placeholderData: keepPreviousData,
  })

  const agentsQuery = useQuery({
    queryKey: qk.agents.list(AGENTS_PAGE_PARAMS),
    queryFn: () => agentsApi.list(AGENTS_PAGE_PARAMS),
  })

  const agents = useMemo(() => agentsQuery.data?.items ?? [], [agentsQuery.data])
  const agentNameById = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent.name])),
    [agents]
  )

  const result = conversationsQuery.data

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <PageHeader
        title="Conversations"
        description="Every conversation across your agents"
      />

      <ConversationFilters
        agents={agents}
        agentId={agentId}
        onAgentChange={(value) => setFilter(AGENT_PARAM, value)}
        source={source}
        onSourceChange={(value) => setFilter(SOURCE_PARAM, value)}
        search={search}
        onSearchChange={setSearch}
      />

      <ConversationsTable
        conversations={result?.items ?? []}
        agentNameById={agentNameById}
        isLoading={conversationsQuery.isPending}
        sort={sort}
        order={order}
        onSortChange={table.setSort}
        page={result?.page ?? table.page}
        pageSize={result?.pageSize ?? table.pageSize}
        total={result?.total ?? 0}
        onPageChange={table.setPage}
      />
    </div>
  )
}
