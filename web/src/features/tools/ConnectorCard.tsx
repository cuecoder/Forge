import type { ConnectorTemplate } from '@forge/contracts'
import { Card } from '@/ui/components/Card'
import { connectorIcon } from './connectorIcons'

interface ConnectorCardProps {
  template: ConnectorTemplate
  onSelect: (template: ConnectorTemplate) => void
}

export function ConnectorCard({ template, onSelect }: ConnectorCardProps) {
  const Icon = connectorIcon(template.icon)
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={() => onSelect(template)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(template)
        }
      }}
      className="flex cursor-pointer flex-col gap-3 focus-visible:outline-none focus-visible:shadow-focus"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-raised text-fg-secondary">
          <Icon size={20} />
        </div>
        <span className="truncate text-xs text-fg-tertiary">{template.category}</span>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-md font-semibold text-fg-primary">{template.name}</p>
        <p className="line-clamp-2 text-sm text-fg-secondary">{template.description}</p>
      </div>
    </Card>
  )
}
