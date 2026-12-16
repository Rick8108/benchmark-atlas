import { NavLink, useLocation } from 'react-router-dom'
import { ArrowUpRight, Command as CommandIcon, Search } from 'lucide-react'
import { BrandLockup } from '@/components/layout/brand'
import { LocaleToggle } from '@/components/layout/locale-toggle'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { resolveIcon } from '@/config/icons'
import { localizedNav } from '@/config/navigation'
import { useApp } from '@/lib/app-context'
import { formatMinutes, timeAgo } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

function StatusCard() {
  const { status, meta, syncing } = useApp()
  const { t } = useI18n()
  const counts = status?.counts
  const online = counts?.sources_online ?? 0
  const total = counts?.sources_total ?? 0
  const refresh = status?.refresh_minutes ?? meta?.refresh_minutes ?? 0
  const healthy = total > 0 && online === total
  return (
    <div className="surface-inset rounded-[20px] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {healthy && !syncing ? (
            <span className="pulse-dot" />
          ) : (
            <span
              className={cn(
                'inline-flex size-[7px] rounded-full',
                syncing ? 'animate-pulse bg-chart-1' : 'bg-warning',
              )}
            />
          )}
          <span className="text-[12.5px] font-semibold tracking-[-0.01em]">
            {syncing
              ? t('正在抓取数据源', 'Fetching sources')
              : healthy
                ? t('观测服务在线', 'Observatory online')
                : t('部分来源需关注', 'Some sources need attention')}
          </span>
        </div>
        <span className="tnum font-mono text-[10.5px] text-muted-foreground">
          {online}/{total}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-1">
        {Array.from({ length: Math.max(total, 0) }).map((_, index) => (
          <span
            key={index}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              index < online ? 'bg-positive/75' : 'bg-foreground/10',
            )}
          />
        ))}
      </div>
      <div className="mt-3.5 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{syncing ? t('完成后自动刷新视图', 'Views refresh when done') : t('下次自动抓取', 'Next auto-sync')}</span>
        <span className="tnum font-medium text-foreground/80">
          {syncing ? t('进行中', 'Running') : status?.next_run_at ? timeAgo(status.next_run_at) : '—'}
        </span>
      </div>
      {refresh > 0 && (
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted-foreground/80">
          {t(`每 ${formatMinutes(refresh)} 主动同步一次`, `Syncs every ${formatMinutes(refresh)}`)}
        </p>
      )}
    </div>
  )
}

export function SidebarContent({
  onOpenCommand,
  onNavigate,
}: {
  onOpenCommand: () => void
  onNavigate?: () => void
}) {
  const { status, meta } = useApp()
  const { t, locale } = useI18n()
  const location = useLocation()
  const navSections = localizedNav(locale)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-5 pt-6 pb-4">
        <BrandLockup version={meta?.app.version} />
      </div>

      <div className="px-4">
        <button
          type="button"
          onClick={onOpenCommand}
          className="group flex h-10 w-full items-center gap-2.5 rounded-[14px] bg-[var(--surface-inset)] px-3.5 text-left text-[13px] text-muted-foreground shadow-inset transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Search className="size-4 shrink-0 opacity-70" />
          <span className="flex-1 truncate">{t('搜索榜单、模型…', 'Search benchmarks, models…')}</span>
          <kbd className="hidden items-center gap-0.5 rounded-md bg-foreground/[0.055] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
            <CommandIcon className="size-2.5" />K
          </kbd>
        </button>
      </div>

      <nav className="mt-5 min-h-0 flex-1 overflow-y-auto px-4 pb-4 no-scrollbar">
        {navSections.map((section) => (
          <div key={section.label} className="mb-6 last:mb-0">
            <p className="eyebrow mb-2 px-3 text-[10px]">{section.label}</p>
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = resolveIcon(item.icon)
                const badgeValue =
                  item.badge === 'benchmarks'
                    ? status?.counts.benchmarks
                    : item.badge === 'models'
                      ? status?.counts.models
                      : undefined
                const isModelDetail =
                  item.to === '/models' && location.pathname.startsWith('/models/')
                const isLeaderboardItem =
                  item.to === '/leaderboards' && location.pathname === '/leaderboards'
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex h-10 items-center gap-2.5 rounded-[13px] border border-transparent px-3 text-[13.5px] font-medium transition-all duration-200',
                        isActive || isModelDetail || isLeaderboardItem
                          ? 'border-[var(--card-border)] bg-card text-foreground shadow-soft'
                          : 'text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground',
                      )
                    }
                  >
                    {({ isActive }) => {
                      const active = isActive || isModelDetail || isLeaderboardItem
                      return (
                        <>
                          <span
                            className={cn(
                              'flex size-6 items-center justify-center rounded-[8px] transition-colors',
                              active ? 'bg-foreground/[0.06] text-foreground' : 'text-muted-foreground group-hover:text-foreground',
                            )}
                          >
                            <Icon className="size-[16px]" />
                          </span>
                          <span className="flex-1 truncate">{item.label}</span>
                          {badgeValue != null && badgeValue > 0 && (
                            <span className="tnum rounded-full bg-foreground/[0.055] px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">
                              {badgeValue}
                            </span>
                          )}
                          {active && !badgeValue && (
                            <span className="size-1.5 rounded-full bg-chart-1" aria-hidden />
                          )}
                        </>
                      )
                    }}
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}

        <div className="surface-soft rounded-[18px] p-3.5">
          <p className="eyebrow text-[9.5px]">{t('关于 Atlas', 'About Atlas')}</p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
            {t(
              '公开榜单的统一观测层。所有分数直连来源站点，不经过人工录入。',
              'A unified observatory for public leaderboards. Every score comes straight from its publisher, never hand-entered.',
            )}
          </p>
          <a
            href="/api/export"
            className="mt-2.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-foreground underline-offset-4 hover:underline"
          >
            {t('导出当前快照', 'Export current snapshot')}
            <ArrowUpRight className="size-3" />
          </a>
        </div>
      </nav>

      <div className="mt-auto space-y-2.5 border-t border-border/60 px-4 py-4">
        <StatusCard />
        <LocaleToggle />
        <ThemeToggle />
      </div>
    </div>
  )
}
