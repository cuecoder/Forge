import { Outlet } from 'react-router-dom'
import { Sidebar } from '@/ui/components/Sidebar'

export function AppLayout() {
  return (
    <div className="flex h-screen overflow-hidden bg-surface-page">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden bg-white">
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
