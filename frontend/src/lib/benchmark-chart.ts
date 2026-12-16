import type { BenchmarkData } from './types'
import type { RankingItem } from '@/components/charts/ranking-bars'
import { costUnitLabel } from '@/config/labels'
import { formatDuration, formatScore, formatUsd } from './format'
import { tr } from './i18n'

export type ChartMetric = 'score' | 'cost' | 'duration'

export interface ChartMetricOption {
  id: ChartMetric
  label: string
  color: string
  metricLabel: string
}

export function metricOptions(categoryColor: string): ChartMetricOption[] {
  return [
    { id: 'score', label: tr('得分', 'Score'), color: categoryColor, metricLabel: tr('得分', 'Score') },
    { id: 'cost', label: tr('成本', 'Cost'), color: 'var(--chart-3)', metricLabel: tr('成本', 'Cost') },
    { id: 'duration', label: tr('耗时', 'Latency'), color: 'var(--chart-4)', metricLabel: tr('耗时', 'Latency') },
  ]
}

export function availableMetrics(data: BenchmarkData): ChartMetric[] {
  const list: ChartMetric[] = ['score']
  if (data.rows.some((row) => row.cost_usd != null)) list.push('cost')
  if (data.rows.some((row) => row.duration_seconds != null)) list.push('duration')
  return list
}

export function buildRankingItems(
  data: BenchmarkData,
  metric: ChartMetric,
  limit = 10,
): { items: RankingItem[]; metricLabel: string; color: string; categoryColor: string } {
  const bench = data.benchmark
  const categoryColor = 'var(--cat-color, var(--chart-1))'
  let items: RankingItem[] = []
  let metricLabel = bench.score_label
  let color = categoryColor

  if (metric === 'score') {
    items = data.rows
      .filter((row) => Number.isFinite(row.score))
      .slice(0, limit)
      .map((row) => {
        const ciLow = row.extra.ci_low
        const ciHigh = row.extra.ci_high
        const details: string[] = []
        if (ciLow != null && ciHigh != null) {
          details.push(`95% CI ${ciLow.toFixed(1)}–${ciHigh.toFixed(1)}`)
        }
        if (row.organization) details.push(row.organization)
        if (row.cost_usd != null) details.push(formatUsd(row.cost_usd))
        return {
          id: `${row.model_id}|${row.effort ?? ''}|${row.harness ?? ''}`,
          label: row.model_name,
          rank: row.rank,
          value: row.score,
          display: formatScore(row.score, bench.unit),
          detail: details.join(' · '),
        }
      })
  } else if (metric === 'cost') {
    metricLabel = tr('成本', 'Cost')
    color = 'var(--chart-3)'
    items = data.rows
      .filter((row) => row.cost_usd != null && row.cost_usd > 0)
      .slice(0, limit)
      .map((row) => ({
        id: `${row.model_id}|${row.effort ?? ''}|${row.harness ?? ''}`,
        label: row.model_name,
        rank: row.rank,
        value: row.cost_usd as number,
        display: formatUsd(row.cost_usd),
        detail: `${costUnitLabel(row.cost_unit ?? '') || tr('成本', 'Cost')} · ${tr(`原榜第 ${row.rank} 名`, `#${row.rank} on source leaderboard`)}`,
      }))
  } else {
    metricLabel = tr('耗时', 'Latency')
    color = 'var(--chart-4)'
    items = data.rows
      .filter((row) => row.duration_seconds != null && row.duration_seconds > 0)
      .slice(0, limit)
      .map((row) => ({
        id: `${row.model_id}|${row.effort ?? ''}|${row.harness ?? ''}`,
        label: row.model_name,
        rank: row.rank,
        value: row.duration_seconds as number,
        display: formatDuration(row.duration_seconds),
        detail: row.harness
          ? `Harness · ${row.harness}`
          : tr(`原榜第 ${row.rank} 名`, `#${row.rank} on source leaderboard`),
      }))
  }
  return { items, metricLabel, color, categoryColor }
}
