import type { LucideIcon } from 'lucide-react'
import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('surface-inset flex flex-col items-center justify-center rounded-[22px] px-6 py-14 text-center', className)}>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-card text-muted-foreground shadow-soft">
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.02em]">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({
  title,
  message,
  onRetry,
  className,
}: {
  title?: string
  message: string
  onRetry?: () => void
  className?: string
}) {
  const resolvedTitle = title ?? tr('加载失败', 'Failed to load')
  return (
    <div className={cn('surface-inset flex flex-col items-center justify-center rounded-[22px] px-6 py-12 text-center', className)}>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive shadow-soft">
        <AlertTriangle className="size-5" />
      </span>
      <h3 className="mt-4 text-[15px] font-semibold tracking-[-0.02em]">{resolvedTitle}</h3>
      <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-muted-foreground">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          <RefreshCw />
          {tr('重试', 'Retry')}
        </Button>
      )}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="page-enter space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-10 w-64" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[136px] rounded-[24px]" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-12">
        <Skeleton className="h-[460px] rounded-[28px] xl:col-span-8" />
        <Skeleton className="h-[460px] rounded-[28px] xl:col-span-4" />
      </div>
    </div>
  )
}
