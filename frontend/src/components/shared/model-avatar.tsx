import { cn } from '@/lib/utils'
import { accentIndex, monogram } from '@/lib/format'

const SIZES = {
  xs: 'size-6 rounded-[8px] text-[9px]',
  sm: 'size-7 rounded-[9px] text-[10px]',
  md: 'size-9 rounded-[11px] text-[11px]',
  lg: 'size-12 rounded-[15px] text-sm',
  xl: 'size-[68px] rounded-[21px] text-lg',
} as const

interface ModelAvatarProps {
  name: string
  seed?: string
  size?: keyof typeof SIZES
  className?: string
  tone?: 'default' | 'ink'
}

export function ModelAvatar({ name, seed, size = 'md', className, tone = 'default' }: ModelAvatarProps) {
  const idx = accentIndex(seed || name, 6) + 1
  const color = `var(--chart-${idx})`
  const label = monogram(name)
  if (tone === 'ink') {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center border border-white/15 bg-white/[0.09] font-semibold tracking-[-0.02em] text-white backdrop-blur',
          SIZES[size],
          className,
        )}
      >
        {label}
      </span>
    )
  }
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center border font-semibold tracking-[-0.02em] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]',
        SIZES[size],
        className,
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 14%, var(--card))`,
        borderColor: `color-mix(in srgb, ${color} 20%, transparent)`,
        color,
      }}
    >
      {label}
    </span>
  )
}
