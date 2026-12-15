import * as React from 'react'
import * as RechartsPrimitive from 'recharts'
import { cn } from '@/lib/utils'

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode
    color?: string
    theme?: { light: string; dark: string }
  }
>

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null)

export function useChart() {
  const context = React.useContext(ChartContext)
  if (!context) throw new Error('useChart must be used within a <ChartContainer />')
  return context
}

function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const entries = Object.entries(config).filter(([, item]) => item.color || item.theme)
  if (entries.length === 0) return null
  const css = entries
    .map(([key, item]) => {
      const light = item.theme?.light ?? item.color ?? 'currentColor'
      const dark = item.theme?.dark ?? item.color ?? 'currentColor'
      return `[data-chart="${id}"] { --color-${key}: ${light}; }\n.dark [data-chart="${id}"] { --color-${key}: ${dark}; }`
    })
    .join('\n')
  return <style dangerouslySetInnerHTML={{ __html: css }} />
}

function ChartContainer({
  id,
  className,
  children,
  config,
  ...props
}: React.ComponentProps<'div'> & {
  config: ChartConfig
  children: React.ReactElement
  id?: string
}) {
  const uniqueId = React.useId()
  const chartId = `chart-${id || uniqueId.replace(/:/g, '')}`
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border/60 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden [&_.recharts-wrapper]:outline-hidden [&_.recharts-sector[stroke='#fff']]:stroke-transparent",
          className,
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

const ChartTooltip = RechartsPrimitive.Tooltip

interface TooltipEntry {
  dataKey?: string | number
  name?: string | number
  value?: number | string
  color?: string
  fill?: string
  payload?: Record<string, unknown>
}

export interface ChartTooltipContentProps {
  active?: boolean
  payload?: TooltipEntry[]
  label?: React.ReactNode
  className?: string
  indicator?: 'line' | 'dot' | 'dashed'
  hideLabel?: boolean
  hideIndicator?: boolean
  labelClassName?: string
  color?: string
  labelFormatter?: (label: React.ReactNode, payload: TooltipEntry[]) => React.ReactNode
  formatter?: (
    value: TooltipEntry['value'],
    name: TooltipEntry['name'],
    item: TooltipEntry,
    index: number,
    payload: TooltipEntry[],
  ) => React.ReactNode
  nameKey?: string
  labelKey?: string
}

function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  indicator = 'dot',
  hideLabel = false,
  hideIndicator = false,
  labelClassName,
  color,
  labelFormatter,
  formatter,
  nameKey,
  labelKey,
}: ChartTooltipContentProps) {
  const { config } = useChart()
  if (!active || !payload || payload.length === 0) return null

  const tooltipLabel = React.useMemo(() => {
    if (hideLabel || label == null) return null
    if (labelFormatter) return labelFormatter(label, payload)
    const key = `${labelKey || 'value'}`
    const item = config[key]
    return item?.label ?? label
  }, [hideLabel, label, labelFormatter, labelKey, payload, config])

  return (
    <div
      className={cn(
        'grid min-w-[10rem] items-start gap-1.5 rounded-xl border border-border/70 bg-popover/95 px-3 py-2.5 text-xs shadow-float backdrop-blur-xl',
        className,
      )}
    >
      {tooltipLabel != null && (
        <div className={cn('font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase', labelClassName)}>
          {tooltipLabel}
        </div>
      )}
      <div className="grid gap-1.5">
        {payload.map((item, index) => {
          const key = `${nameKey || item.name || item.dataKey || 'value'}`
          const itemConfig = config[key]
          const filled = typeof item.payload?.fill === 'string' ? item.payload.fill : undefined
          const indicatorColor = color || filled || item.color
          const formatted = formatter
            ? formatter(item.value, item.name, item, index, payload)
            : item.value
          return (
            <div
              key={`${item.dataKey ?? item.name ?? index}`}
              className={cn(
                'flex w-full items-center gap-2',
                hideIndicator ? 'justify-between' : '[&>svg]:size-2.5 [&>svg]:text-muted-foreground',
              )}
            >
              {!hideIndicator && (
                <span
                  className={cn(
                    'shrink-0 rounded-[2px]',
                    indicator === 'dot' && 'size-2',
                    indicator === 'line' && 'h-3 w-1',
                    indicator === 'dashed' && 'h-3 w-1 border-[1.5px] border-dashed bg-transparent',
                  )}
                  style={{ backgroundColor: indicator === 'dashed' ? undefined : indicatorColor }}
                />
              )}
              <div className="flex flex-1 items-center justify-between gap-3 leading-none">
                <span className="text-muted-foreground">{itemConfig?.label ?? item.name ?? item.dataKey}</span>
                {formatted != null && <span className="tnum font-medium text-foreground">{formatted}</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const ChartLegend = RechartsPrimitive.Legend

interface LegendEntry {
  value?: string | number
  dataKey?: string | number
  color?: string
  payload?: Record<string, unknown>
}

function ChartLegendContent({
  className,
  payload,
  verticalAlign = 'bottom',
  hideIcon = false,
  nameKey,
}: {
  className?: string
  payload?: LegendEntry[]
  verticalAlign?: string
  hideIcon?: boolean
  nameKey?: string
}) {
  const { config } = useChart()
  if (!payload || payload.length === 0) return null
  return (
    <div
      className={cn(
        'flex items-center justify-center gap-4 pt-2',
        verticalAlign === 'top' ? 'pb-3' : 'pt-3',
        className,
      )}
    >
      {payload.map((item) => {
        const key =
          nameKey === 'id'
            ? String(item.dataKey ?? item.value ?? '')
            : `${nameKey || item.dataKey || 'value'}`
        const itemConfig = config[key]
        return (
          <div key={`${item.value ?? key}`} className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            {!hideIcon && (
              <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
            )}
            {itemConfig?.label ?? item.value}
          </div>
        )
      })}
    </div>
  )
}

export { ChartContainer, ChartStyle, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent }
