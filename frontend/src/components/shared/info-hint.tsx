import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface InfoHintProps {
  children: ReactNode
  tone?: 'default' | 'ink'
  size?: 'sm' | 'md'
  label?: string
  className?: string
}

export function InfoHint({
  children,
  tone = 'default',
  size = 'md',
  label,
  className,
}: InfoHintProps) {
  const resolvedLabel = label ?? tr('查看说明', 'Show details')
  const ink = tone === 'ink'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={resolvedLabel}
          onClick={(event) => event.preventDefault()}
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50',
            size === 'md' ? 'size-5' : 'size-4',
            ink
              ? 'text-white/40 hover:bg-white/10 hover:text-white'
              : 'text-muted-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground',
            className,
          )}
        >
          <Info className={size === 'md' ? 'size-3.5' : 'size-3'} />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        collisionPadding={12}
        className={cn(
          'max-w-[340px] text-[12px] leading-relaxed',
          ink && 'bg-white text-neutral-950',
        )}
      >
        {children}
      </TooltipContent>
    </Tooltip>
  )
}
