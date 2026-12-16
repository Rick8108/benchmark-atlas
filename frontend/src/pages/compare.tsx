import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, GitCompareArrows, Plus, X } from 'lucide-react'
import { CompareBars, type CompareSeries } from '@/components/charts/compare-bars'
import { ModelRadar, type RadarSeries } from '@/components/charts/model-radar'
import { OpenBadge } from '@/components/shared/badges'
import { InfoHint } from '@/components/shared/info-hint'
import { MetricBar } from '@/components/shared/metric-bar'
import { ModelAvatar } from '@/components/shared/model-avatar'
import { PageHeader } from '@/components/shared/page-header'
import { SectionHeading } from '@/components/shared/section-heading'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getPageCopy } from '@/config/navigation'
import { resolveIcon } from '@/config/icons'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import { useApp } from '@/lib/app-context'
import { findCategory } from '@/lib/categories'
import { clamp, formatScore, formatUsd } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { ModelProfile, ModelScore } from '@/lib/types'

const MAX_MODELS = 4
const SERIES_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-4)', 'var(--chart-3)']

function parseIds(raw: string | null): string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

export function ComparePage() {
  const { meta } = useApp()
  const { t, locale } = useI18n()
  const copy = getPageCopy('/compare', locale)!
  const { data, loading, error, reload } = useApiData(api.getModels)
  const [searchParams, setSearchParams] = useSearchParams()
  const [ids, setIds] = useState<string[]>(() => parseIds(searchParams.get('models')))
  const [pickerOpen, setPickerOpen] = useState(false)
  const initialized = useRef(false)

  const models = data?.models ?? []

  const writeIds = useCallback(
    (next: string[]) => {
      setIds(next)
      const params = new URLSearchParams(searchParams)
      if (next.length > 0) params.set('models', next.join(','))
      else params.delete('models')
      setSearchParams(params, { replace: true })
    },
    [searchParams, setSearchParams],
  )

  useEffect(() => {
    if (!data || initialized.current) return
    initialized.current = true
    const byId = new Map(data.models.map((model) => [model.id, model]))
    let next = parseIds(searchParams.get('models')).filter((id) => byId.has(id))
    if (next.length === 0) {
      next = data.compare_defaults.filter((id) => byId.has(id)).slice(0, MAX_MODELS)
    }
    if (next.length === 0) next = data.models.slice(0, 3).map((model) => model.id)
    writeIds(Array.from(new Set(next)).slice(0, MAX_MODELS))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const selected = useMemo(() => {
    const byId = new Map(models.map((model) => [model.id, model]))
    return ids.map((id) => byId.get(id)).filter(Boolean) as ModelProfile[]
  }, [ids, models])

  const addModel = (id: string) => {
    if (ids.includes(id) || ids.length >= MAX_MODELS) return
    writeIds([...ids, id])
    setPickerOpen(false)
  }

  const removeModel = (id: string) => {
    writeIds(ids.filter((item) => item !== id))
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

  if (!data) return null

  const colors = new Map(selected.map((model, index) => [model.id, SERIES_COLORS[index % SERIES_COLORS.length]]))
  const seriesColors = selected.map((model, index) => SERIES_COLORS[index % SERIES_COLORS.length])

  // Build the union of benchmarks across selected models.
  interface BenchmarkColumn {
    id: string
    name: string
    short: string
    category: string
    order: number
    cells: Array<ModelScore | null>
  }
  const columnMap = new Map<string, BenchmarkColumn>()
  selected.forEach((model, modelIndex) => {
    model.scores.forEach((score, scoreIndex) => {
      const existing = columnMap.get(score.benchmark_id)
      if (existing) {
        existing.cells[modelIndex] = score
        existing.order = Math.min(existing.order, scoreIndex)
      } else {
        const cells: Array<ModelScore | null> = Array.from({ length: selected.length }, () => null)
        cells[modelIndex] = score
        columnMap.set(score.benchmark_id, {
          id: score.benchmark_id,
          name: score.benchmark_name,
          short: score.benchmark_short,
          category: score.category,
          order: scoreIndex,
          cells,
        })
      }
    })
  })

  const categoryRank = new Map((meta?.categories ?? []).map((category, index) => [category.id, index]))
  const columns = Array.from(columnMap.values()).sort((a, b) => {
    const ca = categoryRank.get(a.category) ?? 99
    const cb = categoryRank.get(b.category) ?? 99
    return ca - cb || a.order - b.order || a.name.localeCompare(b.name)
  })

  const wins = selected.map((_, modelIndex) =>
    columns.reduce((count, column) => {
      const scores = column.cells
        .map((cell) => cell?.normalized ?? null)
        .filter((value): value is number => value != null)
      if (scores.length < 2) return count
      const best = Math.max(...scores)
      const value = column.cells[modelIndex]?.normalized
      return value != null && Math.abs(value - best) < 1e-9 ? count + 1 : count
    }, 0),
  )

  const headToHeads = selected.flatMap((model, modelIndex) =>
    selected.slice(modelIndex + 1).map((other) => {
      const otherScores = new Map(other.scores.map((score) => [score.benchmark_id, score]))
      let winsA = 0
      let winsB = 0
      let ties = 0
      let shared = 0
      for (const score of model.scores) {
        const counterpart = otherScores.get(score.benchmark_id)
        if (!counterpart) continue
        shared += 1
        if (score.normalized > counterpart.normalized + 1e-9) winsA += 1
        else if (counterpart.normalized > score.normalized + 1e-9) winsB += 1
        else ties += 1
      }
      return { model, other, shared, winsA, winsB, ties }
    }),
  )

  const startIndex = (id: string) => ids.indexOf(id)

  // Radar: best normalized score per category.
  const radarSeries: RadarSeries[] = selected.map((model) => {
    const values: Record<string, number> = {}
    model.scores.forEach((score) => {
      values[score.category] = Math.max(values[score.category] ?? 0, score.normalized)
    })
    return {
      id: `m${startIndex(model.id)}`,
      name: model.name,
      color: colors.get(model.id) ?? 'var(--chart-1)',
      values,
    }
  })
  const radarAxes = (meta?.categories ?? []).map((category) => ({ key: category.id, label: category.name }))

  // Grouped bars: benchmarks covered by the most selected models (up to 6).
  const coverageCount = (column: BenchmarkColumn) =>
    column.cells.filter((cell) => cell != null).length
  const chartColumns = [...columns]
    .filter((column) => coverageCount(column) > 0)
    .sort((a, b) => {
      if (selected.length > 1) {
        const diff = coverageCount(b) - coverageCount(a)
        if (diff !== 0) return diff
      }
      return (
        (categoryRank.get(a.category) ?? 99) - (categoryRank.get(b.category) ?? 99) ||
        a.order - b.order
      )
    })
    .slice(0, 6)
  const compareSeries: CompareSeries[] = selected.map((model) => ({
    id: `m${startIndex(model.id)}`,
    name: model.name,
    color: colors.get(model.id) ?? 'var(--chart-1)',
  }))
  const compareData = chartColumns.map((column) => {
    const row: Record<string, string | number | null> = { label: column.short }
    selected.forEach((model, modelIndex) => {
      const cell = column.cells[modelIndex]
      row[`m${startIndex(model.id)}`] = cell ? Number(clamp(cell.normalized, 0, 100).toFixed(1)) : null
    })
    return row
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        actions={
          <Badge variant="soft" size="lg" className="h-9 px-3.5">
            <GitCompareArrows />
            {t(
              `已选 ${selected.length}/${MAX_MODELS} 个模型`,
              `${selected.length}/${MAX_MODELS} models selected`,
            )}
          </Badge>
        }
      />

      {/* Model slots */}
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {selected.map((model) => {
          const color = colors.get(model.id) ?? 'var(--chart-1)'
          const index = selected.findIndex((item) => item.id === model.id)
          return (
            <div
              key={model.id}
              className="surface-raised relative flex flex-col rounded-[22px] p-4 transition-all duration-300 hover:-translate-y-0.5"
            >
              <span
                className="absolute top-4 bottom-4 left-0 w-[3px] rounded-r-full"
                style={{ backgroundColor: color }}
                aria-hidden
              />
              <div className="flex items-start gap-3 pl-1.5">
                <ModelAvatar name={model.name} seed={model.id} size="md" />
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/models/${encodeURIComponent(model.id)}`}
                    className="block truncate text-[14px] font-semibold tracking-[-0.025em] decoration-foreground/25 underline-offset-4 hover:underline"
                  >
                    {model.name}
                  </Link>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                    {model.organization ?? t('未知机构', 'Unknown lab')}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="-mt-1 -mr-1 shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => removeModel(model.id)}
                  aria-label={t(`移除 ${model.name}`, `Remove ${model.name}`)}
                >
                  <X />
                </Button>
              </div>
              <div className="mt-3.5 flex flex-wrap items-center gap-1.5 pl-1.5">
                <OpenBadge isOpen={model.is_open} size="sm" />
                <Badge variant="soft" size="sm">
                  {t(`${model.coverage} 榜`, `${model.coverage} benchmarks`)}
                </Badge>
                <Badge variant="soft" size="sm">
                  {t(`强度 ${model.normalized_index.toFixed(1)}`, `Index ${model.normalized_index.toFixed(1)}`)}
                </Badge>
                {selected.length > 1 && (
                  <Badge variant={wins[index] > 0 ? 'accent' : 'soft'} size="sm">
                    {t(`领先 ${wins[index]} 项`, `Leads ${wins[index]}`)}
                  </Badge>
                )}
              </div>
            </div>
          )
        })}

        {selected.length < MAX_MODELS && (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="group flex min-h-[116px] flex-col items-center justify-center gap-2 rounded-[22px] border border-dashed border-border bg-card/25 px-4 py-5 text-muted-foreground transition-all duration-200 hover:border-foreground/20 hover:bg-card/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-foreground/[0.05] transition-colors group-hover:bg-foreground/[0.08]">
              <Plus className="size-4" />
            </span>
            <span className="text-[12.5px] font-medium">{t('添加模型', 'Add model')}</span>
            <span className="text-[10.5px] text-muted-foreground/80">
              {t(`从 ${data.total} 个模型中选择`, `Choose from ${data.total} models`)}
            </span>
          </button>
        )}
      </div>

      {selected.length === 0 ? (
        <EmptyState
          icon={GitCompareArrows}
          title={t('还没有选择对比模型', 'No models selected yet')}
          description={t(
            '添加 1–4 个模型，Atlas 会把它们放到同一套能力坐标、榜单矩阵与逐项表格里对照。',
            'Add 1–4 models and Atlas places them on the same capability axes, benchmark matrix and per-item table.',
          )}
          action={
            <Button onClick={() => setPickerOpen(true)}>
              <Plus />
              {t('选择模型', 'Select models')}
            </Button>
          }
        />
      ) : (
        <>
          {selected.length > 1 && (
            <section className="surface-raised rounded-[28px] p-5 sm:p-6">
              <SectionHeading
                eyebrow="Shared Benchmarks"
                title={t('共榜胜负', 'Head-to-Head on Shared Benchmarks')}
                info={t(
                  '只统计两个模型都参加过的榜单，按各榜相对强度逐项比较；没有共同参与的榜单不进入统计。共榜全胜只说明在这些共同项目上占优，不等于综合能力全面更强。',
                  'Counts only benchmarks both models took, comparing normalized strength item by item. Benchmarks without shared participation are excluded. A clean sweep only means advantage on these shared items, not across all capabilities.',
                )}
              />
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {headToHeads.map(({ model, other, shared, winsA, winsB, ties }) => {
                  const colorA = colors.get(model.id) ?? 'var(--chart-1)'
                  const colorB = colors.get(other.id) ?? 'var(--chart-2)'
                  return (
                    <article
                      key={`${model.id}-${other.id}`}
                      className="surface-inset flex min-w-0 flex-col rounded-[20px] p-4"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px]">
                        <Link
                          to={`/models/${encodeURIComponent(model.id)}`}
                          className="max-w-[46%] truncate font-semibold tracking-[-0.015em] decoration-foreground/25 underline-offset-4 hover:underline"
                          title={model.name}
                        >
                          <span
                            className="mr-1.5 inline-block size-2 rounded-full align-middle"
                            style={{ backgroundColor: colorA }}
                          />
                          {model.name}
                        </Link>
                        <span className="text-[10.5px] text-muted-foreground">vs</span>
                        <Link
                          to={`/models/${encodeURIComponent(other.id)}`}
                          className="max-w-[46%] truncate font-semibold tracking-[-0.015em] decoration-foreground/25 underline-offset-4 hover:underline"
                          title={other.name}
                        >
                          <span
                            className="mr-1.5 inline-block size-2 rounded-full align-middle"
                            style={{ backgroundColor: colorB }}
                          />
                          {other.name}
                        </Link>
                      </div>

                      {shared === 0 ? (
                        <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
                          {t('没有共同参加的榜单，无法直接对照。', 'No shared benchmarks, so no direct comparison is possible.')}
                        </p>
                      ) : (
                        <>
                          <p className="mt-2.5 text-[11px] text-muted-foreground">
                            {t('共同参加 ', 'Shared benchmarks: ')}
                            <span className="tnum font-semibold text-foreground">{shared}</span>
                          </p>
                          <div className="mt-3 grid grid-cols-3 gap-2 rounded-[14px] bg-card/65 px-3 py-2.5 text-center">
                            <div>
                              <p className="tnum text-[17px] leading-tight font-semibold text-foreground">
                                {winsA}
                              </p>
                              <p className="mt-0.5 text-[10px] text-muted-foreground">{t('前者胜', 'First wins')}</p>
                            </div>
                            <div>
                              <p className="tnum text-[17px] leading-tight font-semibold text-foreground">
                                {ties}
                              </p>
                              <p className="mt-0.5 text-[10px] text-muted-foreground">{t('持平', 'Tied')}</p>
                            </div>
                            <div>
                              <p className="tnum text-[17px] leading-tight font-semibold text-foreground">
                                {winsB}
                              </p>
                              <p className="mt-0.5 text-[10px] text-muted-foreground">{t('后者胜', 'Second wins')}</p>
                            </div>
                          </div>
                          {(winsA === shared || winsB === shared) && (
                            <div className="mt-3 flex">
                              <Badge variant="accent" size="sm">
                                {t(
                                  `${winsA === shared ? model.name : other.name} 共榜全胜`,
                                  `${winsA === shared ? model.name : other.name} sweeps shared benchmarks`,
                                )}
                              </Badge>
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>
          )}

          <div className="grid grid-cols-12 gap-5">
            <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 xl:col-span-5">
              <SectionHeading
                eyebrow="Shape of Capability"
                title={t('能力轮廓', 'Capability Shape')}
                info={t(
                  '按能力线取该模型表现最好的一项，以各榜榜首为 100 归一；未收录的类别记为 0。能力线得分 = 该类别中最高「相对强度」，覆盖不同的模型之间，缺口也代表尚未被收录的领域。',
                  'Takes each model’s best benchmark per capability track, normalized with each benchmark leader at 100; uncovered categories count as 0. Track score = highest relative strength in that category; gaps between models also reflect areas not yet covered.',
                )}
              />
              <div className="surface-inset mt-5 rounded-[22px] p-3 sm:p-4">
                <ModelRadar axes={radarAxes} series={radarSeries} height={330} />
              </div>
            </section>

            <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 xl:col-span-7">
              <SectionHeading
                eyebrow="Head to Head"
                title={t('重点榜单对比', 'Key Benchmarks')}
                info={
                  selected.length > 1
                    ? t(
                        '按所选模型共同覆盖最多的榜单排序，最多展示 6 个；数值为以各榜榜首为 100 的相对强度。相对强度消除了不同榜单的量纲差异（ECI、百分制、总分），适合看「离榜首有多远」，不等同于原始分数。',
                        'Sorted by benchmarks covered by the most selected models, up to 6. Values are relative strength with each benchmark leader at 100. This removes unit differences (ECI, percentages, totals), showing how far a model is from the top; it is not the raw score.',
                      )
                    : t(
                        '单个模型的相对强度分布（最多 6 个榜单）；添加更多模型即可横向对照。数值为以各榜榜首为 100 的相对强度，不等同于原始分数。',
                        'Relative strength for a single model (up to 6 benchmarks); add more models for side-by-side comparison. Values are relative strength with each benchmark leader at 100, not raw scores.',
                      )
                }
              />
              <div className="surface-inset mt-5 rounded-[22px] p-3 sm:p-4">
                {compareData.length > 0 ? (
                  <CompareBars data={compareData} series={compareSeries} height={292} />
                ) : (
                  <EmptyState
                    title={t('暂无可对比数据', 'No comparison data yet')}
                    className="border-0 bg-transparent shadow-none"
                  />
                )}
              </div>
            </section>
          </div>

          <section className="surface-raised overflow-hidden rounded-[28px]">
            <div className="flex flex-col gap-2 p-5 pb-4 sm:flex-row sm:items-center sm:justify-between sm:p-6 sm:pb-4">
              <div>
                <p className="eyebrow">Score Matrix</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="text-[19px] font-semibold tracking-[-0.03em]">{t('逐项对比', 'Score Matrix')}</h3>
                  <InfoHint>
                    {t(
                      '原始分数与名次并列展示；高亮列表示该项在所选模型中相对强度最高。未收录的榜单显示为「—」。',
                      'Raw scores and ranks shown together; highlighted cells mark the best relative strength among selected models. Uncovered benchmarks show “—”.',
                    )}
                  </InfoHint>
                  <span className="tnum font-mono text-[11px] font-normal text-muted-foreground">
                    {t(`${columns.length} 个榜单`, `${columns.length} benchmarks`)}
                  </span>
                </div>
              </div>
              {selected.length < MAX_MODELS && (
                <Button variant="secondary" size="sm" onClick={() => setPickerOpen(true)} className="shrink-0 self-start sm:self-auto">
                  <Plus />
                  {t('添加模型', 'Add model')}
                </Button>
              )}
            </div>

            <div className="px-3 pb-3 sm:px-4 sm:pb-4">
              <div className="overflow-hidden rounded-[22px] border border-border/60 bg-card/40">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="sticky left-0 z-10 min-w-[190px] bg-card/95 backdrop-blur">
                        {t('榜单', 'Benchmark')}
                      </TableHead>
                      {selected.map((model, index) => (
                        <TableHead key={model.id} className="min-w-[220px]">
                          <div className="flex items-center gap-2">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: seriesColors[index] }}
                            />
                            <Link
                              to={`/models/${encodeURIComponent(model.id)}`}
                              className="max-w-[170px] truncate text-[11.5px] font-semibold tracking-[-0.01em] text-foreground normal-case hover:underline"
                              title={model.name}
                            >
                              {model.name}
                            </Link>
                          </div>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {columns.map((column) => {
                      const category = findCategory(meta, column.category)
                      const Icon = resolveIcon(category.icon)
                      const scores = column.cells
                        .map((cell) => cell?.normalized ?? null)
                        .filter((value): value is number => value != null)
                      const best = scores.length > 0 ? Math.max(...scores) : null
                      return (
                        <TableRow key={column.id}>
                          <TableCell className="sticky left-0 z-10 bg-card/95 align-top backdrop-blur">
                            <Link
                              to={`/leaderboards?benchmark=${encodeURIComponent(column.id)}`}
                              className="group flex items-start gap-2.5"
                            >
                              <span
                                className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[9px]"
                                style={{
                                  backgroundColor: `color-mix(in srgb, ${category.color} 13%, var(--card))`,
                                  color: category.color,
                                }}
                              >
                                <Icon className="size-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[12.5px] leading-snug font-semibold tracking-[-0.015em] group-hover:underline">
                                  {column.name}
                                </p>
                                <p className="mt-0.5 text-[10.5px] text-muted-foreground">{category.name}</p>
                              </div>
                            </Link>
                          </TableCell>
                          {selected.map((model, modelIndex) => {
                            const cell = column.cells[modelIndex]
                            if (!cell) {
                              return (
                                <TableCell key={model.id} className="align-top">
                                  <span className="text-[12px] text-muted-foreground/45">
                                    {t('— 未收录', '— Not covered')}
                                  </span>
                                </TableCell>
                              )
                            }
                            const isBest =
                              selected.length > 1 &&
                              best != null &&
                              Math.abs(cell.normalized - best) < 1e-9
                            return (
                              <TableCell
                                key={model.id}
                                className={cn(
                                  'align-top whitespace-normal',
                                  isBest && 'bg-chart-1/[0.045]',
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-baseline gap-2">
                                    <span className="tnum text-[14px] font-semibold tracking-[-0.015em]">
                                      {formatScore(cell.score, cell.unit)}
                                    </span>
                                    <span className="tnum font-mono text-[10.5px] text-muted-foreground">
                                      #{cell.rank}
                                    </span>
                                  </div>
                                  {isBest && (
                                    <span className="rounded-full bg-chart-1/12 px-2 py-0.5 text-[10px] font-semibold text-chart-1">
                                      {t('领先', 'Best')}
                                    </span>
                                  )}
                                </div>
                                <MetricBar
                                  value={cell.normalized}
                                  color={seriesColors[modelIndex]}
                                  className="mt-2 !h-[5px]"
                                />
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted-foreground">
                                  <span>{cell.score_label}</span>
                                  {cell.effort && <span>· {cell.effort}</span>}
                                  {cell.harness && <span>· {cell.harness}</span>}
                                  {cell.cost_usd != null && <span className="tnum">· {formatUsd(cell.cost_usd)}</span>}
                                </div>
                              </TableCell>
                            )
                          })}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
            <div className="flex justify-end border-t border-border/60 px-5 py-3.5 text-[11px] text-muted-foreground sm:px-6">
              <span>
                {t('当前对比：', 'Comparing: ')}
                {selected.map((model) => model.name).join(' vs ')}
              </span>
            </div>
          </section>
        </>
      )}

      <CommandDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={t('添加对比模型', 'Add a model to compare')}
        description={t('搜索并添加一个模型到对比', 'Search and add a model to the comparison')}
        className="sm:max-w-[580px]"
      >
        <CommandInput placeholder={t('搜索模型名称、机构或标识符…', 'Search model name, lab or identifier…')} />
        <CommandList>
          <CommandEmpty>{t('没有找到匹配的模型。', 'No matching models.')}</CommandEmpty>
          <CommandGroup
            heading={t(
              `可选模型 · ${models.length - ids.length}`,
              `Available models · ${models.length - ids.length}`,
            )}
          >
            {models
              .filter((model) => !ids.includes(model.id))
              .map((model) => (
                <CommandItem
                  key={model.id}
                  value={`${model.name} ${model.organization ?? ''} ${model.id}`}
                  onSelect={() => addModel(model.id)}
                >
                  <ModelAvatar name={model.name} seed={model.id} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{model.name}</div>
                    <div className="truncate text-[11px] font-normal text-muted-foreground">
                      {model.organization ?? t('未知机构', 'Unknown lab')} ·{' '}
                      {t(`${model.coverage} 个榜单`, `${model.coverage} benchmarks`)} ·{' '}
                      {t(`强度 ${model.normalized_index.toFixed(1)}`, `Index ${model.normalized_index.toFixed(1)}`)}
                    </div>
                  </div>
                  {model.is_open === true && (
                    <span className="rounded-full bg-positive/12 px-2 py-0.5 text-[10px] font-medium text-positive">
                      {t('开源', 'Open')}
                    </span>
                  )}
                  <ArrowUpRight className="size-3.5 opacity-50" />
                </CommandItem>
              ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  )
}
