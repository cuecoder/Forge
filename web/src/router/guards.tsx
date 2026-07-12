import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { useCan, type Permission } from '@/auth/roles'
import { Skeleton } from '@/ui/components/Skeleton'
import { useToast } from '@/ui/components/Toast'

/** Full-screen app-shell skeleton shown while the session is restoring. */
function BootScreen() {
  return (
    <div className="flex h-screen overflow-hidden bg-surface-page">
      <div className="hidden w-[220px] shrink-0 flex-col border-r border-border bg-surface-sidebar px-4 py-5 md:flex">
        <Skeleton className="h-8 w-28" />
        <div className="mt-8 flex flex-col gap-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-full" />
          ))}
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center">
        <div className="flex w-full max-w-sm flex-col items-center gap-3 px-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-4 w-56" />
        </div>
      </div>
    </div>
  )
}

/** Gate for the authenticated app shell. */
export function RequireAuth() {
  const { status, needsSetup } = useAuth()
  const location = useLocation()

  if (status === 'booting') return <BootScreen />
  if (needsSetup) return <Navigate to="/register" replace />
  if (status === 'anon') {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return <Outlet />
}

/** Keeps signed-in users out of the auth pages. */
export function RedirectIfAuthed() {
  const { status } = useAuth()

  if (status === 'booting') return <BootScreen />
  if (status === 'authed') return <Navigate to="/dashboard" replace />
  return <Outlet />
}

/** The setup wizard is only reachable while the instance has no tenant. */
export function RequireSetupIncomplete() {
  const { status, needsSetup } = useAuth()

  if (status === 'booting') return <BootScreen />
  if (!needsSetup) return <Navigate to="/login" replace />
  return <Outlet />
}

/** Role gate: users without the permission bounce to the dashboard. */
export function RequireRole({ perm }: { perm: Permission }) {
  const allowed = useCan(perm)
  const { toast } = useToast()
  const notified = useRef(false)

  useEffect(() => {
    if (!allowed && !notified.current) {
      notified.current = true
      toast("You don't have access to that page", 'error')
    }
  }, [allowed, toast])

  if (!allowed) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
