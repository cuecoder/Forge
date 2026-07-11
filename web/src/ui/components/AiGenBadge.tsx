import { IconSparkles } from '@tabler/icons-react'
import { cn } from '@/lib/utils'

interface AiGenBadgeProps {
  label?: string
  className?: string
}

/**
 * Marks model-generated content. The violet ai-gen hue is reserved for this
 * purpose exclusively — never reuse it for decoration or other states.
 */
export function AiGenBadge({ label = 'AI generated', className }: AiGenBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-pill border border-ai-gen/30 bg-ai-gen-bg px-2 py-0.5 text-xs font-medium text-ai-gen',
        className
      )}
    >
      <IconSparkles size={12} />
      {label}
    </span>
  )
}
