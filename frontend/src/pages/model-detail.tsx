import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, GitCompareArrows, Layers } from 'lucide-react'
import { ModelRadar } from '@/components/charts/model-radar'
import { OpenBadge } from '@/components/shared/badges'
import { InfoHint } from '@/components/shared/info-hint'
import { MetricBar } from '@/components/shared/metric-bar'
import { ModelAvatar } from '@/components/shared/model-avatar'
import { SectionHeading } from '@/components/shared/section-heading'
import { ErrorState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { resolveIcon } from '@/config/icons'
import { costUnitLabel } from '@/config/labels'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import { useApp } from '@/lib/app-context'
import { findCategory } from '@/lib/categories'
import { formatScore, formatUsd } from '@/lib/format'
import { useI18n } from '@/lib/i18n'

export function ModelDetailPage() {
  const { modelId = '' } = useParams()
  const { meta } = useApp()
  const { t, locale } = useI18n()
  const { data: model, loading, error, reload } = useApiData(() => api.getModel(modelId), [modelId])

  const categoryAxes = useMemo(() => {
    if (!meta) return []
    return meta.categories.map((category) => ({ key: category.id, label: category.name }))
  }, [meta])

  const categoryValues = useMemo(() => {
    if (!model) return {} as Record<string, number>
    const values: Record<string, number> = {}
    for (const score of model.scores) {
      values[score.category] = Math.max(values[score.category] ?? 0, score.normalized)
    }
    return values
  }, [model])

  const compareHref = useMemo(() => {
    if (!model) return '/compare'
    const ids = Array.from(
      new Set([model.id, ...(meta?.overview.compare_defaults ?? [])]),
    ).slice(0, 3)
    return `/compare?models=${ids.map((id) => encodeURIComponent(id)).join(',')}`
  }, [model, meta])

  if (loading && !model) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-[230px] rounded-[28px]" />
        <div className="grid gap-5 xl:grid-cols-12">
          <Skeleton className="h-[430px] rounded-[28px] xl:col-span-5" />
          <Skeleton className="h-[520px] rounded-[28px] xl:col-span-7" />
        </div>
      </div>
    )
  }

  if (error || !model) {
    return (
      <div className="space-y-5">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link to="/models">
            <ArrowLeft />
            {t('返回模型库', 'Back to models')}
          </Link>
        </Button>
        <ErrorState
          title={t('没有找到这个模型', 'Model not found')}
          message={
            error ??
            t(
              '该模型可能不在当前快照中，换一个标识符或返回模型库重新选择。',
              'This model may not be in the current snapshot. Try another identifier or pick one from the model directory.',
            )
          }
          onRetry={reload}
        />
      </div>
    )
  }

  const radarSeries = [
    {
      id: model.id,
      name: model.name,
      color: 'var(--chart-1)',
      values: categoryValues,
    },
  ]

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-2">
        <Link to="/models">
          <ArrowLeft />
          {t('返回模型库', 'Back to models')}
        </Link>
      </Button>

      <section className="surface-raised relative overflow-hidden rounded-[28px] p-5 sm:p-7">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-chart-1/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
            <ModelAvatar name={model.name} seed={model.id} size="xl" />
            <div className="min-w-0">
              <div className="eyebrow flex items-center gap-2">
                <span className="pulse-dot" />
                Model Profile
              </div>
              <h1 className="mt-2.5 text-[28px] leading-[1.08] font-semibold tracking-[-0.04em] sm:text-[36px]">
                {model.name}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[13.5px] font-medium text-foreground">
                  {model.organization ?? t('未知机构', 'Unknown lab')}
                </span>
                <OpenBadge isOpen={model.is_open} />
                {model.country && <Badge variant="soft">{model.country}</Badge>}
                {model.release_date && (
                  <Badge variant="soft" className="font-mono">
                    {t(`发布 ${model.release_date}`, `Released ${model.release_date}`)}
                  </Badge>
                )}
                {model.is_new && <Badge variant="accent">{t('新收录', 'New')}</Badge>}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="outline" size="pill" asChild>
              <Link to="/models">
                <Layers />
                {t('全部模型', 'All models')}
              </Link>
            </Button>
            <Button size="pill" asChild>
              <Link to={compareHref}>
                <GitCompareArrows />
                {t('与其他模型对比', 'Compare with others')}
              </Link>
            </Button>
          </div>
        </div>

        <div className="relative mt-6 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="surface-inset rounded-[18px] px-4 py-4">
            <p className="flex items-center gap-1 eyebrow text-[9.5px]">
              {t('相对强度', 'Relative Strength')}
              <InfoHint size="sm" label={t('相对强度说明', 'Relative strength details')}>
                {t(
                  '各榜以榜首为 100 归一后的均值。',
                  'Mean normalized score with each benchmark leader set to 100.',
                )}
              </InfoHint>
            </p>
            <p className="tnum mt-2 text-[28px] leading-none font-semibold tracking-[-0.045em]">
              {model.normalized_index.toFixed(1)}
              <span className="ml-1 text-[12px] font-medium text-muted-foreground">/ 100</span>
            </p>
          </div>
          <div className="surface-inset rounded-[18px] px-4 py-4">
            <p className="flex items-center gap-1 eyebrow text-[9.5px]">
              {t('覆盖榜单', 'Benchmarks Covered')}
              <InfoHint size="sm" label={t('覆盖榜单说明', 'Coverage details')}>
                {t(
                  `来自 ${model.sources.length} 个公开来源。`,
                  `From ${model.sources.length} public sources.`,
                )}
              </InfoHint>
            </p>
            <p className="tnum mt-2 text-[28px] leading-none font-semibold tracking-[-0.045em]">
              {model.coverage}
              <span className="ml-1 text-[12px] font-medium text-muted-foreground">
                {t('个', 'boards')}
              </span>
            </p>
          </div>
          <div className="surface-inset rounded-[18px] px-4 py-4">
            <p className="flex items-center gap-1 eyebrow text-[9.5px]">
              {t('最佳名次', 'Best Rank')}
              <InfoHint size="sm" label={t('最佳名次说明', 'Best rank details')}>
                {t('在任一收录榜单中的最高排名。', 'Highest rank on any covered leaderboard.')}
              </InfoHint>
            </p>
            <p className="tnum mt-2 text-[28px] leading-none font-semibold tracking-[-0.045em]">
              #{model.best_rank}
            </p>
          </div>
          <div className="surface-inset rounded-[18px] px-4 py-4">
            <p className="flex items-center gap-1 eyebrow text-[9.5px]">
              {t('成绩条目', 'Scored Entries')}
              <InfoHint size="sm" label={t('成绩条目说明', 'Scored entries details')}>
                {model.is_open === true
                  ? t('开放权重模型', 'Open-weight model')
                  : model.is_open === false
                    ? t('闭源 API 模型', 'Closed API model')
                    : t('权重属性未知', 'Weights unknown')}
              </InfoHint>
            </p>
            <p className="tnum mt-2 text-[28px] leading-none font-semibold tracking-[-0.045em]">
              {model.scores.length}
              <span className="ml-1 text-[12px] font-medium text-muted-foreground">{t('项', 'items')}</span>
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-12 gap-5">
        <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 xl:col-span-5">
          <SectionHeading
            eyebrow="Capability Profile"
            title={t('能力轮廓', 'Capability Profile')}
            info={t(
              '按能力线取该模型表现最好的一项，以各榜榜首为 100 归一；未收录的类别记为 0。',
              'Takes the model’s best benchmark per capability track, normalized with each benchmark leader at 100; uncovered categories count as 0.',
            )}
          />
          <div className="surface-inset mt-5 rounded-[22px] p-3 sm:p-4">
            <ModelRadar axes={categoryAxes} series={radarSeries} height={318} />
          </div>
          <div className="mt-4 grid gap-2">
            {(meta?.categories ?? []).map((category) => {
              const Icon = resolveIcon(category.icon)
              const value = categoryValues[category.id] ?? 0
              return (
                <div key={category.id} className="flex items-center gap-2.5 rounded-[14px] bg-foreground/[0.028] px-3 py-2.5">
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-[9px]"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${category.color} 13%, var(--card))`,
                      color: category.color,
                    }}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="truncate font-medium">{category.name}</span>
                      <span className="tnum font-mono text-[10.5px] text-muted-foreground">
                        {value > 0 ? value.toFixed(1) : t('未收录', 'Not covered')}
                      </span>
                    </div>
                    <MetricBar value={value} color={category.color} className="mt-1.5 !h-[4px]" />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 xl:col-span-7">
          <SectionHeading
            eyebrow="Cross-Benchmark Results"
            title={t('跨榜成绩', 'Cross-Benchmark Results')}
            info={t(
              `${model.coverage} 个榜单中的表现，按能力线与榜单优先级排列；点击任意一行可跳到对应榜单。`,
              `Performance across ${model.coverage} benchmarks, ordered by capability track and benchmark priority; click any row to jump to that leaderboard.`,
            )}
            action={
              <Badge variant="soft" size="lg">
                {formatScore(model.normalized_index, '分')} {t('相对强度', 'relative strength')}
              </Badge>
            }
          />
          <div className="mt-4 space-y-1">
            {model.scores.map((score) => {
              const category = findCategory(meta, score.category)
              const Icon = resolveIcon(category.icon)
              return (
                <Link
                  key={score.benchmark_id}
                  to={`/leaderboards?benchmark=${encodeURIComponent(score.benchmark_id)}`}
                  className="group -mx-2 flex flex-col gap-3 rounded-[16px] px-2 py-3 transition-colors hover:bg-foreground/[0.035] sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-[12px]"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${category.color} 13%, var(--card))`,
                        color: category.color,
                      }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold tracking-[-0.015em]">
                        {score.benchmark_name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                        <span>{category.name}</span>
                        {score.effort && <span>· {score.effort}</span>}
                        {score.harness && <span>· {score.harness}</span>}
                        {score.cost_usd != null && (
                          <span className="tnum">
                            · {formatUsd(score.cost_usd)}{' '}
                            {costUnitLabel(score.cost_unit ?? '', locale)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 sm:w-[264px] sm:shrink-0">
                    <span className="tnum inline-flex h-7 min-w-9 shrink-0 items-center justify-center rounded-[9px] bg-foreground/[0.05] px-1.5 font-mono text-[11px] font-medium text-muted-foreground">
                      #{score.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="tnum text-[13.5px] font-semibold tracking-[-0.01em]">
                          {formatScore(score.score, score.unit)}
                        </span>
                        <span className="truncate text-[10.5px] text-muted-foreground">{score.score_label}</span>
                      </div>
                      <MetricBar value={score.normalized} color={category.color} className="mt-1.5 !h-[5px]" />
                    </div>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground/45 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
