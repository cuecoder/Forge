import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export interface Crumb {
  label: string
  to?: string
}

interface BreadcrumbsProps {
  items: Crumb[]
  className?: string
}

export function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  if (items.length === 0) return null
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center gap-1.5 min-w-0', className)}>
      {items.map((crumb, i) => {
        const isCurrent = i === items.length - 1
        return (
          <Fragment key={`${crumb.label}-${i}`}>
            {i > 0 && (
              <span aria-hidden="true" className="text-sm text-fg-tertiary select-none">
                /
              </span>
            )}
            {isCurrent ? (
              <span aria-current="page" className="text-sm font-medium text-fg-primary truncate">
                {crumb.label}
              </span>
            ) : crumb.to ? (
              <Link
                to={crumb.to}
                className="rounded-sm text-sm text-fg-tertiary hover:text-fg-secondary transition-colors truncate focus-visible:outline-none focus-visible:shadow-focus"
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="text-sm text-fg-tertiary truncate">{crumb.label}</span>
            )}
          </Fragment>
        )
      })}
    </nav>
  )
}
