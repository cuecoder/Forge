import { IconMessages } from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/ui/components/Badge'
import { Card, CardHeader } from '@/ui/components/Card'
import { EmptyState } from '@/ui/components/EmptyState'
import { formatRelativeTime } from '@/lib/format'
import type { Conversation } from '@forge/contracts'

interface RecentConversationsCardProps {
  conversations: Conversation[]
}

export function RecentConversationsCard({ conversations }: RecentConversationsCardProps) {
  const navigate = useNavigate()

  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader>
        <h2 className="text-md font-semibold text-fg-primary">Recent conversations</h2>
      </CardHeader>

      {conversations.length === 0 ? (
        <EmptyState
          icon={<IconMessages size={28} />}
          title="No conversations yet"
          description="Conversations will show up here once your agents start handling messages."
        />
      ) : (
        <ul className="-mx-3 flex flex-col">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <button
                type="button"
                onClick={() => navigate(`/conversations/${conversation.id}`)}
                className="flex w-full items-center gap-3 rounded-md px-3 py-3 text-left transition-colors duration-100 hover:bg-surface-raised focus-visible:outline-none focus-visible:shadow-focus"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-fg-primary">
                      {conversation.agentName ?? 'Unknown agent'}
                    </span>
                    <Badge variant="default">{conversation.source}</Badge>
                  </div>
                  <span className="truncate text-sm text-fg-secondary">
                    {conversation.title ?? 'Untitled conversation'}
                  </span>
                </div>
                <span className="shrink-0 text-xs text-fg-tertiary">
                  {formatRelativeTime(conversation.lastMessageAt ?? conversation.createdAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
