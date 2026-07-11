import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CreateInviteRequestSchema,
  type CreateInviteRequest,
  type InviteResponse,
} from '@forge/contracts'
import { teamApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { Button } from '@/ui/components/Button'
import { CodeBlock } from '@/ui/components/CodeBlock'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/ui/components/Dialog'
import { Field, Input } from '@/ui/components/Input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/components/Select'
import { applyFieldErrors } from './applyFieldErrors'

interface InviteMemberDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function InviteMemberDialog({ open, onOpenChange }: InviteMemberDialogProps) {
  const queryClient = useQueryClient()
  const [created, setCreated] = useState<InviteResponse | null>(null)

  const form = useForm<CreateInviteRequest>({
    resolver: zodResolver(CreateInviteRequestSchema),
    defaultValues: { email: '', role: 'member' },
  })

  useEffect(() => {
    if (!open) {
      form.reset()
      setCreated(null)
    }
  }, [open, form])

  const createInvite = useMutation({
    mutationFn: teamApi.createInvite,
    onSuccess: (invite) => {
      setCreated(invite)
      void queryClient.invalidateQueries({ queryKey: qk.team.invites })
    },
    onError: (error) => applyFieldErrors(error, form.setError),
  })

  const errors = form.formState.errors

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {created ? (
          <>
            <DialogHeader
              title="Invite created"
              description={`Send this invite token to ${created.email}.`}
            />
            <div className="flex flex-col gap-2 pt-4">
              <CodeBlock code={created.inviteToken} />
              <p className="text-xs text-fg-secondary">Share this token — shown once.</p>
            </div>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form
            onSubmit={form.handleSubmit((values) => createInvite.mutate(values))}
            noValidate
          >
            <DialogHeader
              title="Invite member"
              description="They join this workspace with the role you pick."
            />
            <div className="flex flex-col gap-4 pt-4">
              <Controller
                name="email"
                control={form.control}
                render={({ field }) => (
                  <Input
                    label="Email"
                    id="invite-email"
                    type="email"
                    placeholder="name@company.com"
                    autoComplete="off"
                    error={errors.email?.message}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              <Controller
                name="role"
                control={form.control}
                render={({ field }) => (
                  <Field label="Role" htmlFor="invite-role" error={errors.role?.message}>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="invite-role">
                        <SelectValue placeholder="Pick a role" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="member">Member</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={createInvite.isPending}>
                Create invite
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
