import { useState } from 'react'
import { Link, useLocation, useNavigate, type Location } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { IconEye, IconEyeOff } from '@tabler/icons-react'
import { normalizeError } from '@/api/errors'
import { useAuth } from '@/auth/useAuth'
import { cn } from '@/lib/utils'
import { Button } from '@/ui/components/Button'
import { Field, Input } from '@/ui/components/Input'

const loginSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

type LoginValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [showPassword, setShowPassword] = useState(false)

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
    mode: 'onTouched',
  })

  const onSubmit = async (values: LoginValues) => {
    try {
      await login(values.email, values.password)
      const from = (location.state as { from?: Location } | null)?.from
      navigate(from?.pathname ?? '/dashboard', { replace: true })
    } catch (error) {
      setError('root', { type: 'server', message: normalizeError(error).message })
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-fg-primary">Sign in to Forge</h1>
        <p className="mt-1 text-sm text-fg-secondary">
          Enter your credentials to access your workspace.
        </p>
      </div>

      <form
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        {errors.root?.message && (
          <div role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger">
            {errors.root.message}
          </div>
        )}

        <Controller
          name="email"
          control={control}
          render={({ field }) => (
            <Input
              label="Email"
              id="login-email"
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
            <Field label="Password" htmlFor="login-password" error={errors.password?.message}>
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className={cn(
                    'pr-10',
                    errors.password && 'border-danger focus:border-danger focus:shadow-focus-danger'
                  )}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-pill text-fg-tertiary transition-colors duration-100 hover:text-fg-secondary focus-visible:outline-none focus-visible:shadow-focus"
                >
                  {showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                </button>
              </div>
            </Field>
          )}
        />

        <Button type="submit" variant="brand" className="w-full" loading={isSubmitting}>
          Sign in
        </Button>

        <div className="flex justify-center">
          <Link
            to="/forgot-password"
            className="rounded-sm text-sm text-brand transition-colors duration-100 hover:text-brand-hover focus-visible:outline-none focus-visible:shadow-focus"
          >
            Forgot password?
          </Link>
        </div>
      </form>
    </div>
  )
}
