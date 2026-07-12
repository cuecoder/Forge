import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/ui/components/Sidebar'
import { Header } from '@/ui/components/Header'
import { useAuth } from '@/auth/useAuth'

export function AppLayout() {
  const { user, logout } = useAuth()

  return (
    <div className="flex h-screen overflow-hidden bg-surface-page">
      <Sidebar
        user={user ? { name: user.name, email: user.email } : undefined}
        onLogout={() => {
          void logout()
        }}
      />
      <div className="flex flex-1 flex-col overflow-hidden bg-surface-page">
        <Header user={user ? { name: user.name } : undefined} />
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
