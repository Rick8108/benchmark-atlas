import { ExternalLink, Flame, TrendingUp } from 'lucide-react'
import { UsageArea } from '@/components/charts/usage-area'
import { SectionHeading } from '@/components/shared/section-heading'
import { EmptyState } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { formatCompactZh, formatSigned, timeAgo } from '@/lib/format'
import type { UsageSnapshot } from '@/lib/types'

export function UsagePulse({ usage }: { usage: UsageSnapshot | null }) {
  if (!usage) {
    return (
      <section className="surface-raised col-span-12 rounded-[28px] p-5 sm:p-6 2xl:col-span-5">
        <SectionHeading
          eyebrow="Ecosystem Signal"
          title="生态用量"
          description="真实开发者调用与留存数据，不参与能力跑分。"
        />
        <EmptyState
          className="mt-5"
          title="暂无公开用量信号"
          description="在 config/atlas.json 中启用 usage 类型数据源后，这里会显示 Token 趋势、份额与留存。"
        />
      </section>
    )
  }

  const stats = [
    {
      label: 'Token 份额',
      value: `${(usage.token_share ?? 0).toFixed(1)}%`,
      sub:
        usage.token_change_pct != null
          ? `较前期 ${formatSigned(usage.token_change_pct, 0)}%`
          : '全站公开份额',
    },
    {
      label: '周留存',
      value: usage.weekly_retention != null ? `${Math.round(usage.weekly_retention)}%` : '—',
      sub: '公开留存口径',
    },
    {
      label: '独立用户',
      value: formatCompactZh(usage.totals.unique_users, 1),
      sub: `${formatCompactZh(usage.totals.sessions, 1)} 次会话`,
    },
  ]

  return (
    <section className="surface-raised col-span-12 flex flex-col rounded-[28px] p-5 sm:p-6 2xl:col-span-5">
      <SectionHeading
        eyebrow="Ecosystem Signal"
        title={usage.title}
        description={usage.subtitle}
        action={
          <Badge variant="positive" className="gap-1.5">
            <Flame className="size-3" />
            真实用量
          </Badge>
        }
      />

      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[10px]">累计 Token · 近 {usage.series.length} 天</p>
          <p className="tnum mt-2 text-[30px] leading-none font-semibold tracking-[-0.045em] sm:text-[34px]">
            {formatCompactZh(usage.totals.tokens, 2)}
          </p>
          <p className="mt-2 text-[11.5px] text-muted-foreground">
            {usage.model_name} · 全站第 {usage.rank ?? '—'} / {usage.total_models ?? '—'} 名 ·{' '}
            {usage.updated_at ? timeAgo(usage.updated_at) : '最新'}更新
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-chart-2/12 px-2.5 py-1 text-[11px] font-semibold text-chart-2">
            <TrendingUp className="size-3" />
            #{usage.rank ?? '—'}
          </span>
          {usage.token_change_pct != null && (
            <span className="tnum font-mono text-[10.5px] text-muted-foreground">
              {formatSigned(usage.token_change_pct, 0)}% 增长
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

      <div className="mt-auto flex items-center justify-between gap-3 pt-5 text-[11px] text-muted-foreground">
        <span>仅作生态采用信号，不计入能力排名</span>
        <a
          href={usage.page_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline"
        >
          OpenCode 数据页
          <ExternalLink className="size-3" />
        </a>
      </div>
    </section>
  )
}
