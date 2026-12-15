import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, Database, RefreshCw, Trophy } from 'lucide-react'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command'
import { ModelAvatar } from '@/components/shared/model-avatar'
import { resolveIcon } from '@/config/icons'
import { NAV_SECTIONS } from '@/config/navigation'
import { api } from '@/lib/api'
import { useApp } from '@/lib/app-context'
import { findCategory } from '@/lib/categories'
import { formatScore, timeAgo } from '@/lib/format'
import { useApiData } from '@/hooks/use-api'
import type { BenchmarksPayload, ModelsPayload } from '@/lib/types'

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const { meta, syncing, syncAll } = useApp()
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    if (open) setOpened(true)
  }, [open])

  const { data: benchData } = useApiData<BenchmarksPayload | null>(
    () => (opened ? api.getBenchmarks() : Promise.resolve(null)),
    [opened],
  )
  const { data: modelsData } = useApiData<ModelsPayload | null>(
    () => (opened ? api.getModels() : Promise.resolve(null)),
    [opened],
  )

  const run = (action: () => void) => {
    onOpenChange(false)
    action()
  }

  const navItems = NAV_SECTIONS.flatMap((section) => section.items)
  const benchmarks = benchData?.benchmarks ?? []
  const models = modelsData?.models ?? []

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="搜索页面、榜单或模型…" />
      <CommandList>
        <CommandEmpty>没有找到匹配项，换一个关键词试试。</CommandEmpty>

        <CommandGroup heading="页面">
          {navItems.map((item) => {
            const Icon = resolveIcon(item.icon)
            return (
              <CommandItem
                key={item.to}
                value={`${item.label} ${item.description}`}
                onSelect={() => run(() => navigate(item.to))}
              >
                <Icon />
                <span className="font-medium">{item.label}</span>
                <span className="ml-1 truncate text-[11.5px] font-normal text-muted-foreground">{item.description}</span>
                <CommandShortcut>↵</CommandShortcut>
              </CommandItem>
            )
          })}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="操作">
          <CommandItem
            value="立即抓取全部数据源 同步 刷新 sync"
            disabled={syncing}
            onSelect={() =>
              run(() => {
                void syncAll()
              })
            }
          >
            <RefreshCw className={syncing ? 'animate-spin' : undefined} />
            <span className="font-medium">{syncing ? '正在抓取中…' : '立即抓取全部数据源'}</span>
            <CommandShortcut>SYNC</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        {benchmarks.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`榜单 · ${benchmarks.length}`}>
              {benchmarks.map((benchmark) => {
                const category = findCategory(meta, benchmark.category)
                const Icon = resolveIcon(category.icon)
                const top = benchmark.top_rows[0]
                return (
                  <CommandItem
                    key={benchmark.id}
                    value={`${benchmark.name} ${benchmark.short_name} ${benchmark.publisher} ${category.name}`}
                    onSelect={() => run(() => navigate(`/leaderboards?benchmark=${encodeURIComponent(benchmark.id)}`))}
                  >
                    <span
                      className="flex size-7 items-center justify-center rounded-[9px]"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${category.color} 13%, var(--card))`,
                        color: category.color,
                      }}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{benchmark.name}</div>
                      <div className="truncate text-[11px] font-normal text-muted-foreground">
                        {benchmark.publisher} · {benchmark.row_count} 条成绩
                        {benchmark.updated_at ? ` · 更新于 ${benchmark.updated_at}` : ''}
                      </div>
                    </div>
                    {top && (
                      <span className="tnum text-[11.5px] text-muted-foreground">
                        {top.model_name} · {formatScore(top.score, benchmark.unit)}
                      </span>
                    )}
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </>
        )}

        {models.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`模型 · ${models.length}`}>
              {models.map((model) => (
                <CommandItem
                  key={model.id}
                  value={`${model.name} ${model.organization ?? ''} ${model.id}`}
                  onSelect={() => run(() => navigate(`/models/${encodeURIComponent(model.id)}`))}
                >
                  <ModelAvatar name={model.name} seed={model.id} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{model.name}</div>
                    <div className="truncate text-[11px] font-normal text-muted-foreground">
                      {model.organization ?? '未知机构'} · {model.coverage} 个榜单
                    </div>
                  </div>
                  {model.is_open === true && (
                    <span className="rounded-full bg-positive/12 px-2 py-0.5 text-[10px] font-medium text-positive">开源</span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
      <div className="flex items-center justify-between gap-2 border-t border-border/70 px-4 py-2 text-[10.5px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <CornerDownLeft className="size-3" />
          选择
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Database className="size-3" />
          {benchmarks.length ? `${benchmarks.length} 个榜单已索引` : '加载索引中…'}
          {benchmarks.length > 0 && models.length > 0 && ` · ${models.length} 个模型`}
          {benchData?.generated_at && ` · 快照 ${timeAgo(benchData.generated_at)}`}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="size-3" />
          ESC 关闭
        </span>
      </div>
    </CommandDialog>
  )
}
