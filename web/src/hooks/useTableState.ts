import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { PageQuery } from '@forge/contracts'

export type SortOrder = 'asc' | 'desc'

const DEFAULT_PAGE_SIZE = 20

function positiveInt(raw: string | null): number | undefined {
  if (!raw) return undefined
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 ? n : undefined
}

export interface TableState {
  page: number
  pageSize: number
  sort: string | undefined
  order: SortOrder
  q: string
  setPage: (page: number) => void
  /** Cycles the given column through asc → desc → none. */
  setSort: (column: string) => void
  /** Updates the search query and resets pagination to page 1. */
  setQuery: (q: string) => void
  /** Ready-to-send query params matching the contracts `PageQuery` shape. */
  params: PageQuery
}

interface UseTableStateOptions {
  defaultPageSize?: number
}

/**
 * Table list state (page / pageSize / sort / order / q) kept in the URL so
 * views are shareable and survive refresh. Defaults are omitted from the URL
 * to keep it clean.
 */
export function useTableState(options: UseTableStateOptions = {}): TableState {
  const defaultPageSize = options.defaultPageSize ?? DEFAULT_PAGE_SIZE
  const [searchParams, setSearchParams] = useSearchParams()

  const page = positiveInt(searchParams.get('page')) ?? 1
  const pageSize = positiveInt(searchParams.get('pageSize')) ?? defaultPageSize
  const sort = searchParams.get('sort') ?? undefined
  const order: SortOrder = searchParams.get('order') === 'desc' ? 'desc' : 'asc'
  const q = searchParams.get('q') ?? ''

  const update = useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          mutate(next)
          return next
        },
        { replace: true }
      )
    },
    [setSearchParams]
  )

  const setPage = useCallback(
    (nextPage: number) => {
      update((next) => {
        if (nextPage <= 1) next.delete('page')
        else next.set('page', String(nextPage))
      })
    },
    [update]
  )

  const setSort = useCallback(
    (column: string) => {
      update((next) => {
        const currentSort = next.get('sort')
        const currentOrder = next.get('order') === 'desc' ? 'desc' : 'asc'
        if (currentSort !== column) {
          next.set('sort', column)
          next.set('order', 'asc')
        } else if (currentOrder === 'asc') {
          next.set('order', 'desc')
        } else {
          next.delete('sort')
          next.delete('order')
        }
        // A different ordering invalidates the current page offset.
        next.delete('page')
      })
    },
    [update]
  )

  const setQuery = useCallback(
    (nextQ: string) => {
      update((next) => {
        if (nextQ) next.set('q', nextQ)
        else next.delete('q')
        next.delete('page')
      })
    },
    [update]
  )

  const params = useMemo<PageQuery>(
    () => ({
      page,
      pageSize,
      sort,
      order,
      q: q || undefined,
    }),
    [page, pageSize, sort, order, q]
  )

  return { page, pageSize, sort, order, q, setPage, setSort, setQuery, params }
}
