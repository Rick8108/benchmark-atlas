import * as React from 'react'
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
} from 'recharts'
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'

export interface RadarSeries {
  id: string
  name: string
  color: string
  values: Record<string, number>
}

interface ModelRadarProps {
  axes: { key: string; label: string }[]
  series: RadarSeries[]
  height?: number
}

export function ModelRadar({ axes, series, height = 320 }: ModelRadarProps) {
  const config: ChartConfig = Object.fromEntries(
    series.map((item) => [item.id, { label: item.name, color: item.color }]),
  )
  const data = axes.map((axis) => {
    const row: Record<string, string | number> = { axis: axis.label }
    series.forEach((item) => {
      row[item.id] = Math.round((item.values[axis.key] ?? 0) * 10) / 10
    })
    return row
  })

  return (
    <ChartContainer config={config} className="mx-auto w-full" style={{ height }}>
      <RadarChart data={data} outerRadius="63%">
        <PolarGrid stroke="var(--border)" strokeOpacity={0.9} />
        <PolarAngleAxis
          dataKey="axis"
          tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
        />
        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              indicator="dot"
              formatter={(value) => `${Number(value ?? 0).toFixed(1)} / 100`}
            />
          }
        />
        {series.map((item) => (
          <Radar
            key={item.id}
            name={item.id}
            dataKey={item.id}
            stroke={item.color}
            strokeWidth={2}
            fill={item.color}
            fillOpacity={0.13}
            dot={false}
            isAnimationActive
            animationDuration={650}
          />
        ))}
        <ChartLegend
          verticalAlign="bottom"
          content={<ChartLegendContent nameKey="id" />}
        />
      </RadarChart>
    </ChartContainer>
  )
}
