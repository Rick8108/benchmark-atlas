import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { SectionHeading } from '@/components/shared/section-heading'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { healthLabel } from '@/config/labels'
import { formatInt } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { SourceBrief } from '@/lib/types'

function dotClass(status: string): string {
  if (status === 'ok') return 'bg-positive'
  if (status === 'syncing') return 'animate-pulse bg-chart-1'
  if (status === 'error') return 'bg-destructive'
  return 'bg-muted-foreground/40'
}

export function SourceRadar({ sources }: { sources: SourceBrief[] }) {
  const { t, locale } = useI18n()
  const online = sources.filter((source) => source.status === 'ok' || source.status === 'syncing').length
  return (
    <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 2xl:col-span-5">
      <SectionHeading
        eyebrow="Source Health"
        title={t('数据源雷达', 'Source Radar')}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/sources">
              {t('管理数据源', 'Manage sources')}
              <ArrowUpRight />
            </Link>
          </Button>
        }
      />
      <div className="mt-4 grid gap-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-1">
        {sources.map((source) => (
          <Link
            key={source.id}
            to="/sources"
            className="group -mx-2 flex items-center gap-3 rounded-[14px] px-2 py-2 transition-colors hover:bg-foreground/[0.035]"
          >
            <span className={cn('size-2 shrink-0 rounded-full', dotClass(source.status))} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium">{source.name}</p>
              <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
                {source.publisher} ·{' '}
                {source.kind === 'usage'
                  ? t(`${source.rows_count} 天用量序列`, `${source.rows_count}-day usage series`)
                  : t(
                      `${source.benchmarks_count} 个榜单 · ${formatInt(source.rows_count)} 行`,
                      `${source.benchmarks_count} benchmarks · ${formatInt(source.rows_count)} rows`,
                    )}
              </p>
            </div>
            <Badge
              variant="soft"
              size="sm"
              className={cn(
                'shrink-0',
                source.status === 'ok' && 'bg-positive/10 text-positive',
                source.status === 'error' && 'bg-destructive/10 text-destructive',
              )}
            >
              {healthLabel(source.status, locale)}
            </Badge>
          </Link>
        ))}
      </div>
    </section>
  )
}
