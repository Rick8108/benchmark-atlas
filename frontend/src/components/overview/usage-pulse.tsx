import { ExternalLink, Flame, TrendingUp } from 'lucide-react'
import { UsageArea } from '@/components/charts/usage-area'
import { SectionHeading } from '@/components/shared/section-heading'
import { EmptyState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { formatCompactZh, formatSigned, timeAgo } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import type { UsageSnapshot } from '@/lib/types'

export function UsagePulse({ usage }: { usage: UsageSnapshot | null }) {
  const { t } = useI18n()
  if (!usage) {
    return (
      <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 2xl:col-span-5">
        <SectionHeading eyebrow="Ecosystem Signal" title={t('生态用量', 'Ecosystem Usage')} />
        <EmptyState
          className="mt-5"
          title={t('暂无公开用量信号', 'No public usage signal yet')}
          description={t(
            '在 config/atlas.json 中启用 usage 类型数据源后，这里会显示 Token 趋势、份额与留存。',
            'Enable a usage-type source in config/atlas.json to see token trends, share and retention here.',
          )}
        />
      </section>
    )
  }

  const stats = [
    {
      label: t('Token 份额', 'Token share'),
      value: `${(usage.token_share ?? 0).toFixed(1)}%`,
      sub:
        usage.token_change_pct != null
          ? t(
              `较前期 ${formatSigned(usage.token_change_pct, 0)}%`,
              `${formatSigned(usage.token_change_pct, 0)}% vs prior period`,
            )
          : t('全站公开份额', 'Public site-wide share'),
    },
    {
      label: t('周留存', 'Weekly retention'),
      value: usage.weekly_retention != null ? `${Math.round(usage.weekly_retention)}%` : '—',
      sub: t('公开留存口径', 'Published retention metric'),
    },
    {
      label: t('独立用户', 'Unique users'),
      value: formatCompactZh(usage.totals.unique_users, 1),
      sub: t(
        `${formatCompactZh(usage.totals.sessions, 1)} 次会话`,
        `${formatCompactZh(usage.totals.sessions, 1)} sessions`,
      ),
    },
  ]

  return (
    <section className="surface-raised col-span-12 flex flex-col rounded-[28px] p-5 sm:p-6 2xl:col-span-5">
      <SectionHeading
        eyebrow="Ecosystem Signal"
        title={usage.title}
        info={t(
          '真实开发者调用与留存数据，不参与能力排名。',
          'Real developer usage and retention data; not part of capability rankings.',
        )}
        action={
          <Badge variant="positive" className="gap-1.5">
            <Flame className="size-3" />
            {t('真实用量', 'Real usage')}
          </Badge>
        }
      />

      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[10px]">
            {t(`累计 Token · 近 ${usage.series.length} 天`, `Total tokens · last ${usage.series.length} days`)}
          </p>
          <p className="tnum mt-2 text-[30px] leading-none font-semibold tracking-[-0.045em] sm:text-[34px]">
            {formatCompactZh(usage.totals.tokens, 2)}
          </p>
          <p className="mt-2 text-[11.5px] text-muted-foreground">
            {usage.model_name} · {t('全站第', 'site rank')} {usage.rank ?? '—'} / {usage.total_models ?? '—'} ·{' '}
            {usage.updated_at
              ? t(`${timeAgo(usage.updated_at)}更新`, `updated ${timeAgo(usage.updated_at)}`)
              : t('最新更新', 'updated recently')}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-chart-2/12 px-2.5 py-1 text-[11px] font-semibold text-chart-2">
            <TrendingUp className="size-3" />
            #{usage.rank ?? '—'}
          </span>
          {usage.token_change_pct != null && (
            <span className="tnum font-mono text-[10.5px] text-muted-foreground">
              {t(`${formatSigned(usage.token_change_pct, 0)}% 增长`, `${formatSigned(usage.token_change_pct, 0)}% growth`)}
            </span>
          )}
        </div>
      </div>

      <div className="surface-inset mt-4 rounded-[20px] p-3 pb-2">
        <UsageArea series={usage.series} color="var(--chart-2)" metric="tokens" height={154} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {stats.map((item) => (
          <div key={item.label} className="surface-soft rounded-[16px] px-3.5 py-3">
            <p className="eyebrow text-[9.5px]">{item.label}</p>
            <p className="tnum mt-1.5 text-[17px] leading-none font-semibold tracking-[-0.03em]">{item.value}</p>
            <p className="mt-1.5 truncate text-[10.5px] text-muted-foreground">{item.sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-auto flex items-center justify-end gap-3 pt-5 text-[11px] text-muted-foreground">
        <a
          href={usage.page_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline"
        >
          {t('OpenCode 数据页', 'OpenCode data page')}
          <ExternalLink className="size-3" />
        </a>
      </div>
    </section>
  )
}
