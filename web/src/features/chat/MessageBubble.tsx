import type { Message } from '@forge/contracts'
import { Avatar } from '@/ui/components/Avatar'
import { Markdown } from '@/ui/components/Markdown'
import { SourcesRow } from './SourcesRow'
import { ToolCallCard } from './ToolCallCard'

interface MessageBubbleProps {
  message: Message
  agentName: string
}

/**
 * One resolved message. Users get a tinted right-aligned bubble; the assistant
 * renders plain — avatar, tool calls, markdown, and sources — with no box.
 */
export function MessageBubble({ message, agentName }: MessageBubbleProps) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-xl bg-brand-muted px-4 py-2 text-md text-fg-primary">
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div className="flex gap-3">
      <Avatar name={agentName} size="sm" variant="brand" />
      <div className="min-w-0 flex-1 pt-0.5">
        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="mb-2 flex flex-col gap-2">
            {message.toolCalls.map((call) => (
              <ToolCallCard
                key={call.id}
                name={call.toolName}
                args={call.args}
                result={call.result}
                isError={call.isError}
                done
              />
            ))}
          </div>
        )}
        {message.content && <Markdown>{message.content}</Markdown>}
        {message.citations && message.citations.length > 0 && (
          <SourcesRow citations={message.citations} />
        )}
      </div>
    </div>
  )
}
