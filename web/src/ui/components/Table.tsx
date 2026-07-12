import { IconChevronDown, IconChevronLeft, IconChevronRight, IconChevronUp } from '@tabler/icons-react'
import { cn } from '@/lib/utils'
import { Skeleton } from './Skeleton'
import type { ReactNode } from 'react'

export interface Column<T> {
  /** Stable identifier; doubles as the sort key sent to the API. */
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  sortable?: boolean
  /** CSS width, e.g. '160px' or '20%'. */
  width?: string
  align?: 'left' | 'center' | 'right'
}

const alignClass = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
} as const

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  isLoading?: boolean
  /** Rendered centered when there is no data and loading is finished. */
  emptyState?: ReactNode
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  /** Active sort column key. */
  sort?: string
  order?: 'asc' | 'desc'
  onSortChange?: (key: string) => void
  /** Rendered below the table, typically a TablePagination. */
  footer?: ReactNode
  className?: string
}

const SKELETON_ROWS = 5

export function DataTable<T>({
  columns,
  data,
  isLoading = false,
  emptyState,
  rowKey,
  onRowClick,
  sort,
  order = 'asc',
  onSortChange,
  footer,
  className,
}: DataTableProps<T>) {
  const isEmpty = !isLoading && data.length === 0

  return (
    <div
      className={cn(
        'bg-surface border border-border-card rounded-lg overflow-hidden shadow-card',
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="h-10 bg-surface-sidebar">
              {columns.map((column) => {
                const isActive = sort === column.key
                const align = alignClass[column.align ?? 'left']
                return (
                  <th
                    key={column.key}
                    scope="col"
                    style={column.width ? { width: column.width } : undefined}
                    className={cn(
                      'px-4 text-sm font-medium text-fg-secondary whitespace-nowrap',
                      align
                    )}
                    aria-sort={
                      isActive ? (order === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    {column.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(column.key)}
                        className={cn(
                          'group inline-flex items-center gap-1 rounded-sm font-medium transition-colors duration-100',
                          'hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-focus',
                          isActive && 'text-fg-primary'
                        )}
                      >
                        {column.header}
                        {isActive ? (
                          order === 'asc' ? (
                            <IconChevronUp size={14} className="shrink-0 text-brand" />
                          ) : (
                            <IconChevronDown size={14} className="shrink-0 text-brand" />
                          )
                        ) : (
                          <IconChevronDown
                            size={14}
                            className="shrink-0 text-fg-tertiary opacity-0 transition-opacity duration-100 group-hover:opacity-100"
                          />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {isLoading &&
              Array.from({ length: SKELETON_ROWS }).map((_, rowIndex) => (
                <tr key={rowIndex} className="h-12 border-t border-border">
                  {columns.map((column) => (
                    <td key={column.key} className="px-4">
                      <Skeleton className="h-4 w-full max-w-[160px]" />
                    </td>
                  ))}
                </tr>
              ))}
            {isEmpty && (
              <tr className="border-t border-border">
                <td colSpan={columns.length}>
                  <div className="flex items-center justify-center py-12">{emptyState}</div>
                </td>
              </tr>
            )}
            {!isLoading &&
              data.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (event) => {
                          if (event.key === 'Enter') onRowClick(row)
                        }
                      : undefined
                  }
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(
                    'h-12 border-t border-border transition-colors duration-100 hover:bg-surface-raised',
                    'focus-visible:outline-none focus-visible:bg-surface-raised',
                    onRowClick && 'cursor-pointer'
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-4 text-base text-fg-primary',
                        alignClass[column.align ?? 'left']
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {footer && <div className="border-t border-border px-4 py-3">{footer}</div>}
    </div>
  )
}

interface TablePaginationProps {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
}

export function TablePagination({ page, pageSize, total, onPageChange }: TablePaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const lastPage = Math.max(1, Math.ceil(total / pageSize))

  const navButtonClass = cn(
    'flex h-7 w-7 items-center justify-center rounded-pill border border-border-strong text-fg-secondary',
    'transition-colors duration-100 hover:bg-surface-raised hover:text-fg-primary',
    'focus-visible:outline-none focus-visible:shadow-focus',
    'disabled:pointer-events-none disabled:opacity-40'
  )

  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-sm text-fg-secondary">
        Showing {from.toLocaleString()}&ndash;{to.toLocaleString()} of {total.toLocaleString()}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={navButtonClass}
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <IconChevronLeft size={16} />
        </button>
        <button
          type="button"
          className={navButtonClass}
          onClick={() => onPageChange(page + 1)}
          disabled={page >= lastPage}
          aria-label="Next page"
        >
          <IconChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}
