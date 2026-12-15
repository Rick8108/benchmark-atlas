import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Download,
  ExternalLink,
  FileJson,
  Layers,
  LoaderCircle,
  RefreshCw,
  Scale,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { CategoryBadge } from '@/components/shared/badges'
import { InfoHint } from '@/components/shared/info-hint'
import { PageHeader } from '@/components/shared/page-header'
import { SectionHeading } from '@/components/shared/section-heading'
import { ErrorState, PageSkeleton } from '@/components/shared/states'
import { SyncAllButton, SyncSourceButton } from '@/components/shared/sync-button'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { PAGE_COPY } from '@/config/navigation'
import {
  HEALTH_LABELS,
  RUN_KIND_LABELS,
  RUN_STATUS_LABELS,
  SOURCE_KIND_LABELS,
} from '@/config/labels'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import { useApp } from '@/lib/app-context'
import {
  accentIndex,
  formatCompactEn,
  formatDateTime,
  formatInt,
  formatMinutes,
  formatMs,
  timeAgo,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import type { SourceDetail, SourceRunResult } from '@/lib/types'

const copy = PAGE_COPY['/sources']

function healthTone(health: string): string {
  switch (health) {
    case 'ok':
      return 'bg-positive/12 text-positive'
    case 'syncing':
      return 'bg-chart-1/12 text-chart-1'
    case 'error':
      return 'bg-destructive/12 text-destructive'
    case 'idle':
      return 'bg-foreground/[0.06] text-muted-foreground'
    default:
      return 'bg-warning/12 text-warning'
  }
}

function HealthIcon({ health, className }: { health: string; className?: string }) {
  if (health === 'syncing') return <LoaderCircle className={cn('animate-spin', className)} />
  if (health === 'ok') return <CheckCircle2 className={className} />
  if (health === 'error') return <XCircle className={className} />
  if (health === 'idle') return <Clock className={className} />
  return <AlertTriangle className={className} />
}

function publisherMark(publisher: string) {
  const cleaned = publisher.replace(/[^A-Za-z0-9\u4e00-\u9fff]/g, ' ').trim()
  const words = cleaned.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  const cjk = cleaned.replace(/[^\u4e00-\u9fff]/g, '')
  if (cjk.length >= 2 && !/[A-Za-z]/.test(cleaned)) return cjk.slice(0, 2)
  return cleaned.slice(0, 2).toUpperCase() || 'AT'
}

export function SourcesPage() {
  const { status, syncing, exportUrl } = useApp()
  const { data, loading, error, reload } = useApiData(api.getSources)
  const [expandedRun, setExpandedRun] = useState<string | null>(null)
  const [showAllRuns, setShowAllRuns] = useState(false)

  const progress = status?.progress
  const liveProgress = progress && progress.active ? progress : null

  useEffect(() => {
    if (!data) return
    setExpandedRun((current) => {
      if (current) return current
      const firstProblem = data.runs.find((run) => run.status !== 'ok')
      return firstProblem ? firstProblem.id : data.runs[0]?.id ?? null
    })
  }, [data])

  const sourceNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const source of data?.sources ?? []) {
      map.set(source.config.id, source.config.short_name || source.config.name)
    }
    return map
  }, [data])

  if (loading && !data) return <PageSkeleton />
  if (error && !data) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
        <ErrorState message={error} onRetry={reload} />
      </div>
    )
  }
  if (!data) return null

  const enabled = data.sources.filter((source) => source.config.enabled)
  const liveResultById = new Map<string, SourceRunResult>()
  const currentIds = new Set<string>(liveProgress?.current_source_ids ?? [])
  if (liveProgress) {
    liveProgress.results.forEach((result) => liveResultById.set(result.source_id, result))
  }

  const healthOf = (source: SourceDetail) => {
    if (liveProgress && currentIds.has(source.config.id)) return 'syncing'
    const liveResult = liveResultById.get(source.config.id)
    if (liveResult) return liveResult.status === 'ok' ? 'ok' : 'error'
    return source.health
  }

  const online = enabled.filter((source) => {
    const health = healthOf(source)
    return health === 'ok' || health === 'syncing'
  }).length
  const total = enabled.length
  const okRuns = data.runs.filter((run) => run.status === 'ok').length
  const lastFullRun = data.runs.find((run) => run.kind === 'manual' || run.kind === 'scheduled')
  const lastDuration =
    lastFullRun?.duration_ms ??
    enabled.reduce((acc, source) => Math.max(acc, source.runtime.duration_ms ?? 0), 0)
  const totalRows = enabled.reduce((acc, source) => acc + source.runtime.rows_count, 0)
  const percent = liveProgress && liveProgress.total > 0
    ? Math.round((liveProgress.completed / liveProgress.total) * 100)
    : 0

  const runs = showAllRuns ? data.runs : data.runs.slice(0, 8)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        actions={
          <>
            <Button variant="outline" size="pill" asChild>
              <a href={exportUrl} download="atlas-snapshot.json">
                <Download />
                导出快照
              </a>
            </Button>
            <SyncAllButton size="pill" label="立即抓取全部" syncingLabel="正在并行抓取…" />
          </>
        }
      />

      {/* Orchestrator status */}
      <section className="surface-raised relative overflow-hidden rounded-[28px] p-5 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-28 -right-10 size-72 rounded-full bg-chart-2/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-[16px] shadow-soft',
                liveProgress ? 'bg-chart-1/12 text-chart-1' : online === total ? 'bg-positive/12 text-positive' : 'bg-warning/12 text-warning',
              )}
            >
              {liveProgress ? (
                <LoaderCircle className="size-5 animate-spin" />
              ) : online === total ? (
                <ShieldCheck className="size-5" />
              ) : (
                <AlertTriangle className="size-5" />
              )}
            </span>
            <div className="min-w-0">
              <p className="eyebrow text-[10px]">Sync Orchestrator</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 className="text-[21px] leading-tight font-semibold tracking-[-0.03em] sm:text-[23px]">
                  {liveProgress
                    ? `正在并行抓取 ${liveProgress.completed}/${liveProgress.total} 个数据源`
                    : online === total
                      ? '全部公开数据源运行正常'
                      : '部分数据源需要关注'}
                </h2>
                <InfoHint>
                  {liveProgress
                    ? liveProgress.message ?? '抓取完成后会自动原子替换本地快照，并刷新所有视图。'
                    : `每 ${formatMinutes(data.refresh_minutes)} 主动同步一次；下一次将在 ${timeAgo(data.next_run_at)}（${formatDateTime(data.next_run_at)}）触发。单个来源失败时自动保留上一份可用快照。`}
                </InfoHint>
              </div>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-2 sm:min-w-[400px]">
            <div className="surface-inset rounded-[18px] px-4 py-3.5">
              <p className="flex items-center gap-1 eyebrow text-[9.5px]">
                在线来源
                <InfoHint size="sm" label="在线来源说明">当前健康或正在同步的来源数 / 启用来源总数。</InfoHint>
              </p>
              <p className="tnum mt-2 text-[22px] leading-none font-semibold tracking-[-0.04em]">
                {online}/{total}
              </p>
            </div>
            <div className="surface-inset rounded-[18px] px-4 py-3.5">
              <p className="flex items-center gap-1 eyebrow text-[9.5px]">
                最近全量耗时
                <InfoHint size="sm" label="最近全量耗时说明">
                  {lastFullRun ? `上次全量抓取完成于 ${timeAgo(lastFullRun.finished_at)}。` : '最近一次全量抓取耗时。'}
                </InfoHint>
              </p>
              <p className="tnum mt-2 text-[22px] leading-none font-semibold tracking-[-0.04em]">
                {formatMs(lastDuration || null)}
              </p>
            </div>
            <div className="surface-inset rounded-[18px] px-4 py-3.5">
              <p className="flex items-center gap-1 eyebrow text-[9.5px]">
                快照记录
                <InfoHint size="sm" label="快照记录说明">榜单成绩行与用量序列点数之和。</InfoHint>
              </p>
              <p className="tnum mt-2 text-[22px] leading-none font-semibold tracking-[-0.04em]">
                {formatInt(totalRows)}
              </p>
            </div>
          </div>
        </div>

        {liveProgress && (
          <div className="relative mt-5 rounded-[20px] bg-foreground/[0.035] p-4">
            <div className="flex items-center justify-between text-[11.5px] text-muted-foreground">
              <span>{liveProgress.scope ? `单源同步 · ${sourceNameById.get(liveProgress.scope) ?? liveProgress.scope}` : RUN_KIND_LABELS[liveProgress.kind ?? ''] ?? '全量同步'}</span>
              <span className="tnum font-mono">{liveProgress.completed}/{liveProgress.total} · {percent}%</span>
            </div>
            <Progress value={percent} className="mt-2.5" />
            <div className="mt-3 flex flex-wrap gap-1.5">
              {liveProgress.results.map((result) => (
                <span
                  key={result.source_id}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium',
                    result.status === 'ok' ? 'bg-positive/10 text-positive' : 'bg-destructive/10 text-destructive',
                  )}
                >
                  {result.status === 'ok' ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
                  {sourceNameById.get(result.source_id) ?? result.source_name}
                </span>
              ))}
              {Array.from(currentIds).map((id) => (
                <span
                  key={id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-chart-1/10 px-2.5 py-1 text-[11px] font-medium text-chart-1"
                >
                  <LoaderCircle className="size-3 animate-spin" />
                  {sourceNameById.get(id) ?? id}
                </span>
              ))}
              {liveProgress.total - liveProgress.results.length - currentIds.size > 0 && (
                <span className="inline-flex items-center rounded-full bg-foreground/[0.05] px-2.5 py-1 text-[11px] text-muted-foreground">
                  另有 {liveProgress.total - liveProgress.results.length - currentIds.size} 个排队中
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Source cards */}
      <div className="grid gap-4 xl:grid-cols-2">
        {data.sources.map((source) => {
          const { config, runtime, benchmarks } = source
          const health = healthOf(source)
          const isUsage = config.kind === 'usage'
          const colorIdx = (accentIndex(config.id, 6) + 1) as number
          const accent = `var(--chart-${colorIdx})`
          const liveResult = liveResultById.get(config.id)
          const errorMessage = liveResult?.error ?? runtime.error
          return (
            <article
              key={config.id}
              className={cn(
                'surface-raised flex flex-col rounded-[26px] p-5 transition-all duration-300 sm:p-6',
                !config.enabled && 'opacity-60',
              )}
            >
              <div className="flex items-start gap-3.5">
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-[14px] text-[13px] font-semibold tracking-[0.02em]"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${accent} 14%, var(--card))`,
                    color: accent,
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.4)',
                  }}
                >
                  {publisherMark(config.publisher)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[16px] leading-snug font-semibold tracking-[-0.03em]">{config.name}</h3>
                    <Badge className={cn('gap-1.5', healthTone(health))} variant="soft">
                      <HealthIcon health={health} className="size-3" />
                      {HEALTH_LABELS[health] ?? health}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                    <span className="font-medium text-foreground/75">{config.publisher}</span>
                    <span className="opacity-40">·</span>
                    <span>{SOURCE_KIND_LABELS[config.kind] ?? config.kind}</span>
                    <span className="opacity-40">·</span>
                    <CategoryBadge categoryId={config.category} showIcon={false} className="h-[18px] bg-transparent px-0 text-[10.5px] text-muted-foreground" />
                    {config.license && (
                      <>
                        <span className="opacity-40">·</span>
                        <span>{config.license}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <p className="mt-3.5 line-clamp-3 text-[12.5px] leading-relaxed text-muted-foreground">
                {config.description}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {config.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-foreground/[0.045] px-2.5 py-0.5 text-[10.5px] font-medium text-muted-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="surface-inset rounded-[16px] px-3.5 py-3">
                  <p className="eyebrow text-[9px]">{isUsage ? '观测项' : '解析榜单'}</p>
                  <p className="tnum mt-1.5 text-[18px] leading-none font-semibold tracking-[-0.03em]">
                    {isUsage ? '1' : runtime.benchmarks_count}
                  </p>
                  <p className="mt-1.5 text-[10px] text-muted-foreground">{isUsage ? '用量数据页' : '个榜单'}</p>
                </div>
                <div className="surface-inset rounded-[16px] px-3.5 py-3">
                  <p className="eyebrow text-[9px]">记录规模</p>
                  <p className="tnum mt-1.5 text-[18px] leading-none font-semibold tracking-[-0.03em]">
                    {formatCompactEn(runtime.rows_count)}
                  </p>
                  <p className="mt-1.5 text-[10px] text-muted-foreground">
                    {isUsage ? '天用量序列' : `${formatInt(runtime.rows_count)} 行`}
                  </p>
                </div>
                <div className="surface-inset rounded-[16px] px-3.5 py-3">
                  <p className="eyebrow text-[9px]">最近耗时</p>
                  <p className="tnum mt-1.5 text-[18px] leading-none font-semibold tracking-[-0.03em]">
                    {formatMs(liveResult?.duration_ms ?? runtime.duration_ms)}
                  </p>
                  <p className="mt-1.5 text-[10px] text-muted-foreground">
                    {runtime.last_success_at ? `成功于 ${timeAgo(runtime.last_success_at)}` : '尚未成功'}
                  </p>
                </div>
              </div>

              {errorMessage && (
                <div className="mt-3.5 flex items-start gap-2 rounded-[14px] border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 text-[11.5px] leading-relaxed text-destructive">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-semibold">上次抓取失败：</span>
                    <span className="break-words">{errorMessage}</span>
                  </div>
                </div>
              )}

              {benchmarks.length > 0 && (
                <div className="mt-4">
                  <p className="eyebrow text-[9.5px]">提供的榜单 · {benchmarks.length}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {benchmarks.map((benchmark) => (
                      <Link
                        key={benchmark.id}
                        to={`/leaderboards?benchmark=${encodeURIComponent(benchmark.id)}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/55 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
                        title={`${benchmark.name} · ${benchmark.row_count} 条成绩`}
                      >
                        {benchmark.short_name}
                        <span className="tnum font-mono text-[9.5px] opacity-60">{benchmark.row_count}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
                <span className="truncate font-mono text-[10px] text-muted-foreground/80">
                  adapter::{config.adapter}
                  {runtime.total_runs > 0 && ` · ${runtime.successful_runs}/${runtime.total_runs} 次成功`}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="ghost" size="sm" asChild>
                    <a href={config.homepage} target="_blank" rel="noreferrer">
                      访问来源
                      <ExternalLink />
                    </a>
                  </Button>
                  <SyncSourceButton
                    sourceId={config.id}
                    sourceName={config.short_name || config.name}
                    size="sm"
                    variant="secondary"
                  />
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Sync history */}
      <section className="surface-raised overflow-hidden rounded-[28px]">
        <div className="flex flex-col gap-2 p-5 pb-4 sm:flex-row sm:items-start sm:justify-between sm:p-6 sm:pb-4">
          <SectionHeading
            eyebrow="Sync History"
            title="抓取日志"
            info={`保留最近 ${data.runs.length} 次运行 · ${okRuns} 次完全成功 · 展开任意一条查看逐源结果。`}
          />
          <Badge variant="soft" size="lg" className="shrink-0 self-start">
            <FileJson />
            {data.runs.length} 条记录
          </Badge>
        </div>

        {data.runs.length === 0 ? (
          <div className="px-6 pb-6 text-[12.5px] text-muted-foreground">还没有同步记录。点击右上角「立即抓取全部」开始第一次抓取。</div>
        ) : (
          <div className="px-3 pb-3 sm:px-4 sm:pb-4">
            <div className="overflow-hidden rounded-[22px] border border-border/60 bg-card/40">
              {runs.map((run, index) => {
                const expanded = expandedRun === run.id
                const Icon = run.status === 'ok' ? CheckCircle2 : run.status === 'error' ? XCircle : AlertTriangle
                const tone =
                  run.status === 'ok' ? 'text-positive' : run.status === 'error' ? 'text-destructive' : 'text-warning'
                return (
                  <div key={run.id} className={cn(index > 0 && 'border-t border-border/60')}>
                    <button
                      type="button"
                      onClick={() => setExpandedRun(expanded ? null : run.id)}
                      className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-foreground/[0.028] focus-visible:bg-foreground/[0.028] focus-visible:outline-none sm:px-5"
                    >
                      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-foreground/[0.045]', tone)}>
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13px] font-semibold tracking-[-0.015em]">{run.message}</p>
                          <Badge variant="soft" size="sm">
                            {RUN_KIND_LABELS[run.kind] ?? run.kind}
                            {run.scope ? ` · ${sourceNameById.get(run.scope) ?? run.scope}` : ''}
                          </Badge>
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                          <span className="tnum">{formatDateTime(run.started_at)}</span>
                          <span className="opacity-40">·</span>
                          <span className="tnum">{formatMs(run.duration_ms)}</span>
                          <span className="opacity-40">·</span>
                          <span className="tnum">{run.records} 条记录</span>
                          <span className="opacity-40">·</span>
                          <span>{run.sources_ok} 成功 / {run.sources_failed} 失败</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge
                          variant="soft"
                          size="sm"
                          className={cn(
                            run.status === 'ok' && 'bg-positive/12 text-positive',
                            run.status === 'error' && 'bg-destructive/12 text-destructive',
                            run.status === 'partial' && 'bg-warning/12 text-warning',
                          )}
                        >
                          {RUN_STATUS_LABELS[run.status] ?? run.status}
                        </Badge>
                        {expanded ? (
                          <ChevronUp className="size-4 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="size-4 text-muted-foreground" />
                        )}
                      </div>
                    </button>

                    {expanded && (
                      <div className="border-t border-border/60 bg-[var(--surface-inset)]/60 px-4 py-4 sm:px-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                          <span className="font-mono">run_id::{run.id}</span>
                          <span>结束于 {formatDateTime(run.finished_at)}</span>
                        </div>
                        <div className="space-y-1.5">
                          {run.results.map((result) => (
                            <div
                              key={result.source_id}
                              className="grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-[14px] bg-card/70 px-3 py-2.5 text-[11.5px] sm:grid-cols-[auto_minmax(190px,220px)_1fr_auto]"
                            >
                              <HealthIcon
                                health={result.status === 'ok' ? 'ok' : 'error'}
                                className={cn(
                                  'mt-0.5 size-3.5',
                                  result.status === 'ok' ? 'text-positive' : 'text-destructive',
                                )}
                              />
                              <span className="truncate font-medium">{result.source_name}</span>
                              <span className="col-start-2 min-w-0 break-words text-muted-foreground sm:col-start-3">
                                {result.error ?? result.message}
                              </span>
                              <span className="tnum col-start-2 font-mono text-[10.5px] text-muted-foreground sm:col-start-4 sm:text-right">
                                {result.status === 'ok'
                                  ? `${result.benchmarks > 0 ? `${result.benchmarks} 榜 · ` : ''}${result.rows} 行`
                                  : '失败'}{' '}
                                · {formatMs(result.duration_ms)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {data.runs.length > 8 && (
          <div className="flex justify-center pb-5">
            <Button variant="ghost" size="sm" onClick={() => setShowAllRuns((value) => !value)}>
              {showAllRuns ? '收起日志' : `展开全部 ${data.runs.length} 条日志`}
              {showAllRuns ? <ChevronUp /> : <ChevronDown />}
            </Button>
          </div>
        )}
      </section>

      {/* Policy notes */}
      <div className="grid gap-4 md:grid-cols-3">
        <PolicyCard
          icon={RefreshCw}
          title="主动调度"
          description={`后端每 ${formatMinutes(data.refresh_minutes)} 自动全量抓取一次；也可以随时手动触发全量或单个来源刷新，同一时刻只运行一个抓取任务。`}
        />
        <PolicyCard
          icon={Layers}
          title="原子快照"
          description="每次同步先在内存中重建统一模型身份与聚合视图，再一次性写入本地快照；单一来源失败不会清空已有的可用数据。"
        />
        <PolicyCard
          icon={Scale}
          title="公开来源与署名"
          description="所有数据均来自各发布方的公开榜单或公开数据页，保留原始链接、授权方式与口径说明；分数不做人工修订。"
        />
      </div>
    </div>
  )
}

function PolicyCard({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Database
  title: string
  description: string
}) {
  return (
    <div className="surface-soft flex items-center gap-3.5 rounded-[22px] px-4 py-4">
      <span className="surface-inset flex size-9 shrink-0 items-center justify-center rounded-[12px] text-muted-foreground">
        <Icon className="size-4" />
      </span>
      <div className="flex min-w-0 items-center gap-1">
        <h3 className="text-[13.5px] font-semibold tracking-[-0.02em]">{title}</h3>
        <InfoHint size="sm" label={`${title}说明`}>{description}</InfoHint>
      </div>
    </div>
  )
}
