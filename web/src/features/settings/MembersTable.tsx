import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { IconChevronDown, IconTrash, IconUsers } from '@tabler/icons-react'
import type { InviteRole, TeamMember } from '@forge/contracts'
import { teamApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { useAuth } from '@/auth/useAuth'
import { useCan } from '@/auth/roles'
import { formatRelativeTime } from '@/lib/format'
import { Avatar } from '@/ui/components/Avatar'
import { Button } from '@/ui/components/Button'
import { ConfirmDialog } from '@/ui/components/Dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/ui/components/DropdownMenu'
import { EmptyState } from '@/ui/components/EmptyState'
import { DataTable, type Column } from '@/ui/components/Table'
import { useToast } from '@/ui/components/Toast'
import { InviteMemberDialog } from './InviteMemberDialog'
import { RoleBadge } from './RoleBadge'

export function MembersTable() {
  const { user } = useAuth()
  const canManage = useCan('team.manage')
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null)

  const membersQuery = useQuery({ queryKey: qk.team.members, queryFn: teamApi.members })
  const members = membersQuery.data ?? []

  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: InviteRole }) =>
      teamApi.updateUser(id, { role }),
    onSuccess: () => {
      toast('Role updated', 'success')
      void queryClient.invalidateQueries({ queryKey: qk.team.members })
    },
  })

  const removeMember = useMutation({
    mutationFn: (id: string) => teamApi.removeUser(id),
    onSuccess: () => {
      toast('Member removed', 'success')
      setRemoveTarget(null)
      void queryClient.invalidateQueries({ queryKey: qk.team.members })
    },
  })

  const columns: Column<TeamMember>[] = [
    {
      key: 'member',
      header: 'Member',
      cell: (member) => (
        <div className="flex items-center gap-3">
          <Avatar name={member.name} size="sm" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-base font-medium text-fg-primary">
              {member.name}
            </span>
            <span className="truncate text-xs text-fg-secondary">{member.email}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      width: '150px',
      cell: (member) =>
        canManage && member.role !== 'owner' ? (
          <DropdownMenu>
            <DropdownMenuTrigger>
              <button
                type="button"
                aria-label={`Change role for ${member.name}`}
                disabled={changeRole.isPending}
                className="inline-flex items-center gap-1 rounded-pill transition-opacity duration-100 focus-visible:outline-none focus-visible:shadow-focus disabled:opacity-50"
              >
                <RoleBadge role={member.role} />
                <IconChevronDown size={14} className="text-fg-tertiary" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {(['admin', 'member'] as const).map((role) => (
                <DropdownMenuItem
                  key={role}
                  onSelect={() => {
                    if (member.role !== role) changeRole.mutate({ id: member.id, role })
                  }}
                >
                  {role === 'admin' ? 'Admin' : 'Member'}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <RoleBadge role={member.role} />
        ),
    },
    {
      key: 'joined',
      header: 'Joined',
      width: '140px',
      cell: (member) => (
        <span className="text-sm text-fg-secondary">
          {formatRelativeTime(member.createdAt)}
        </span>
      ),
    },
    {
      key: 'lastActive',
      header: 'Last active',
      width: '140px',
      cell: (member) => (
        <span className="text-sm text-fg-secondary">
          {member.lastLoginAt ? formatRelativeTime(member.lastLoginAt) : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '56px',
      align: 'right',
      cell: (member) =>
        canManage && member.role !== 'owner' && member.id !== user?.id ? (
          <button
            type="button"
            aria-label={`Remove ${member.name}`}
            onClick={() => setRemoveTarget(member)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-pill text-fg-tertiary transition-colors duration-100 hover:bg-surface-raised hover:text-danger focus-visible:outline-none focus-visible:shadow-focus"
          >
            <IconTrash size={16} />
          </button>
        ) : null,
    },
  ]

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-fg-secondary">
          {members.length} member{members.length === 1 ? '' : 's'}
        </p>
        {canManage && (
          <Button variant="brand" onClick={() => setInviteOpen(true)}>
            Invite member
          </Button>
        )}
      </div>
      <DataTable
        columns={columns}
        data={members}
        isLoading={membersQuery.isPending}
        rowKey={(member) => member.id}
        emptyState={
          <EmptyState
            icon={<IconUsers size={28} />}
            title="No members yet"
            description="Invite teammates to collaborate in this workspace."
          />
        }
      />
      <InviteMemberDialog open={inviteOpen} onOpenChange={setInviteOpen} />
      <ConfirmDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null)
        }}
        title="Remove member"
        description={
          removeTarget
            ? `${removeTarget.name} loses access to this workspace immediately.`
            : undefined
        }
        confirmLabel="Remove"
        variant="danger"
        loading={removeMember.isPending}
        onConfirm={() => {
          if (removeTarget) removeMember.mutate(removeTarget.id)
        }}
      />
    </div>
  )
}
