import { IconSearch } from '@tabler/icons-react'
import { Input } from '@/ui/components/Input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import type { Agent, ConversationSource } from '@forge/contracts'

export type SourceFilter = ConversationSource | 'all'

/** Sentinel Select value meaning "no filter" (Radix disallows empty values). */
export const ALL_FILTER = 'all'

interface ConversationFiltersProps {
  agents: Agent[]
  /** Selected agent id, or 'all'. */
  agentId: string
  onAgentChange: (agentId: string) => void
  source: SourceFilter
  onSourceChange: (source: SourceFilter) => void
  search: string
  onSearchChange: (value: string) => void
}

export function ConversationFilters({
  agents,
  agentId,
  onAgentChange,
  source,
  onSourceChange,
  search,
  onSearchChange,
}: ConversationFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select value={agentId} onValueChange={onAgentChange}>
        <SelectTrigger className="w-[220px]" aria-label="Filter by agent">
          <SelectValue placeholder="All agents" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_FILTER}>All agents</SelectItem>
          {agents.map((agent) => (
            <SelectItem key={agent.id} value={agent.id}>
              {agent.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={source}
        onValueChange={(value) => onSourceChange(value as SourceFilter)}
      >
        <SelectTrigger className="w-[160px]" aria-label="Filter by source">
          <SelectValue placeholder="All sources" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_FILTER}>All sources</SelectItem>
          <SelectItem value="admin">Admin</SelectItem>
          <SelectItem value="widget">Widget</SelectItem>
        </SelectContent>
      </Select>

      <div className="relative w-[260px]">
        <IconSearch
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-tertiary"
        />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by title…"
          aria-label="Search conversations"
          className="pl-8"
        />
      </div>
    </div>
  )
}
