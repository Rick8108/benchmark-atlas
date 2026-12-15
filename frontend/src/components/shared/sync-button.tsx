import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useApp } from '@/lib/app-context'
import { cn } from '@/lib/utils'
import type { VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import type { buttonVariants } from '@/components/ui/button'

type ButtonProps = ComponentProps<typeof Button> & VariantProps<typeof buttonVariants>

export function SyncAllButton({
  label = '立即抓取',
  syncingLabel = '正在抓取…',
  showLabel = true,
  ...props
}: ButtonProps & { label?: string; syncingLabel?: string; showLabel?: boolean }) {
  const { syncing, syncAll } = useApp()
  return (
    <Button {...props} disabled={syncing || props.disabled} onClick={() => void syncAll()}>
      <RefreshCw className={cn(syncing && 'animate-spin')} />
      {showLabel && <span>{syncing ? syncingLabel : label}</span>}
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
          立即同步
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {syncing
          ? busy
            ? `正在抓取 ${sourceName ?? ''}`
            : '已有抓取任务进行中'
          : `只刷新 ${sourceName ?? '该数据源'}，其余来源保持不变`}
      </TooltipContent>
    </Tooltip>
  )
}
