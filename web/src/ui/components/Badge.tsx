import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import type { HTMLAttributes } from 'react'

const badgeVariants = cva(
  'inline-flex items-center rounded-pill px-2 py-0.5 text-xs font-medium border',
  {
    variants: {
      variant: {
        active: 'bg-success-bg text-success border-success/20',
        remote: 'bg-brand-muted text-brand-DEFAULT border-brand/20',
        'part-time': 'bg-info-bg text-info border-info/20',
        draft: 'bg-surface-raised text-fg-secondary border-border',
        error: 'bg-danger-bg text-danger border-danger/20',
        warning: 'bg-warning-bg text-warning border-warning/20',
        'ai-gen': 'bg-ai-gen-bg text-ai-gen border-ai-gen/30',
        escalated: 'bg-danger-bg text-[#A32D2D] border-danger/20',
        invited: 'bg-info-bg text-info border-info/20',
        suspended: 'bg-surface-raised text-fg-tertiary border-border',
        indexed: 'bg-success-bg text-success border-success/20',
        indexing: 'bg-brand-muted text-brand-DEFAULT border-brand/20',
        failed: 'bg-danger-bg text-danger border-danger/20',
        default: 'bg-surface-raised text-fg-secondary border-border',
      },
    },
    defaultVariants: { variant: 'default' },
  }
)

export function Badge({
  className,
  variant,
  ...props
}: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}
