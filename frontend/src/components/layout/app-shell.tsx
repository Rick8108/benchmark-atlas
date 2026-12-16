import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { AnalysisSetupDialog } from '@/components/layout/analysis-setup-dialog'
import { CommandPalette } from '@/components/layout/command-palette'
import { SidebarContent } from '@/components/layout/sidebar'
import { Topbar } from '@/components/layout/topbar'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useApp } from '@/lib/app-context'
import { useI18n } from '@/lib/i18n'

export function AppShell() {
  const [commandOpen, setCommandOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { meta, actionError, dismissActionError } = useApp()
  const { t } = useI18n()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] flex-col border-r border-border/60 bg-sidebar backdrop-blur-2xl lg:flex">
        <SidebarContent onOpenCommand={() => setCommandOpen(true)} />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="w-[306px] gap-0 border-r-border/60 p-0 sm:max-w-[320px]"
        >
          <SheetTitle className="sr-only">{t('导航', 'Navigation')}</SheetTitle>
          <SheetDescription className="sr-only">
            {t('Atlas 页面导航与状态', 'Atlas navigation and status')}
          </SheetDescription>
          <SidebarContent
            onOpenCommand={() => {
              setMobileOpen(false)
              setCommandOpen(true)
            }}
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-h-screen flex-col lg:pl-[272px]">
        <Topbar onOpenMenu={() => setMobileOpen(true)} onOpenCommand={() => setCommandOpen(true)} />

        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 pt-6 pb-14 sm:px-6 lg:px-8 lg:pt-8 xl:px-10">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>

        <footer className="mx-auto flex w-full max-w-[1480px] flex-col items-start justify-between gap-2 px-4 pb-8 text-[11px] leading-relaxed text-muted-foreground/80 sm:flex-row sm:items-center sm:px-6 lg:px-8 xl:px-10">
          <span>
            {meta?.app.name ?? 'Benchmark Atlas'} · {meta?.app.tagline ?? t('模型能力观测站', 'Model Capability Observatory')}
          </span>
          <span className="max-w-2xl sm:text-right">
            {meta?.app.attribution ??
              t('数据来自公开来源，版权归原发布方所有。', 'Data comes from public sources; copyright belongs to the original publishers.')}
          </span>
        </footer>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
      <AnalysisSetupDialog />

      {actionError && (
        <div className="fixed right-4 bottom-4 z-[60] flex max-w-sm items-start gap-3 rounded-2xl border border-destructive/25 bg-popover/95 px-4 py-3 text-[12.5px] leading-relaxed text-foreground shadow-float backdrop-blur-xl sm:right-6 sm:bottom-6">
          <span className="mt-0.5 size-2 shrink-0 rounded-full bg-destructive" />
          <span className="flex-1">{actionError}</span>
          <button
            type="button"
            onClick={dismissActionError}
            className="rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
            aria-label={t('关闭提示', 'Dismiss notification')}
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
