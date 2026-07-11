import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatBytes, formatDate, formatNumber, formatRelativeTime } from './format'

const NOW = new Date('2026-07-11T12:00:00.000Z')

function isoOffset(seconds: number): string {
  return new Date(NOW.getTime() + seconds * 1000).toISOString()
}

describe('formatRelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('collapses anything under 45 seconds to "just now"', () => {
    expect(formatRelativeTime(isoOffset(0))).toBe('just now')
    expect(formatRelativeTime(isoOffset(-10))).toBe('just now')
    expect(formatRelativeTime(isoOffset(-44))).toBe('just now')
    expect(formatRelativeTime(isoOffset(30))).toBe('just now')
  })

  it('formats past instants across all units', () => {
    expect(formatRelativeTime(isoOffset(-45))).toBe('45 seconds ago')
    expect(formatRelativeTime(isoOffset(-120))).toBe('2 minutes ago')
    expect(formatRelativeTime(isoOffset(-2 * 3600))).toBe('2 hours ago')
    expect(formatRelativeTime(isoOffset(-86_400))).toBe('yesterday')
    expect(formatRelativeTime(isoOffset(-3 * 86_400))).toBe('3 days ago')
    expect(formatRelativeTime(isoOffset(-14 * 86_400))).toBe('2 weeks ago')
    expect(formatRelativeTime(isoOffset(-2 * 2_629_800))).toBe('2 months ago')
    expect(formatRelativeTime(isoOffset(-2 * 31_557_600))).toBe('2 years ago')
  })

  it('formats future instants', () => {
    expect(formatRelativeTime(isoOffset(3 * 86_400))).toBe('in 3 days')
    expect(formatRelativeTime(isoOffset(90))).toBe('in 2 minutes')
  })

  it('returns an empty string for unparseable input', () => {
    expect(formatRelativeTime('not-a-date')).toBe('')
    expect(formatRelativeTime('')).toBe('')
  })
})

describe('formatBytes', () => {
  it('keeps sub-KB values in bytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(312)).toBe('312 B')
    expect(formatBytes(1023)).toBe('1023 B')
    expect(formatBytes(999.6)).toBe('1000 B')
  })

  it('scales through base-1024 units with one decimal', () => {
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(1_468_006)).toBe('1.4 MB')
    expect(formatBytes(1024 ** 3)).toBe('1.0 GB')
    expect(formatBytes(1024 ** 4)).toBe('1.0 TB')
    expect(formatBytes(1024 ** 5)).toBe('1.0 PB')
  })

  it('drops the decimal at three digits', () => {
    expect(formatBytes(100 * 1024 * 1024)).toBe('100 MB')
    expect(formatBytes(150.4 * 1024)).toBe('150 KB')
  })

  it('caps at PB instead of overflowing the unit table', () => {
    expect(formatBytes(1024 ** 6)).toBe('1024 PB')
  })

  it('returns an em dash for negative and non-finite input', () => {
    expect(formatBytes(-1)).toBe('—')
    expect(formatBytes(Number.NaN)).toBe('—')
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe('—')
  })
})

describe('formatNumber', () => {
  it('uses compact notation with at most one fraction digit', () => {
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(999)).toBe('999')
    expect(formatNumber(1284)).toBe('1.3K')
    expect(formatNumber(1_500_000)).toBe('1.5M')
    expect(formatNumber(2_000_000_000)).toBe('2B')
  })

  it('returns an em dash for non-finite input', () => {
    expect(formatNumber(Number.NaN)).toBe('—')
    expect(formatNumber(Number.NEGATIVE_INFINITY)).toBe('—')
  })
})

describe('formatDate', () => {
  it('renders a short month-day-year date', () => {
    // Midday UTC keeps the calendar day stable in any test-runner timezone.
    expect(formatDate('2026-06-21T12:00:00.000Z')).toBe('Jun 21, 2026')
  })

  it('returns an empty string for unparseable input', () => {
    expect(formatDate('never')).toBe('')
  })
})
