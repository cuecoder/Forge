import { IconCheck } from '@tabler/icons-react'
import { cn } from '@/lib/utils'

interface SetupStepsProps {
  steps: string[]
  current: number
}

/** Stepper header for the first-run wizard: numbered dots, labels, connectors. */
export function SetupSteps({ steps, current }: SetupStepsProps) {
  return (
    <ol className="flex items-center">
      {steps.map((label, index) => {
        const done = index < current
        const active = index === current
        return (
          <li
            key={label}
            className={cn('flex items-center gap-2', index > 0 && 'flex-1')}
            aria-current={active ? 'step' : undefined}
          >
            {index > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  'mx-2 h-px flex-1 transition-colors duration-150',
                  done || active ? 'bg-brand' : 'bg-border'
                )}
              />
            )}
            <span
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border text-xs font-medium transition-colors duration-150',
                done && 'border-brand bg-brand text-white',
                active && 'border-brand bg-brand-muted text-brand',
                !done && !active && 'border-border bg-surface text-fg-tertiary'
              )}
            >
              {done ? <IconCheck size={13} /> : index + 1}
            </span>
            <span
              className={cn(
                'whitespace-nowrap text-sm font-medium',
                active ? 'text-brand' : done ? 'text-fg-primary' : 'text-fg-tertiary'
              )}
            >
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
