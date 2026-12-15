import { useLocation } from 'react-router-dom'
import { Menu, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SyncAllButton } from '@/components/shared/sync-button'
import { ThemeMenu } from '@/components/layout/theme-toggle'
import { PAGE_COPY } from '@/config/navigation'
import { useApp } from '@/lib/app-context'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'

export function Topbar({
  onOpenMenu,
  onOpenCommand,
}: {
  onOpenMenu: () => void
  onOpenCommand: () => void
}) {
  const { status, syncing, meta } = useApp()
  const location = useLocation()

  let copy = PAGE_COPY[location.pathname]
  if (!copy && location.pathname.startsWith('/models/')) {
    copy = { eyebrow: 'MODEL PROFILE', title: '模型档案', description: '' }
  }
  if (!copy) {
    copy = { eyebrow: 'ATLAS', title: meta?.app.name ?? 'Atlas', description: '' }
  }

  const online = status?.counts.sources_online ?? 0
  const total = status?.counts.sources_total ?? 0
  const progress = status?.progress
  const statusLabel = syncing
    ? `同步中 ${progress?.completed ?? 0}/${progress?.total ?? total}`
    : `在线 ${online}/${total}`

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/55 bg-background/70 px-4 backdrop-blur-2xl sm:px-6 lg:px-8 xl:px-10">
      <div className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon"
          className="size-9 rounded-xl lg:hidden"
          onClick={onOpenMenu}
          aria-label="打开导航"
        >
          <Menu />
        </Button>
        <div className="min-w-0">
          <p className="eyebrow hidden text-[9.5px] sm:block">Atlas / {copy.eyebrow}</p>
          <p className="truncate text-[14px] font-semibold tracking-[-0.02em] sm:mt-0.5 sm:text-[13px] sm:font-medium sm:text-muted-foreground">
            {copy.title}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div className="hidden items-center gap-2 rounded-full border border-border/60 bg-card/40 px-3 py-1.5 text-[11.5px] text-muted-foreground md:flex">
          <span
            className={cn(
              'inline-flex size-[7px] rounded-full',
              syncing ? 'animate-pulse bg-chart-1' : online === total && total > 0 ? 'bg-positive' : 'bg-warning',
            )}
          />
          <span className="font-medium text-foreground/85">{statusLabel}</span>
          <span className="text-muted-foreground/50">·</span>
          <span className="tnum">{status?.generated_at ? `同步于 ${timeAgo(status.generated_at)}` : '等待首次抓取'}</span>
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="size-9 rounded-xl lg:hidden"
          onClick={onOpenCommand}
          aria-label="搜索"
        >
          <Search />
        </Button>

        <SyncAllButton
          size="sm"
          label="立即抓取"
          syncingLabel="抓取中…"
          className="h-9 rounded-full px-3.5"
        />
        <ThemeMenu className="lg:hidden" />
      </div>
    </header>
  )
}
