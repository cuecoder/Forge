import { NavLink, useLocation } from 'react-router-dom'
import {
  IconLayoutGrid,
  IconRobot,
  IconBook2,
  IconTool,
  IconMessages,
  IconSettings,
  IconBolt,
  IconLogout,
} from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { Avatar } from '@/ui/components/Avatar'

interface NavItemConfig {
  label: string
  to: string
  icon: React.ReactNode
}

const NAV_PRIMARY: NavItemConfig[] = [
  { label: 'Dashboard', to: '/dashboard', icon: <IconLayoutGrid size={16} /> },
  { label: 'Agents', to: '/agents', icon: <IconRobot size={16} /> },
  { label: 'Knowledge', to: '/knowledge', icon: <IconBook2 size={16} /> },
  { label: 'Tools', to: '/tools', icon: <IconTool size={16} /> },
  { label: 'Conversations', to: '/conversations', icon: <IconMessages size={16} /> },
]

function NavItem({ item }: { item: NavItemConfig }) {
  const location = useLocation()
  const active = location.pathname === item.to || location.pathname.startsWith(item.to + '/')
  return (
    <NavLink
      to={item.to}
      className={cn(
        'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors duration-100',
        'focus-visible:outline-none focus-visible:shadow-focus',
        active
          ? 'bg-brand-muted text-fg-primary'
          : 'text-fg-secondary hover:bg-surface-raised hover:text-fg-primary'
      )}
    >
      <span className={cn('shrink-0', active ? 'text-brand' : 'text-fg-tertiary')}>
        {item.icon}
      </span>
      <span className="flex-1 truncate">{item.label}</span>
    </NavLink>
  )
}

interface SidebarProps {
  user?: {
    name: string
    email: string
  }
  onLogout?: () => void
}

export function Sidebar({ user, onLogout }: SidebarProps) {
  return (
    <aside className="flex w-[220px] shrink-0 flex-col h-screen bg-surface-sidebar border-r border-border">
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 h-[60px] border-b border-border shrink-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink">
          <IconBolt size={15} className="text-white" />
        </div>
        <span className="text-md font-bold text-fg-primary tracking-tight">Forge</span>
      </div>

      {/* Nav */}
      <nav className="flex flex-1 flex-col px-2 py-2 overflow-y-auto gap-0.5">
        {NAV_PRIMARY.map((item) => (
          <NavItem key={item.to} item={item} />
        ))}
      </nav>

      {/* Bottom */}
      <div className="flex flex-col gap-0.5 px-2 py-3 border-t border-border shrink-0">
        <NavItem
          item={{ label: 'Settings', to: '/settings', icon: <IconSettings size={16} /> }}
        />

        {user && (
          <div className="flex items-center gap-2.5 px-2.5 py-2 mt-1 rounded-md hover:bg-surface-raised transition-colors">
            <Avatar name={user.name} size="sm" />
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-sm font-medium text-fg-primary truncate">{user.name}</span>
              <span className="text-xs text-fg-tertiary truncate">{user.email}</span>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="rounded-pill text-fg-tertiary hover:text-fg-primary transition-colors shrink-0 focus-visible:outline-none focus-visible:shadow-focus"
              >
                <IconLogout size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
