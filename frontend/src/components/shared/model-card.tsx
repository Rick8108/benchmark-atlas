import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, Plus } from 'lucide-react'
import { OpenBadge } from '@/components/shared/badges'
import { MetricBar } from '@/components/shared/metric-bar'
import { ModelAvatar } from '@/components/shared/model-avatar'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { resolveIcon } from '@/config/icons'
import { findCategory } from '@/lib/categories'
import { useApp } from '@/lib/app-context'
import { formatScore } from '@/lib/format'
import { tr, useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { ModelProfile } from '@/lib/types'

interface ModelCardProps {
  model: ModelProfile
  compareSelected?: boolean
  compareDisabled?: boolean
  onToggleCompare?: (id: string) => void
  className?: string
}

export function ModelCard({
  model,
  compareSelected = false,
  compareDisabled = false,
  onToggleCompare,
  className,
}: ModelCardProps) {
  useI18n()
  const { meta } = useApp()
  const topScores = [...model.scores].sort((a, b) => b.normalized - a.normalized).slice(0, 4)

  return (
    <article
      className={cn(
        'surface-raised group relative flex flex-col rounded-[24px] p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-float',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <ModelAvatar name={model.name} seed={model.id} size="lg" />
        <div className="min-w-0 flex-1">
          <Link
            to={`/models/${encodeURIComponent(model.id)}`}
            className="block truncate text-[16px] leading-snug font-semibold tracking-[-0.03em] decoration-foreground/25 underline-offset-4 hover:underline"
          >
            {model.name}
          </Link>
          <p className="mt-1 truncate text-[12px] text-muted-foreground">
            {model.organization ?? tr('未知机构', 'Unknown lab')}
            {model.release_date ? ` · ${model.release_date}` : ''}
          </p>
        </div>
        {onToggleCompare && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={compareSelected ? 'default' : 'outline'}
                size="icon-sm"
                className="shrink-0"
                disabled={compareDisabled && !compareSelected}
                onClick={() => onToggleCompare(model.id)}
                aria-label={compareSelected ? tr('移出对比', 'Remove from compare') : tr('加入对比', 'Add to compare')}
              >
                {compareSelected ? <Check /> : <Plus />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {compareSelected
                ? tr('从对比清单中移除', 'Remove from comparison')
                : compareDisabled
                  ? tr('最多同时对比 4 个模型', 'Compare up to 4 models at once')
                  : tr('加入对比清单', 'Add to comparison')}
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
        <OpenBadge isOpen={model.is_open} size="sm" />
        {model.country && (
          <span className="rounded-full bg-foreground/[0.045] px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
            {model.country}
          </span>
        )}
        {!model.is_open && !model.country && (
          <span className="text-[10.5px] text-muted-foreground/70">{tr('权重属性待补充', 'Weights unknown')}</span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-1.5">
        <div className="surface-inset rounded-[14px] px-3 py-2.5">
          <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">{tr('强度', 'Index')}</p>
          <p className="tnum mt-1 text-[17px] leading-none font-semibold tracking-[-0.035em]">
            {model.normalized_index.toFixed(1)}
          </p>
        </div>
        <div className="surface-inset rounded-[14px] px-3 py-2.5">
          <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">{tr('覆盖', 'Coverage')}</p>
          <p className="tnum mt-1 text-[17px] leading-none font-semibold tracking-[-0.035em]">{model.coverage}</p>
        </div>
        <div className="surface-inset rounded-[14px] px-3 py-2.5">
          <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">{tr('最佳', 'Best')}</p>
          <p className="tnum mt-1 text-[17px] leading-none font-semibold tracking-[-0.035em]">#{model.best_rank}</p>
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        {topScores.map((score) => {
          const category = findCategory(meta, score.category)
          const Icon = resolveIcon(category.icon)
          return (
            <div key={score.benchmark_id} className="flex items-center gap-2.5">
              <span
                className="flex size-5 shrink-0 items-center justify-center rounded-[7px]"
                style={{
                  backgroundColor: `color-mix(in srgb, ${category.color} 12%, var(--card))`,
                  color: category.color,
                }}
              >
                <Icon className="size-3" />
              </span>
              <span className="w-[86px] shrink-0 truncate text-[11.5px] text-muted-foreground">
                {score.benchmark_short}
              </span>
              <MetricBar value={score.normalized} color={category.color} className="min-w-0 flex-1" />
              <span className="tnum w-[58px] shrink-0 text-right text-[11.5px] font-semibold">
                {formatScore(score.score, score.unit)}
              </span>
            </div>
          )
        })}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3.5">
        <span className="truncate text-[11px] text-muted-foreground">
          {tr(`${model.scores.length} 项成绩 · ${model.sources.length} 个来源`, `${model.scores.length} scores · ${model.sources.length} sources`)}
        </span>
        <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-[12px]">
          <Link to={`/models/${encodeURIComponent(model.id)}`}>
            {tr('查看档案', 'View profile')}
            <ArrowUpRight />
          </Link>
        </Button>
      </div>
    </article>
  )
}
