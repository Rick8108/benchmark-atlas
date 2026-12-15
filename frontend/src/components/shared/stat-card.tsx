import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface StatCardProps {
  icon: LucideIcon
  label: string
  value: ReactNode
  unit?: ReactNode
  hint?: ReactNode
  accent?: string
  tone?: 'default' | 'ink'
  className?: string
  footer?: ReactNode
}

export function StatCard({
  icon: Icon,
  label,
  value,
  unit,
  hint,
  accent,
  tone = 'default',
  className,
  footer,
}: StatCardProps) {
  const ink = tone === 'ink'
  return (
    <div
      className={cn(
        'group relative flex min-h-[138px] flex-col justify-between overflow-hidden rounded-[24px] p-5 transition-transform duration-300 hover:-translate-y-0.5',
        ink ? 'ink-panel' : 'surface-raised',
        className,
      )}
    >
      {ink && (
        <>
          <div aria-hidden className="ink-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(135deg,#000,transparent_70%)]" />
          <div
            aria-hidden
            className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full opacity-40 blur-3xl"
            style={{ background: accent ?? 'var(--chart-1)' }}
          />
        </>
      )}
      <div className="relative flex items-center justify-between gap-3">
        <span className={cn('eyebrow', ink && 'text-white/50')}>{label}</span>
        <span
          className={cn(
            'flex size-9 items-center justify-center rounded-[12px]',
            ink ? 'border border-white/10 bg-white/[0.08] text-white' : 'surface-inset text-muted-foreground',
          )}
          style={!ink && accent ? { color: accent } : undefined}
        >
          <Icon className="size-[17px]" />
        </span>
      </div>
      <div className="relative mt-4">
        <div className="flex items-baseline gap-1.5">
          <span className={cn('tnum text-[30px] leading-none font-semibold tracking-[-0.045em] whitespace-nowrap', ink ? 'text-white' : 'text-foreground')}>
            {value}
          </span>
          {unit && (
            <span className={cn('text-[13px] font-medium', ink ? 'text-white/55' : 'text-muted-foreground')}>{unit}</span>
          )}
        </div>
        {hint && (
          <div className={cn('mt-2 line-clamp-2 text-[12px] leading-relaxed', ink ? 'text-white/55' : 'text-muted-foreground')}>
            {hint}
          </div>
        )}
        {footer}
      </div>
    </div>
  )
}
