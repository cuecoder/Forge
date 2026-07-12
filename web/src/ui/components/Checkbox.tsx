import { IconCheck } from '@tabler/icons-react'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface CheckboxProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label?: string
}

export const Checkbox = forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ checked, onCheckedChange, label, className, disabled, ...props }, ref) => {
    const control = (
      <button
        ref={ref}
        type="button"
        role="checkbox"
        aria-checked={checked}
        data-state={checked ? 'checked' : 'unchecked'}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-border-strong bg-surface',
          'transition-colors duration-150',
          'focus-visible:outline-none focus-visible:shadow-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
          'data-[state=checked]:border-brand data-[state=checked]:bg-brand',
          className
        )}
        {...props}
      >
        {checked && <IconCheck size={12} stroke={3} className="text-white" />}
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
Checkbox.displayName = 'Checkbox'
