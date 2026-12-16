import { EXTRA_METRICS, TABLE_EXTRA_KEYS, extraMetricLabel as labelForMetric } from '@/config/labels'
import { formatCompactEn, formatDuration, formatScoreNumber, formatUsd, trimDecimal } from '@/lib/format'
import { cn } from '@/lib/utils'

export function extraMetricLabel(key: string): string {
  return labelForMetric(key)
}

export function formatExtraMetric(key: string, value: number): string {
  const spec = EXTRA_METRICS[key]
  if (!spec) return trimDecimal(value, 2)
  switch (spec.kind) {
    case 'percent':
      return `${trimDecimal(value, 1)}%`
    case 'usd':
      return formatUsd(value)
    case 'compact':
      return formatCompactEn(value)
    case 'seconds':
      if (key.endsWith('_ms')) return formatDuration(value / 1000)
      return formatDuration(value)
    case 'number':
    default:
      return formatScoreNumber(value, '')
  }
}

export function ExtraMetricChips({
  extra,
  keys = TABLE_EXTRA_KEYS,
  limit = 2,
  tone = 'light',
  className,
}: {
  extra: Record<string, number>
  keys?: string[]
  limit?: number
  tone?: 'light' | 'ink'
  className?: string
}) {
  const items = keys.filter((key) => extra[key] != null && Number.isFinite(extra[key])).slice(0, limit)
  if (items.length === 0) return null
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {items.map((key) => (
        <span
          key={key}
          className={cn(
            'tnum inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium',
            tone === 'ink'
              ? 'bg-white/[0.08] text-white/70'
              : 'bg-foreground/[0.05] text-muted-foreground',
          )}
        >
          <span className="opacity-70">{extraMetricLabel(key)}</span>
          <span className={tone === 'ink' ? 'text-white/90' : 'text-foreground'}>{formatExtraMetric(key, extra[key])}</span>
        </span>
      ))}
    </div>
  )
}
