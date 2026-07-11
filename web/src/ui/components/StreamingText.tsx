import { useMemo } from 'react'
import { Markdown } from './Markdown'

interface StreamingTextProps {
  text: string
  done: boolean
}

/**
 * Renders progressively streamed markdown. The text is split at the last
 * paragraph break: the stable prefix only re-parses when a new paragraph
 * completes (the memoized element reference lets React skip that subtree),
 * while only the short tail re-renders on every streamed chunk.
 */
export function StreamingText({ text, done }: StreamingTextProps) {
  const splitIndex = text.lastIndexOf('\n\n')
  const stable = splitIndex === -1 ? '' : text.slice(0, splitIndex + 2)
  const tail = splitIndex === -1 ? text : text.slice(splitIndex + 2)

  const stableRendered = useMemo(
    () => (stable ? <Markdown>{stable}</Markdown> : null),
    [stable]
  )

  return (
    <div>
      {stableRendered}
      {tail && <Markdown>{tail}</Markdown>}
      {!done && (
        <span aria-hidden className="animate-pulse text-brand">
          ▍
        </span>
      )}
    </div>
  )
}
