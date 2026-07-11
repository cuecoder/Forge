import { cn } from '@/lib/utils'

const PALETTE = [
  'bg-orange-500',
  'bg-violet-500',
  'bg-teal-600',
  'bg-blue-500',
  'bg-rose-500',
  'bg-amber-500',
  'bg-indigo-500',
  'bg-emerald-600',
]

function colorFromName(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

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
  className?: string
}

const sizes = { sm: 'h-7 w-7 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-12 w-12 text-base' }

export function Avatar({ name, src, size = 'md', className }: AvatarProps) {
  const color = colorFromName(name)
  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-full ring-2 ring-white overflow-hidden',
        sizes[size],
        !src && color,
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
