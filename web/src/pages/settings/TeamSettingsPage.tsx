import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconX } from '@tabler/icons-react'
import { teamApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { formatRelativeTime } from '@/lib/format'
import { Card, CardBody, CardHeader } from '@/ui/components/Card'
import { useToast } from '@/ui/components/Toast'
import { MembersTable } from '@/features/settings/MembersTable'
import { RoleBadge } from '@/features/settings/RoleBadge'
import { SectionHeading } from '@/features/settings/SectionHeading'

export function TeamSettingsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const invitesQuery = useQuery({ queryKey: qk.team.invites, queryFn: teamApi.invites })
  const invites = invitesQuery.data ?? []

  const revokeInvite = useMutation({
    mutationFn: (id: string) => teamApi.revokeInvite(id),
    onSuccess: () => {
      toast('Invite revoked', 'success')
      void queryClient.invalidateQueries({ queryKey: qk.team.invites })
    },
  })

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Team"
        description="Manage who has access to this workspace."
      />

      <MembersTable />

      {invites.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="text-md font-semibold text-fg-primary">Pending invites</h3>
          </CardHeader>
          <CardBody>
            <ul className="divide-y divide-border">
              {invites.map((invite) => (
                <li
                  key={invite.id}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-base text-fg-primary">
                      {invite.email}
                    </span>
                    <span className="text-xs text-fg-secondary">
                      Expires {formatRelativeTime(invite.expiresAt)}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <RoleBadge role={invite.role} />
                    <button
                      type="button"
                      aria-label={`Revoke invite for ${invite.email}`}
                      disabled={revokeInvite.isPending}
                      onClick={() => revokeInvite.mutate(invite.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-pill text-fg-tertiary transition-colors duration-100 hover:bg-surface-raised hover:text-danger focus-visible:outline-none focus-visible:shadow-focus disabled:pointer-events-none disabled:opacity-50"
                    >
                      <IconX size={16} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
