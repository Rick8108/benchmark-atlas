import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Database,
  ExternalLink,
  ListFilter,
  Search,
  X,
} from 'lucide-react'
import { RankingBars } from '@/components/charts/ranking-bars'
import { InfoHint } from '@/components/shared/info-hint'
import { LeaderboardTable } from '@/components/shared/leaderboard-table'
import { PageHeader } from '@/components/shared/page-header'
import { SectionHeading } from '@/components/shared/section-heading'
import { ErrorState, PageSkeleton, EmptyState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { getPageCopy } from '@/config/navigation'
import { costUnitLabel } from '@/config/labels'
import { resolveIcon } from '@/config/icons'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import { useApp } from '@/lib/app-context'
import { availableMetrics, buildRankingItems, metricOptions, type ChartMetric } from '@/lib/benchmark-chart'
import { findCategory } from '@/lib/categories'
import { formatDate, formatScore } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { BenchmarkSummary } from '@/lib/types'

export function LeaderboardsPage() {
  const { meta } = useApp()
  const { t, locale } = useI18n()
  const copy = getPageCopy('/leaderboards', locale)!
  const { data, loading, error, reload } = useApiData(api.getBenchmarks)
  const [searchParams, setSearchParams] = useSearchParams()
  const [category, setCategory] = useState(() => searchParams.get('category') ?? 'all')
  const [selectedId, setSelectedId] = useState(() => searchParams.get('benchmark') ?? '')
  const [indexQuery, setIndexQuery] = useState('')
  const [tableQuery, setTableQuery] = useState('')
  const [metric, setMetric] = useState<ChartMetric>('score')
  const [tableLimit, setTableLimit] = useState(20)

  const benchmarks = data?.benchmarks ?? []

  const writeParams = (nextCategory: string, nextBenchmark: string, replace = true) => {
    const params = new URLSearchParams(searchParams)
    if (nextCategory && nextCategory !== 'all') params.set('category', nextCategory)
    else params.delete('category')
    if (nextBenchmark) params.set('benchmark', nextBenchmark)
    else params.delete('benchmark')
    setSearchParams(params, { replace })
  }

  // Reconcile URL state with the loaded benchmark catalog.
  useEffect(() => {
    if (!data || benchmarks.length === 0) return
    let nextCategory = category
    let nextSelected = selectedId
    if (nextCategory !== 'all' && !benchmarks.some((b) => b.category === nextCategory)) {
      nextCategory = 'all'
    }
    if (!benchmarks.some((b) => b.id === nextSelected)) {
      const pool = nextCategory === 'all' ? benchmarks : benchmarks.filter((b) => b.category === nextCategory)
      nextSelected = (pool[0] ?? benchmarks[0]).id
    }
    if (
      nextCategory !== 'all' &&
      !benchmarks.some((b) => b.id === nextSelected && b.category === nextCategory)
    ) {
      nextCategory = 'all'
    }
    if (nextCategory !== category) setCategory(nextCategory)
    if (nextSelected !== selectedId) setSelectedId(nextSelected)
    if (nextCategory !== (searchParams.get('category') ?? 'all') || nextSelected !== (searchParams.get('benchmark') ?? '')) {
      writeParams(nextCategory, nextSelected, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, category, selectedId])

  const {
    data: detail,
    loading: detailLoading,
    error: detailError,
    reload: reloadDetail,
  } = useApiData(() => (selectedId ? api.getBenchmark(selectedId) : Promise.resolve(null)), [selectedId])

  useEffect(() => {
    setTableQuery('')
    setMetric('score')
  }, [selectedId])

  useEffect(() => {
    setTableLimit(20)
  }, [tableQuery, selectedId])

  const filteredIndex = useMemo(() => {
    const q = indexQuery.trim().toLowerCase()
    return benchmarks.filter((benchmark) => {
      const inCategory = category === 'all' || benchmark.category === category
      const matches =
        !q ||
        benchmark.name.toLowerCase().includes(q) ||
        benchmark.short_name.toLowerCase().includes(q) ||
        benchmark.publisher.toLowerCase().includes(q) ||
        benchmark.source_name.toLowerCase().includes(q)
      return inCategory && matches
    })
  }, [benchmarks, category, indexQuery])

  const grouped = useMemo(() => {
    const order = meta?.categories.map((c) => c.id) ?? []
    return order
      .map((catId) => ({
        category: findCategory(meta, catId),
        items: filteredIndex.filter((b) => b.category === catId),
      }))
      .filter((group) => group.items.length > 0)
  }, [filteredIndex, meta])

  const handleCategoryChange = (value: string) => {
    if (!value) return
    setCategory(value)
    const pool = value === 'all' ? benchmarks : benchmarks.filter((b) => b.category === value)
    const stillVisible = pool.some((b) => b.id === selectedId)
    const nextSelected = stillVisible ? selectedId : (pool[0]?.id ?? selectedId)
    if (nextSelected !== selectedId) setSelectedId(nextSelected)
    writeParams(value, nextSelected, true)
  }

  const handleSelect = (id: string) => {
    if (id === selectedId) return
    setSelectedId(id)
    writeParams(category, id, false)
  }

  const clearFilters = () => {
    setCategory('all')
    setIndexQuery('')
  }

  if (loading && !data) return <PageSkeleton />
  if (error && !data) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
        <ErrorState message={error} onRetry={reload} />
      </div>
    )
  }

  const activeDetail = detail && detail.benchmark.id === selectedId ? detail : null
  const activeCategory = activeDetail ? findCategory(meta, activeDetail.benchmark.category) : null
  const summary = benchmarks.find((b) => b.id === selectedId) ?? null
  const available = activeDetail ? availableMetrics(activeDetail) : ['score' as ChartMetric]
  const options = metricOptions(activeCategory?.color ?? 'var(--chart-1)').filter((option) =>
    available.includes(option.id),
  )
  const effectiveMetric: ChartMetric = available.includes(metric) ? metric : 'score'
  const ranking = activeDetail ? buildRankingItems(activeDetail, effectiveMetric, 12) : null

  const normalizedTableQuery = tableQuery.trim().toLowerCase()
  const filteredRows = activeDetail
    ? activeDetail.rows.filter((row) => {
        if (!normalizedTableQuery) return true
        return (
          row.model_name.toLowerCase().includes(normalizedTableQuery) ||
          row.model_id.toLowerCase().includes(normalizedTableQuery) ||
          (row.organization ?? '').toLowerCase().includes(normalizedTableQuery) ||
          (row.harness ?? '').toLowerCase().includes(normalizedTableQuery) ||
          (row.effort ?? '').toLowerCase().includes(normalizedTableQuery)
        )
      })
    : []

  const shownRows = filteredRows.slice(0, tableLimit)
  const remainingRows = filteredRows.length - shownRows.length
  const totalCount = benchmarks.length
  const countsByCategory = new Map<string, number>()
  benchmarks.forEach((b) => countsByCategory.set(b.category, (countsByCategory.get(b.category) ?? 0) + 1))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        actions={
          <>
            <Badge variant="soft" size="lg" className="h-9 px-3.5">
              <ListFilter />
              {t(
                `${totalCount} 个榜单 · ${meta?.categories.length ?? 0} 条能力线`,
                `${totalCount} leaderboards · ${meta?.categories.length ?? 0} tracks`,
              )}
            </Badge>
          </>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <ToggleGroup
          type="single"
          value={category}
          onValueChange={handleCategoryChange}
          className="max-w-full justify-start overflow-x-auto no-scrollbar"
        >
          <ToggleGroupItem value="all" className="gap-1.5">
            {t('全部', 'All')}
            <span className="tnum font-mono text-[10px] opacity-60">{benchmarks.length}</span>
          </ToggleGroupItem>
          {(meta?.categories ?? []).map((cat) => {
            const Icon = resolveIcon(cat.icon)
            return (
              <ToggleGroupItem key={cat.id} value={cat.id}>
                <span style={{ color: cat.color }}>
                  <Icon />
                </span>
                {cat.name}
                <span className="tnum font-mono text-[10px] opacity-60">{countsByCategory.get(cat.id) ?? 0}</span>
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>
      </div>

      <div className="grid grid-cols-12 gap-5">
        {/* Benchmark index */}
        <aside className="col-span-12 lg:col-span-4 xl:col-span-3">
          <div className="surface-raised rounded-[26px] p-4 lg:sticky lg:top-24">
            <div className="flex items-center justify-between px-1">
              <div>
                <p className="eyebrow text-[9.5px]">Benchmark Index</p>
                <p className="mt-1.5 text-[14px] font-semibold tracking-[-0.02em]">
                  {t('榜单索引', 'Benchmark Index')}
                </p>
              </div>
              <span className="tnum font-mono text-[10.5px] text-muted-foreground">
                {filteredIndex.length}/{benchmarks.length}
              </span>
            </div>
            <div className="relative mt-3.5">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={indexQuery}
                onChange={(event) => setIndexQuery(event.target.value)}
                placeholder={t('筛选榜单或发布方…', 'Filter benchmarks or publishers…')}
                className="h-9 rounded-xl pr-8 pl-8 text-[12.5px]"
              />
              {indexQuery && (
                <button
                  type="button"
                  onClick={() => setIndexQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={t('清除筛选', 'Clear filter')}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="mt-3.5 max-h-[430px] space-y-4 overflow-y-auto pr-1 lg:max-h-[calc(100vh-250px)]">
              {grouped.length === 0 ? (
                <div className="px-1 py-6 text-center text-[12px] text-muted-foreground">
                  {t('没有匹配的榜单', 'No matching benchmarks')}
                  <button type="button" onClick={clearFilters} className="ml-1 text-foreground underline underline-offset-2">
                    {t('清除筛选', 'Clear filters')}
                  </button>
                </div>
              ) : (
                grouped.map((group) => {
                  const Icon = resolveIcon(group.category.icon)
                  return (
                    <div key={group.category.id}>
                      <div className="mb-1.5 flex items-center gap-2 px-2">
                        <span style={{ color: group.category.color }}>
                          <Icon className="size-3.5" />
                        </span>
                        <span className="eyebrow text-[9.5px]">{group.category.name}</span>
                        <span className="tnum ml-auto font-mono text-[9.5px] text-muted-foreground/70">
                          {group.items.length}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map((benchmark) => (
                          <BenchmarkIndexItem
                            key={benchmark.id}
                            benchmark={benchmark}
                            active={benchmark.id === selectedId}
                            color={group.category.color}
                            onSelect={handleSelect}
                          />
                        ))}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </aside>

        {/* Benchmark detail */}
        <div className="col-span-12 space-y-5 lg:col-span-8 xl:col-span-9">
          {detailError && !activeDetail && (
            <ErrorState message={detailError} onRetry={reloadDetail} />
          )}

          {!activeDetail && detailLoading && (
            <div className="space-y-5">
              <Skeleton className="h-[230px] rounded-[28px]" />
              <Skeleton className="h-[440px] rounded-[28px]" />
              <Skeleton className="h-[420px] rounded-[28px]" />
            </div>
          )}

          {!activeDetail && !detailLoading && !detailError && summary && (
            <div className="space-y-5">
              <Skeleton className="h-[230px] rounded-[28px]" />
            </div>
          )}

          {activeDetail && activeCategory && (
            <>
              <section className="surface-raised rounded-[28px] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${activeCategory.color} 13%, var(--card))`,
                        color: activeCategory.color,
                      }}
                    >
                      {(() => {
                        const Icon = resolveIcon(activeCategory.icon)
                        return <Icon className="size-3" />
                      })()}
                      {activeCategory.name}
                    </span>
                    <Badge variant="soft">
                      <Database className="size-3" />
                      {activeDetail.benchmark.publisher}
                    </Badge>
                    <Badge variant="soft">
                      {activeDetail.benchmark.updated_at
                        ? t(`更新于 ${activeDetail.benchmark.updated_at}`, `Updated ${activeDetail.benchmark.updated_at}`)
                        : t(
                            `抓取于 ${formatDate(activeDetail.benchmark.fetched_at)}`,
                            `Fetched ${formatDate(activeDetail.benchmark.fetched_at)}`,
                          )}
                    </Badge>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <a href={activeDetail.benchmark.homepage} target="_blank" rel="noreferrer">
                      {t('查看原始榜单', 'View original leaderboard')}
                      <ExternalLink />
                    </a>
                  </Button>
                </div>

                <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                  <div className="min-w-0 max-w-3xl">
                    <h2 className="text-[26px] leading-[1.12] font-semibold tracking-[-0.04em] sm:text-[32px]">
                      {activeDetail.benchmark.name}
                    </h2>
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {activeDetail.benchmark.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-foreground/[0.05] px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                  <HeroMetric
                    label={t('当前领跑', 'Current Leader')}
                    value={activeDetail.rows[0]?.model_name ?? '—'}
                    sub={
                      activeDetail.rows[0]
                        ? `${formatScore(activeDetail.rows[0].score, activeDetail.benchmark.unit)} · ${activeCategory.name}`
                        : ''
                    }
                    accent={activeCategory.color}
                  />
                  <HeroMetric
                    label={t('收录成绩', 'Scored Entries')}
                    value={t(`${activeDetail.benchmark.row_count} 条`, `${activeDetail.benchmark.row_count} rows`)}
                    sub={t(`来自 ${activeDetail.benchmark.source_name}`, `From ${activeDetail.benchmark.source_name}`)}
                  />
                  <HeroMetric
                    label={t('计分口径', 'Score Label')}
                    value={activeDetail.benchmark.score_label}
                    sub={
                      activeDetail.benchmark.unit === '%'
                        ? t('百分制 · 越高越好', 'Percentage · higher is better')
                        : activeDetail.benchmark.unit === 'ECI'
                          ? t('IRT 能力标尺 · 越高越好', 'IRT capability scale · higher is better')
                          : activeDetail.benchmark.unit === '分' || activeDetail.benchmark.unit === 'pts'
                            ? t('官方分值 · 越高越好', 'Official score · higher is better')
                            : t(`单位 ${activeDetail.benchmark.unit}`, `Unit ${activeDetail.benchmark.unit}`)
                    }
                  />
                  <HeroMetric
                    label={t('成本与配置', 'Cost & Config')}
                    value={
                      activeDetail.rows.some((row) => row.cost_usd != null)
                        ? costUnitLabel(
                            activeDetail.rows.find((row) => row.cost_usd != null)?.cost_unit ?? '',
                            locale,
                          ) || t('含成本', 'Cost reported')
                        : t('未公开成本', 'Cost not published')
                    }
                    sub={
                      activeDetail.rows.some((row) => row.harness)
                        ? t('保留 Harness / 推理强度配置', 'Keeps harness / effort configurations')
                        : t('不区分 Harness 配置', 'No harness distinctions')
                    }
                  />
                </div>
              </section>

              <section className="surface-raised rounded-[28px] p-5 sm:p-6">
                <SectionHeading
                  eyebrow="Visual Ranking"
                  title={t('Top 12 · 排名图', 'Top 12 · Ranking Chart')}
                  info={
                    effectiveMetric === 'score'
                      ? t(
                          '按官方名次排列；条形长度表示得分，分数口径因榜而异。',
                          'Ordered by official rank; bar length shows the score, whose scale varies by benchmark.',
                        )
                      : effectiveMetric === 'cost'
                        ? t(
                            '按官方名次排列；条形长度表示该来源公开的成本字段。切换指标时，名次仍沿用官方排名，不按成本重排。',
                            'Ordered by official rank; bar length shows the cost field published by the source. Switching metrics keeps official ranks rather than re-sorting by cost.',
                          )
                        : t(
                            '按官方名次排列；条形长度表示单次评测或单题耗时。切换指标时，名次仍沿用官方排名，不按耗时重排。',
                            'Ordered by official rank; bar length shows per-eval or per-task latency. Switching metrics keeps official ranks rather than re-sorting by latency.',
                          )
                  }
                  action={
                    <ToggleGroup
                      type="single"
                      value={effectiveMetric}
                      onValueChange={(value) => {
                        if (value) setMetric(value as ChartMetric)
                      }}
                    >
                      {options.map((option) => (
                        <ToggleGroupItem key={option.id} value={option.id} className="px-3">
                          <span
                            className="size-1.5 rounded-full"
                            style={{ backgroundColor: option.color === 'var(--cat-color, var(--chart-1))' ? activeCategory.color : option.color }}
                          />
                          {option.label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  }
                />

                <div className="surface-inset mt-5 rounded-[22px] p-3 sm:p-4">
                  {ranking && ranking.items.length > 0 ? (
                    <RankingBars
                      data={ranking.items}
                      color={ranking.color === 'var(--cat-color, var(--chart-1))' ? activeCategory.color : ranking.color}
                      metricLabel={ranking.metricLabel}
                      height={Math.max(260, ranking.items.length * 38 + 16)}
                    />
                  ) : (
                    <EmptyState
                      title={t('该口径暂无数据', 'No data for this metric')}
                      description={t('切换到「得分」即可查看完整排名。', 'Switch to “Score” to see the full ranking.')}
                      className="border-0 bg-transparent shadow-none"
                    />
                  )}
                </div>

                <div className="mt-4 text-[11.5px] text-muted-foreground">
                  {ranking && ranking.items.length > 0
                    ? t(
                        `图中展示前 ${ranking.items.length} 名 · 共 ${activeDetail.benchmark.row_count} 条成绩`,
                        `Showing the top ${ranking.items.length} · ${activeDetail.benchmark.row_count} scored entries in total`,
                      )
                    : t('切换指标查看可用数据', 'Switch metrics to inspect available data')}
                </div>
              </section>

              <section className="surface-raised overflow-hidden rounded-[28px]">
                <div className="flex flex-col gap-3 p-5 pb-4 sm:flex-row sm:items-center sm:justify-between sm:p-6 sm:pb-4">
                  <div>
                    <p className="eyebrow">Full Leaderboard</p>
                    <h3 className="mt-1.5 text-[19px] font-semibold tracking-[-0.03em]">
                      {t('完整榜单', 'Full Leaderboard')}
                      <span className="tnum ml-2 font-mono text-[11px] font-normal text-muted-foreground">
                        {filteredRows.length}/{activeDetail.rows.length}
                      </span>
                    </h3>
                  </div>
                  <div className="relative w-full sm:w-[260px]">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={tableQuery}
                      onChange={(event) => setTableQuery(event.target.value)}
                      placeholder={t('搜索模型、机构、Harness…', 'Search models, labs, harness…')}
                      className="h-9 rounded-xl pr-8 pl-8 text-[12.5px]"
                    />
                    {tableQuery && (
                      <button
                        type="button"
                        onClick={() => setTableQuery('')}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label={t('清除搜索', 'Clear search')}
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-3 pb-3 sm:px-4 sm:pb-4">
                  {filteredRows.length > 0 ? (
                    <>
                      <LeaderboardTable
                        benchmark={activeDetail.benchmark}
                        rows={shownRows}
                        color={activeCategory.color}
                      />
                      <div className="mt-3.5 flex flex-col items-center justify-between gap-2.5 px-2 sm:flex-row">
                        <span className="tnum text-[11.5px] text-muted-foreground">
                          {t(
                            `当前显示 ${shownRows.length} / ${filteredRows.length} 条成绩`,
                            `Showing ${shownRows.length} / ${filteredRows.length} scored entries`,
                          )}
                          {filteredRows.length !== activeDetail.rows.length &&
                            t(
                              `（已按搜索筛选，共 ${activeDetail.rows.length} 条）`,
                              ` (filtered by search, ${activeDetail.rows.length} in total)`,
                            )}
                        </span>
                        {remainingRows > 0 && (
                          <div className="flex items-center gap-2">
                            <Button variant="secondary" size="sm" onClick={() => setTableLimit((value) => value + 30)}>
                              {t('再显示 30 条', 'Show 30 more')}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setTableLimit(filteredRows.length)}>
                              {t('显示全部', 'Show all')}
                            </Button>
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <EmptyState
                      title={t('没有匹配的成绩', 'No matching scores')}
                      description={t('试试更短的关键词，或清除搜索条件。', 'Try a shorter keyword or clear the search.')}
                      action={
                        <Button variant="secondary" size="sm" onClick={() => setTableQuery('')}>
                          {t('清除搜索', 'Clear search')}
                        </Button>
                      }
                    />
                  )}
                </div>
              </section>

              <section className="surface-raised grid overflow-hidden rounded-[28px] md:grid-cols-5">
                <div className="p-5 sm:p-6 md:col-span-3">
                  <p className="eyebrow">Methodology & Notes</p>
                  <h3 className="mt-1.5 text-[18px] font-semibold tracking-[-0.03em]">
                    {t('评测说明', 'Methodology & Notes')}
                  </h3>
                  <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
                    {activeDetail.benchmark.description}
                  </p>
                  {activeDetail.benchmark.notes.length > 0 && (
                    <ul className="mt-4 space-y-2">
                      {activeDetail.benchmark.notes.map((note, index) => (
                        <li key={index} className="flex gap-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
                          <span className="mt-[7px] size-1 shrink-0 rounded-full bg-foreground/30" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="border-t border-border/60 p-5 sm:p-6 md:col-span-2 md:border-t-0 md:border-l">
                  <p className="eyebrow">Provenance</p>
                  <h3 className="mt-1.5 text-[18px] font-semibold tracking-[-0.03em]">
                    {t('来源与口径', 'Provenance')}
                  </h3>
                  <dl className="mt-4 space-y-3 text-[12.5px]">
                    <ProvenanceRow label={t('发布方', 'Publisher')} value={activeDetail.benchmark.publisher} />
                    <ProvenanceRow label={t('数据来源', 'Data source')} value={activeDetail.benchmark.source_name} />
                    <ProvenanceRow
                      label={t('授权方式', 'License')}
                      value={activeDetail.benchmark.license ?? t('公开页面', 'Public page')}
                    />
                    <ProvenanceRow
                      label={t('最近抓取', 'Last fetched')}
                      value={`${formatDate(activeDetail.benchmark.fetched_at)}`}
                    />
                    {activeDetail.benchmark.updated_at && (
                      <ProvenanceRow label={t('来源更新', 'Source updated')} value={activeDetail.benchmark.updated_at} />
                    )}
                    {activeDetail.rows.find((row) => row.cost_usd != null)?.cost_unit && (
                      <ProvenanceRow
                        label={t('成本口径', 'Cost basis')}
                        value={
                          costUnitLabel(
                            activeDetail.rows.find((row) => row.cost_usd != null)?.cost_unit ?? '',
                            locale,
                          ) || '—'
                        }
                      />
                    )}
                  </dl>
                  <Button variant="outline" size="sm" asChild className="mt-5 w-full">
                    <a href={activeDetail.benchmark.homepage} target="_blank" rel="noreferrer">
                      {t('访问原始来源', 'Visit original source')}
                      <ArrowUpRight />
                    </a>
                  </Button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function BenchmarkIndexItem({
  benchmark,
  active,
  color,
  onSelect,
}: {
  benchmark: BenchmarkSummary
  active: boolean
  color: string
  onSelect: (id: string) => void
}) {
  const { t } = useI18n()
  const top = benchmark.top_rows[0]
  return (
    <button
      type="button"
      onClick={() => onSelect(benchmark.id)}
      className={cn(
        'group flex w-full items-center gap-2.5 rounded-[14px] border border-transparent px-2.5 py-2 text-left transition-all duration-200',
        active
          ? 'surface-inset text-foreground'
          : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground',
      )}
    >
      <span
        className="h-7 w-1 shrink-0 rounded-full transition-opacity"
        style={{ backgroundColor: color, opacity: active ? 1 : 0.35 }}
      />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-[12.5px] tracking-[-0.01em]', active ? 'font-semibold text-foreground' : 'font-medium')}>
          {benchmark.short_name}
        </p>
        <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
          {benchmark.publisher} · {t(`${benchmark.row_count} 条`, `${benchmark.row_count} rows`)}
        </p>
      </div>
      {top && (
        <span className="tnum hidden shrink-0 font-mono text-[10px] text-muted-foreground xl:block">
          {formatScore(top.score, benchmark.unit)}
        </span>
      )}
    </button>
  )
}

function HeroMetric({
  label,
  value,
  sub,
  accent,
}: {
  label: string
  value: string
  sub: string
  accent?: string
}) {
  const { t } = useI18n()
  return (
    <div className="surface-inset rounded-[18px] px-4 py-3.5">
      <p className="flex items-center gap-1 eyebrow text-[9.5px]">
        {label}
        {sub && <InfoHint size="sm" label={t(`${label}说明`, `${label} details`)}>{sub}</InfoHint>}
      </p>
      <p
        className="mt-1.5 truncate text-[15px] leading-snug font-semibold tracking-[-0.025em]"
        style={accent ? { color: accent } : undefined}
        title={value}
      >
        {value}
      </p>
    </div>
  )
}

function ProvenanceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value}</dd>
    </div>
  )
}
