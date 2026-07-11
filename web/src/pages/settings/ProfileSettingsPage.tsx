import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { UpdateUserRequestSchema } from '@forge/contracts'
import { teamApi } from '@/api/endpoints'
import { qk } from '@/api/queryKeys'
import { useAuth } from '@/auth/useAuth'
import { Avatar } from '@/ui/components/Avatar'
import { Button } from '@/ui/components/Button'
import { Card, CardBody, CardHeader } from '@/ui/components/Card'
import { Input } from '@/ui/components/Input'
import { useToast } from '@/ui/components/Toast'
import { applyFieldErrors } from '@/features/settings/applyFieldErrors'
import { RoleBadge } from '@/features/settings/RoleBadge'
import { SectionHeading } from '@/features/settings/SectionHeading'

const profileSchema = UpdateUserRequestSchema.pick({ name: true }).required()
type ProfileForm = z.infer<typeof profileSchema>

export function ProfileSettingsPage() {
  const { user, logout } = useAuth()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [signingOut, setSigningOut] = useState(false)

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    values: { name: user?.name ?? '' },
  })

  const saveProfile = useMutation({
    mutationFn: (body: ProfileForm) => teamApi.updateUser(user!.id, body),
    onSuccess: () => {
      toast('Profile updated', 'success')
      void queryClient.invalidateQueries({ queryKey: qk.auth.me })
      void queryClient.invalidateQueries({ queryKey: qk.team.members })
    },
    onError: (error) => applyFieldErrors(error, form.setError),
  })

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await logout()
    } finally {
      setSigningOut(false)
    }
  }

  if (!user) return null

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Profile"
        description="Your account details in this workspace."
      />

      <Card>
        <form
          onSubmit={form.handleSubmit((values) => saveProfile.mutate(values))}
          className="flex flex-col gap-5"
          noValidate
        >
          <div className="flex items-center gap-4">
            <Avatar name={user.name} size="lg" />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="truncate text-md font-medium text-fg-primary">
                {user.name}
              </span>
              <div>
                <RoleBadge role={user.role} />
              </div>
            </div>
          </div>
          <Controller
            name="name"
            control={form.control}
            render={({ field }) => (
              <Input
                label="Name"
                id="profile-name"
                placeholder="Your name"
                error={form.formState.errors.name?.message}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
          <Input
            label="Email"
            id="profile-email"
            value={user.email}
            disabled
            readOnly
          />
          <div className="flex justify-end">
            <Button type="submit" loading={saveProfile.isPending}>
              Save changes
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-md font-semibold text-fg-primary">Sessions</h3>
        </CardHeader>
        <CardBody className="flex items-center justify-between gap-4">
          <p className="text-sm text-fg-secondary">
            Your session refreshes automatically while you stay signed in. Signing out
            ends it on this device.
          </p>
          <Button variant="ghost" loading={signingOut} onClick={() => void handleSignOut()}>
            Sign out
          </Button>
        </CardBody>
      </Card>
    </div>
  )
}
