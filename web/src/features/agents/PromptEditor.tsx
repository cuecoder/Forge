import { useEffect, useRef } from 'react'
import { useFormContext } from 'react-hook-form'
import { Field } from '@/ui/components/Input'
import { cn } from '@/lib/utils'
import type { AgentFormInput } from './AgentForm'

/**
 * System-prompt textarea: monospace, autosizing to its content, with a
 * character-count caption.
 */
export function PromptEditor() {
  const {
    register,
    watch,
    formState: { errors },
  } = useFormContext<AgentFormInput>()

  const innerRef = useRef<HTMLTextAreaElement | null>(null)
  const value = watch('systemPrompt') ?? ''

  const { ref: registerRef, ...registration } = register('systemPrompt')

  useEffect(() => {
    const el = innerRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  return (
    <Field
      label="System prompt"
      htmlFor="agent-system-prompt"
      error={errors.systemPrompt?.message}
    >
      <textarea
        id="agent-system-prompt"
        {...registration}
        ref={(el) => {
          registerRef(el)
          innerRef.current = el
        }}
        placeholder="You are a helpful assistant for…"
        className={cn(
          'min-h-[240px] w-full resize-none overflow-hidden rounded-md border border-border bg-surface px-3 py-2',
          'font-mono text-sm text-fg-primary placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150',
          'focus:outline-none focus:border-brand focus:shadow-focus',
          errors.systemPrompt && 'border-danger focus:border-danger focus:shadow-focus-danger'
        )}
      />
      <p className="text-xs text-fg-tertiary">
        {value.length.toLocaleString()} characters
      </p>
    </Field>
  )
}
