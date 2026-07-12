import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { IconArrowUp, IconPlayerStop } from '@tabler/icons-react'
import { Button } from '@/ui/components/Button'

interface ComposerProps {
  streaming: boolean
  onSend: (message: string) => void
  onStop: () => void
  disabled?: boolean
}

/** Six text rows at 14px/1.6 plus vertical padding. */
const MAX_TEXTAREA_HEIGHT = 152

/**
 * Sticky message input. Enter sends, Shift+Enter inserts a newline, and the
 * textarea grows from one to six rows before scrolling.
 */
export function Composer({ streaming, onSend, onStop, disabled }: ComposerProps) {
  const [text, setText] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    textareaRef.current?.focus()
  }, [])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`
  }, [text])

  const submit = () => {
    const message = text.trim()
    if (!message || streaming || disabled) return
    onSend(message)
    setText('')
    textareaRef.current?.focus()
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <div className="shrink-0 border-t border-border bg-surface px-6 py-4">
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-[760px] items-end gap-3"
      >
        <div
          className={
            'flex min-w-0 flex-1 rounded-lg border border-border bg-surface px-4 py-2 ' +
            'transition-all duration-100 focus-within:border-brand focus-within:shadow-focus'
          }
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            disabled={disabled}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message the agent..."
            aria-label="Message"
            className={
              'w-full resize-none bg-transparent text-base text-fg-primary ' +
              'placeholder:text-fg-tertiary focus:outline-none disabled:opacity-50'
            }
            style={{ maxHeight: MAX_TEXTAREA_HEIGHT }}
          />
        </div>
        {streaming ? (
          <Button type="button" variant="ghost" onClick={onStop}>
            <IconPlayerStop size={16} />
            Stop
          </Button>
        ) : (
          <Button
            type="submit"
            variant="brand"
            size="icon"
            disabled={disabled || !text.trim()}
            aria-label="Send message"
          >
            <IconArrowUp size={18} />
          </Button>
        )}
      </form>
    </div>
  )
}
