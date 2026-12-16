import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, ArrowUpRight, Cpu, Database, Trophy } from 'lucide-react'
import { AtlasAnalysis } from '@/components/overview/atlas-analysis'
import { BenchmarkGuide } from '@/components/overview/benchmark-guide'
import { CapabilityPulse } from '@/components/overview/capability-pulse'
import { CategoryBoard } from '@/components/overview/category-board'
import { RecentBoard } from '@/components/overview/recent-board'
import { SourceRadar } from '@/components/overview/source-radar'
import { SpotlightPanel } from '@/components/overview/spotlight-panel'
import { UsagePulse } from '@/components/overview/usage-pulse'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { ErrorState, PageSkeleton } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { getPageCopy } from '@/config/navigation'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import {
  formatCompactZh,
  formatInt,
  formatMinutes,
  formatMs,
  timeAgo,
} from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import type { BenchmarkData } from '@/lib/types'

export function OverviewPage() {
  const { t, locale } = useI18n()
  const copy = getPageCopy('/', locale)!
  const { data: overview, loading, error, reload } = useApiData(api.getOverview)
  const [heroId, setHeroId] = useState('')

  useEffect(() => {
    if (!overview) return
    if (overview.hero_benchmark_ids.length > 0 && !overview.hero_benchmark_ids.includes(heroId)) {
      setHeroId(overview.hero_benchmark_ids[0])
    }
  }, [overview, heroId])

  const {
    data: heroData,
    loading: heroLoading,
    error: heroError,
    reload: reloadHero,
  } = useApiData<BenchmarkData | null>(
    () => (heroId ? api.getBenchmark(heroId) : Promise.resolve(null)),
    [heroId],
  )

  const usage = overview?.usage[0] ?? null
  const topCategories = useMemo(
    () => overview?.categories.filter((category) => category.benchmark_count > 0) ?? [],
    [overview],
  )

  if (loading && !overview) return <PageSkeleton />
  if (error && !overview) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
        <ErrorState message={error} onRetry={reload} />
      </div>
    )
  }
  if (!overview) return null

  const { stats } = overview
  const onlineAll = stats.sources_online === stats.sources_total && stats.sources_total > 0

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        actions={
          <>
            <Button variant="outline" size="pill" asChild>
              <Link to="/sources">
                <Database />
                {t('数据源状态', 'Source status')}
              </Link>
            </Button>
            <Button size="pill" asChild>
              <Link to="/leaderboards">
                {t('进入榜单库', 'Open leaderboards')}
                <ArrowUpRight />
              </Link>
            </Button>
          </>
        }
      />

      <div className="stagger-enter grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <StatCard
          icon={Cpu}
          label="Tracked Models"
          value={formatInt(stats.models)}
          unit={t('个模型', 'models')}
          hint={t(
            `已识别 ${formatInt(stats.open_models)} 个开放权重模型 · 覆盖 ${topCategories.length} 条能力线`,
            `${formatInt(stats.open_models)} open-weight models identified · ${topCategories.length} capability tracks`,
          )}
          accent="var(--chart-1)"
        />
        <StatCard
          icon={Trophy}
          label="Benchmarks"
          value={formatInt(stats.benchmarks)}
          unit={t('个榜单', 'benchmarks')}
          hint={t(
            `累计 ${formatInt(stats.rows)} 行成绩 · 统一模型身份后跨榜聚合`,
            `${formatInt(stats.rows)} score rows aggregated across benchmarks with unified model identities`,
          )}
          accent="var(--chart-4)"
        />
        <StatCard
          icon={Database}
          label="Data Sources"
          value={`${stats.sources_online}/${stats.sources_total}`}
          unit={t('在线', 'online')}
          hint={
            onlineAll
              ? t(
                  `最近全量抓取 ${formatMs(stats.last_sync_ms)} · 每 ${formatMinutes(stats.refresh_minutes)} 自动刷新`,
                  `Last full fetch ${formatMs(stats.last_sync_ms)} · auto-refresh every ${formatMinutes(stats.refresh_minutes)}`,
                )
              : t(
                  `最近同步 ${stats.last_sync_at ? timeAgo(stats.last_sync_at) : '—'} · 部分来源保留上次快照`,
                  `Last sync ${stats.last_sync_at ? timeAgo(stats.last_sync_at) : '—'} · some sources retain their previous snapshot`,
                )
          }
          accent="var(--chart-2)"
        />
        <StatCard
          tone="ink"
          icon={Activity}
          label="Ecosystem Pulse"
          value={usage ? formatCompactZh(usage.totals.tokens, 2) : formatInt(stats.rows)}
          unit={usage ? 'Token' : t('行成绩', 'rows')}
          hint={
            usage
              ? t(
                  `${usage.model_name} · 份额 ${usage.token_share?.toFixed(1) ?? '—'}% · 周留存 ${Math.round(usage.weekly_retention ?? 0)}%`,
                  `${usage.model_name} · share ${usage.token_share?.toFixed(1) ?? '—'}% · weekly retention ${Math.round(usage.weekly_retention ?? 0)}%`,
                )
              : t(
                  '接入 usage 类型数据源后，这里会显示真实调用与留存信号',
                  'Enable a usage-type source to see real usage and retention signals here',
                )
          }
          accent="#3b82f6"
        />
      </div>

      <div className="grid grid-cols-12 gap-5">
        <AtlasAnalysis analysis={overview.analysis} />
        <BenchmarkGuide analysis={overview.analysis} />

        <CapabilityPulse
          benchmarkIds={overview.hero_benchmark_ids}
          summaries={overview.benchmarks}
          activeId={heroId}
          onChange={setHeroId}
          data={heroData}
          loading={heroLoading}
          error={heroError}
          onRetry={reloadHero}
        />
        <SpotlightPanel models={overview.spotlight} />

        <CategoryBoard categories={topCategories} />
        <UsagePulse usage={usage} />

        <RecentBoard recent={overview.recent} />
        <SourceRadar sources={overview.sources} />
      </div>
    </div>
  )
}
