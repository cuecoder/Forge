import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface SwitchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label?: string
}

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  ({ checked, onCheckedChange, label, className, disabled, ...props }, ref) => {
    const control = (
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={checked}
        data-state={checked ? 'checked' : 'unchecked'}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-pill bg-border-strong',
          'transition-colors duration-150',
          'focus-visible:outline-none focus-visible:shadow-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
          'data-[state=checked]:bg-brand',
          className
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          className={cn(
            'block h-4 w-4 rounded-pill bg-surface shadow-card transition-transform duration-150',
            checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
          )}
        />
      </button>
    )

    if (!label) return control

    return (
      <label
        className={cn(
          'inline-flex cursor-pointer items-center gap-2',
          disabled && 'cursor-not-allowed'
        )}
      >
        {control}
        <span className={cn('text-base text-fg-primary', disabled && 'opacity-50')}>
          {label}
        </span>
      </label>
    )
  }
)
Switch.displayName = 'Switch'
