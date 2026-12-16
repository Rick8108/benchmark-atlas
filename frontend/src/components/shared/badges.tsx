import { ArrowDownRight, ArrowUpRight, Lock, Minus, Unlock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { resolveIcon } from '@/config/icons'
import { findCategory } from '@/lib/categories'
import { useApp } from '@/lib/app-context'
import { formatSigned } from '@/lib/format'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function OpenBadge({
  isOpen,
  size = 'default',
}: {
  isOpen: boolean | null | undefined
  size?: 'default' | 'sm'
}) {
  if (isOpen == null) return null
  return isOpen ? (
    <Badge variant="positive" size={size}>
      <Unlock />
      {tr('开源权重', 'Open weights')}
    </Badge>
  ) : (
    <Badge variant="soft" size={size}>
      <Lock />
      {tr('闭源', 'Closed')}
    </Badge>
  )
}

export function DeltaBadge({
  delta,
  rankDelta,
  isNew,
  digits = 2,
  className,
}: {
  delta: number | null | undefined
  rankDelta: number | null | undefined
  isNew?: boolean
  digits?: number
  className?: string
}) {
  if (isNew) {
    return (
      <Badge variant="accent" size="sm" className={className}>
        NEW
      </Badge>
    )
  }
  const hasDelta = delta != null && Math.abs(delta) > 1e-9
  const hasRank = rankDelta != null && rankDelta !== 0
  if (!hasDelta && !hasRank) {
    if (delta == null && rankDelta == null) return <span className="text-muted-foreground/50">—</span>
    return (
      <span className={cn('tnum inline-flex items-center gap-1 text-[12px] text-muted-foreground', className)}>
        <Minus className="size-3" />
        {tr('持平', 'Flat')}
      </span>
    )
  }
  const positive = (delta != null && delta > 0) || (delta == null && (rankDelta ?? 0) > 0)
  return (
    <span
      className={cn(
        'tnum inline-flex items-center gap-1 text-[12px] font-medium',
        positive ? 'text-positive' : 'text-negative',
        className,
      )}
    >
      {positive ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {hasDelta
        ? formatSigned(delta, digits)
        : rankDelta != null
          ? tr(
              `${rankDelta > 0 ? '+' : '−'}${Math.abs(rankDelta)} 位`,
              `${rankDelta > 0 ? '+' : '−'}${Math.abs(rankDelta)} ranks`,
            )
          : null}
      {hasDelta && hasRank && (
        <span className="text-[11px] text-muted-foreground">
          · {rankDelta! > 0 ? '↑' : '↓'}
          {Math.abs(rankDelta!)}
        </span>
      )}
    </span>
  )
}

export function CategoryBadge({
  categoryId,
  showIcon = true,
  className,
}: {
  categoryId: string
  showIcon?: boolean
  className?: string
}) {
  const { meta } = useApp()
  const category = findCategory(meta, categoryId)
  const Icon = resolveIcon(category.icon)
  return (
    <Badge variant="soft" className={cn('gap-1.5', className)}>
      {showIcon && (
        <span
          className="inline-flex size-3.5 items-center justify-center"
          style={{ color: category.color }}
        >
          <Icon className="size-3" />
        </span>
      )}
      {category.name}
    </Badge>
  )
}

export function BenchmarkLinkBadge({ id, name }: { id: string; name: string }) {
  return (
    <Link
      to={`/leaderboards?benchmark=${encodeURIComponent(id)}`}
      className="inline-flex items-center rounded-full border border-border/70 bg-card/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
    >
      {name}
    </Link>
  )
}
