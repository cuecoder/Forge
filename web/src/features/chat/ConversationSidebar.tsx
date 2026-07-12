import { useQuery } from '@tanstack/react-query'
import { IconMessageCircle, IconPlus } from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import type { Conversation } from '@forge/contracts'
import { conversationsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { formatDate, formatRelativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/ui/components/Button'
import { EmptyState } from '@/ui/components/EmptyState'
import { Skeleton } from '@/ui/components/Skeleton'

interface ConversationSidebarProps {
  agentId: string
  activeConversationId?: string
}

function dayLabel(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const dateString = date.toDateString()
  if (dateString === now.toDateString()) return 'Today'
  if (dateString === new Date(now.getTime() - 86_400_000).toDateString()) {
    return 'Yesterday'
  }
  return formatDate(iso)
}

function groupByDay(conversations: Conversation[]) {
  const groups: { label: string; items: Conversation[] }[] = []
  for (const conversation of conversations) {
    const label = dayLabel(conversation.lastMessageAt ?? conversation.createdAt)
    const last = groups[groups.length - 1]
    if (last && last.label === label) {
      last.items.push(conversation)
    } else {
      groups.push({ label, items: [conversation] })
    }
  }
  return groups
}

/** Day-grouped list of this agent's conversations with a new-chat action. */
export function ConversationSidebar({
  agentId,
  activeConversationId,
}: ConversationSidebarProps) {
  const navigate = useNavigate()

  const listQuery = useQuery({
    queryKey: qk.conversations.list({ agentId }),
    queryFn: () => conversationsApi.list({ agentId, pageSize: 50 }),
  })

  const conversations = listQuery.data?.items ?? []
  const groups = groupByDay(conversations)

  return (
    <aside className="flex w-72 shrink-0 flex-col overflow-hidden border-r border-border bg-surface-sidebar">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <span className="text-sm font-medium text-fg-primary">Conversations</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label="New conversation"
          onClick={() => navigate(`/agent/${agentId}`)}
        >
          <IconPlus size={16} />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        {listQuery.isLoading ? (
          <div className="flex flex-col gap-2 px-2 pt-1">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <EmptyState
            icon={<IconMessageCircle size={22} />}
            title="No conversations yet"
            description="Start a chat and it will show up here."
          />
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <p className="px-2 text-xs font-medium text-fg-tertiary">{group.label}</p>
                {group.items.map((conversation) => {
                  const isActive = conversation.id === activeConversationId
                  return (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => navigate(`/agent/${agentId}/c/${conversation.id}`)}
                      className={cn(
                        'flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-2 text-left',
                        'transition-colors duration-100',
                        'focus-visible:outline-none focus-visible:shadow-focus',
                        isActive ? 'bg-brand-muted' : 'hover:bg-surface-raised',
                      )}
                    >
                      <span
                        className={cn(
                          'w-full truncate text-sm font-medium',
                          isActive ? 'text-fg-brand' : 'text-fg-primary',
                        )}
                      >
                        {conversation.title || 'New conversation'}
                      </span>
                      <span className="text-xs text-fg-tertiary">
                        {formatRelativeTime(
                          conversation.lastMessageAt ?? conversation.createdAt,
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
