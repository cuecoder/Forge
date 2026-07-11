import { Link, useParams } from 'react-router-dom'
import { IconChevronLeft, IconMessageCircle } from '@tabler/icons-react'
import { EmptyState } from '@/ui/components/EmptyState'

export function AgentChatPage() {
  const { agentId } = useParams<{ agentId: string; conversationId?: string }>()

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-white">
      {/* Chat top bar — this page owns it; the layout renders no header. */}
      <div className="flex h-[52px] shrink-0 items-center gap-3 border-b border-border bg-white px-6">
        <Link
          to="/agents"
          className="flex items-center gap-1 text-sm font-medium text-fg-secondary transition-colors duration-100 hover:text-fg-primary"
        >
          <IconChevronLeft size={14} />
          Agents
        </Link>
        <span className="text-sm text-fg-tertiary">/</span>
        <span className="truncate text-sm font-semibold text-fg-primary">Chat</span>
      </div>

      <div className="flex flex-1 items-center justify-center">
        <EmptyState
          icon={<IconMessageCircle size={28} />}
          title="Chat"
          description={
            agentId
              ? 'The conversation surface for this agent will live here.'
              : 'Pick an agent to start chatting.'
          }
        />
      </div>
    </div>
  )
}
