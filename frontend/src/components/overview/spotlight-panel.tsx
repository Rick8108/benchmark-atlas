import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, GitCompareArrows, Lock, Unlock } from 'lucide-react'
import { InfoHint } from '@/components/shared/info-hint'
import { ModelAvatar } from '@/components/shared/model-avatar'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/lib/app-context'
import { formatScore } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import type { ModelProfile } from '@/lib/types'

export function SpotlightPanel({ models }: { models: ModelProfile[] }) {
  const { meta } = useApp()
  const { t } = useI18n()
  const [selectedId, setSelectedId] = useState(models[0]?.id ?? '')

  useEffect(() => {
    if (models.length === 0) return
    if (!models.some((model) => model.id === selectedId)) setSelectedId(models[0].id)
  }, [models, selectedId])

  const selected = models.find((model) => model.id === selectedId) ?? models[0]
  const topScores = useMemo(() => {
    if (!selected) return []
    return [...selected.scores].sort((a, b) => b.normalized - a.normalized)
  }, [selected])

  if (!selected) return null

  const compareIds = Array.from(
    new Set([selected.id, ...(meta?.overview.compare_defaults ?? [])]),
  ).slice(0, 4)
  const compareHref = `/compare?models=${compareIds.map((id) => encodeURIComponent(id)).join(',')}`
  const visibleScores = topScores.slice(0, 5)

  return (
    <aside className="ink-panel relative col-span-12 flex flex-col overflow-hidden rounded-[28px] p-5 sm:p-6 2xl:col-span-4">
      <div aria-hidden className="ink-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:linear-gradient(140deg,#000,transparent_70%)]" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-blue-500/25 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -left-10 size-52 rounded-full bg-violet-500/15 blur-3xl"
      />

      <div className="relative grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:items-start 2xl:block">
        {/* Left column on xl, top block on 2xl */}
        <div className="relative min-w-0">
          <p className="eyebrow text-white/45">Model Spotlight</p>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[20px] leading-tight font-semibold tracking-[-0.03em] text-white sm:text-[21px]">
                {t('焦点模型', 'Spotlight Models')}
              </h2>
              <InfoHint tone="ink">
                {t(
                  '跨榜单对齐后的模型档案，优先展示近期最受关注的新版本。',
                  'Cross-benchmark model profiles, highlighting the newest releases drawing attention.',
                )}
              </InfoHint>
            </div>
            <Select value={selected.id} onValueChange={setSelectedId}>
              <SelectTrigger
                size="sm"
                className="w-[198px] border border-white/10 bg-white/[0.08] text-[11.5px] text-white shadow-none hover:bg-white/[0.12] data-[placeholder]:text-white/60 [&_svg]:text-white/60"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" className="min-w-[220px]">
                {models.map((model) => (
                  <SelectItem key={model.id} value={model.id}>
                    {model.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="mt-6 flex items-start gap-3.5">
            <ModelAvatar name={selected.name} seed={selected.id} size="lg" tone="ink" />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[20px] leading-tight font-semibold tracking-[-0.035em] text-white sm:text-[22px]">
                {selected.name}
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] text-white/60">{selected.organization ?? t('未知机构', 'Unknown lab')}</span>
                <span className="text-white/25">·</span>
                {selected.is_open === true ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-200">
                    <Unlock className="size-2.5" />
                    {t('开放权重', 'Open weights')}
                  </span>
                ) : selected.is_open === false ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-medium text-white/65">
                    <Lock className="size-2.5" />
                    {t('闭源', 'Closed')}
                  </span>
                ) : null}
                {selected.release_date && (
                  <span className="tnum text-[11px] text-white/45">{selected.release_date}</span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 divide-x divide-white/10 rounded-[18px] border border-white/10 bg-white/[0.045] py-3.5 backdrop-blur-sm">
            <div className="px-3">
              <p className="flex items-center gap-1 font-mono text-[9.5px] tracking-[0.14em] text-white/45 uppercase">
                {t('相对强度', 'Relative Strength')}
                <InfoHint tone="ink" size="sm">
                  {t(
                    '以各榜榜首为 100 归一后的平均相对分。',
                    'Mean normalized score with each benchmark leader set to 100.',
                  )}
                </InfoHint>
              </p>
              <p className="tnum mt-2 text-[24px] leading-none font-semibold tracking-[-0.04em] text-white">
                {selected.normalized_index.toFixed(1)}
              </p>
            </div>
            <div className="px-3">
              <p className="flex items-center gap-1 font-mono text-[9.5px] tracking-[0.14em] text-white/45 uppercase">
                {t('覆盖榜单', 'Coverage')}
                <InfoHint tone="ink" size="sm">
                  {t(
                    `来自 ${selected.sources.length} 个来源的榜单覆盖数。`,
                    `Benchmarks covered across ${selected.sources.length} sources.`,
                  )}
                </InfoHint>
              </p>
              <p className="tnum mt-2 text-[24px] leading-none font-semibold tracking-[-0.04em] text-white">
                {selected.coverage}
              </p>
            </div>
            <div className="px-3">
              <p className="flex items-center gap-1 font-mono text-[9.5px] tracking-[0.14em] text-white/45 uppercase">
                {t('最佳名次', 'Best Rank')}
                <InfoHint tone="ink" size="sm">
                  {t('在任一收录榜单中的最高排名。', 'Highest rank on any covered leaderboard.')}
                </InfoHint>
              </p>
              <p className="tnum mt-2 text-[24px] leading-none font-semibold tracking-[-0.04em] text-white">
                #{selected.best_rank}
              </p>
            </div>
          </div>
        </div>

        {/* Right column on xl, lower block on 2xl */}
        <div className="relative min-w-0 2xl:mt-5">
          <p className="font-mono text-[9.5px] tracking-[0.14em] text-white/45 uppercase">
            {t('跨榜成绩 · Top 5', 'Cross-benchmark · Top 5')}
          </p>
          <div className="mt-2 space-y-0.5">
            {visibleScores.map((score) => (
              <Link
                key={score.benchmark_id}
                to={`/leaderboards?benchmark=${encodeURIComponent(score.benchmark_id)}`}
                className="group -mx-2 flex items-center gap-2.5 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.06]"
              >
                <span className="tnum w-7 shrink-0 font-mono text-[10.5px] text-white/40">#{score.rank}</span>
                <span className="w-[92px] shrink-0 truncate text-[12px] font-medium text-white/80">
                  {score.benchmark_short}
                </span>
                <div className="ink-rank-bar min-w-0 flex-1">
                  <span style={{ width: `${Math.max(4, Math.min(100, score.normalized))}%` }} />
                </div>
                <span className="tnum w-[66px] shrink-0 text-right text-[12px] font-semibold text-white">
                  {formatScore(score.score, score.unit)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="relative mt-6 flex items-center gap-2 pt-1">
        <Button variant="ink-solid" size="sm" asChild className="flex-1">
          <Link to={`/models/${encodeURIComponent(selected.id)}`}>
            {t('完整档案', 'Full profile')}
            <ArrowUpRight />
          </Link>
        </Button>
        <Button variant="ink" size="sm" asChild className="flex-1">
          <Link to={compareHref}>
            <GitCompareArrows />
            {t('加入对比', 'Compare')}
          </Link>
        </Button>
      </div>
    </aside>
  )
}
