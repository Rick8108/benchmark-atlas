import { Check, LoaderCircle, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { BrandMark } from '@/components/layout/brand'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { api } from '@/lib/api'
import { useApiData } from '@/hooks/use-api'
import { useApp } from '@/lib/app-context'
import { formatMs, timeAgo } from '@/lib/format'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function BootScreen() {
  const { meta, status, backendError, metaError, syncing, retryBootstrap, syncAll } = useApp()
  const { t } = useI18n()
  const { data: sourcesData } = useApiData(api.getSources)
  const sourceNames = new Map(
    (sourcesData?.sources ?? []).map((source) => [
      source.config.id,
      source.config.short_name || source.config.name,
    ]),
  )

  const retry = () => {
    if (backendError && !status) {
      void retryBootstrap()
    } else {
      void syncAll()
    }
  }

  const progress = status?.progress
  const total = progress?.total || status?.counts.sources_total || 0
  const completed = progress?.completed ?? 0
  const percent = total > 0 ? Math.round((completed / total) * 100) : syncing ? 12 : 0
  const failedResults = (progress?.results ?? []).filter((result) => result.status !== 'ok')
  const bootFailed = Boolean(status && !status.ready && !status.syncing && (progress?.results?.length ?? 0) > 0)
  const waiting = !status
  const finishing = completed >= total && total > 0 && percent < 100

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute top-[8%] left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-chart-1/12 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute right-[8%] bottom-[6%] size-[360px] rounded-full bg-chart-4/10 blur-3xl"
      />

      <div className="page-enter relative w-full max-w-[560px]">
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <BrandMark size="xl" />
            {!waiting && !bootFailed && (
              <span className="absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full border-2 border-background bg-card text-chart-1 shadow-soft">
                <LoaderCircle className={cn('size-3.5', !finishing && 'animate-spin')} />
              </span>
            )}
          </div>
          <p className="eyebrow mt-5">Atlas · Live Aggregation</p>
          <h1 className="mt-3 text-[28px] leading-tight font-semibold tracking-[-0.04em] sm:text-[34px]">
            {backendError && !status
              ? t('暂时无法连接到观测服务', 'Unable to reach the observatory service')
              : bootFailed
                ? t('首次抓取没有全部完成', 'Initial fetch did not fully complete')
                : t('正在建立模型能力基线', 'Building the model capability baseline')}
          </h1>
          <p className="mt-3 max-w-md text-[14px] leading-relaxed text-muted-foreground">
            {backendError && !status
              ? t(
                  'Atlas 的 Rust 后端还没有响应。请确认服务已启动后重试。',
                  'The Atlas Rust backend is not responding yet. Make sure the service is running, then retry.',
                )
              : bootFailed
                ? t(
                    '部分数据源抓取失败，前端尚无可用快照。查看下方错误信息后重新抓取即可。',
                    'Some sources failed and no snapshot is available yet. Check the errors below, then fetch again.',
                  )
                : meta?.app.description ??
                  t(
                    '并行抓取公开榜单，统一模型身份、分数与成本。首次需要几秒钟，之后每次打开都会直接读取本地快照。',
                    'Fetching public leaderboards in parallel and unifying model identities, scores and costs. The first run takes a few seconds; later launches read the local snapshot instantly.',
                  )}
          </p>
        </div>

        <div className="surface-raised mt-8 rounded-[26px] p-6">
          {backendError && !status ? (
            <div className="space-y-4">
              <div className="surface-inset flex items-start gap-3 rounded-2xl p-4 text-[12.5px] leading-relaxed text-muted-foreground">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                <div>
                  <p className="font-medium text-foreground">{backendError}</p>
                  <p className="mt-1.5">
                    {t('在项目根目录运行 ', 'Run from the project root: ')}
                    <code className="rounded bg-foreground/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                      cargo run --manifest-path backend/Cargo.toml
                    </code>
                    {t('，或直接使用 ', ', or use ')}
                    <code className="font-mono text-[11px]">npm run dev</code>
                    {t(' 一键启动。', ' to start everything.')}
                  </p>
                </div>
              </div>
              <Button className="w-full" onClick={retry}>
                <RefreshCw />
                {t('重新连接后端', 'Reconnect backend')}
              </Button>
            </div>
          ) : metaError && !meta ? (
            <div className="space-y-4">
              <div className="surface-inset rounded-2xl p-4 text-[12.5px] text-muted-foreground">
                <p className="font-medium text-foreground">{t('无法读取站点配置', 'Unable to read site configuration')}</p>
                <p className="mt-1.5">{metaError}</p>
              </div>
              <Button className="w-full" onClick={() => void retryBootstrap()}>
                <RefreshCw />
                {t('重试', 'Retry')}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Bootstrap progress</p>
                  <p className="mt-1.5 text-[14px] font-semibold tracking-[-0.02em]">
                    {bootFailed
                      ? t('抓取未完成', 'Fetch incomplete')
                      : waiting
                        ? t('正在连接后端…', 'Connecting to backend…')
                        : finishing
                          ? t('整理模型身份与榜单…', 'Reconciling model identities and leaderboards…')
                          : completed > 0
                            ? t(
                                `已在并行抓取与整理 · ${completed}/${total}`,
                                `Fetching and reconciling in parallel · ${completed}/${total}`,
                              )
                            : t('任务已排队，准备抓取', 'Queued and ready to fetch')}
                  </p>
                </div>
                <span className="tnum font-mono text-[13px] font-medium text-muted-foreground">
                  {bootFailed ? '—' : `${completed}/${total || '…'}`}
                </span>
              </div>

              <Progress
                value={percent}
                className="mt-4 h-2.5"
                indicatorClassName={bootFailed ? 'bg-destructive' : undefined}
              />

              <div className="mt-4 space-y-1.5">
                {(progress?.results ?? []).map((result) => {
                  const ok = result.status === 'ok'
                  return (
                    <div
                      key={result.source_id}
                      className="flex items-center gap-2.5 rounded-xl bg-foreground/[0.025] px-3 py-2 text-[12px]"
                    >
                      <span
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full',
                          ok ? 'bg-positive/12 text-positive' : 'bg-destructive/12 text-destructive',
                        )}
                      >
                        {ok ? <Check className="size-3" /> : <X className="size-3" />}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{result.source_name}</span>
                      <span className="tnum shrink-0 font-mono text-[10.5px] text-muted-foreground">
                        {ok ? formatMs(result.duration_ms) : t('失败', 'Failed')}
                      </span>
                    </div>
                  )
                })}
                {(progress?.current_source_ids ?? []).map((id) => (
                  <div
                    key={id}
                    className="surface-inset flex items-center gap-2.5 rounded-xl px-3 py-2 text-[12px]"
                  >
                    <LoaderCircle className="size-3.5 shrink-0 animate-spin text-chart-1" />
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {sourceNames.get(id) ?? id}
                    </span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">{t('抓取中', 'Fetching')}</span>
                  </div>
                ))}
              </div>

              {failedResults.length > 0 && (
                <div className="mt-4 space-y-2">
                  {failedResults.map((result) => (
                    <div
                      key={result.source_id}
                      className="rounded-xl border border-destructive/20 bg-destructive/[0.06] px-3 py-2.5 text-[11.5px] leading-relaxed text-destructive"
                    >
                      <span className="font-semibold">{result.source_name}：</span>
                      {result.error ?? result.message}
                    </div>
                  ))}
                </div>
              )}

              {bootFailed && (
                <Button className="mt-5 w-full" onClick={retry}>
                  <RefreshCw />
                  {t('重新抓取全部数据源', 'Fetch all sources again')}
                </Button>
              )}

              {!bootFailed && (
                <div className="mt-5 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
                  <span>
                    {t(
                      `${(total || status?.counts.sources_total || 0) > 0 ? `${total || status?.counts.sources_total} 个来源` : '全部来源'}并行抓取，预计 5–15 秒`,
                      `Fetching ${(total || status?.counts.sources_total || 0) > 0 ? `${total || status?.counts.sources_total} sources` : 'all sources'} in parallel · about 5–15s`,
                    )}
                  </span>
                  <span className="tnum">
                    {status?.generated_at
                      ? t(`上次基线 ${timeAgo(status.generated_at)}`, `Last baseline ${timeAgo(status.generated_at)}`)
                      : t('首次启动 · 建立本地快照', 'First launch · building local snapshot')}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        <p className="mt-5 text-center text-[11px] text-muted-foreground/80">
          {meta?.app.name ?? 'Benchmark Atlas'} ·{' '}
          {t('数据仅来自公开榜单与数据页', 'Data comes only from public leaderboards and data pages')}
        </p>
      </div>
    </div>
  )
}
