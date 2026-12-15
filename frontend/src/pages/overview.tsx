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
import { PAGE_COPY } from '@/config/navigation'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import {
  formatCompactZh,
  formatInt,
  formatMinutes,
  formatMs,
  timeAgo,
} from '@/lib/format'
import type { BenchmarkData } from '@/lib/types'

const copy = PAGE_COPY['/']

export function OverviewPage() {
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
                数据源状态
              </Link>
            </Button>
            <Button size="pill" asChild>
              <Link to="/leaderboards">
                进入榜单库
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
          unit="个模型"
          hint={`已识别 ${formatInt(stats.open_models)} 个开放权重模型 · 覆盖 ${topCategories.length} 条能力线`}
          accent="var(--chart-1)"
        />
        <StatCard
          icon={Trophy}
          label="Benchmarks"
          value={formatInt(stats.benchmarks)}
          unit="个榜单"
          hint={`累计 ${formatInt(stats.rows)} 行成绩 · 统一模型身份后跨榜聚合`}
          accent="var(--chart-4)"
        />
        <StatCard
          icon={Database}
          label="Data Sources"
          value={`${stats.sources_online}/${stats.sources_total}`}
          unit="在线"
          hint={
            onlineAll
              ? `最近全量抓取 ${formatMs(stats.last_sync_ms)} · 每 ${formatMinutes(stats.refresh_minutes)} 自动刷新`
              : `最近同步 ${stats.last_sync_at ? timeAgo(stats.last_sync_at) : '—'} · 部分来源保留上次快照`
          }
          accent="var(--chart-2)"
        />
        <StatCard
          tone="ink"
          icon={Activity}
          label="Ecosystem Pulse"
          value={usage ? formatCompactZh(usage.totals.tokens, 2) : formatInt(stats.rows)}
          unit={usage ? 'Token' : '行成绩'}
          hint={
            usage
              ? `${usage.model_name} · 份额 ${usage.token_share?.toFixed(1) ?? '—'}% · 周留存 ${Math.round(usage.weekly_retention ?? 0)}%`
              : '接入 usage 类型数据源后，这里会显示真实调用与留存信号'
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
