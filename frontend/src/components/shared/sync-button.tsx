import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useApp } from '@/lib/app-context'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import type { buttonVariants } from '@/components/ui/button'

type ButtonProps = ComponentProps<typeof Button> & VariantProps<typeof buttonVariants>

export function SyncAllButton({
  label,
  syncingLabel,
  showLabel = true,
  ...props
}: ButtonProps & { label?: string; syncingLabel?: string; showLabel?: boolean }) {
  const { syncing, syncAll } = useApp()
  const resolvedLabel = label ?? tr('立即抓取', 'Sync now')
  const resolvedSyncingLabel = syncingLabel ?? tr('正在抓取…', 'Syncing…')
  return (
    <Button {...props} disabled={syncing || props.disabled} onClick={() => void syncAll()}>
      <RefreshCw className={cn(syncing && 'animate-spin')} />
      {showLabel && <span>{syncing ? resolvedSyncingLabel : resolvedLabel}</span>}
    </Button>
  )
}

export function SyncSourceButton({
  sourceId,
  sourceName,
  size = 'sm',
  variant = 'secondary',
  className,
}: {
  sourceId: string
  sourceName?: string
  size?: ButtonProps['size']
  variant?: ButtonProps['variant']
  className?: string
}) {
  const { syncing, syncSource, status } = useApp()
  const isCurrent = status?.progress.current_source_ids.includes(sourceId) ?? false
  const busy = syncing && isCurrent
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size={size}
          variant={variant}
          className={className}
          disabled={syncing}
          onClick={() => void syncSource(sourceId)}
        >
          <RefreshCw className={cn(busy && 'animate-spin')} />
          {tr('立即同步', 'Sync now')}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {syncing
          ? busy
            ? tr(`正在抓取 ${sourceName ?? ''}`, `Fetching ${sourceName ?? ''}`)
            : tr('已有抓取任务进行中', 'Another sync is already running')
          : tr(
              `只刷新 ${sourceName ?? '该数据源'}，其余来源保持不变`,
              `Refresh only ${sourceName ?? 'this source'}; other sources stay untouched`,
            )}
      </TooltipContent>
    </Tooltip>
  )
}
