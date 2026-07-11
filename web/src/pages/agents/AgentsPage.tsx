import { useState, useMemo } from 'react'
import {
  IconPlus,
  IconSearch,
  IconFilter,
  IconChevronDown,
  IconDots,
  IconSend,
  IconPencil,
  IconTrash,
  IconCopy,
  IconRobot,
  IconArrowUp,
  IconArrowDown,
  IconMinus,
  IconHeadset,
  IconChartBar,
  IconCode,
  IconUserCheck,
  IconBriefcase,
  IconFileText,
  IconBug,
} from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/ui/components/Badge'
import { Button } from '@/ui/components/Button'
import { cn } from '@/lib/utils'

type AgentStatus = 'active' | 'draft' | 'error'
type SortDir = 'asc' | 'desc' | null
type SortKey = 'name' | 'model' | 'status' | 'tools' | 'lastRun' | 'createdAt'

interface Agent {
  id: string
  name: string
  description: string
  model: string
  provider: 'Anthropic' | 'OpenAI' | 'Ollama'
  status: AgentStatus
  tools: number
  kbs: number
  lastRun: string | null
  createdAt: string
  createdBy: string
  runs: number
}

const AGENTS: Agent[] = [
  {
    id: '1',
    name: 'Support Bot',
    description: 'Handles inbound customer queries using product KB and helpdesk APIs',
    model: 'claude-sonnet-4-6',
    provider: 'Anthropic',
    status: 'active',
    tools: 3,
    kbs: 2,
    lastRun: '2 min ago',
    createdAt: 'Jun 1, 2026',
    createdBy: 'Sahil M.',
    runs: 1284,
  },
  {
    id: '2',
    name: 'Data Analyst',
    description: 'Queries databases, generates structured reports from raw data',
    model: 'claude-opus-4-8',
    provider: 'Anthropic',
    status: 'draft',
    tools: 5,
    kbs: 1,
    lastRun: null,
    createdAt: 'Jun 10, 2026',
    createdBy: 'Alice C.',
    runs: 0,
  },
  {
    id: '3',
    name: 'Code Reviewer',
    description: 'Reviews PRs, flags security issues, suggests improvements',
    model: 'claude-sonnet-4-6',
    provider: 'Anthropic',
    status: 'error',
    tools: 2,
    kbs: 0,
    lastRun: '1 hr ago',
    createdAt: 'Jun 15, 2026',
    createdBy: 'Bob K.',
    runs: 47,
  },
  {
    id: '4',
    name: 'Onboarding Guide',
    description: 'Guides new users through platform setup with contextual help',
    model: 'claude-haiku-4-5',
    provider: 'Anthropic',
    status: 'active',
    tools: 1,
    kbs: 3,
    lastRun: '30 min ago',
    createdAt: 'Jun 18, 2026',
    createdBy: 'Sahil M.',
    runs: 392,
  },
  {
    id: '5',
    name: 'Sales Assistant',
    description: 'Qualifies leads, answers pricing questions, books demos',
    model: 'gpt-4o',
    provider: 'OpenAI',
    status: 'active',
    tools: 4,
    kbs: 2,
    lastRun: '5 min ago',
    createdAt: 'Jun 20, 2026',
    createdBy: 'Carla M.',
    runs: 881,
  },
  {
    id: '6',
    name: 'Legal Summariser',
    description: 'Extracts key clauses and risks from contract documents',
    model: 'claude-opus-4-8',
    provider: 'Anthropic',
    status: 'draft',
    tools: 0,
    kbs: 4,
    lastRun: null,
    createdAt: 'Jun 21, 2026',
    createdBy: 'Dev P.',
    runs: 0,
  },
  {
    id: '7',
    name: 'Log Analyser',
    description: 'Parses server logs, detects anomalies, generates incident reports',
    model: 'llama3:8b',
    provider: 'Ollama',
    status: 'active',
    tools: 2,
    kbs: 0,
    lastRun: '12 min ago',
    createdAt: 'Jun 22, 2026',
    createdBy: 'Alice C.',
    runs: 203,
  },
]

const STATUS_LABELS: Record<AgentStatus, string> = {
  active: 'Active',
  draft: 'Draft',
  error: 'Error',
}

const AGENT_ICONS = [
  { icon: IconHeadset,   color: 'text-[#F59E0B] bg-[#FFFBEB]' },
  { icon: IconChartBar,  color: 'text-[#0891B2] bg-[#ECFEFF]' },
  { icon: IconCode,      color: 'text-[#059669] bg-[#ECFDF5]' },
  { icon: IconUserCheck, color: 'text-[#D97706] bg-[#FFFBEB]' },
  { icon: IconBriefcase, color: 'text-[#DB2777] bg-[#FDF2F8]' },
  { icon: IconFileText,  color: 'text-[#7C3AED] bg-[#F5F3FF]' },
  { icon: IconBug,       color: 'text-[#DC2626] bg-[#FEF2F2]' },
]

const PROVIDER_COLORS: Record<string, string> = {
  Anthropic: 'text-[#6D4C41] bg-[#EFEBE9]',
  OpenAI: 'text-[#1B5E20] bg-[#E8F5E9]',
  Ollama: 'text-[#1A237E] bg-[#E8EAF6]',
}

const COL_HEADERS: { key: SortKey; label: string; width: string }[] = [
  { key: 'name', label: 'Name', width: 'w-[240px]' },
  { key: 'status', label: 'Status', width: 'w-[100px]' },
  { key: 'model', label: 'Model', width: 'w-[180px]' },
  { key: 'tools', label: 'Tools', width: 'w-[70px]' },
  { key: 'lastRun', label: 'Last Run', width: 'w-[120px]' },
  { key: 'createdAt', label: 'Created', width: 'w-[130px]' },
]

function SortIcon({ dir }: { dir: SortDir }) {
  if (dir === 'asc') return <IconArrowUp size={12} className="text-[#F59E0B] shrink-0" />
  if (dir === 'desc') return <IconArrowDown size={12} className="text-[#F59E0B] shrink-0" />
  return <IconMinus size={12} className="text-fg-tertiary/0 group-hover:text-fg-tertiary/60 shrink-0 transition-colors" />
}

function RunsBadge({ count }: { count: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-fg-tertiary">
      {count.toLocaleString()} runs
    </span>
  )
}

function ProviderPill({ provider }: { provider: string }) {
  return (
    <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', PROVIDER_COLORS[provider] ?? 'text-fg-tertiary bg-surface-raised')}>
      {provider}
    </span>
  )
}

function RowMenu({ onEdit, onDuplicate, onDelete }: {
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
        className="flex h-7 w-7 items-center justify-center rounded text-fg-tertiary hover:bg-surface-raised hover:text-fg-primary transition-colors"
      >
        <IconDots size={15} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 bottom-8 z-[9999] w-44 rounded-lg border border-border bg-white shadow-modal py-1">
            {[
              { icon: <IconPencil size={14} />, label: 'Edit', action: onEdit },
              { icon: <IconCopy size={14} />, label: 'Duplicate', action: onDuplicate },
            ].map((item) => (
              <button
                key={item.label}
                onClick={(e) => { e.stopPropagation(); item.action(); setOpen(false) }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-fg-primary hover:bg-surface-raised transition-colors"
              >
                <span className="text-fg-secondary">{item.icon}</span>
                {item.label}
              </button>
            ))}
            <div className="my-1 border-t border-border" />
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(); setOpen(false) }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-danger hover:bg-danger-bg transition-colors"
            >
              <IconTrash size={14} />
              Delete
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function AgentsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<AgentStatus | 'all'>('all')
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [filterOpen, setFilterOpen] = useState(false)

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : d === 'desc' ? null : 'asc'))
      if (sortDir === null) setSortKey('createdAt')
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const filtered = useMemo(() => {
    let rows = AGENTS.filter((a) => {
      const q = search.toLowerCase()
      const matchesSearch = !q || a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q) || a.model.toLowerCase().includes(q)
      const matchesStatus = statusFilter === 'all' || a.status === statusFilter
      return matchesSearch && matchesStatus
    })

    if (sortDir && sortKey) {
      rows = [...rows].sort((a, b) => {
        let av: string | number = ''
        let bv: string | number = ''
        if (sortKey === 'name') { av = a.name; bv = b.name }
        else if (sortKey === 'model') { av = a.model; bv = b.model }
        else if (sortKey === 'status') { av = a.status; bv = b.status }
        else if (sortKey === 'tools') { av = a.tools; bv = b.tools }
        else if (sortKey === 'lastRun') { av = a.lastRun ?? 'zzz'; bv = b.lastRun ?? 'zzz' }
        else if (sortKey === 'createdAt') { av = a.createdAt; bv = b.createdAt }
        if (av < bv) return sortDir === 'asc' ? -1 : 1
        if (av > bv) return sortDir === 'asc' ? 1 : -1
        return 0
      })
    }
    return rows
  }, [search, statusFilter, sortKey, sortDir])

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white">
      {/* Top toolbar */}
      <div className="flex items-center justify-between px-6 py-4 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-[15px] font-semibold text-fg-primary">Agents</h1>
          <span className="rounded-full bg-surface-raised px-2 py-0.5 text-xs font-medium text-fg-secondary">
            {AGENTS.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <IconSearch size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-tertiary pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search agents…"
              className="h-8 w-56 rounded-md border border-border bg-white pl-8 pr-3 text-sm text-fg-primary placeholder:text-fg-tertiary focus:outline-none focus:border-[#F59E0B] focus:shadow-focus transition-[border-color,box-shadow]"
            />
          </div>

          {/* Filter dropdown */}
          <div className="relative">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilterOpen((o) => !o)}
              className={cn('h-8 rounded-md', filterOpen || statusFilter !== 'all' ? 'border-[#F59E0B] text-[#F59E0B] bg-[#FFFBEB]' : '')}
            >
              <IconFilter size={13} />
              Filter
              {statusFilter !== 'all' && (
                <span className="ml-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F59E0B] text-[10px] text-white font-medium">
                  1
                </span>
              )}
            </Button>
            {filterOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setFilterOpen(false)} />
                <div className="absolute right-0 top-10 z-50 w-48 rounded-lg border border-border bg-white shadow-modal py-1.5">
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-fg-tertiary">Status</p>
                  {(['all', 'active', 'draft', 'error'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => { setStatusFilter(s); setFilterOpen(false) }}
                      className={cn(
                        'flex w-full items-center justify-between px-3 py-1.5 text-sm transition-colors',
                        statusFilter === s ? 'bg-[#FFFBEB] text-[#D97706] font-medium' : 'text-fg-primary hover:bg-surface-raised'
                      )}
                    >
                      {s === 'all' ? 'All statuses' : STATUS_LABELS[s]}
                      {statusFilter === s && <IconChevronDown size={12} className="rotate-[-90deg]" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <Button variant="primary" size="sm" className="h-8 rounded-md">
            <IconPlus size={13} />
            New Agent
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto px-6">
        <table className="w-full border-separate border-spacing-0 border border-border rounded-lg overflow-hidden">
          {/* Column headers */}
          <thead className="sticky top-0 z-10 bg-surface-page border-b border-border">
            <tr>
              {COL_HEADERS.map((col) => (
                <th
                  key={col.key}
                  onClick={() => handleSort(col.key)}
                  className={cn(
                    'group px-3 py-2.5 text-left cursor-pointer select-none',
                    col.width
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={cn(
                      'text-[11px] font-semibold uppercase tracking-wider transition-colors',
                      sortKey === col.key ? 'text-[#F59E0B]' : 'text-fg-tertiary group-hover:text-fg-secondary'
                    )}>
                      {col.label}
                    </span>
                    <SortIcon dir={sortKey === col.key ? sortDir : null} />
                  </div>
                </th>
              ))}

              {/* Runs */}
              <th className="w-[100px] px-3 py-2.5 text-left">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-tertiary">Runs</span>
              </th>

              {/* Created by */}
              <th className="w-[120px] px-3 py-2.5 text-left">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-tertiary">Created by</span>
              </th>

              {/* Actions */}
              <th className="w-12 pr-4" />
            </tr>
          </thead>

          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} className="py-20 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-surface-raised flex items-center justify-center">
                      <IconRobot size={20} className="text-fg-tertiary" />
                    </div>
                    <p className="text-sm font-medium text-fg-primary">No agents found</p>
                    <p className="text-xs text-fg-tertiary">Try adjusting your search or filters</p>
                  </div>
                </td>
              </tr>
            )}

            {filtered.map((agent, i) => {
              return (
                <tr
                  key={agent.id}
                  className="group border-b border-border/60 hover:bg-[#F5F5F5] transition-colors"
                >
                  {/* Name */}
                  <td className="px-3 py-3 w-[240px]">
                    <div className="flex items-center gap-2.5">
                      {(() => { const a = AGENT_ICONS[i % AGENT_ICONS.length]; const Icon = a.icon; return (
                        <div className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 ${a.color}`}>
                          <Icon size={15} />
                        </div>
                      ) })()}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-fg-primary truncate">{agent.name}</p>
                        <p className="text-xs text-fg-tertiary truncate max-w-[180px]">{agent.description}</p>
                      </div>
                    </div>
                  </td>

                  {/* Status */}
                  <td className="px-3 py-3 w-[100px]">
                    <Badge variant={agent.status}>{STATUS_LABELS[agent.status]}</Badge>
                  </td>

                  {/* Model */}
                  <td className="px-3 py-3 w-[180px]">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-mono text-fg-secondary">{agent.model}</span>
                      <ProviderPill provider={agent.provider} />
                    </div>
                  </td>

                  {/* Tools */}
                  <td className="px-3 py-3 w-[70px]">
                    <span className="text-sm text-fg-primary">{agent.tools}</span>
                    {agent.kbs > 0 && (
                      <span className="ml-1 text-xs text-fg-tertiary">+{agent.kbs}kb</span>
                    )}
                  </td>

                  {/* Last run */}
                  <td className="px-3 py-3 w-[120px]">
                    <span className="text-sm text-fg-secondary">{agent.lastRun ?? '—'}</span>
                  </td>

                  {/* Created */}
                  <td className="px-3 py-3 w-[130px]">
                    <span className="text-sm text-fg-secondary">{agent.createdAt}</span>
                  </td>

                  {/* Runs */}
                  <td className="px-3 py-3 w-[100px]">
                    <RunsBadge count={agent.runs} />
                  </td>

                  {/* Created by */}
                  <td className="px-3 py-3 w-[120px]">
                    <span className="text-sm text-fg-secondary">{agent.createdBy}</span>
                  </td>

                  {/* Actions */}
                  <td className="pr-4 py-3 w-16">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); if (agent.status !== 'draft') navigate(`/agent/${agent.id}`) }}
                        disabled={agent.status === 'draft'}
                        className={cn(
                          'flex h-7 w-7 items-center justify-center rounded transition-colors',
                          agent.status === 'draft'
                            ? 'text-[#D1D5DB] cursor-not-allowed'
                            : 'text-[#9CA3AF] hover:bg-[#FFFBEB] hover:text-[#F59E0B]'
                        )}
                        title={agent.status === 'draft' ? 'Chat unavailable for drafts' : 'Chat with agent'}
                      >
                        <IconSend size={14} />
                      </button>
                      <RowMenu
                        onEdit={() => {}}
                        onDuplicate={() => {}}
                        onDelete={() => {}}
                      />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

      </div>
    </div>
  )
}
