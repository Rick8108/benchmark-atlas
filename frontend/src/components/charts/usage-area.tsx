import * as React from 'react'
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { UsagePoint } from '@/lib/types'
import { formatCompactZh } from '@/lib/format'
import { tr } from '@/lib/i18n'

interface UsageAreaProps {
  series: UsagePoint[]
  color: string
  metric?: 'tokens' | 'users'
  height?: number
  tickCount?: number
}

export function UsageArea({ series, color, metric = 'tokens', height = 168, tickCount = 4 }: UsageAreaProps) {
  const gradientId = React.useId().replace(/:/g, '')
  const config: ChartConfig = {
    [metric]: {
      label: metric === 'tokens' ? tr('每日 Token', 'Daily tokens') : tr('每日活跃用户', 'Daily active users'),
      color,
    },
  }
  return (
    <ChartContainer config={config} className="w-full" style={{ height }}>
      <AreaChart data={series} margin={{ top: 8, right: 6, bottom: 0, left: 6 }}>
        <defs>
          <linearGradient id={`usage-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.38} />
            <stop offset="65%" stopColor={color} stopOpacity={0.08} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 6" />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={9}
          minTickGap={46}
          interval="preserveStartEnd"
          tickFormatter={(value: string) => value.slice(5).replace('-', '/')}
          fontSize={10.5}
        />
        <YAxis hide domain={['dataMin', 'dataMax']} />
        <ChartTooltip
          cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
          content={
            <ChartTooltipContent
              indicator="dot"
              labelFormatter={(label) => String(label)}
              formatter={(value) => formatCompactZh(Number(value ?? 0), 2)}
            />
          }
        />
        <Area
          type="monotone"
          dataKey={metric}
          stroke={color}
          strokeWidth={2}
          fill={`url(#usage-${gradientId})`}
          activeDot={{ r: 3.5, strokeWidth: 0 }}
          isAnimationActive
          animationDuration={800}
        />
      </AreaChart>
    </ChartContainer>
  )
}
