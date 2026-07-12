import { IconFileText } from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import type { KnowledgeBase } from '@forge/contracts'
import { formatNumber, formatRelativeTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Card, CardFooter } from '@/ui/components/Card'

interface KbCardProps {
  kb: KnowledgeBase
}

export function KbCard({ kb }: KbCardProps) {
  const navigate = useNavigate()

  function open() {
    navigate(`/knowledge/${kb.id}`)
  }

  return (
    <Card
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter') open()
      }}
      className="flex cursor-pointer flex-col focus-visible:outline-none focus-visible:shadow-focus"
    >
      <h3 className="truncate text-md font-medium text-fg-primary">{kb.name}</h3>
      <p
        className={cn(
          'mt-1 line-clamp-2 min-h-[42px] text-sm',
          kb.description ? 'text-fg-secondary' : 'text-fg-tertiary'
        )}
      >
        {kb.description || 'No description'}
      </p>
      <CardFooter className="justify-between gap-2 text-xs text-fg-tertiary">
        <span className="flex min-w-0 items-center gap-1.5">
          <IconFileText size={14} className="shrink-0" />
          <span className="truncate">
            {formatNumber(kb.documentCount)} {kb.documentCount === 1 ? 'doc' : 'docs'}{' '}
            &middot; {formatNumber(kb.chunkCount)} chunks
          </span>
        </span>
        <span className="shrink-0">{formatRelativeTime(kb.createdAt)}</span>
      </CardFooter>
    </Card>
  )
}
