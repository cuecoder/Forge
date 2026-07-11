import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { UpdateTenantRequestSchema, type TenantStatus } from '@forge/contracts'
import { qk } from '@/api/queryKeys'
import { useAuth } from '@/auth/useAuth'
import { Badge } from '@/ui/components/Badge'
import { Button } from '@/ui/components/Button'
import { Card, CardBody, CardHeader } from '@/ui/components/Card'
import { ConfirmDialog } from '@/ui/components/Dialog'
import { Input } from '@/ui/components/Input'
import { useToast } from '@/ui/components/Toast'
import { applyFieldErrors } from '@/features/settings/applyFieldErrors'
import { SectionHeading } from '@/features/settings/SectionHeading'
import { deleteTenant, getTenant, updateTenant } from '@/features/settings/tenantApi'

const workspaceSchema = UpdateTenantRequestSchema.required()
type WorkspaceForm = z.infer<typeof workspaceSchema>

const STATUS_BADGES: Record<
  TenantStatus,
  { label: string; variant: 'active' | 'indexing' | 'failed' | 'suspended' }
> = {
  active: { label: 'Active', variant: 'active' },
  provisioning: { label: 'Provisioning', variant: 'indexing' },
  failed: { label: 'Failed', variant: 'failed' },
  suspended: { label: 'Suspended', variant: 'suspended' },
}

export function TenantSettingsPage() {
  const { tenant, logout } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [deleteOpen, setDeleteOpen] = useState(false)

  // Enriches the auth snapshot with provisioning details; the page still
  // renders from the auth tenant if this endpoint is unavailable.
  const detailQuery = useQuery({
    queryKey: [...qk.auth.me, 'tenant', tenant?.id],
    queryFn: () => getTenant(tenant!.id),
    enabled: tenant !== null,
    meta: { silentError: true },
  })
  const detail = detailQuery.data

  const form = useForm<WorkspaceForm>({
    resolver: zodResolver(workspaceSchema),
    values: { name: detail?.name ?? tenant?.name ?? '' },
  })

  const saveWorkspace = useMutation({
    mutationFn: (body: WorkspaceForm) => updateTenant(tenant!.id, body),
    onSuccess: () => {
      toast('Workspace updated', 'success')
      void queryClient.invalidateQueries({ queryKey: qk.auth.me })
    },
    onError: (error) => applyFieldErrors(error, form.setError),
  })

  const removeWorkspace = useMutation({
    mutationFn: () => deleteTenant(tenant!.id),
    onSuccess: () => {
      toast('Workspace deleted', 'success')
      void logout()
    },
  })

  if (!tenant) return null

  const status = detail?.status ?? tenant.status
  const statusBadge = STATUS_BADGES[status]
  const provisioningError = detail?.provisioningError

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Workspace"
        description="Name, status and tenant-wide options for this workspace."
      />

      <Card>
        <form
          onSubmit={form.handleSubmit((values) => saveWorkspace.mutate(values))}
          className="flex flex-col gap-5"
          noValidate
        >
          <Controller
            name="name"
            control={form.control}
            render={({ field }) => (
              <Input
                label="Workspace name"
                id="workspace-name"
                placeholder="Workspace name"
                error={form.formState.errors.name?.message}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
          <Input label="Slug" id="workspace-slug" value={tenant.slug} disabled readOnly />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-fg-primary">Status</span>
            <div>
              <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            </div>
            {status === 'failed' && provisioningError && (
              <p className="text-xs text-danger">{provisioningError}</p>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saveWorkspace.isPending}>
              Save changes
            </Button>
          </div>
        </form>
      </Card>

      <Card className="border-danger/30">
        <CardHeader>
          <h3 className="text-md font-semibold text-danger">Danger zone</h3>
        </CardHeader>
        <CardBody className="flex items-center justify-between gap-4">
          <p className="text-sm text-fg-secondary">
            Deleting this workspace permanently removes its agents, knowledge bases,
            conversations and members. This cannot be undone.
          </p>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Delete workspace
          </Button>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete workspace"
        description="This permanently deletes the workspace and all of its data. There is no way back."
        confirmLabel="Delete workspace"
        variant="danger"
        requireText={tenant.slug}
        loading={removeWorkspace.isPending}
        onConfirm={() => removeWorkspace.mutate()}
      />
    </div>
  )
}
