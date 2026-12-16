import type { ReactNode } from 'react'
import { InfoHint } from '@/components/shared/info-hint'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  eyebrow: string
  title: string
  info?: ReactNode
  actions?: ReactNode
  className?: string
}

export function PageHeader({ eyebrow, title, info, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-col gap-5 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0 max-w-3xl">
        <div className="eyebrow flex items-center gap-2">
          <span className="pulse-dot" />
          {eyebrow}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <h1 className="text-[30px] leading-[1.08] font-semibold tracking-[-0.04em] text-foreground sm:text-[38px]">
            {title}
          </h1>
          {info && <InfoHint label={tr(`${title}说明`, `${title} details`)}>{info}</InfoHint>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  )
}
