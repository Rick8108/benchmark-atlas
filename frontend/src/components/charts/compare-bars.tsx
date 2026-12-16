import * as React from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { tr } from '@/lib/i18n'

export interface CompareSeries {
  id: string
  name: string
  color: string
}

interface CompareBarsProps {
  data: Array<Record<string, string | number | null>>
  series: CompareSeries[]
  height?: number
}

export function CompareBars({ data, series, height = 286 }: CompareBarsProps) {
  const config: ChartConfig = Object.fromEntries(
    series.map((item) => [item.id, { label: item.name, color: item.color }]),
  )
  return (
    <ChartContainer config={config} className="w-full" style={{ height }}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }} barGap={4} barCategoryGap="24%">
        <CartesianGrid vertical={false} strokeDasharray="3 6" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          interval={0}
          tickMargin={10}
          tickFormatter={(value: string) =>
            value.length > 11 ? `${value.slice(0, 10).trimEnd()}…` : value
          }
          tick={{ fill: 'var(--muted-foreground)', fontSize: 10.5 }}
        />
        <YAxis
          domain={[0, 100]}
          tickLine={false}
          axisLine={false}
          width={30}
          tick={{ fill: 'var(--muted-foreground)', fontSize: 10 }}
        />
        <ChartTooltip
          cursor={{ fill: 'var(--foreground)', fillOpacity: 0.04 }}
          content={
            <ChartTooltipContent
              indicator="dot"
              formatter={(value) =>
                value == null ? tr('未收录', 'Not covered') : `${Number(value).toFixed(1)} / 100`
              }
            />
          }
        />
        {series.map((item) => (
          <Bar
            key={item.id}
            dataKey={item.id}
            name={item.id}
            fill={item.color}
            radius={[6, 6, 2, 2]}
            maxBarSize={34}
            isAnimationActive
            animationDuration={650}
          />
        ))}
        <ChartLegend verticalAlign="bottom" content={<ChartLegendContent nameKey="id" />} />
      </BarChart>
    </ChartContainer>
  )
}
