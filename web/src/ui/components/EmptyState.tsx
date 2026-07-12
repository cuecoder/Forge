import type { ReactNode } from 'react'
import { Button } from './Button'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 px-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-surface-raised text-fg-tertiary">
        {icon}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-md font-medium text-fg-primary">{title}</p>
        {description && <p className="text-sm text-fg-secondary max-w-xs">{description}</p>}
      </div>
      {action && (
        <Button variant="brand" size="md" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}
