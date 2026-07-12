import type { DocumentStatus } from '@forge/contracts'
import { Badge } from '@/ui/components/Badge'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/ui/components/Tooltip'

type BadgeVariant = 'indexed' | 'indexing' | 'failed'

const STATUS_CONFIG: Record<DocumentStatus, { variant: BadgeVariant; label: string }> = {
  pending: { variant: 'indexing', label: 'Pending' },
  extracting: { variant: 'indexing', label: 'Extracting' },
  chunking: { variant: 'indexing', label: 'Chunking' },
  embedding: { variant: 'indexing', label: 'Embedding' },
  ready: { variant: 'indexed', label: 'Indexed' },
  failed: { variant: 'failed', label: 'Failed' },
}

interface DocumentStatusBadgeProps {
  status: DocumentStatus
  /** Failure detail shown in a tooltip when status is `failed`. */
  error?: string | null
}

export function DocumentStatusBadge({ status, error }: DocumentStatusBadgeProps) {
  const { variant, label } = STATUS_CONFIG[status]
  const badge = <Badge variant={variant}>{label}</Badge>

  if (status !== 'failed' || !error) return badge

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex" tabIndex={0}>
            {badge}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">{error}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
