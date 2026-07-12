import type { Citation } from '@forge/contracts'
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/components/Popover'

interface CitationChipProps {
  index: number
  citation: Citation
}

/** Numbered source pill; opens a popover with the document title and snippet. */
export function CitationChip({ index, citation }: CitationChipProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={
            'inline-flex max-w-full items-center gap-1.5 rounded-pill border border-border ' +
            'bg-surface-raised px-2 py-0.5 text-xs font-medium text-fg-secondary ' +
            'transition-colors duration-100 hover:border-brand/20 hover:bg-brand-muted hover:text-fg-brand ' +
            'focus-visible:outline-none focus-visible:shadow-focus'
          }
        >
          <span className="shrink-0 tabular-nums">{index}</span>
          <span className="truncate">{citation.documentTitle}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <p className="font-medium text-fg-primary">{citation.documentTitle}</p>
        <p className="mt-1 text-sm text-fg-secondary">{citation.snippet}</p>
        <p className="mt-2 text-xs text-fg-tertiary">
          Relevance {citation.score.toFixed(2)}
        </p>
      </PopoverContent>
    </Popover>
  )
}
