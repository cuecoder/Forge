import { useId, useMemo } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { chartTokens } from '@/lib/chartTokens'
import { cn } from '@/lib/utils'

export interface TimeSeriesPoint {
  date: string
  value: number
}

interface ChartTooltipProps {
  active?: boolean
  label?: string | number
  payload?: ReadonlyArray<{ value?: number | string }>
  valueLabel?: string
}

function ChartTooltipContent({ active, label, payload, valueLabel }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const raw = payload[0]?.value
  const value = typeof raw === 'number' ? raw.toLocaleString() : raw
  return (
    <div className="rounded-lg border border-border bg-surface p-3 shadow-modal">
      <p className="text-xs text-fg-tertiary">{label}</p>
      <p className="text-sm font-medium text-fg-primary">
        {value}
        {valueLabel ? ` ${valueLabel}` : ''}
      </p>
    </div>
  )
}

interface AreaChartCardProps {
  title: string
  data: TimeSeriesPoint[]
  height?: number
  /** Unit appended to the tooltip value, e.g. 'conversations'. */
  valueLabel?: string
  className?: string
}

export function AreaChartCard({
  title,
  data,
  height = 240,
  valueLabel,
  className,
}: AreaChartCardProps) {
  const gradientId = useId()

  return (
    <div
      className={cn(
        'rounded-lg border border-border-card bg-surface p-5 shadow-card',
        className
      )}
    >
      <h3 className="mb-4 text-md font-semibold text-fg-primary">{title}</h3>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -16 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={chartTokens.accent} stopOpacity={0.12} />
              <stop offset="100%" stopColor={chartTokens.accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={chartTokens.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: chartTokens.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
          />
          <YAxis
            tick={{ fill: chartTokens.axis, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            content={<ChartTooltipContent valueLabel={valueLabel} />}
            cursor={{ stroke: chartTokens.grid }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={chartTokens.accent}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 4, fill: chartTokens.accent, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export interface MiniBarItem {
  label: string
  value: number
}

interface MiniBarListProps {
  items: MiniBarItem[]
  className?: string
}

/** Horizontal single-hue bars with value labels, for simple breakdowns. */
export function MiniBarList({ items, className }: MiniBarListProps) {
  const max = useMemo(() => Math.max(...items.map((item) => item.value), 1), [items])

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-3">
          <span className="w-32 shrink-0 truncate text-sm text-fg-secondary" title={item.label}>
            {item.label}
          </span>
          <div className="h-5 min-w-0 flex-1">
            <div
              className="h-full rounded-sm bg-brand-muted"
              style={{ width: `${Math.max((item.value / max) * 100, 1)}%` }}
            />
          </div>
          <span className="w-12 shrink-0 text-right text-sm font-medium tabular-nums text-fg-primary">
            {item.value.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  )
}
