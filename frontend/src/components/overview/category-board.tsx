import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { MetricBar } from '@/components/shared/metric-bar'
import { SectionHeading } from '@/components/shared/section-heading'
import { Button } from '@/components/ui/button'
import { resolveIcon } from '@/config/icons'
import { formatScore } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import type { CategorySummary } from '@/lib/types'

export function CategoryBoard({ categories }: { categories: CategorySummary[] }) {
  const { t } = useI18n()
  const visible = categories.filter((category) => category.benchmark_count > 0)
  return (
    <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 2xl:col-span-7">
      <SectionHeading
        eyebrow="Capability Map"
        title={t('能力版图', 'Capability Map')}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/leaderboards">
              {t('全部榜单', 'All leaderboards')}
              <ArrowUpRight />
            </Link>
          </Button>
        }
      />

      <div className="mt-5 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-2">
        {visible.map((category) => {
          const Icon = resolveIcon(category.icon)
          const leader = category.leader
          return (
            <Link
              key={category.id}
              to={`/leaderboards?category=${encodeURIComponent(category.id)}`}
              className="group surface-inset relative flex flex-col gap-3 rounded-[20px] p-4 transition-all duration-300 hover:-translate-y-0.5 hover:bg-card hover:shadow-soft"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-[12px]"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${category.color} 14%, var(--card))`,
                      color: category.color,
                    }}
                  >
                    <Icon className="size-[17px]" />
                  </span>
                  <div>
                    <p className="text-[13.5px] font-semibold tracking-[-0.02em]">{category.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t(`${category.benchmark_count} 个榜单`, `${category.benchmark_count} benchmarks`)}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="size-4 text-muted-foreground/45 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
              </div>

              {leader ? (
                <div className="mt-auto rounded-[14px] bg-card/65 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[12px] font-medium">
                      <span className="text-muted-foreground">{t('领跑 · ', 'Leader · ')}</span>
                      {leader.model_name}
                    </span>
                    <span className="tnum shrink-0 text-[12px] font-semibold">
                      {formatScore(leader.score, leader.unit)}
                    </span>
                  </div>
                  <MetricBar value={leader.normalized} color={category.color} className="mt-2" />
                </div>
              ) : (
                <div className="mt-auto rounded-[14px] bg-card/65 px-3 py-3 text-[11.5px] text-muted-foreground">
                  {t('暂无上榜模型', 'No ranked models yet')}
                </div>
              )}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
