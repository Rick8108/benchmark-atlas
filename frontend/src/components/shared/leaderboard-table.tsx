import { Link } from 'react-router-dom'
import { OpenBadge, DeltaBadge } from '@/components/shared/badges'
import { ExtraMetricChips } from '@/components/shared/extra-metrics'
import { MetricBar } from '@/components/shared/metric-bar'
import { ModelAvatar } from '@/components/shared/model-avatar'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { costUnitShort } from '@/config/labels'
import { formatDuration, formatScore, formatUsd } from '@/lib/format'
import { tr, useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { Benchmark, ScoreRow } from '@/lib/types'

interface LeaderboardTableProps {
  benchmark: Benchmark
  rows: ScoreRow[]
  color?: string
  className?: string
}

export function LeaderboardTable({ benchmark, rows, color, className }: LeaderboardTableProps) {
  const { locale } = useI18n()
  const hasDeltas = rows.some((row) => row.is_new || row.delta != null || row.rank_delta != null)
  const hasCost = rows.some((row) => row.cost_usd != null)
  const hasDuration = rows.some((row) => row.duration_seconds != null)

  return (
    <div className={cn('overflow-hidden rounded-[22px] border border-border/60 bg-card/40', className)}>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-[64px]">{tr('排名', 'Rank')}</TableHead>
            <TableHead>{tr('模型', 'Model')}</TableHead>
            <TableHead className="w-[172px]">{tr('得分', 'Score')}</TableHead>
            {hasDeltas && <TableHead className="hidden w-[110px] lg:table-cell">{tr('变化', 'Change')}</TableHead>}
            {hasCost && <TableHead className="hidden w-[136px] md:table-cell">{tr('成本', 'Cost')}</TableHead>}
            {hasDuration && <TableHead className="hidden w-[96px] xl:table-cell">{tr('耗时', 'Latency')}</TableHead>}
            <TableHead className="hidden w-[168px] lg:table-cell">{tr('配置', 'Config')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const key = `${row.model_id}|${row.effort ?? ''}|${row.harness ?? ''}`
            return (
              <TableRow key={key} className="group">
                <TableCell>
                  <span
                    className={cn(
                      'tnum inline-flex h-7 min-w-8 items-center justify-center rounded-[9px] px-1.5 font-mono text-[11.5px] font-medium',
                      row.rank <= 3
                        ? 'bg-foreground text-background shadow-soft'
                        : 'bg-foreground/[0.045] text-muted-foreground',
                    )}
                  >
                    {row.rank}
                  </span>
                </TableCell>
                <TableCell className="max-w-[320px] whitespace-normal">
                  <div className="flex items-center gap-2.5">
                    <ModelAvatar name={row.model_name} seed={row.model_id} size="sm" />
                    <div className="min-w-0">
                      <Link
                        to={`/models/${encodeURIComponent(row.model_id)}`}
                        className="block truncate text-[13.5px] font-semibold tracking-[-0.015em] text-foreground decoration-foreground/30 underline-offset-4 hover:underline"
                      >
                        {row.model_name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="truncate">{row.organization ?? tr('未知机构', 'Unknown lab')}</span>
                        {(row.effort || row.harness) && (
                          <span className="sm:hidden">
                            {[row.effort, row.harness].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        <OpenBadge isOpen={row.is_open} size="sm" />
                        <ExtraMetricChips extra={row.extra} limit={2} className="hidden sm:flex" />
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground md:hidden">
                        {row.cost_usd != null && (
                          <span className="tnum">
                            {formatUsd(row.cost_usd)}
                            <span className="opacity-70"> {costUnitShort(row.cost_unit ?? '', locale)}</span>
                          </span>
                        )}
                        {hasDeltas && (
                          <DeltaBadge delta={row.delta} rankDelta={row.rank_delta} isNew={row.is_new} digits={benchmark.unit === 'ECI' ? 2 : 1} />
                        )}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <span className="tnum min-w-[62px] text-[13.5px] font-semibold tracking-[-0.01em]">
                      {formatScore(row.score, benchmark.unit)}
                    </span>
                    <MetricBar value={row.normalized} color={color} className="hidden w-[72px] md:block" />
                  </div>
                </TableCell>
                {hasDeltas && (
                  <TableCell className="hidden lg:table-cell">
                    <DeltaBadge
                      delta={row.delta}
                      rankDelta={row.rank_delta}
                      isNew={row.is_new}
                      digits={benchmark.unit === 'ECI' ? 2 : 1}
                    />
                  </TableCell>
                )}
                {hasCost && (
                  <TableCell className="hidden md:table-cell">
                    {row.cost_usd != null ? (
                      <div className="tnum flex items-baseline gap-1 text-[13px] font-medium whitespace-nowrap">
                        {formatUsd(row.cost_usd)}
                        <span className="text-[10px] font-normal text-muted-foreground">
                          {costUnitShort(row.cost_unit ?? '', locale)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground/50">—</span>
                    )}
                    {row.tokens != null && (
                      <div className="tnum mt-0.5 text-[10.5px] text-muted-foreground">
                        {row.tokens >= 1e6 ? `${(row.tokens / 1e6).toFixed(1)}M` : `${Math.round(row.tokens / 1000)}K`} tok
                      </div>
                    )}
                  </TableCell>
                )}
                {hasDuration && (
                  <TableCell className="tnum hidden text-[12.5px] text-muted-foreground xl:table-cell">
                    {formatDuration(row.duration_seconds)}
                  </TableCell>
                )}
                <TableCell className="hidden lg:table-cell">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {row.effort && (
                      <Badge variant="accent" size="sm">
                        {row.effort}
                      </Badge>
                    )}
                    {row.harness ? (
                      <Badge variant="soft" size="sm" className="max-w-[150px] truncate">
                        {row.harness}
                      </Badge>
                    ) : null}
                    {!row.effort && !row.harness && <span className="text-muted-foreground/50">—</span>}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
