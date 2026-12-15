import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface SectionHeadingProps {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  tone?: 'default' | 'ink'
}

export function SectionHeading({
  eyebrow,
  title,
  description,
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
        <h2
          className={cn(
            'mt-1.5 text-[19px] leading-tight font-semibold tracking-[-0.03em] sm:text-[21px]',
            ink ? 'text-white' : 'text-foreground',
          )}
        >
          {title}
        </h2>
        {description && (
          <p
            className={cn(
              'mt-1.5 max-w-2xl text-[13px] leading-relaxed',
              ink ? 'text-white/55' : 'text-muted-foreground',
            )}
          >
            {description}
          </p>
        )}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  )
}
