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
import { getPageCopy } from '@/config/navigation'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import { formatInt } from '@/lib/format'
import { useI18n } from '@/lib/i18n'

const PAGE_SIZE = 24
const MAX_COMPARE = 4

const SORTS = [
  { id: 'coverage', labelZh: '覆盖广度优先', labelEn: 'Coverage first' },
  { id: 'strength', labelZh: '相对强度优先', labelEn: 'Relative strength first' },
  { id: 'recent', labelZh: '较新发布优先', labelEn: 'Newest releases first' },
  { id: 'name', labelZh: '按名称 A → Z', labelEn: 'Name A → Z' },
] as const

type SortId = (typeof SORTS)[number]['id']
type Ownership = 'all' | 'open' | 'closed'

export function ModelsPage() {
  const navigate = useNavigate()
  const { t, locale } = useI18n()
  const copy = getPageCopy('/models', locale)!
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
          return a.name.localeCompare(b.name, locale === 'en' ? 'en-US' : 'zh-CN')
        case 'coverage':
        default:
          return b.coverage - a.coverage || b.normalized_index - a.normalized_index
      }
    })
    return list
  }, [models, query, ownership, sort, locale])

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
        <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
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
        actions={
          selected.size > 0 ? (
            <>
              <Button variant="ghost" size="pill" onClick={() => setSelected(new Set())}>
                <X />
                {t('清空', 'Clear')}
              </Button>
              <Button size="pill" onClick={openCompare}>
                <GitCompareArrows />
                {t('对比所选', 'Compare selected')}
                <span className="tnum rounded-full bg-primary-foreground/15 px-1.5 py-0.5 font-mono text-[10px]">
                  {selected.size}
                </span>
              </Button>
            </>
          ) : (
            <Badge variant="soft" size="lg" className="h-9 px-3.5">
              <Users />
              {t(
                `${formatInt(models.length)} 个模型 · ${openCount} 个开源 · ${multiBenchmark} 个多榜覆盖`,
                `${formatInt(models.length)} models · ${openCount} open · ${multiBenchmark} multi-benchmark`,
              )}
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
            placeholder={t(
              '搜索模型、机构或标识符，例如 DeepSeek、Fable、OpenAI…',
              'Search models, labs or identifiers, e.g. DeepSeek, Fable, OpenAI…',
            )}
            className="h-10 pr-9 pl-10"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={t('清除搜索', 'Clear search')}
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
            <ToggleGroupItem value="all">{t('全部', 'All')}</ToggleGroupItem>
            <ToggleGroupItem value="open">{t('开源权重', 'Open weights')}</ToggleGroupItem>
            <ToggleGroupItem value="closed">{t('闭源', 'Closed')}</ToggleGroupItem>
          </ToggleGroup>
          <Select value={sort} onValueChange={(value) => setSort(value as SortId)}>
            <SelectTrigger className="w-[164px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {SORTS.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {locale === 'en' ? item.labelEn : item.labelZh}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
        <span>
          {locale === 'en' ? (
            <>
              Found <strong className="font-semibold text-foreground">{filtered.length}</strong> models · showing{' '}
              {Math.min(visible, filtered.length)}
            </>
          ) : (
            <>
              找到 <strong className="font-semibold text-foreground">{filtered.length}</strong> 个模型 · 已显示{' '}
              {Math.min(visible, filtered.length)} 个
            </>
          )}
        </span>
        {selected.size > 0 ? (
          <span>
            {t(
              `已选 ${selected.size}/${MAX_COMPARE} 个模型，用于并排对比`,
              `${selected.size}/${MAX_COMPARE} models selected for side-by-side comparison`,
            )}
          </span>
        ) : (
          <span>{t('点击卡片右上角 + 可加入对比（最多 4 个）', 'Click + on a card to add it to comparison (up to 4)')}</span>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={t('没有找到匹配的模型', 'No matching models')}
          description={t('换一个关键词，或放宽开源 / 闭源筛选条件。', 'Try another keyword or loosen the open / closed filter.')}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('')
                setOwnership('all')
              }}
            >
              {t('重置筛选', 'Reset filters')}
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
                {t(
                  `加载更多（还有 ${filtered.length - visible} 个）`,
                  `Load more (${filtered.length - visible} remaining)`,
                )}
              </Button>
            ) : (
              <p className="text-[11.5px] text-muted-foreground">
                {t(`已经到底了 · 共 ${filtered.length} 个模型`, `End of list · ${filtered.length} models`)}
              </p>
            )}
            {selected.size > 0 && (
              <Button size="pill" onClick={openCompare}>
                <GitCompareArrows />
                {t(`带着 ${selected.size} 个模型去对比`, `Compare ${selected.size} models`)}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
