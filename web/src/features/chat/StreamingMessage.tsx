import type { Citation } from '@forge/contracts'
import type { ActiveToolCall } from '@/hooks/useChatStream'
import { Avatar } from '@/ui/components/Avatar'
import { StreamingText } from '@/ui/components/StreamingText'
import { SourcesRow } from './SourcesRow'
import { ToolCallCard } from './ToolCallCard'

interface StreamingMessageProps {
  agentName: string
  streamText: string
  activeToolCalls: ActiveToolCall[]
  citations: Citation[]
  /** True once the turn has settled (error state keeps the partial text visible). */
  done: boolean
}

/** The in-flight assistant turn: live tool calls plus progressively streamed text. */
export function StreamingMessage({
  agentName,
  streamText,
  activeToolCalls,
  citations,
  done,
}: StreamingMessageProps) {
  const waiting = !streamText && activeToolCalls.length === 0

  return (
    <div className="flex gap-3">
      <Avatar name={agentName} size="sm" variant="brand" />
      <div className="min-w-0 flex-1 pt-0.5">
        {activeToolCalls.length > 0 && (
          <div className="mb-2 flex flex-col gap-2">
            {activeToolCalls.map((call) => (
              <ToolCallCard
                key={call.id}
                name={call.name}
                args={call.args}
                result={call.result}
                isError={call.isError}
                done={call.done}
              />
            ))}
          </div>
        )}
        {streamText ? (
          <StreamingText text={streamText} done={done} />
        ) : (
          waiting &&
          !done && (
            <span aria-hidden className="animate-pulse text-md text-fg-tertiary">
              ...
            </span>
          )
        )}
        {citations.length > 0 && <SourcesRow citations={citations} />}
      </div>
    </div>
  )
}
