import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { IconArrowLeft, IconPlugConnected } from '@tabler/icons-react'
import type { ConnectorTemplate } from '@forge/contracts'
import { connectorsApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { ConnectorCard } from '@/features/tools/ConnectorCard'
import { InstantiateConnectorDialog } from '@/features/tools/InstantiateConnectorDialog'
import { cn } from '@/lib/utils'
import { Card } from '@/ui/components/Card'
import { EmptyState } from '@/ui/components/EmptyState'
import { PageHeader } from '@/ui/components/PageHeader'
import { Skeleton } from '@/ui/components/Skeleton'

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 items-center rounded-pill border px-3 text-sm font-medium',
        'transition-colors duration-100 focus-visible:outline-none focus-visible:shadow-focus',
        active
          ? 'border-brand/20 bg-brand-muted text-brand'
          : 'border-border-strong bg-surface text-fg-secondary hover:bg-surface-raised hover:text-fg-primary'
      )}
    >
      {children}
    </button>
  )
}

export function ConnectorCatalogPage() {
  const [category, setCategory] = useState<string | null>(null)
  const [selected, setSelected] = useState<ConnectorTemplate | null>(null)

  const catalogQuery = useQuery({
    queryKey: qk.tools.catalog,
    queryFn: connectorsApi.catalog,
  })
  const templates = useMemo(
    () => catalogQuery.data?.templates ?? [],
    [catalogQuery.data]
  )
  const categories = useMemo(
    () => [...new Set(templates.map((template) => template.category))].sort(),
    [templates]
  )
  const visible = category
    ? templates.filter((template) => template.category === category)
    : templates

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <div className="flex flex-col gap-3">
        <Link
          to="/tools"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-fg-secondary transition-colors duration-100 hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-focus rounded-sm"
        >
          <IconArrowLeft size={16} />
          Back to tools
        </Link>
        <PageHeader
          title="Connector catalog"
          description="Ready-made integrations you can turn into tools in one step."
        />
      </div>

      {categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <FilterPill active={category === null} onClick={() => setCategory(null)}>
            All
          </FilterPill>
          {categories.map((value) => (
            <FilterPill
              key={value}
              active={category === value}
              onClick={() => setCategory(value)}
            >
              {value}
            </FilterPill>
          ))}
        </div>
      )}

      {catalogQuery.isPending ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Card key={index} className="flex flex-col gap-3">
              <Skeleton className="h-10 w-10 rounded-lg" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-full" />
            </Card>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<IconPlugConnected size={28} />}
          title={category ? 'No connectors in this category' : 'No connectors available'}
          description={
            category
              ? 'Pick another category or browse all connectors.'
              : 'Connector templates will show up here once they ship with your instance.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((template) => (
            <ConnectorCard key={template.slug} template={template} onSelect={setSelected} />
          ))}
        </div>
      )}

      <InstantiateConnectorDialog
        template={selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
      />
    </div>
  )
}
