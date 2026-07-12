import { IconTool } from '@tabler/icons-react'
import { Badge } from '@/ui/components/Badge'
import { CodeBlock } from '@/ui/components/CodeBlock'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/ui/components/Collapsible'

interface ToolCallCardProps {
  name: string
  args: Record<string, unknown>
  result?: unknown
  isError?: boolean
  done: boolean
}

function toDisplayString(value: unknown): string {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

/** Collapsible record of a single tool invocation: name, status, args, result. */
export function ToolCallCard({ name, args, result, isError, done }: ToolCallCardProps) {
  const status = !done ? 'running' : isError ? 'failed' : 'done'

  return (
    <Collapsible>
      <div className="rounded-lg border border-border-card bg-surface shadow-card">
        <CollapsibleTrigger className="px-3 py-2">
          <span className="flex min-w-0 items-center gap-2">
            <IconTool size={14} className="shrink-0 text-fg-tertiary" />
            <span className="truncate font-mono text-sm text-fg-primary">{name}</span>
            {status === 'running' && <Badge variant="indexing">Running</Badge>}
            {status === 'done' && <Badge variant="indexed">Done</Badge>}
            {status === 'failed' && <Badge variant="failed">Failed</Badge>}
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-col gap-3 border-t border-border px-3 py-3">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-medium text-fg-secondary">Arguments</p>
              <CodeBlock code={toDisplayString(args)} maxHeight={200} />
            </div>
            {done && result !== undefined && (
              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium text-fg-secondary">
                  {isError ? 'Error' : 'Result'}
                </p>
                <CodeBlock code={toDisplayString(result)} maxHeight={240} />
              </div>
            )}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}
