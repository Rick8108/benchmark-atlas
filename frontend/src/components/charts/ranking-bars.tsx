import * as React from 'react'
import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'

export interface RankingItem {
  id: string
  label: string
  axisLabel?: string
  rank: number
  value: number
  display: string
  detail?: string
  sublabel?: string
}

interface RankingBarsProps {
  data: RankingItem[]
  color: string
  metricLabel: string
  height?: number
  selectedId?: string
}

function truncateLabel(value: string, max = 23): string {
  if (value.length <= max) return value
  const words = value.trim().split(/\s+/)
  const last = words[words.length - 1] ?? ''
  // Preserve trailing numeric version suffixes (e.g. 1214 / 1017) so variants stay distinguishable.
  if (words.length > 1 && /^[0-9]{3,4}$/.test(last)) {
    const prefix = value.slice(0, max - last.length - 1).trimEnd()
    return `${prefix}…${last}`
  }
  return `${value.slice(0, max - 1)}…`
}

function AxisTick(props: any) {
  const { x, y, payload, items, maxChars = 23 } = props
  const item: RankingItem | undefined = items?.find((entry: RankingItem) => entry.axisLabel === payload.value)
  if (!item) return null
  return (
    <g transform={`translate(${Number(x) - 8},${Number(y) + 4})`}>
      <text textAnchor="end" fontFamily="var(--font-mono)" fontSize={10} fill="var(--muted-foreground)">
        {String(item.rank).padStart(2, '0')}
      </text>
      <text x={-26} textAnchor="end" fontSize={12} fontWeight={500} fill="var(--foreground)">
        {truncateLabel(item.axisLabel || item.label, maxChars)}
      </text>
    </g>
  )
}

export function RankingBars({ data, color, metricLabel, height, selectedId }: RankingBarsProps) {
  const gradientId = React.useId().replace(/:/g, '')
  const wrapRef = React.useRef<HTMLDivElement>(null)
  const [wrapWidth, setWrapWidth] = React.useState(0)

  React.useEffect(() => {
    const node = wrapRef.current
    if (!node) return
    const update = () => setWrapWidth(node.clientWidth)
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const compact = wrapWidth > 0 && wrapWidth < 440
  const axisWidth = compact ? 142 : 190
  const marginRight = compact ? 54 : 76
  const labelMaxChars = compact ? 16 : 23

  const maxValue = data.reduce((acc, item) => Math.max(acc, item.value), 0)
  const domainMax = Math.max(maxValue * 1.22, 1)
  const chartConfig: ChartConfig = {
    value: { label: metricLabel, color },
  }
  const chartHeight = height ?? Math.max(220, data.length * 38 + 20)

  const items = React.useMemo(
    () =>
      data.map((item) => ({
        ...item,
        axisLabel: item.axisLabel || item.label,
        opacity: selectedId ? (selectedId === item.id ? 1 : 0.55) : 1,
      })),
    [data, selectedId],
  )

  return (
    <div ref={wrapRef} className="w-full min-w-0">
      <ChartContainer config={chartConfig} className="w-full" style={{ height: chartHeight }}>
        <BarChart
          data={items}
          layout="vertical"
          margin={{ top: 4, right: marginRight, bottom: 4, left: 4 }}
          barCategoryGap="28%"
        >
          <defs>
            <linearGradient id={`bar-${gradientId}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={color} stopOpacity={0.55} />
              <stop offset="100%" stopColor={color} stopOpacity={1} />
            </linearGradient>
          </defs>
          <XAxis type="number" hide domain={[0, domainMax]} />
          <YAxis
            type="category"
            dataKey="axisLabel"
            width={axisWidth}
            tickLine={false}
            axisLine={false}
            interval={0}
            tick={<AxisTick items={items} maxChars={labelMaxChars} />}
          />
          <ChartTooltip
            cursor={{ fill: 'var(--foreground)', fillOpacity: 0.045 }}
            content={
              <ChartTooltipContent
                indicator="dot"
                labelFormatter={(_label, payload) => {
                  const item = payload?.[0]?.payload as RankingItem | undefined
                  return item ? `#${item.rank} · ${item.label}` : ''
                }}
                formatter={(_value, _name, item) => {
                  const datum = item.payload as RankingItem | undefined
                  return (
                    <span className="flex flex-col items-end gap-0.5">
                      <span className="tnum font-semibold">{datum?.display}</span>
                      {datum?.detail && (
                        <span className="text-[10.5px] font-normal text-muted-foreground">{datum.detail}</span>
                      )}
                    </span>
                  )
                }}
              />
            }
          />
          <Bar
            dataKey="value"
            fill={`url(#bar-${gradientId})`}
            radius={[0, 9, 9, 0]}
            barSize={15}
            isAnimationActive
            animationDuration={700}
          >
            <LabelList
              dataKey="display"
              position="right"
              offset={9}
              fill="var(--foreground)"
              fontSize={11.5}
              fontWeight={600}
            />
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  )
}
