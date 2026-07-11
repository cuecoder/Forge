import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Copies text to the clipboard and exposes a `copied` flag that resets after
 * `resetMs` (default 1.5s) for icon-swap feedback.
 */
export function useClipboard(resetMs = 1500) {
  const [copied, setCopied] = useState(false)
  const timeoutRef = useRef<number>()

  useEffect(() => () => window.clearTimeout(timeoutRef.current), [])

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        window.clearTimeout(timeoutRef.current)
        timeoutRef.current = window.setTimeout(() => setCopied(false), resetMs)
      } catch {
        setCopied(false)
      }
    },
    [resetMs]
  )

  return { copy, copied }
}
