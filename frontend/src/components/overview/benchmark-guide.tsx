import { Link } from 'react-router-dom'
import { ArrowUpRight, ExternalLink } from 'lucide-react'
import { SectionHeading } from '@/components/shared/section-heading'
import { Badge } from '@/components/ui/badge'
import { resolveIcon } from '@/config/icons'
import { formatInt, formatScore, trimDecimal } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import type { AnalysisPayload } from '@/lib/types'

export function BenchmarkGuide({ analysis }: { analysis: AnalysisPayload }) {
  const { t } = useI18n()
  if (analysis.benchmarks.length === 0) return null

  return (
    <section className="surface-raised col-span-12 min-w-0 rounded-[28px] p-5 sm:p-6">
      <SectionHeading
        eyebrow="Benchmark Guide"
        title={t('这些榜分别在测什么', 'What Each Benchmark Measures')}
      />

      <div className="mt-5 grid gap-3.5 lg:grid-cols-2 2xl:grid-cols-3">
        {analysis.benchmarks.map((benchmark, index) => {
          const Icon = resolveIcon(benchmark.category_icon)
          return (
            <article
              key={benchmark.id}
              className="surface-inset flex flex-col rounded-[20px] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:bg-card hover:shadow-soft"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[12px]"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${benchmark.color} 14%, var(--card))`,
                      color: benchmark.color,
                    }}
                  >
                    <Icon className="size-[17px]" />
                  </span>
                  <div className="min-w-0">
                    <p className="eyebrow text-[9px]">
                      {String(index + 1).padStart(2, '0')} · {benchmark.category_name}
                    </p>
                    <h3 className="mt-1 text-[14px] leading-snug font-semibold tracking-[-0.02em]">
                      {benchmark.name}
                    </h3>
                  </div>
                </div>
                <Badge variant="accent" size="lg" className="tnum shrink-0">
                  {trimDecimal(benchmark.weight_pct, 1)}%
                </Badge>
              </div>

              <p className="mt-3.5 text-[12.5px] leading-relaxed text-foreground/85">
                {benchmark.description}
              </p>

              <div className="mt-3.5 rounded-[14px] bg-card/65 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
                <p className="eyebrow text-[9px]">
                  {t(`为什么占 ${trimDecimal(benchmark.weight_pct, 1)}%`, `Why ${trimDecimal(benchmark.weight_pct, 1)}%`)}
                </p>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  {benchmark.rationale}
                </p>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border/60 pt-3">
                <div className="min-w-0 text-[11px] leading-snug">
                  {benchmark.top_model ? (
                    <>
                      <span className="text-muted-foreground">{t('当前领先 ', 'Current leader ')}</span>
                      <Link
                        to={`/models/${encodeURIComponent(benchmark.top_model.model_id)}`}
                        className="font-medium text-foreground decoration-foreground/30 underline-offset-4 hover:underline"
                      >
                        {benchmark.top_model.model_name}
                      </Link>
                      <span className="tnum text-muted-foreground">
                        {' '}
                        · {formatScore(benchmark.top_model.score, benchmark.unit)}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t('暂无上榜成绩', 'No ranked scores yet')}</span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <Link
                    to={`/leaderboards?benchmark=${encodeURIComponent(benchmark.id)}`}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {t('查看榜单', 'View leaderboard')}
                    <ArrowUpRight className="size-3" />
                  </Link>
                  <a
                    href={benchmark.homepage}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={t(
                      `访问 ${benchmark.publisher} 的 ${benchmark.name} 原始页面`,
                      `Open the original ${benchmark.name} page by ${benchmark.publisher}`,
                    )}
                    title={t(`${benchmark.source_name} · 原始来源`, `${benchmark.source_name} · original source`)}
                    className="inline-flex size-6 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                </div>
              </div>

              <p className="mt-2 text-[10px] text-muted-foreground/75">
                {benchmark.source_name} ·{' '}
                {t(`${formatInt(benchmark.row_count)} 条成绩`, `${formatInt(benchmark.row_count)} scores`)} ·{' '}
                {t(
                  `${formatInt(benchmark.covered_models)} 个模型有记录`,
                  `${formatInt(benchmark.covered_models)} models covered`,
                )}
              </p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
