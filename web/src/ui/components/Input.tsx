import { cn } from '@/lib/utils'
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

interface FieldProps {
  label?: string
  htmlFor?: string
  error?: string
  children: ReactNode
  className?: string
}

export function Field({ label, htmlFor, error, children, className }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="text-sm font-medium text-fg-primary">
          {label}
        </label>
      )}
      {children}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export function Input({ label, error, className, id, ...props }: InputProps) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <input
        id={id}
        className={cn(
          'h-9 w-full rounded-md border border-border bg-surface px-3 text-base text-fg-primary placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150',
          'focus:outline-none focus:border-brand focus:shadow-focus',
          'disabled:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-60',
          error && 'border-danger focus:border-danger focus:shadow-focus-danger',
          className
        )}
        {...props}
      />
    </Field>
  )
}

export function Textarea({
  label,
  error,
  className,
  id,
  ...props
}: { label?: string; error?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} htmlFor={id} error={error}>
      <textarea
        id={id}
        className={cn(
          'w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-fg-primary placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150 resize-y min-h-[100px]',
          'focus:outline-none focus:border-brand focus:shadow-focus',
          'disabled:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-60',
          error && 'border-danger focus:border-danger focus:shadow-focus-danger',
          className
        )}
        {...props}
      />
    </Field>
  )
}
