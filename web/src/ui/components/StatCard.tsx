import { IconArrowDownRight, IconArrowUpRight } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { Card } from '@/ui/components/Card'
import type { ReactNode } from 'react'

interface StatCardProps {
  label: string
  value: string | number
  delta?: {
    value: string
    direction: 'up' | 'down'
  }
  icon?: ReactNode
  className?: string
}

export function StatCard({ label, value, delta, icon, className }: StatCardProps) {
  return (
    <Card className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-fg-secondary">{label}</span>
        {icon && <span className="shrink-0 text-fg-tertiary">{icon}</span>}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-bold text-fg-primary">{value}</span>
        {delta && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 text-sm font-medium',
              delta.direction === 'up' ? 'text-success' : 'text-danger'
            )}
          >
            {delta.direction === 'up' ? (
              <IconArrowUpRight size={14} />
            ) : (
              <IconArrowDownRight size={14} />
            )}
            {delta.value}
          </span>
        )}
      </div>
    </Card>
  )
}
