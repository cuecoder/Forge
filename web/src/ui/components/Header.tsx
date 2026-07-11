import { IconBell, IconSearch } from '@tabler/icons-react'
import { cn } from '@/lib/utils'

interface Crumb {
  label: string
}

interface HeaderProps {
  breadcrumbs: Crumb[]
  className?: string
}

export function Header({ breadcrumbs, className }: HeaderProps) {
  const current = breadcrumbs[breadcrumbs.length - 1]?.label ?? ''
  return (
    <header
      className={cn(
        'h-[52px] flex items-center justify-between px-6 bg-white border-b border-border shrink-0',
        className
      )}
    >
      <span className="text-[15px] font-semibold text-fg-primary">{current}</span>

      <div className="flex items-center gap-1.5">
        <button className="flex h-8 w-8 items-center justify-center rounded-md text-fg-tertiary hover:bg-surface-raised hover:text-fg-secondary transition-colors">
          <IconSearch size={15} />
        </button>
        <button className="relative flex h-8 w-8 items-center justify-center rounded-md text-fg-tertiary hover:bg-surface-raised hover:text-fg-secondary transition-colors">
          <IconBell size={15} />
          <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#6366F1]" />
        </button>
        <div className="h-7 w-7 rounded-full bg-[#1A1A1A] flex items-center justify-center ml-1 cursor-pointer">
          <span className="text-[10px] font-semibold text-white">SM</span>
        </div>
      </div>
    </header>
  )
}
