/**
 * Chart color tokens for recharts.
 *
 * Recharts requires literal color values on its SVG props, so this is the
 * ONLY file under src/ sanctioned to contain raw hex/rgba values — everything
 * else must go through Tailwind tokens (see tailwind.config.ts and
 * src/styles/globals.css, the other two sanctioned files). The `lint:tokens`
 * script enforces this.
 */
export const chartTokens = {
  /** Brand indigo — primary series stroke/fill. */
  accent: '#6366F1',
  /** Translucent indigo — area fills and soft highlights. */
  accentSoft: 'rgba(99,102,241,0.12)',
  /** Cartesian grid lines. */
  grid: '#E5E7EB',
  /** Axis lines, ticks, and tick labels. */
  axis: '#9CA3AF',
  /** Positive/upward series. */
  success: '#059669',
  /** Negative/downward series. */
  danger: '#DC2626',
} as const

export type ChartToken = keyof typeof chartTokens
