import { IconCheck, IconCopy } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { useClipboard } from '@/hooks/useClipboard'

interface CodeBlockProps {
  code: string
  language?: string
  filename?: string
  /** Max height in pixels before the block scrolls. */
  maxHeight?: number
  className?: string
}

export function CodeBlock({ code, language, filename, maxHeight, className }: CodeBlockProps) {
  const { copy, copied } = useClipboard()

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-md border border-border bg-surface-raised',
        className
      )}
    >
      {(filename || language) && (
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2 pr-12">
          <span className="truncate font-mono text-xs text-fg-secondary">{filename}</span>
          {language && <span className="shrink-0 text-xs text-fg-tertiary">{language}</span>}
        </div>
      )}
      <button
        type="button"
        onClick={() => copy(code)}
        aria-label={copied ? 'Copied' : 'Copy code'}
        className={cn(
          'absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-pill',
          'text-fg-tertiary transition-colors duration-100 hover:bg-surface hover:text-fg-primary',
          'focus-visible:outline-none focus-visible:shadow-focus'
        )}
      >
        {copied ? <IconCheck size={16} className="text-success" /> : <IconCopy size={16} />}
      </button>
      <pre
        className="m-0 overflow-auto p-4 font-mono text-sm text-fg-primary"
        style={maxHeight ? { maxHeight } : undefined}
      >
        <code>{code}</code>
      </pre>
    </div>
  )
}
