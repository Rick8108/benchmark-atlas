import type { ReactNode } from 'react'
import { InfoHint } from '@/components/shared/info-hint'
import { cn } from '@/lib/utils'

interface SectionHeadingProps {
  eyebrow?: string
  title: ReactNode
  info?: ReactNode
  action?: ReactNode
  className?: string
  tone?: 'default' | 'ink'
}

export function SectionHeading({
  eyebrow,
  title,
  info,
  action,
  className,
  tone = 'default',
}: SectionHeadingProps) {
  const ink = tone === 'ink'
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        {eyebrow && (
          <p className={cn('eyebrow', ink && 'text-white/45')}>{eyebrow}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <h2
            className={cn(
              'text-[19px] leading-tight font-semibold tracking-[-0.03em] sm:text-[21px]',
              ink ? 'text-white' : 'text-foreground',
            )}
          >
            {title}
          </h2>
          {info && <InfoHint tone={tone}>{info}</InfoHint>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}
