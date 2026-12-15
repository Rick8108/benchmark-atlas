import type { CSSProperties } from 'react'
import { clamp } from '@/lib/format'
import { cn } from '@/lib/utils'

export function MetricBar({
  value,
  max = 100,
  color,
  className,
  tone = 'light',
}: {
  value: number
  max?: number
  color?: string
  className?: string
  tone?: 'light' | 'ink'
}) {
  const pct = max > 0 ? clamp((value / max) * 100, 0, 100) : 0
  return (
    <div
      className={cn(tone === 'ink' ? 'ink-rank-bar' : 'rank-bar', className)}
      style={color ? ({ '--rc': color } as CSSProperties) : undefined}
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  )
}
