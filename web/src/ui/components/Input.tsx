import { cn } from '@/lib/utils'
import type { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export function Input({ label, error, className, id, ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-fg-primary">
          {label}
        </label>
      )}
      <input
        id={id}
        className={cn(
          'h-9 w-full rounded-md border border-border bg-white px-3 text-base text-fg-primary placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150',
          'focus:outline-none focus:border-brand focus:shadow-focus',
          'disabled:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-60',
          error && 'border-danger focus:border-danger focus:shadow-[0_0_0_3px_rgba(226,75,74,0.20)]',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
}

export function Textarea({
  label,
  error,
  className,
  id,
  ...props
}: { label?: string; error?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-fg-primary">
          {label}
        </label>
      )}
      <textarea
        id={id}
        className={cn(
          'w-full rounded-md border border-border bg-white px-3 py-2 text-base text-fg-primary placeholder:text-fg-tertiary',
          'transition-[border-color,box-shadow] duration-150 resize-y min-h-[100px]',
          'focus:outline-none focus:border-brand focus:shadow-focus',
          'disabled:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-60',
          error && 'border-danger',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  )
}
