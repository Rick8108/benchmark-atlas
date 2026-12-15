import type { BenchmarkData } from './types'
import type { RankingItem } from '@/components/charts/ranking-bars'
import { COST_UNIT_LABELS } from '@/config/labels'
import { formatDuration, formatScore, formatUsd } from './format'

export type ChartMetric = 'score' | 'cost' | 'duration'

export interface ChartMetricOption {
  id: ChartMetric
  label: string
  color: string
  metricLabel: string
}

export function metricOptions(categoryColor: string): ChartMetricOption[] {
  return [
    { id: 'score', label: '得分', color: categoryColor, metricLabel: '得分' },
    { id: 'cost', label: '成本', color: 'var(--chart-3)', metricLabel: '成本' },
    { id: 'duration', label: '耗时', color: 'var(--chart-4)', metricLabel: '耗时' },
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
    metricLabel = '成本'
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
        detail: `${COST_UNIT_LABELS[row.cost_unit ?? ''] ?? '成本'} · 原榜第 ${row.rank} 名`,
      }))
  } else {
    metricLabel = '耗时'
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
        detail: row.harness ? `Harness · ${row.harness}` : `原榜第 ${row.rank} 名`,
      }))
  }
  return { items, metricLabel, color, categoryColor }
}
