import { cn } from '@/lib/utils'

export function BrandMark({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const dims = {
    sm: 'size-8 rounded-[10px]',
    md: 'size-10 rounded-[13px]',
    lg: 'size-12 rounded-2xl',
    xl: 'size-[68px] rounded-[22px]',
  }[size]
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#0b0d12] text-white shadow-[0_12px_24px_-12px_rgba(11,13,18,0.7),inset_0_1px_0_rgba(255,255,255,0.16),0_0_0_1px_rgba(255,255,255,0.08)]',
        dims,
        className,
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -top-3 -right-2 size-8 rounded-full bg-blue-500/50 blur-lg"
      />
      <svg viewBox="0 0 32 32" className="relative size-[62%]" fill="none" aria-hidden>
        <rect x="5" y="16" width="5" height="11" rx="1.8" fill="rgba(255,255,255,0.92)" />
        <rect x="13.5" y="11" width="5" height="16" rx="1.8" fill="rgba(255,255,255,0.92)" />
        <rect x="22" y="5" width="5" height="22" rx="1.8" fill="#60a5fa" />
      </svg>
    </span>
  )
}

export function BrandLockup({
  compact = false,
  version,
  className,
}: {
  compact?: boolean
  version?: string
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <BrandMark size="md" />
      <div className="min-w-0 leading-none">
        <div className="flex items-center gap-2">
          <span className="text-[17px] font-semibold tracking-[-0.035em]">Atlas</span>
          {version && (
            <span className="rounded-full bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[9px] tracking-[0.08em] text-muted-foreground">
              v{version}
            </span>
          )}
        </div>
        {!compact && (
          <div className="mt-1.5 font-mono text-[9.5px] tracking-[0.16em] text-muted-foreground uppercase">
            Model Intelligence
          </div>
        )}
      </div>
    </div>
  )
}
