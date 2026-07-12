import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { IconSettings } from '@tabler/icons-react'
import { useNavigate, useParams } from 'react-router-dom'
import type { AgentStatus, Message } from '@forge/contracts'
import { agentsApi, conversationsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { useChatStream } from '@/hooks/useChatStream'
import { Composer } from '@/features/chat/Composer'
import { ConversationSidebar } from '@/features/chat/ConversationSidebar'
import { MessageList } from '@/features/chat/MessageList'
import { Badge } from '@/ui/components/Badge'
import { Button } from '@/ui/components/Button'
import { Skeleton } from '@/ui/components/Skeleton'

const statusBadge: Record<AgentStatus, { variant: 'active' | 'draft' | 'suspended'; label: string }> = {
  active: { variant: 'active', label: 'Active' },
  draft: { variant: 'draft', label: 'Draft' },
  archived: { variant: 'suspended', label: 'Archived' },
}

export function AgentChatPage() {
  const { agentId = '', conversationId } = useParams<{
    agentId: string
    conversationId?: string
  }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const agentQuery = useQuery({
    queryKey: qk.agents.detail(agentId),
    queryFn: () => agentsApi.get(agentId),
    enabled: Boolean(agentId),
  })
  const agent = agentQuery.data
  const agentName = agent?.name ?? 'Agent'

  const messagesQuery = useQuery({
    queryKey: qk.conversations.messages(conversationId ?? ''),
    queryFn: () => conversationsApi.messages(conversationId ?? ''),
    enabled: Boolean(conversationId),
  })

  // The just-sent user message, shown optimistically until the turn resolves
  // into the messages cache. Ref mirrors state for the stream callbacks.
  const [pendingUser, setPendingUser] = useState<Message | null>(null)
  const pendingUserRef = useRef<Message | null>(null)

  const clearPending = () => {
    pendingUserRef.current = null
    setPendingUser(null)
  }

  const chat = useChatStream({
    agentId,
    conversationId,
    onConversation: (cid) => {
      // First turn of a new conversation: seed its messages cache with the
      // pending user message, then swap the URL in place so a remount never
      // interrupts the running stream.
      const pending = pendingUserRef.current
      queryClient.setQueryData<Message[]>(qk.conversations.messages(cid), (old) => {
        const base = old ?? []
        return pending ? [...base, { ...pending, conversationId: cid }] : base
      })
      clearPending()
      void queryClient.invalidateQueries({ queryKey: qk.conversations.root })
      navigate(`/agent/${agentId}/c/${cid}`, { replace: true })
    },
    onComplete: (message) => {
      const pending = pendingUserRef.current
      queryClient.setQueryData<Message[]>(
        qk.conversations.messages(message.conversationId),
        (old) => {
          const base = old ?? []
          const additions = pending
            ? [{ ...pending, conversationId: message.conversationId }, message]
            : [message]
          return [...base, ...additions]
        },
      )
      clearPending()
    },
    // Fires after the failed turn's history refetch; the server-persisted
    // copy of the user message renders from the cache from here on.
    onError: () => {
      clearPending()
    },
  })

  // Switching conversations drops a pending message that belongs elsewhere.
  useEffect(() => {
    const pending = pendingUserRef.current
    if (pending && pending.conversationId !== (conversationId ?? '')) {
      clearPending()
    }
  }, [conversationId])

  const handleSend = (text: string) => {
    const userMessage: Message = {
      id: crypto.randomUUID(),
      conversationId: conversationId ?? '',
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    }
    pendingUserRef.current = userMessage
    setPendingUser(userMessage)
    chat.send(text)
  }

  const history = conversationId ? messagesQuery.data ?? [] : []
  const visibleHistory = history.filter(
    (m) =>
      (m.role === 'user' || m.role === 'assistant') &&
      (m.content || (m.toolCalls && m.toolCalls.length > 0)),
  )
  const messages =
    pendingUser && pendingUser.conversationId === (conversationId ?? '')
      ? [...visibleHistory, pendingUser]
      : visibleHistory

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden bg-surface">
      <ConversationSidebar agentId={agentId} activeConversationId={conversationId} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar — the chat layout renders no header, so the page owns it. */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <div className="flex min-w-0 items-center gap-2">
            {agentQuery.isLoading ? (
              <Skeleton className="h-4 w-32" />
            ) : (
              <>
                <span className="truncate text-base font-medium text-fg-primary">
                  {agentName}
                </span>
                {agent && (
                  <Badge variant={statusBadge[agent.status].variant}>
                    {statusBadge[agent.status].label}
                  </Badge>
                )}
              </>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label="Agent settings"
            onClick={() => navigate(`/agents/${agentId}/edit`)}
          >
            <IconSettings size={16} />
          </Button>
        </div>

        <MessageList
          key={conversationId ?? 'new'}
          messages={messages}
          agentName={agentName}
          loading={Boolean(conversationId) && messagesQuery.isLoading}
          status={chat.status}
          streamText={chat.streamText}
          activeToolCalls={chat.activeToolCalls}
          citations={chat.citations}
        />

        <Composer
          streaming={chat.isStreaming}
          onSend={handleSend}
          onStop={chat.abort}
        />
      </div>
    </div>
  )
}
