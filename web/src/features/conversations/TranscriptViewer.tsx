import { IconMessageOff, IconTool } from '@tabler/icons-react'
import { formatDate } from '@/lib/format'
import { Badge } from '@/ui/components/Badge'
import { CodeBlock } from '@/ui/components/CodeBlock'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/ui/components/Collapsible'
import { EmptyState } from '@/ui/components/EmptyState'
import { Markdown } from '@/ui/components/Markdown'
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/components/Popover'
import { Skeleton } from '@/ui/components/Skeleton'
import { cn } from '@/lib/utils'
import type { Citation, Message, MessageUsage, ToolCallRecord } from '@forge/contracts'

function stringifyPayload(value: unknown): string {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

function ToolCallCard({ call }: { call: ToolCallRecord }) {
  return (
    <Collapsible>
      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <CollapsibleTrigger className="px-4 py-2.5">
          <span className="flex min-w-0 items-center gap-2">
            <IconTool size={14} className="shrink-0 text-fg-tertiary" />
            <span className="truncate font-mono text-sm text-fg-primary">
              {call.toolName}
            </span>
            {call.isError && <Badge variant="error">Failed</Badge>}
            {typeof call.durationMs === 'number' && (
              <span className="shrink-0 text-xs font-normal text-fg-tertiary">
                {Math.round(call.durationMs).toLocaleString()} ms
              </span>
            )}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-fg-secondary">Arguments</p>
              <CodeBlock code={stringifyPayload(call.args)} maxHeight={240} />
            </div>
            {call.result !== undefined && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-fg-secondary">Result</p>
                <CodeBlock code={stringifyPayload(call.result)} maxHeight={240} />
              </div>
            )}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}

function CitationPills({ citations }: { citations: Citation[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-fg-tertiary">Sources</span>
      {citations.map((citation, index) => (
        <Popover key={citation.chunkId}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Source ${index + 1}: ${citation.documentTitle}`}
              className={cn(
                'inline-flex h-5 min-w-[20px] items-center justify-center rounded-pill border border-border bg-surface px-1.5',
                'text-xs font-medium text-fg-secondary transition-colors duration-100',
                'hover:bg-surface-raised hover:text-fg-primary',
                'focus-visible:outline-none focus-visible:shadow-focus'
              )}
            >
              {index + 1}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-[320px]" align="start">
            <p className="text-sm font-medium text-fg-primary">
              {citation.documentTitle}
            </p>
            <p className="mt-1 text-sm text-fg-secondary line-clamp-5">
              {citation.snippet}
            </p>
          </PopoverContent>
        </Popover>
      ))}
    </div>
  )
}

function UsageCaption({ usage }: { usage: MessageUsage }) {
  return (
    <p className="text-xs text-fg-tertiary">
      {usage.inputTokens.toLocaleString()} input · {usage.outputTokens.toLocaleString()}{' '}
      output tokens
    </p>
  )
}

function MessageRow({ message }: { message: Message }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-xl bg-brand-muted px-4 py-2.5 text-md leading-relaxed text-fg-primary">
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div className="flex max-w-[85%] flex-col gap-3">
      {message.toolCalls && message.toolCalls.length > 0 && (
        <div className="flex flex-col gap-2">
          {message.toolCalls.map((call) => (
            <ToolCallCard key={call.id} call={call} />
          ))}
        </div>
      )}
      {message.content && <Markdown>{message.content}</Markdown>}
      {message.citations && message.citations.length > 0 && (
        <CitationPills citations={message.citations} />
      )}
      {message.usage && <UsageCaption usage={message.usage} />}
    </div>
  )
}

interface DayGroup {
  day: string
  items: Message[]
}

function groupByDay(messages: Message[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const message of messages) {
    const day = formatDate(message.createdAt)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.items.push(message)
    else groups.push({ day, items: [message] })
  }
  return groups
}

interface TranscriptViewerProps {
  messages: Message[]
}

/** Read-only transcript: user bubbles right, assistant turns plain-left. */
export function TranscriptViewer({ messages }: TranscriptViewerProps) {
  const visible = messages.filter(
    (message) => message.role === 'user' || message.role === 'assistant'
  )

  if (visible.length === 0) {
    return (
      <EmptyState
        icon={<IconMessageOff size={28} />}
        title="No messages"
        description="This conversation does not have any messages yet."
      />
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5">
      {groupByDay(visible).map((group) => (
        <div key={group.items[0].id} className="flex flex-col gap-5">
          <div className="flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-fg-tertiary">{group.day}</span>
            <div className="h-px flex-1 bg-border" />
          </div>
          {group.items.map((message) => (
            <MessageRow key={message.id} message={message} />
          ))}
        </div>
      ))}
    </div>
  )
}

/** Loading placeholder mirroring the transcript's bubble rhythm. */
export function TranscriptSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5">
      <Skeleton className="h-14 w-[55%] self-end rounded-xl" />
      <Skeleton className="h-24 w-[75%] rounded-xl" />
      <Skeleton className="h-10 w-[40%] self-end rounded-xl" />
      <Skeleton className="h-20 w-[70%] rounded-xl" />
    </div>
  )
}
