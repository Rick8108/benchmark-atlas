import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { Copy, Menu, Minus, Search, Square, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SyncAllButton } from '@/components/shared/sync-button'
import { ThemeMenu } from '@/components/layout/theme-toggle'
import { PAGE_COPY } from '@/config/navigation'
import { useApp } from '@/lib/app-context'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'

function hasDesktopShell(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function DesktopWindowControls() {
  const desktopShell = hasDesktopShell()
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!desktopShell) return
    const win = getCurrentWindow()
    let disposed = false
    let unlisten: (() => void) | undefined
    const sync = () => {
      win
        .isMaximized()
        .then((value) => {
          if (!disposed) setMaximized(value)
        })
        .catch(() => {})
    }
    sync()
    win
      .onResized(sync)
      .then((stop) => {
        if (disposed) stop()
        else unlisten = stop
      })
      .catch(() => {})
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [desktopShell])

  if (!desktopShell) return null
  const win = getCurrentWindow()

  return (
    <div className="ml-1 flex items-center gap-0.5 border-l border-border/60 pl-2">
      <Button
        variant="ghost"
        size="icon"
        className="size-8 rounded-lg text-muted-foreground"
        onClick={() => void win.minimize()}
        aria-label="最小化窗口"
        title="最小化"
      >
        <Minus className="size-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 rounded-lg text-muted-foreground"
        onClick={() => void win.toggleMaximize()}
        aria-label={maximized ? '还原窗口' : '最大化窗口'}
        title={maximized ? '还原' : '最大化'}
      >
        {maximized ? <Copy className="size-3.5" /> : <Square className="size-3" />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 rounded-lg text-muted-foreground hover:bg-destructive/12 hover:text-destructive"
        onClick={() => void win.close()}
        aria-label="关闭窗口"
        title="关闭"
      >
        <X className="size-4" />
      </Button>
    </div>
  )
}

export function Topbar({
  onOpenMenu,
  onOpenCommand,
}: {
  onOpenMenu: () => void
  onOpenCommand: () => void
}) {
  const { status, syncing, meta } = useApp()
  const location = useLocation()
  const desktopShell = hasDesktopShell()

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
    <header
      data-tauri-drag-region
      className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/55 bg-background/70 px-4 backdrop-blur-2xl sm:px-6 lg:px-8 xl:px-10"
    >
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-2.5">
        <Button
          variant="ghost"
          size="icon"
          className="size-9 rounded-xl lg:hidden"
          onClick={onOpenMenu}
          aria-label="打开导航"
        >
          <Menu />
        </Button>
        <div
          data-tauri-drag-region
          className="min-w-0"
          onDoubleClick={desktopShell ? () => void getCurrentWindow().toggleMaximize() : undefined}
        >
          <p data-tauri-drag-region className="eyebrow hidden text-[9.5px] sm:block">
            Atlas / {copy.eyebrow}
          </p>
          <p
            data-tauri-drag-region
            className="truncate text-[14px] font-semibold tracking-[-0.02em] sm:mt-0.5 sm:text-[13px] sm:font-medium sm:text-muted-foreground"
          >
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
        <DesktopWindowControls />
      </div>
    </header>
  )
}
