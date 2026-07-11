import { NavLink, useLocation } from 'react-router-dom'
import {
  IconHome,
  IconRobot,
  IconTool,
  IconMessageCircle,
  IconSettings,
  IconUsers,
  IconPlug,
  IconBook,
  IconChartBar,
  IconBolt,
  IconLogout,
} from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { useNavigate } from 'react-router-dom'

interface NavItem {
  label: string
  to: string
  icon: React.ReactNode
  badge?: string | number
}

const NAV_PRIMARY: NavItem[] = [
  { label: 'Home',      to: '/dashboard',    icon: <IconHome size={16} /> },
  { label: 'Agents',    to: '/agents',       icon: <IconRobot size={16} /> },
  { label: 'Chats',     to: '/chats',        icon: <IconMessageCircle size={16} />, badge: 3 },
  { label: 'Knowledge', to: '/knowledge',    icon: <IconBook size={16} /> },
  { label: 'Tools',     to: '/tools',        icon: <IconTool size={16} /> },
]

const NAV_MANAGE: NavItem[] = [
  { label: 'Analytics',    to: '/analytics',    icon: <IconChartBar size={16} /> },
  { label: 'Team',         to: '/team',         icon: <IconUsers size={16} /> },
  { label: 'Integrations', to: '/integrations', icon: <IconPlug size={16} /> },
]

function NavItem({ item }: { item: NavItem }) {
  const location = useLocation()
  const active = location.pathname === item.to || location.pathname.startsWith(item.to + '/')
  return (
    <NavLink
      to={item.to}
      className={cn(
        'flex items-center gap-2.5 rounded-md px-2.5 py-[5px] text-[13px] font-medium transition-colors duration-100',
        active
          ? 'bg-[#EBEBEB] text-[#1A1A1A]'
          : 'text-[#6B7280] hover:bg-[#F0F0F0] hover:text-[#1A1A1A]'
      )}
    >
      <span className={cn('shrink-0', active ? 'text-[#1A1A1A]' : 'text-[#9CA3AF]')}>
        {item.icon}
      </span>
      <span className="flex-1 truncate">{item.label}</span>
      {item.badge !== undefined && (
        <span className="rounded-full bg-[#E5E7EB] px-1.5 py-0.5 text-[11px] font-medium text-[#6B7280] leading-none">
          {item.badge}
        </span>
      )}
    </NavLink>
  )
}

export function Sidebar() {
  const navigate = useNavigate()
  return (
    <aside className="flex w-[220px] shrink-0 flex-col h-screen border-r border-[#E5E7EB]" style={{ background: 'linear-gradient(180deg, #EAF4FB 0%, #FEF3EC 100%)' }}>
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 h-[60px] border-b border-[#E5E7EB] shrink-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1A1A1A]">
          <IconBolt size={15} className="text-white" />
        </div>
        <span className="text-[17px] font-bold text-[#1A1A1A] tracking-tight">Forge</span>
      </div>

      {/* Nav */}
      <div className="flex flex-1 flex-col px-2 py-2 overflow-y-auto gap-0.5">
        {NAV_PRIMARY.map((item) => <NavItem key={item.to} item={item} />)}

        <div className="mt-3 mb-1 px-2.5 pt-3 border-t border-[#E5E7EB]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Manage
          </p>
        </div>
        {NAV_MANAGE.map((item) => <NavItem key={item.to} item={item} />)}
      </div>

      {/* Bottom */}
      <div className="flex flex-col gap-0.5 px-2 py-3 border-t border-[#E5E7EB] shrink-0">
        <NavItem item={{ label: 'Settings', to: '/settings', icon: <IconSettings size={16} /> }} />

        {/* User row */}
        <div className="flex items-center gap-2.5 px-2.5 py-2 mt-1 rounded-md hover:bg-[#F0F0F0] transition-colors">
          <div className="h-7 w-7 rounded-full bg-[#1A1A1A] flex items-center justify-center shrink-0">
            <span className="text-[11px] font-semibold text-white">OL</span>
          </div>
          <span className="text-[13px] font-medium text-[#1A1A1A] truncate flex-1">Oliver</span>
          <button
            onClick={() => navigate('/login')}
            title="Sign out"
            className="text-[#9CA3AF] hover:text-[#1A1A1A] transition-colors shrink-0"
          >
            <IconLogout size={15} />
          </button>
        </div>
      </div>
    </aside>
  )
}
