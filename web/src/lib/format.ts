const relativeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

const RELATIVE_STEPS: { limit: number; divisor: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { limit: 60, divisor: 1, unit: 'second' },
  { limit: 3_600, divisor: 60, unit: 'minute' },
  { limit: 86_400, divisor: 3_600, unit: 'hour' },
  { limit: 604_800, divisor: 86_400, unit: 'day' },
  { limit: 2_629_800, divisor: 604_800, unit: 'week' },
  { limit: 31_557_600, divisor: 2_629_800, unit: 'month' },
  { limit: Number.POSITIVE_INFINITY, divisor: 31_557_600, unit: 'year' },
]

/** "2 minutes ago", "in 3 days", "just now". Empty string for invalid input. */
export function formatRelativeTime(iso: string): string {
  const timestamp = Date.parse(iso)
  if (Number.isNaN(timestamp)) return ''
  const deltaSeconds = (timestamp - Date.now()) / 1000
  const elapsed = Math.abs(deltaSeconds)
  if (elapsed < 45) return 'just now'
  for (const step of RELATIVE_STEPS) {
    if (elapsed < step.limit) {
      return relativeFormatter.format(Math.round(deltaSeconds / step.divisor), step.unit)
    }
  }
  return ''
}

/** "1.4 MB", "312 B". Base-1024 units. */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—'
  if (n < 1024) return `${Math.round(n)} B`
  const units = ['KB', 'MB', 'GB', 'TB', 'PB'] as const
  let value = n
  let unitIndex = -1
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unitIndex]}`
}

const compactFormatter = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** Compact notation: 1284 → "1.3K". */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '—'
  return compactFormatter.format(n)
}

const dateFormatter = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

/** "Jun 21, 2026". Empty string for invalid input. */
export function formatDate(iso: string): string {
  const timestamp = Date.parse(iso)
  if (Number.isNaN(timestamp)) return ''
  return dateFormatter.format(timestamp)
}
