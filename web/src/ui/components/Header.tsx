import { useMatches } from 'react-router-dom'
import { IconBell, IconSearch } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { Breadcrumbs, type Crumb } from '@/ui/components/Breadcrumbs'
import { Avatar } from '@/ui/components/Avatar'

interface HeaderProps {
  user?: {
    name: string
  }
  className?: string
}

function isBreadcrumbHandle(handle: unknown): handle is { breadcrumb: string } {
  return (
    typeof handle === 'object' &&
    handle !== null &&
    typeof (handle as { breadcrumb?: unknown }).breadcrumb === 'string'
  )
}

export function Header({ user, className }: HeaderProps) {
  const matches = useMatches()
  const crumbs: Crumb[] = matches
    .filter((match) => isBreadcrumbHandle(match.handle))
    .map((match) => ({
      label: (match.handle as { breadcrumb: string }).breadcrumb,
      to: match.pathname,
    }))

  return (
    <header
      className={cn(
        'h-[52px] flex items-center justify-between px-6 bg-surface border-b border-border shrink-0',
        className
      )}
    >
      <Breadcrumbs items={crumbs} />

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center rounded-pill text-fg-tertiary hover:bg-surface-raised hover:text-fg-secondary transition-colors focus-visible:outline-none focus-visible:shadow-focus"
        >
          <IconSearch size={15} />
        </button>
        <button
          type="button"
          className="relative flex h-8 w-8 items-center justify-center rounded-pill text-fg-tertiary hover:bg-surface-raised hover:text-fg-secondary transition-colors focus-visible:outline-none focus-visible:shadow-focus"
        >
          <IconBell size={15} />
          <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-brand" />
        </button>
        {user && <Avatar name={user.name} size="sm" className="ml-1 cursor-pointer" />}
      </div>
    </header>
  )
}
