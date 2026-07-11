import { useState } from 'react'
import { Link } from 'react-router-dom'
import { IconLock, IconArrowLeft, IconCircleCheck } from '@tabler/icons-react'
import { Button } from '@/ui/components/Button'
import { Input } from '@/ui/components/Input'

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-5 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-bg">
          <IconCircleCheck size={28} className="text-success" />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-fg-primary">Check your inbox</h2>
          <p className="mt-1.5 text-sm text-fg-secondary">
            We sent a reset link to your email. It expires in 15 minutes.
          </p>
        </div>
        <button
          onClick={() => setSent(false)}
          className="text-sm text-brand hover:text-brand-hover"
        >
          Resend link
        </button>
        <Link to="/login" className="flex items-center gap-1.5 text-sm text-fg-secondary hover:text-fg-primary">
          <IconArrowLeft size={14} />
          Back to sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-muted">
          <IconLock size={22} className="text-brand" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-fg-primary">Reset your password</h1>
          <p className="mt-1 text-sm text-fg-secondary">
            Enter your email and we'll send you a reset link.
          </p>
        </div>
      </div>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          setSent(true)
        }}
      >
        <Input label="Email" id="email" type="email" placeholder="you@company.com" />
        <Button variant="primary" className="w-full" size="md">
          Send reset link
        </Button>
      </form>

      <Link
        to="/login"
        className="flex items-center justify-center gap-1.5 text-sm text-fg-secondary hover:text-fg-primary"
      >
        <IconArrowLeft size={14} />
        Back to sign in
      </Link>
    </div>
  )
}
