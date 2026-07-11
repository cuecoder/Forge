import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  IconBrandAmazon,
  IconBrandWindows,
  IconTrash,
  IconUpload,
  IconWorld,
} from '@tabler/icons-react'
import { useState } from 'react'
import type { DataSource, DataSourceType } from '@forge/contracts'
import { dataSourcesApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { formatRelativeTime } from '@/lib/format'
import { Badge } from '@/ui/components/Badge'
import { Button } from '@/ui/components/Button'
import { Card } from '@/ui/components/Card'
import { ConfirmDialog } from '@/ui/components/Dialog'
import { EmptyState } from '@/ui/components/EmptyState'
import { Input } from '@/ui/components/Input'
import { Skeleton } from '@/ui/components/Skeleton'
import { useToast } from '@/ui/components/Toast'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/ui/components/Tooltip'
import { UploadPanel } from './UploadPanel'
import { UrlCrawlForm } from './UrlCrawlForm'

type TablerIcon = typeof IconUpload

const TYPE_META: Record<DataSourceType, { icon: TablerIcon; label: string }> = {
  upload: { icon: IconUpload, label: 'File upload' },
  url_crawl: { icon: IconWorld, label: 'Website crawl' },
  s3: { icon: IconBrandAmazon, label: 'Amazon S3' },
  sharepoint: { icon: IconBrandWindows, label: 'SharePoint' },
}

function SourceStatusBadge({ source }: { source: DataSource }) {
  if (source.status === 'syncing') return <Badge variant="indexing">Syncing</Badge>
  if (source.status === 'error') {
    const badge = <Badge variant="failed">Failed</Badge>
    if (!source.lastError) return badge
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex" tabIndex={0}>
              {badge}
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{source.lastError}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }
  return <Badge variant="default">Idle</Badge>
}

interface ComingSoonCardProps {
  icon: TablerIcon
  title: string
  description: string
  fields: { id: string; label: string; placeholder: string }[]
}

function ComingSoonCard({ icon: Icon, title, description, fields }: ComingSoonCardProps) {
  return (
    <Card className="flex flex-col gap-4 bg-surface-sidebar hover:border-border-card hover:shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-raised text-fg-secondary">
            <Icon size={18} />
          </span>
          <div className="flex flex-col gap-0.5">
            <h3 className="text-md font-semibold text-fg-primary">{title}</h3>
            <p className="text-sm text-fg-secondary">{description}</p>
          </div>
        </div>
        <Badge variant="default" className="shrink-0">
          Coming soon
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {fields.map((field) => (
          <Input
            key={field.id}
            id={field.id}
            label={field.label}
            placeholder={field.placeholder}
            disabled
          />
        ))}
      </div>
    </Card>
  )
}

interface SourcesListProps {
  kbId: string
}

export function SourcesList({ kbId }: SourcesListProps) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [deleteTarget, setDeleteTarget] = useState<DataSource | null>(null)

  const sourcesQuery = useQuery({
    queryKey: qk.kb.sources(kbId),
    queryFn: () => dataSourcesApi.listByKb(kbId),
    refetchInterval: (query) =>
      query.state.data?.some((source) => source.status === 'syncing') ? 4000 : false,
  })

  const syncMutation = useMutation({
    mutationFn: (id: string) => dataSourcesApi.sync(id),
    onSuccess: () => {
      toast('Sync started', 'success')
      void queryClient.invalidateQueries({ queryKey: qk.kb.root })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => dataSourcesApi.remove(id),
    onSuccess: () => {
      toast('Source deleted', 'success')
      setDeleteTarget(null)
      void queryClient.invalidateQueries({ queryKey: qk.kb.root })
    },
  })

  const sources = sourcesQuery.data ?? []

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        {sourcesQuery.isPending &&
          Array.from({ length: 2 }).map((_, index) => (
            <Card key={index} className="flex items-center gap-4 px-4 py-3">
              <Skeleton className="h-9 w-9 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-5 w-16" />
            </Card>
          ))}

        {!sourcesQuery.isPending && sources.length === 0 && (
          <EmptyState
            icon={<IconWorld size={28} />}
            title="No sources yet"
            description="Connect an upload or website source below to start ingesting documents."
          />
        )}

        {sources.map((source) => {
          const meta = TYPE_META[source.type]
          const Icon = meta.icon
          return (
            <Card key={source.id} className="flex items-center gap-4 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-raised text-fg-secondary">
                <Icon size={18} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-base font-medium text-fg-primary">
                  {source.name}
                </span>
                <span className="truncate text-xs text-fg-tertiary">
                  {meta.label} &middot;{' '}
                  {source.lastSyncedAt
                    ? `Synced ${formatRelativeTime(source.lastSyncedAt)}`
                    : 'Never synced'}
                </span>
              </div>
              <SourceStatusBadge source={source} />
              {source.type !== 'upload' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => syncMutation.mutate(source.id)}
                  loading={syncMutation.isPending && syncMutation.variables === source.id}
                  disabled={source.status === 'syncing'}
                >
                  Sync now
                </Button>
              )}
              <button
                type="button"
                aria-label={`Delete ${source.name}`}
                onClick={() => setDeleteTarget(source)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill text-fg-tertiary transition-colors duration-100 hover:bg-surface-raised hover:text-danger focus-visible:outline-none focus-visible:shadow-focus"
              >
                <IconTrash size={16} />
              </button>
            </Card>
          )
        })}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-md font-semibold text-fg-primary">Add source</h2>
          <p className="text-sm text-fg-secondary">
            Bring documents into this knowledge base.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <UploadPanel kbId={kbId} sources={sources} />
          <UrlCrawlForm kbId={kbId} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <ComingSoonCard
            icon={IconBrandAmazon}
            title="Amazon S3"
            description="Sync documents from a bucket."
            fields={[
              { id: 's3-bucket', label: 'Bucket', placeholder: 'my-company-docs' },
              { id: 's3-region', label: 'Region', placeholder: 'us-east-1' },
            ]}
          />
          <ComingSoonCard
            icon={IconBrandWindows}
            title="SharePoint"
            description="Sync a document library."
            fields={[
              {
                id: 'sharepoint-site',
                label: 'Site URL',
                placeholder: 'https://company.sharepoint.com/sites/docs',
              },
              {
                id: 'sharepoint-library',
                label: 'Library name',
                placeholder: 'Documents',
              },
            ]}
          />
        </div>
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="Delete source"
        description={
          deleteTarget
            ? `"${deleteTarget.name}" will be removed. Documents it already ingested stay in the knowledge base.`
            : undefined
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </div>
  )
}
