import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useAuth } from '@/auth/useAuth'
import { can, type Permission } from '@/auth/roles'

interface SettingsNavItem {
  label: string
  to: string
  perm?: Permission
}

const NAV_ITEMS: SettingsNavItem[] = [
  { label: 'Profile', to: '/settings/profile' },
  { label: 'Team', to: '/settings/team', perm: 'team.manage' },
  { label: 'Providers', to: '/settings/providers', perm: 'settings.providers' },
  { label: 'Workspace', to: '/settings/tenant', perm: 'settings.tenant' },
  { label: 'API', to: '/settings/api', perm: 'settings.providers' },
]

export function SettingsLayout() {
  const { user } = useAuth()
  const items = NAV_ITEMS.filter(
    (item) => !item.perm || can(user?.role, item.perm),
  )

  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <h1 className="text-xl font-semibold text-fg-primary">Settings</h1>
      <div className="flex items-start gap-10">
        <nav className="flex w-44 shrink-0 flex-col gap-0.5" aria-label="Settings">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-100',
                  isActive
                    ? 'bg-brand-muted text-fg-primary'
                    : 'text-fg-secondary hover:bg-surface-raised hover:text-fg-primary',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="w-full min-w-0 max-w-[720px]">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
