/** Converts a 1-based page and page size into a SQL offset. */
export function toOffset(page: number, pageSize: number): number {
  return (Math.max(1, page) - 1) * Math.max(1, pageSize);
}

/** Standard paginated list envelope (matches the contracts `paginated` shape). */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export function buildPage<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): Page<T> {
  return { items, total, page, pageSize };
}
