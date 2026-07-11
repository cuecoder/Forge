import type { Citation } from '@forge/contracts'
import { CitationChip } from './CitationChip'

interface SourcesRowProps {
  citations: Citation[]
}

/** Row of numbered citation pills under an assistant message. */
export function SourcesRow({ citations }: SourcesRowProps) {
  if (citations.length === 0) return null
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-fg-tertiary">Sources</span>
      {citations.map((citation, i) => (
        <CitationChip key={`${citation.chunkId}-${i}`} index={i + 1} citation={citation} />
      ))}
    </div>
  )
}
