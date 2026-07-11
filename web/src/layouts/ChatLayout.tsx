import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/ui/components/Sidebar'
import { useAuth } from '@/auth/useAuth'

/**
 * Full-height chat shell: sidebar plus the chat surface. No app header —
 * the chat page owns its own top bar.
 */
export function ChatLayout() {
  const { user, logout } = useAuth()

  return (
    <div className="flex h-screen flex-row overflow-hidden bg-surface-page">
      <Sidebar
        user={user ? { name: user.name, email: user.email } : undefined}
        onLogout={() => {
          void logout()
        }}
      />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
