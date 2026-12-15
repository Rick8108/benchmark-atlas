import { Link } from 'react-router-dom'
import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { DeltaBadge } from '@/components/shared/badges'
import { SectionHeading } from '@/components/shared/section-heading'
import { Button } from '@/components/ui/button'
import { resolveIcon } from '@/config/icons'
import { findCategory } from '@/lib/categories'
import { useApp } from '@/lib/app-context'
import { formatDate, formatScore } from '@/lib/format'
import type { BenchmarkSummary } from '@/lib/types'

export function RecentBoard({ recent }: { recent: BenchmarkSummary[] }) {
  const { meta } = useApp()
  return (
    <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 2xl:col-span-7">
      <SectionHeading
        eyebrow="Latest Updates"
        title="最近更新的榜单"
        description="按来源发布时间与抓取新鲜度排序，点击即进入对应完整榜单。"
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/leaderboards">
              榜单库
              <ArrowUpRight />
            </Link>
          </Button>
        }
      />
      <div className="mt-4 space-y-1">
        {recent.map((benchmark) => {
          const category = findCategory(meta, benchmark.category)
          const Icon = resolveIcon(category.icon)
          const top = benchmark.top_rows[0]
          return (
            <Link
              key={benchmark.id}
              to={`/leaderboards?benchmark=${encodeURIComponent(benchmark.id)}`}
              className="group -mx-2 flex items-center gap-3 rounded-[16px] px-2 py-2.5 transition-colors hover:bg-foreground/[0.035]"
            >
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-[12px]"
                style={{
                  backgroundColor: `color-mix(in srgb, ${category.color} 13%, var(--card))`,
                  color: category.color,
                }}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold tracking-[-0.015em]">{benchmark.name}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {benchmark.source_name} · {benchmark.row_count} 条成绩 ·{' '}
                  {benchmark.updated_at ? `更新于 ${benchmark.updated_at}` : `抓取于 ${formatDate(benchmark.fetched_at)}`}
                </p>
              </div>
              {top && (
                <div className="hidden min-w-0 items-center gap-2 text-right sm:flex">
                  <div className="min-w-0">
                    <p className="max-w-[150px] truncate text-[12px] font-medium">{top.model_name}</p>
                    <p className="mt-0.5 text-[10.5px] text-muted-foreground">{benchmark.score_label}</p>
                  </div>
                  <span className="tnum w-[60px] shrink-0 text-[13px] font-semibold">
                    {formatScore(top.score, benchmark.unit)}
                  </span>
                  {top.delta != null && (
                    <DeltaBadge
                      delta={top.delta}
                      rankDelta={null}
                      isNew={false}
                      digits={benchmark.unit === 'ECI' ? 2 : 1}
                      className="hidden w-[54px] justify-end xl:inline-flex"
                    />
                  )}
                </div>
              )}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
            </Link>
          )
        })}
      </div>
    </section>
  )
}
