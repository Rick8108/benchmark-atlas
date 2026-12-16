import { ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { RankingBars } from '@/components/charts/ranking-bars'
import { SectionHeading } from '@/components/shared/section-heading'
import { ErrorState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { buildRankingItems } from '@/lib/benchmark-chart'
import { findCategory } from '@/lib/categories'
import { useApp } from '@/lib/app-context'
import { formatDate, formatScore, formatScoreNumber } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import type { BenchmarkData, BenchmarkSummary } from '@/lib/types'

interface CapabilityPulseProps {
  benchmarkIds: string[]
  summaries: BenchmarkSummary[]
  activeId: string
  onChange: (id: string) => void
  data: BenchmarkData | null
  loading: boolean
  error: string | null
  onRetry: () => void
}

export function CapabilityPulse({
  benchmarkIds,
  summaries,
  activeId,
  onChange,
  data,
  loading,
  error,
  onRetry,
}: CapabilityPulseProps) {
  const { meta } = useApp()
  const { t } = useI18n()
  const byId = new Map(summaries.map((item) => [item.id, item]))
  const tabs = benchmarkIds.map((id) => byId.get(id)).filter(Boolean) as BenchmarkSummary[]

  const category = data ? findCategory(meta, data.benchmark.category) : null
  const ranking = data ? buildRankingItems(data, 'score', 10) : null
  const top = data?.rows[0]
  const runnerUp = data?.rows[1]
  const gap = top && runnerUp ? top.score - runnerUp.score : null
  const gapUnit =
    data?.benchmark.unit === '%'
      ? t(' 个百分点', ' pts')
      : data?.benchmark.unit === 'ECI'
        ? ' ECI'
        : t(' 分', ' pts')

  return (
    <section className="surface-raised col-span-12 flex flex-col rounded-[28px] p-5 sm:p-6 2xl:col-span-8">
      <SectionHeading
        eyebrow="Capability Pulse"
        title={t('能力前沿', 'Capability Frontier')}
      />

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={activeId} onValueChange={onChange}>
          <TabsList className="max-w-full">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} className="px-3.5">
                {tab.short_name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {data && (
          <p className="eyebrow shrink-0 text-[10px]">
            {data.benchmark.publisher} ·{' '}
            {data.benchmark.updated_at
              ? t(`更新于 ${data.benchmark.updated_at}`, `Updated ${data.benchmark.updated_at}`)
              : t(`抓取于 ${formatDate(data.benchmark.fetched_at)}`, `Fetched ${formatDate(data.benchmark.fetched_at)}`)}
          </p>
        )}
      </div>

      <div className="surface-inset mt-4 flex-1 rounded-[22px] p-3 sm:p-4">
        {error && !data ? (
          <ErrorState message={error} onRetry={onRetry} className="border-0 bg-transparent shadow-none" />
        ) : loading && !data ? (
          <div className="space-y-3.5 px-2 py-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-3 w-6" />
                <Skeleton className="h-3.5 flex-1" style={{ maxWidth: `${72 - index * 5}%` }} />
                <Skeleton className="h-3 w-12" />
              </div>
            ))}
          </div>
        ) : data && ranking ? (
          <RankingBars
            data={ranking.items}
            color={category?.color ?? 'var(--chart-1)'}
            metricLabel={data.benchmark.score_label}
            height={Math.max(280, Math.min(ranking.items.length, 10) * 38 + 16)}
          />
        ) : (
          <div className="flex h-[320px] items-center justify-center text-sm text-muted-foreground">
            {t('暂无数据', 'No data yet')}
          </div>
        )}
      </div>

      {data && top && (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-chart-1" />
            <span>
              <strong className="font-semibold text-foreground">{top.model_name}</strong>{' '}
              {t('以', 'leads at')}{' '}
              <span className="tnum font-semibold text-foreground">{formatScore(top.score, data.benchmark.unit)}</span>{' '}
              {t(`· 共收录 ${data.benchmark.row_count} 条成绩`, `· ${data.benchmark.row_count} scored entries`)}
              {gap != null && gap > 0 && (
                <>
                  {t(
                    `，领先第二名 ${formatScoreNumber(gap, data.benchmark.unit)}${gapUnit}`,
                    `, ahead of #2 by ${formatScoreNumber(gap, data.benchmark.unit)}${gapUnit}`,
                  )}
                </>
              )}
            </span>
          </div>
          <Button variant="ghost" size="sm" asChild className="shrink-0 self-end sm:self-auto">
            <Link to={`/leaderboards?benchmark=${encodeURIComponent(data.benchmark.id)}`}>
              {t('查看完整榜单', 'View full leaderboard')}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
    </section>
  )
}
