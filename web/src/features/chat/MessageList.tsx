import { useLayoutEffect, useRef } from 'react'
import { IconMessageCircle } from '@tabler/icons-react'
import type { Citation, Message } from '@forge/contracts'
import type { ActiveToolCall, ChatStreamStatus } from '@/hooks/useChatStream'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/ui/components/EmptyState'
import { Skeleton } from '@/ui/components/Skeleton'
import { MessageBubble } from './MessageBubble'
import { StreamingMessage } from './StreamingMessage'

interface MessageListProps {
  messages: Message[]
  agentName: string
  loading: boolean
  status: ChatStreamStatus
  streamText: string
  activeToolCalls: ActiveToolCall[]
  citations: Citation[]
}

/** How close to the bottom (px) the user must be for auto-scroll to stay engaged. */
const PIN_THRESHOLD = 120

function HistorySkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">
        <Skeleton className="h-9 w-2/5 rounded-xl" />
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-7 w-7 shrink-0 rounded-pill" />
        <div className="flex flex-1 flex-col gap-2 pt-0.5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-9 w-1/4 rounded-xl" />
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-7 w-7 shrink-0 rounded-pill" />
        <div className="flex flex-1 flex-col gap-2 pt-0.5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    </div>
  )
}

/**
 * Scrollable transcript: history, then the live streaming turn. Auto-scrolls
 * on new content, but only while the user is pinned near the bottom.
 */
export function MessageList({
  messages,
  agentName,
  loading,
  status,
  streamText,
  activeToolCalls,
  citations,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const pinnedRef = useRef(true)

  const showStreaming =
    status === 'streaming' ||
    (status === 'error' && (streamText.length > 0 || activeToolCalls.length > 0))

  const handleScroll = () => {
    const el = containerRef.current
    if (!el) return
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < PIN_THRESHOLD
  }

  useLayoutEffect(() => {
    const el = containerRef.current
    if (el && pinnedRef.current) el.scrollTop = el.scrollHeight
  }, [messages, streamText, activeToolCalls, citations, loading, showStreaming])

  const isEmpty = !loading && messages.length === 0 && !showStreaming

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="min-h-0 flex-1 overflow-y-auto"
    >
      <div
        className={cn(
          'mx-auto w-full max-w-[760px] px-6 py-4',
          isEmpty && 'flex h-full items-center justify-center',
        )}
      >
        {loading ? (
          <HistorySkeleton />
        ) : isEmpty ? (
          <EmptyState
            icon={<IconMessageCircle size={28} />}
            title={agentName}
            description="Send a message to start."
          />
        ) : (
          <div className="flex flex-col gap-6">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} agentName={agentName} />
            ))}
            {showStreaming && (
              <StreamingMessage
                agentName={agentName}
                streamText={streamText}
                activeToolCalls={activeToolCalls}
                citations={citations}
                done={status !== 'streaming'}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
}
