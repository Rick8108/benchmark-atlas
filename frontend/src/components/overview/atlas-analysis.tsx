import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Info, Search, Sparkles, X } from 'lucide-react'
import { RankingBars, type RankingItem } from '@/components/charts/ranking-bars'
import { OpenBadge } from '@/components/shared/badges'
import { InfoHint } from '@/components/shared/info-hint'
import { MetricBar } from '@/components/shared/metric-bar'
import { ModelAvatar } from '@/components/shared/model-avatar'
import { SectionHeading } from '@/components/shared/section-heading'
import { EmptyState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatInt, formatScore, trimDecimal } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { AnalysisEntry, AnalysisPayload } from '@/lib/types'

type AnalysisFilter = 'all' | 'open' | 'complete'

const FILTERS: Array<{ value: AnalysisFilter; labelZh: string; labelEn: string }> = [
  { value: 'all', labelZh: '全部', labelEn: 'All' },
  { value: 'open', labelZh: '开放权重', labelEn: 'Open weights' },
  { value: 'complete', labelZh: '完整覆盖', labelEn: 'Complete coverage' },
]

function pct(value: number): string {
  return `${trimDecimal(value, 1)}%`
}

function matchesQuery(entry: AnalysisEntry, needle: string): boolean {
  if (!needle) return true
  return [entry.model_name, entry.model_id, entry.organization ?? '']
    .join(' ')
    .toLowerCase()
    .includes(needle)
}

export function AtlasAnalysis({ analysis }: { analysis: AnalysisPayload }) {
  const { t, locale } = useI18n()
  const [filter, setFilter] = useState<AnalysisFilter>('all')
  const [query, setQuery] = useState('')

  const { benchmarks, leaderboard } = analysis
  const needle = query.trim().toLowerCase()

  const openCount = useMemo(
    () => leaderboard.filter((entry) => entry.is_open === true).length,
    [leaderboard],
  )
  const completeCount = useMemo(
    () => leaderboard.filter((entry) => entry.is_complete).length,
    [leaderboard],
  )

  const filtered = useMemo(
    () =>
      leaderboard.filter((entry) => {
        if (filter === 'open' && entry.is_open !== true) return false
        if (filter === 'complete' && !entry.is_complete) return false
        return matchesQuery(entry, needle)
      }),
    [leaderboard, filter, needle],
  )

  const rankingItems: RankingItem[] = useMemo(
    () =>
      leaderboard.slice(0, 10).map((entry) => ({
        id: entry.model_id,
        label: entry.model_name,
        axisLabel: entry.model_name,
        rank: entry.rank,
        value: entry.score,
        display: entry.score.toFixed(1),
        detail: t(
          `覆盖 ${entry.coverage}/${entry.total_benchmarks} 项 · 权重覆盖 ${Math.round(entry.coverage_weight_pct)}%`,
          `Covers ${entry.coverage}/${entry.total_benchmarks} · ${Math.round(entry.coverage_weight_pct)}% weight`,
        ),
      })),
    [leaderboard],
  )

  const bestByBenchmark = useMemo(() => {
    const best = new Map<string, number>()
    for (const entry of leaderboard) {
      for (const component of entry.components) {
        if (component.normalized == null) continue
        const current = best.get(component.benchmark_id)
        if (current == null || component.normalized > current) {
          best.set(component.benchmark_id, component.normalized)
        }
      }
    }
    return best
  }, [leaderboard])

  const filterCounts: Record<AnalysisFilter, number> = {
    all: leaderboard.length,
    open: openCount,
    complete: completeCount,
  }

  const leader = leaderboard[0]
  const hasData = benchmarks.length > 0 && leaderboard.length > 0

  return (
    <section className="surface-raised col-span-12 min-w-0 overflow-hidden rounded-[28px] p-5 sm:p-6">
      <SectionHeading
        eyebrow={analysis.name}
        title={analysis.tagline}
        info={analysis.description}
        action={
          <Badge variant="soft" size="lg" className="tnum hidden shrink-0 sm:inline-flex">
            <Sparkles className="text-chart-1" />
            {t(
              `${analysis.total_benchmarks} 项精选 · 权重 ${trimDecimal(analysis.total_weight, 1)}%`,
              `${analysis.total_benchmarks} curated · ${trimDecimal(analysis.total_weight, 1)}% weight`,
            )}
          </Badge>
        }
      />

      {!hasData ? (
        <EmptyState
          className="mt-5"
          title={t('综合指数尚未生成', 'Composite index not generated yet')}
          description={t(
            '需要在配置中指定至少一张已收录的榜单，并保证有模型达到覆盖门槛。',
            'Select at least one ingested benchmark in config and make sure some models clear the coverage floor.',
          )}
        />
      ) : (
        <>
          <div className="mt-5 grid gap-4 xl:grid-cols-12">
            <div className="surface-inset flex min-w-0 flex-col rounded-[22px] p-3 sm:p-4 xl:col-span-7">
              <div className="px-1.5 pb-1">
                <p className="eyebrow text-[9.5px]">Top 10 · Atlas Index</p>
                <div className="mt-1 flex items-center gap-1">
                  <p className="text-[13.5px] font-semibold tracking-[-0.02em]">
                    {t('综合指数前列', 'Composite Index Leaders')}
                  </p>
                  <InfoHint size="sm">
                    {t(
                      '条形长度表示综合得分；悬停条形可查看覆盖项数与权重覆盖率。',
                      'Bar length shows the composite score; hover a bar to see coverage and weight coverage.',
                    )}
                  </InfoHint>
                </div>
              </div>

              <RankingBars
                data={rankingItems}
                color="var(--chart-1)"
                metricLabel={t('Atlas 指数', 'Atlas Index')}
                height={Math.max(280, rankingItems.length * 38 + 24)}
              />

              {leader && (
                <div className="mt-2 flex flex-col gap-2.5 border-t border-border/60 px-1.5 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                    <Sparkles className="mt-0.5 size-3.5 shrink-0 text-chart-1" />
                    <span>
                      {locale === 'en' ? (
                        <>
                          <strong className="font-semibold text-foreground">{leader.model_name}</strong> leads with{' '}
                          <span className="tnum font-semibold text-foreground">{leader.score.toFixed(1)}</span> ·
                          covers {leader.coverage}/{leader.total_benchmarks} ({Math.round(leader.coverage_weight_pct)}
                          % weight)
                        </>
                      ) : (
                        <>
                          <strong className="font-semibold text-foreground">{leader.model_name}</strong> 以{' '}
                          <span className="tnum font-semibold text-foreground">{leader.score.toFixed(1)}</span>{' '}
                          居首 · 覆盖 {leader.coverage}/{leader.total_benchmarks} 项（权重{' '}
                          {Math.round(leader.coverage_weight_pct)}%）
                        </>
                      )}
                    </span>
                  </p>
                  <Link
                    to={`/models/${encodeURIComponent(leader.model_id)}`}
                    className="inline-flex shrink-0 items-center gap-1 self-end text-[11.5px] font-medium text-foreground underline-offset-4 hover:underline sm:self-auto"
                  >
                    {t('查看档案', 'View profile')}
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              )}
            </div>

            <aside className="ink-panel relative flex min-w-0 flex-col overflow-hidden rounded-[22px] p-4 sm:p-5 xl:col-span-5">
              <div
                aria-hidden
                className="ink-grid pointer-events-none absolute inset-0 opacity-45 [mask-image:linear-gradient(140deg,#000,transparent_72%)]"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -top-20 -right-14 size-48 rounded-full bg-blue-500/20 blur-3xl"
              />

              <div className="relative">
                <p className="eyebrow text-white/45">How the index works</p>
                <h3 className="mt-1.5 text-[17px] leading-tight font-semibold tracking-[-0.03em] text-white">
                  {t('分数怎么来', 'How the score is built')}
                </h3>

                <div className="mt-3.5 rounded-[16px] border border-white/10 bg-white/[0.055] px-3.5 py-3">
                  <p className="font-mono text-[9.5px] tracking-[0.14em] text-white/40 uppercase">
                    {t('加权平均', 'Weighted average')}
                  </p>
                  <p className="mt-1.5 font-mono text-[11.5px] leading-relaxed font-medium text-white/90">
                    {analysis.formula}
                  </p>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/50">{analysis.relative_score}</p>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-[9.5px] tracking-[0.14em] text-white/40 uppercase">
                      {t('权重分配', 'Weight allocation')}
                    </p>
                    <span className="tnum text-[10px] text-white/35">
                      {t(`${benchmarks.length} 项 · `, `${benchmarks.length} items · `)}
                      {trimDecimal(analysis.total_weight, 1)}%
                    </span>
                  </div>
                  <div className="mt-2 flex h-2 gap-[2px] overflow-hidden rounded-full bg-white/10">
                    {benchmarks.map((benchmark) => (
                      <span
                        key={benchmark.id}
                        className="h-full rounded-full"
                        style={{ width: `${benchmark.weight_pct}%`, backgroundColor: benchmark.color }}
                        title={`${benchmark.name} · ${pct(benchmark.weight_pct)}`}
                      />
                    ))}
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5">
                    {benchmarks.map((benchmark) => (
                      <div
                        key={benchmark.id}
                        className="flex min-w-0 items-center gap-2 text-[11px] text-white/65"
                        title={benchmark.name}
                      >
                        <span
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: benchmark.color }}
                        />
                        <span className="min-w-0 flex-1 truncate">{benchmark.short_name}</span>
                        <span className="tnum shrink-0 font-mono text-[10px] text-white/45">
                          {pct(benchmark.weight_pct)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-start gap-2 rounded-[14px] border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[10.5px] leading-relaxed text-white/60">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-white/45" />
                  <span>
                    {locale === 'en' ? (
                      <>
                        Qualification floor: cover at least{' '}
                        <strong className="font-semibold text-white/85">
                          {analysis.min_benchmarks}/{analysis.total_benchmarks}
                        </strong>{' '}
                        benchmarks and{' '}
                        <strong className="font-semibold text-white/85">
                          {trimDecimal(analysis.min_weight_pct, 1)}%
                        </strong>{' '}
                        of total weight. Currently {formatInt(analysis.qualified_models)} /{' '}
                        {formatInt(analysis.tracked_models)} models qualify.
                      </>
                    ) : (
                      <>
                        入榜门槛：至少覆盖{' '}
                        <strong className="font-semibold text-white/85">
                          {analysis.min_benchmarks}/{analysis.total_benchmarks}
                        </strong>{' '}
                        项，且权重覆盖不低于{' '}
                        <strong className="font-semibold text-white/85">
                          {trimDecimal(analysis.min_weight_pct, 1)}%
                        </strong>
                        。当前 {formatInt(analysis.qualified_models)} / {formatInt(analysis.tracked_models)} 个模型入榜。
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-3.5 space-y-1.5">
                  {analysis.notes.map((note) => (
                    <p key={note} className="flex gap-2 text-[10.5px] leading-relaxed text-white/50">
                      <span className="mt-[6px] size-1 shrink-0 rounded-full bg-white/30" />
                      <span>{note}</span>
                    </p>
                  ))}
                </div>
              </div>
            </aside>
          </div>

          <div className="mt-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="eyebrow">Overall Leaderboard</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="text-[19px] leading-tight font-semibold tracking-[-0.03em] sm:text-[21px]">
                    {t('总排行榜', 'Overall Leaderboard')}
                  </h3>
                  <InfoHint>
                    {locale === 'en'
                      ? `${analysis.tie_tolerance > 0 ? `Sorted by composite score. Models within ${trimDecimal(analysis.tie_tolerance, 1)} points share a tier; within a tier, ordering prefers ${analysis.dominance_tiebreak ? 'shared-benchmark dominance, composite score and coverage' : 'composite score and coverage'}. ` : 'Sorted by composite score with exact ties sharing a rank. '}Cells show raw scores per benchmark; missing entries appear as “—”; models below the coverage floor are excluded. Click a model for its full profile; scroll the table horizontally on narrow screens.`
                      : `${analysis.tie_tolerance > 0 ? `按综合指数降序排列。综合分相差不到 ${trimDecimal(analysis.tie_tolerance, 1)} 分的模型归为同档，同档内按${analysis.dominance_tiebreak ? '共同榜单优势、综合分与覆盖' : '综合分与覆盖'}排序。` : '按综合指数降序排列，同分并列。'}表内是各榜的原始成绩，缺失项显示为「—」；覆盖不达标的模型不进入总榜。点击模型可查看完整档案，窄屏可左右滑动表格查看全部列。`}
                  </InfoHint>
                  <span className="tnum font-mono text-[11px] font-normal text-muted-foreground">
                    {t(`${formatInt(analysis.qualified_models)} 个模型`, `${formatInt(analysis.qualified_models)} models`)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-[190px]">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t('搜索模型或机构…', 'Search models or labs…')}
                    aria-label={t('搜索总排行榜模型或机构', 'Search leaderboard models or labs')}
                    className="h-9 rounded-[12px] pr-8 pl-9 text-[12.5px]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label={t('清除搜索', 'Clear search')}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
                <ToggleGroup
                  type="single"
                  value={filter}
                  onValueChange={(value) => {
                    if (value) setFilter(value as AnalysisFilter)
                  }}
                  aria-label={t('筛选总排行榜', 'Filter overall leaderboard')}
                  className="self-start sm:self-auto"
                >
                  {FILTERS.map((item) => {
                    const itemLabel = locale === 'en' ? item.labelEn : item.labelZh
                    return (
                    <ToggleGroupItem
                      key={item.value}
                      value={item.value}
                      className="h-8 px-3 text-[12px]"
                      aria-label={t(`${itemLabel}（${filterCounts[item.value]}）`, `${itemLabel} (${filterCounts[item.value]})`)}
                    >
                      {itemLabel}
                      <span className="tnum font-mono text-[10px] font-normal text-muted-foreground/75">
                        {filterCounts[item.value]}
                      </span>
                    </ToggleGroupItem>
                    )
                  })}
                </ToggleGroup>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-[22px] border border-border/60 bg-card/40">
              <Table className="table-fixed" style={{ minWidth: 430 + benchmarks.length * 90 }}>
                <colgroup>
                  <col style={{ width: '23%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '7.5%' }} />
                  {benchmarks.map((benchmark) => (
                    <col key={benchmark.id} style={{ width: `${59.5 / benchmarks.length}%` }} />
                  ))}
                </colgroup>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="sticky left-0 z-20 bg-card/95 pr-2 backdrop-blur">{t('模型', 'Model')}</TableHead>
                    <TableHead>{t('Atlas 指数', 'Atlas Index')}</TableHead>
                    <TableHead>{t('覆盖', 'Coverage')}</TableHead>
                    {benchmarks.map((benchmark) => (
                      <TableHead
                        key={benchmark.id}
                        className="h-auto px-2 py-3 align-bottom whitespace-normal last:pr-3"
                        title={t(`${benchmark.name} · 权重 ${pct(benchmark.weight_pct)}`, `${benchmark.name} · weight ${pct(benchmark.weight_pct)}`)}
                      >
                        <Link
                          to={`/leaderboards?benchmark=${encodeURIComponent(benchmark.id)}`}
                          className="block leading-[1.35] break-words normal-case tracking-normal text-[10px] font-semibold text-foreground underline-offset-4 hover:underline"
                          title={t(`查看 ${benchmark.name}`, `View ${benchmark.name}`)}
                        >
                          {benchmark.short_name}
                        </Link>
                        <span className="mt-0.5 block font-mono text-[9.5px] font-normal tracking-[0.08em] text-muted-foreground/80">
                          {pct(benchmark.weight_pct)}
                        </span>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell
                        colSpan={3 + benchmarks.length}
                        className="py-10 text-center text-[12.5px] whitespace-normal text-muted-foreground"
                      >
                        {t('没有符合条件的模型，换一个关键词或清除筛选。', 'No models match. Try another keyword or clear the filters.')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((entry) => {
                      const componentById = new Map(
                        entry.components.map((component) => [component.benchmark_id, component]),
                      )
                      return (
                        <TableRow key={entry.model_id}>
                          <TableCell className="sticky left-0 z-10 bg-card/95 pr-2 backdrop-blur">
                            <div className="flex items-center gap-2.5">
                              <span
                                title={
                                  entry.tier_size > 1
                                    ? t(
                                        `第 ${entry.rank} 位 · 与同档 ${entry.tier_size} 个模型一起比较（${analysis.tie_tolerance > 0 && analysis.dominance_tiebreak ? '优先看共同榜单优势' : '按综合分与覆盖排序'}）`,
                                        `#${entry.rank} · compared within a ${entry.tier_size}-model tier (${analysis.tie_tolerance > 0 && analysis.dominance_tiebreak ? 'shared-benchmark dominance first' : 'composite score and coverage'})`,
                                      )
                                    : undefined
                                }
                                className={cn(
                                  'tnum inline-flex h-7 min-w-8 shrink-0 items-center justify-center rounded-[9px] px-1.5 font-mono text-[11px] font-medium',
                                  entry.rank <= 3
                                    ? 'bg-foreground text-background shadow-soft'
                                    : 'bg-foreground/[0.045] text-muted-foreground',
                                )}
                              >
                                {entry.rank}
                              </span>
                              <ModelAvatar name={entry.model_name} seed={entry.model_id} size="sm" />
                              <div className="min-w-0">
                                <Link
                                  to={`/models/${encodeURIComponent(entry.model_id)}`}
                                  className="block max-w-[148px] truncate text-[13px] font-semibold tracking-[-0.015em] text-foreground decoration-foreground/30 underline-offset-4 hover:underline"
                                  title={entry.model_name}
                                >
                                  {entry.model_name}
                                </Link>
                                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                  <span
                                    className="max-w-[76px] truncate text-[10.5px] text-muted-foreground"
                                    title={entry.organization ?? t('未知机构', 'Unknown lab')}
                                  >
                                    {entry.organization ?? t('未知机构', 'Unknown lab')}
                                  </span>
                                  <OpenBadge isOpen={entry.is_open} size="sm" />
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span
                                title={
                                  entry.observed_mean != null
                                    ? t(
                                        `观测均值 ${entry.observed_mean.toFixed(1)} · 先验均值 ${entry.prior_mean?.toFixed(1) ?? '—'} · 稀疏惩罚 ${entry.sparse_penalty?.toFixed(1) ?? '—'}${entry.is_estimated ? '（缺失项已按先验收缩）' : ''}`,
                                        `Observed mean ${entry.observed_mean.toFixed(1)} · prior mean ${entry.prior_mean?.toFixed(1) ?? '—'} · sparse penalty ${entry.sparse_penalty?.toFixed(1) ?? '—'}${entry.is_estimated ? ' (missing entries shrunk toward prior)' : ''}`,
                                      )
                                    : t(
                                        `单榜得分按当前计分方式换算；综合分 ${entry.score.toFixed(1)}`,
                                        `Benchmark scores use the active scoring mode; composite ${entry.score.toFixed(1)}`,
                                      )
                                }
                                className="tnum min-w-[38px] text-[14px] font-semibold tracking-[-0.02em]"
                              >
                                {entry.score.toFixed(1)}
                              </span>
                              <MetricBar value={entry.score} color="var(--chart-1)" className="w-[34px]" />
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={entry.is_complete ? 'accent' : 'warning'}
                              size="sm"
                              className="tnum"
                            >
                              {entry.coverage}/{entry.total_benchmarks}
                            </Badge>
                            <p
                              className="tnum mt-1 text-[10px] text-muted-foreground"
                              title={
                                entry.confidence_pct != null
                                  ? t(
                                      `置信度 ${entry.confidence_pct.toFixed(1)}% · 先验权重 ${entry.prior_weight?.toFixed(1) ?? '—'}`,
                                      `Confidence ${entry.confidence_pct.toFixed(1)}% · prior weight ${entry.prior_weight?.toFixed(1) ?? '—'}`,
                                    )
                                  : undefined
                              }
                            >
                              {t(`权重 ${Math.round(entry.coverage_weight_pct)}%`, `${Math.round(entry.coverage_weight_pct)}% weight`)}
                            </p>
                          </TableCell>
                          {benchmarks.map((benchmark) => {
                            const component = componentById.get(benchmark.id)
                            if (!component || component.raw_score == null) {
                              return (
                                <TableCell key={benchmark.id} className="tnum px-2 text-[12.5px] text-muted-foreground/45 last:pr-3">
                                  —
                                </TableCell>
                              )
                            }
                            const best = bestByBenchmark.get(benchmark.id)
                            const isBest =
                              component.normalized != null &&
                              best != null &&
                              Math.abs(component.normalized - best) < 1e-9
                            return (
                              <TableCell
                                key={benchmark.id}
                                className={cn(
                                  'tnum px-2 text-[12.5px] last:pr-3',
                                  isBest ? 'font-semibold text-foreground' : 'text-foreground/80',
                                )}
                                title={t(
                                  `${benchmark.short_name} · 单榜得分 ${component.normalized?.toFixed(1) ?? '—'} · 权重 ${pct(component.weight_pct)}`,
                                  `${benchmark.short_name} · normalized ${component.normalized?.toFixed(1) ?? '—'} · weight ${pct(component.weight_pct)}`,
                                )}
                              >
                                {formatScore(component.raw_score, benchmark.unit)}
                              </TableCell>
                            )
                          })}
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              {t(
                `当前显示 ${filtered.length} / ${leaderboard.length} 个入榜模型 · 完整覆盖 ${completeCount} 个 · 开放权重 ${openCount} 个`,
                `Showing ${filtered.length} / ${leaderboard.length} ranked models · ${completeCount} fully covered · ${openCount} open weights`,
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
