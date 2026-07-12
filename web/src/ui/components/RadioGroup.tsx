import {
  createContext,
  forwardRef,
  useContext,
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'

interface RadioGroupContextValue {
  value: string | null
  onValueChange: (value: string) => void
  disabled?: boolean
}

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null)

function useRadioGroupContext() {
  const ctx = useContext(RadioGroupContext)
  if (!ctx) {
    throw new Error('RadioGroup items must be rendered inside a <RadioGroup>')
  }
  return ctx
}

interface RadioGroupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  value: string | null
  onValueChange: (value: string) => void
  disabled?: boolean
}

export function RadioGroup({
  value,
  onValueChange,
  disabled,
  className,
  children,
  ...props
}: RadioGroupProps) {
  const groupRef = useRef<HTMLDivElement>(null)

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft']
    if (!keys.includes(event.key) || !groupRef.current) return

    const radios = Array.from(
      groupRef.current.querySelectorAll<HTMLButtonElement>(
        '[role="radio"]:not(:disabled)'
      )
    )
    if (radios.length === 0) return

    const currentIndex = radios.findIndex((r) => r === document.activeElement)
    const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight'
    const nextIndex =
      currentIndex === -1
        ? 0
        : (currentIndex + (forward ? 1 : -1) + radios.length) % radios.length

    event.preventDefault()
    radios[nextIndex].focus()
    radios[nextIndex].click()
  }

  return (
    <RadioGroupContext.Provider value={{ value, onValueChange, disabled }}>
      <div
        ref={groupRef}
        role="radiogroup"
        onKeyDown={handleKeyDown}
        className={cn('flex flex-col gap-2', className)}
        {...props}
      >
        {children}
      </div>
    </RadioGroupContext.Provider>
  )
}

function RadioIndicator({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-pill border bg-surface',
        'transition-colors duration-150',
        checked ? 'border-brand' : 'border-border-strong'
      )}
    >
      {checked && <span className="h-2 w-2 rounded-pill bg-brand" />}
    </span>
  )
}

interface RadioGroupItemProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value' | 'onChange'> {
  value: string
  label?: string
}

export const RadioGroupItem = forwardRef<HTMLButtonElement, RadioGroupItemProps>(
  ({ value, label, className, disabled, ...props }, ref) => {
    const ctx = useRadioGroupContext()
    const checked = ctx.value === value
    const isDisabled = disabled || ctx.disabled

    const control = (
      <button
        ref={ref}
        type="button"
        role="radio"
        aria-checked={checked}
        data-state={checked ? 'checked' : 'unchecked'}
        disabled={isDisabled}
        tabIndex={checked || ctx.value == null ? 0 : -1}
        onClick={() => ctx.onValueChange(value)}
        className={cn(
          'inline-flex shrink-0 rounded-pill',
          'focus-visible:outline-none focus-visible:shadow-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        {...props}
      >
        <RadioIndicator checked={checked} />
      </button>
    )

    if (!label) return control

    return (
      <label
        className={cn(
          'inline-flex cursor-pointer items-center gap-2',
          isDisabled && 'cursor-not-allowed'
        )}
      >
        {control}
        <span className={cn('text-base text-fg-primary', isDisabled && 'opacity-50')}>
          {label}
        </span>
      </label>
    )
  }
)
RadioGroupItem.displayName = 'RadioGroupItem'

interface RadioCardProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value' | 'onChange' | 'title'> {
  value: string
  title: ReactNode
  description?: ReactNode
}

export const RadioCard = forwardRef<HTMLButtonElement, RadioCardProps>(
  ({ value, title, description, className, disabled, children, ...props }, ref) => {
    const ctx = useRadioGroupContext()
    const checked = ctx.value === value
    const isDisabled = disabled || ctx.disabled

    return (
      <button
        ref={ref}
        type="button"
        role="radio"
        aria-checked={checked}
        data-state={checked ? 'checked' : 'unchecked'}
        disabled={isDisabled}
        tabIndex={checked || ctx.value == null ? 0 : -1}
        onClick={() => ctx.onValueChange(value)}
        className={cn(
          'flex w-full cursor-pointer items-start gap-3 rounded-lg border p-4 text-left',
          'transition-colors duration-150',
          'focus-visible:outline-none focus-visible:shadow-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-brand bg-brand-muted/40'
            : 'border-border bg-surface hover:bg-surface-raised',
          className
        )}
        {...props}
      >
        <span className="pt-0.5">
          <RadioIndicator checked={checked} />
        </span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-base font-medium text-fg-primary">{title}</span>
          {description && (
            <span className="text-sm text-fg-secondary">{description}</span>
          )}
          {children}
        </span>
      </button>
    )
  }
)
RadioCard.displayName = 'RadioCard'
