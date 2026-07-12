import { useNavigate } from 'react-router-dom'
import { IconError404, IconArrowLeft } from '@tabler/icons-react'

export function NotFoundPage() {
  const navigate = useNavigate()
  return (
    <div className="flex h-full w-full items-center justify-center bg-surface">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-surface-page">
          <IconError404 size={32} className="text-fg-tertiary" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-md font-semibold text-fg-primary">Page not found</p>
          <p className="text-sm text-fg-secondary">This page doesn't exist or was moved.</p>
        </div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-1 flex items-center gap-1.5 rounded-sm text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:shadow-focus"
        >
          <IconArrowLeft size={14} />
          Go back
        </button>
      </div>
    </div>
  )
}
