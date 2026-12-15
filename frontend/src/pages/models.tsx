import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, GitCompareArrows, Search, Users, X } from 'lucide-react'
import { ModelCard } from '@/components/shared/model-card'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/shared/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PAGE_COPY } from '@/config/navigation'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import { formatInt } from '@/lib/format'

const copy = PAGE_COPY['/models']
const PAGE_SIZE = 24
const MAX_COMPARE = 4

const SORTS = [
  { id: 'coverage', label: '覆盖广度优先' },
  { id: 'strength', label: '相对强度优先' },
  { id: 'recent', label: '较新发布优先' },
  { id: 'name', label: '按名称 A → Z' },
] as const

type SortId = (typeof SORTS)[number]['id']
type Ownership = 'all' | 'open' | 'closed'

export function ModelsPage() {
  const navigate = useNavigate()
  const { data, loading, error, reload } = useApiData(api.getModels)
  const [query, setQuery] = useState('')
  const [ownership, setOwnership] = useState<Ownership>('all')
  const [sort, setSort] = useState<SortId>('coverage')
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  useEffect(() => {
    setVisible(PAGE_SIZE)
  }, [query, ownership, sort])

  const models = data?.models ?? []

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = models.filter((model) => {
      if (ownership === 'open' && model.is_open !== true) return false
      if (ownership === 'closed' && model.is_open !== false) return false
      if (!q) return true
      return (
        model.name.toLowerCase().includes(q) ||
        model.id.toLowerCase().includes(q) ||
        (model.organization ?? '').toLowerCase().includes(q)
      )
    })
    list = [...list].sort((a, b) => {
      switch (sort) {
        case 'strength':
          return b.normalized_index - a.normalized_index || b.coverage - a.coverage
        case 'recent':
          return (b.release_date ?? '').localeCompare(a.release_date ?? '') || b.coverage - a.coverage
        case 'name':
          return a.name.localeCompare(b.name, 'zh-CN')
        case 'coverage':
        default:
          return b.coverage - a.coverage || b.normalized_index - a.normalized_index
      }
    })
    return list
  }, [models, query, ownership, sort])

  const toggleCompare = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (next.size < MAX_COMPARE) next.add(id)
      return next
    })
  }

  const openCompare = () => {
    const ids = Array.from(selected)
    navigate(`/compare?models=${ids.map((id) => encodeURIComponent(id)).join(',')}`)
  }

  if (loading && !data) return <PageSkeleton />
  if (error && !data) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
        <ErrorState message={error} onRetry={reload} />
      </div>
    )
  }

  const shown = filtered.slice(0, visible)
  const openCount = models.filter((model) => model.is_open === true).length
  const multiBenchmark = models.filter((model) => model.coverage >= 2).length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        description={copy.description}
        actions={
          selected.size > 0 ? (
            <>
              <Button variant="ghost" size="pill" onClick={() => setSelected(new Set())}>
                <X />
                清空
              </Button>
              <Button size="pill" onClick={openCompare}>
                <GitCompareArrows />
                对比所选
                <span className="tnum rounded-full bg-primary-foreground/15 px-1.5 py-0.5 font-mono text-[10px]">
                  {selected.size}
                </span>
              </Button>
            </>
          ) : (
            <Badge variant="soft" size="lg" className="h-9 px-3.5">
              <Users />
              {formatInt(models.length)} 个模型 · {openCount} 个开源 · {multiBenchmark} 个多榜覆盖
            </Badge>
          )
        }
      />

      <div className="surface-soft flex flex-col gap-3 rounded-[22px] p-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索模型、机构或标识符，例如 DeepSeek、Fable、OpenAI…"
            className="h-10 pr-9 pl-10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="清除搜索"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            value={ownership}
            onValueChange={(value) => {
              if (value) setOwnership(value as Ownership)
            }}
          >
            <ToggleGroupItem value="all">全部</ToggleGroupItem>
            <ToggleGroupItem value="open">开源权重</ToggleGroupItem>
            <ToggleGroupItem value="closed">闭源</ToggleGroupItem>
          </ToggleGroup>
          <Select value={sort} onValueChange={(value) => setSort(value as SortId)}>
            <SelectTrigger className="w-[164px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {SORTS.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
        <span>
          找到 <strong className="font-semibold text-foreground">{filtered.length}</strong> 个模型 · 已显示{' '}
          {Math.min(visible, filtered.length)} 个
        </span>
        {selected.size > 0 ? (
          <span>已选 {selected.size}/{MAX_COMPARE} 个模型，用于并排对比</span>
        ) : (
          <span>点击卡片右上角 + 可加入对比（最多 4 个）</span>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="没有找到匹配的模型"
          description="换一个关键词，或放宽开源 / 闭源筛选条件。"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('')
                setOwnership('all')
              }}
            >
              重置筛选
            </Button>
          }
        />
      ) : (
        <>
          <div className="stagger-enter grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {shown.map((model) => (
              <ModelCard
                key={model.id}
                model={model}
                compareSelected={selected.has(model.id)}
                compareDisabled={selected.size >= MAX_COMPARE}
                onToggleCompare={toggleCompare}
              />
            ))}
          </div>

          <div className="flex flex-col items-center gap-3 pt-2">
            {visible < filtered.length ? (
              <Button variant="secondary" size="pill" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                <ChevronDown />
                加载更多（还有 {filtered.length - visible} 个）
              </Button>
            ) : (
              <p className="text-[11.5px] text-muted-foreground">已经到底了 · 共 {filtered.length} 个模型</p>
            )}
            {selected.size > 0 && (
              <Button size="pill" onClick={openCompare}>
                <GitCompareArrows />
                带着 {selected.size} 个模型去对比
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
