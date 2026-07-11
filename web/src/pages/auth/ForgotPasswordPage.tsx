import { Link } from 'react-router-dom'
import { IconArrowLeft, IconLock, IconUsers } from '@tabler/icons-react'
import { Card } from '@/ui/components/Card'

export function ForgotPasswordPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-pill bg-brand-muted">
          <IconLock size={22} className="text-brand" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-fg-primary">Reset your password</h1>
          <p className="mt-1 text-sm text-fg-secondary">
            This deployment is self-hosted and doesn't send email, so password resets are
            handled by an administrator.
          </p>
        </div>
      </div>

      <Card>
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-raised text-fg-secondary">
            <IconUsers size={16} />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-md font-semibold text-fg-primary">
              Ask your workspace owner to reset your password
            </h2>
            <p className="text-sm text-fg-secondary">
              A workspace owner or admin can set a new password for your account from the
              team settings. Once it's been reset, you can sign in with the new password
              right away.
            </p>
          </div>
        </div>
      </Card>

      <Link
        to="/login"
        className="flex items-center justify-center gap-1.5 rounded-sm text-sm text-brand transition-colors duration-100 hover:text-brand-hover focus-visible:outline-none focus-visible:shadow-focus"
      >
        <IconArrowLeft size={14} />
        Back to sign in
      </Link>
    </div>
  )
}
