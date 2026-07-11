import { cn } from '@/lib/utils'

function initials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

interface AvatarProps {
  name: string
  src?: string
  size?: 'sm' | 'md' | 'lg'
  variant?: 'ink' | 'brand'
  className?: string
}

const sizes = { sm: 'h-7 w-7 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-12 w-12 text-base' }

const variants = { ink: 'bg-ink', brand: 'bg-brand' }

export function Avatar({ name, src, size = 'md', variant = 'ink', className }: AvatarProps) {
  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-full ring-2 ring-white overflow-hidden',
        sizes[size],
        !src && variants[variant],
        className
      )}
    >
      {src ? (
        <img src={src} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span className="font-medium text-white select-none">{initials(name)}</span>
      )}
    </div>
  )
}
