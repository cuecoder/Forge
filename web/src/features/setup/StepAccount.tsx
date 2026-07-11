import { Controller, useFormContext } from 'react-hook-form'
import { Input } from '@/ui/components/Input'
import type { SetupFormValues } from './setupForm'

/** Step 1 — the first admin account for this instance. */
export function StepAccount() {
  const {
    control,
    formState: { errors },
  } = useFormContext<SetupFormValues>()

  return (
    <div className="flex flex-col gap-4">
      <Controller
        name="adminName"
        control={control}
        render={({ field }) => (
          <Input
            label="Full name"
            id="setup-admin-name"
            placeholder="Your name"
            autoComplete="name"
            error={errors.adminName?.message}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      <Controller
        name="email"
        control={control}
        render={({ field }) => (
          <Input
            label="Email"
            id="setup-email"
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
            error={errors.email?.message}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      <Controller
        name="password"
        control={control}
        render={({ field }) => (
          <Input
            label="Password"
            id="setup-password"
            type="password"
            placeholder="At least 8 characters"
            autoComplete="new-password"
            error={errors.password?.message}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      <Controller
        name="confirmPassword"
        control={control}
        render={({ field }) => (
          <Input
            label="Confirm password"
            id="setup-confirm-password"
            type="password"
            placeholder="Repeat your password"
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
    </div>
  )
}
