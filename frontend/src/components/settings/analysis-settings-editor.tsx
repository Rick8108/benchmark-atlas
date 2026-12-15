import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { RotateCcw, Save, Scale } from 'lucide-react'
import { InfoHint } from '@/components/shared/info-hint'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { resolveIcon } from '@/config/icons'
import { useApp } from '@/lib/app-context'
import { cn } from '@/lib/utils'
import type {
  AnalysisScoring,
  AnalysisSettings,
  AnalysisSettingsBenchmark,
  AnalysisSettingsPayload,
  MissingStrategy,
} from '@/lib/types'

const SCORING_OPTIONS: Array<{ value: AnalysisScoring; label: string }> = [
  { value: 'robust', label: '稳健标准分（推荐）' },
  { value: 'percentile', label: '名次百分位' },
  { value: 'relative', label: '相对榜首分' },
]

const MISSING_OPTIONS: Array<{ value: MissingStrategy; label: string }> = [
  { value: 'bayes', label: '经验贝叶斯收缩（推荐）' },
  { value: 'renormalize', label: '按已覆盖权重折算' },
  { value: 'zero', label: '缺失记 0 分' },
  { value: 'fixed', label: '缺失按固定分计入' },
  { value: 'exclude', label: '仅完整覆盖模型入榜' },
]

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100)
}

function toDrafts(weights: Record<string, number>, benchmarks: AnalysisSettingsBenchmark[]) {
  const drafts: Record<string, string> = {}
  for (const benchmark of benchmarks) {
    drafts[benchmark.id] = formatNumber(weights[benchmark.id] ?? benchmark.default_weight_pct)
  }
  return drafts
}

function parseNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return 0
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

interface AnalysisSettingsEditorProps {
  payload: AnalysisSettingsPayload
  submitLabel?: string
  onSaved?: () => void
  className?: string
}

export function AnalysisSettingsEditor({
  payload,
  submitLabel = '保存设置',
  onSaved,
  className,
}: AnalysisSettingsEditorProps) {
  const { saveAnalysisSettings } = useApp()
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    toDrafts(payload.current.weights, payload.benchmarks),
  )
  const [scoring, setScoring] = useState<AnalysisScoring>(payload.current.scoring)
  const [missingStrategy, setMissingStrategy] = useState<MissingStrategy>(
    payload.current.missing_strategy,
  )
  const [missingScore, setMissingScore] = useState(formatNumber(payload.current.missing_score))
  const [priorWeight, setPriorWeight] = useState(
    formatNumber(payload.current.bayes_prior_weight),
  )
  const [confThreshold, setConfThreshold] = useState(
    formatNumber(payload.current.bayes_conf_threshold),
  )
  const [penaltyMax, setPenaltyMax] = useState(formatNumber(payload.current.bayes_penalty_max))
  const [tieTolerance, setTieTolerance] = useState(formatNumber(payload.current.tie_tolerance))
  const [tieOrder, setTieOrder] = useState<'dominance' | 'score'>(
    payload.current.dominance_tiebreak ? 'dominance' : 'score',
  )
  const [minBenchmarks, setMinBenchmarks] = useState(String(payload.current.min_benchmarks))
  const [minWeightPct, setMinWeightPct] = useState(formatNumber(payload.current.min_weight_pct))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setDrafts(toDrafts(payload.current.weights, payload.benchmarks))
    setScoring(payload.current.scoring)
    setMissingStrategy(payload.current.missing_strategy)
    setMissingScore(formatNumber(payload.current.missing_score))
    setPriorWeight(formatNumber(payload.current.bayes_prior_weight))
    setConfThreshold(formatNumber(payload.current.bayes_conf_threshold))
    setPenaltyMax(formatNumber(payload.current.bayes_penalty_max))
    setTieTolerance(formatNumber(payload.current.tie_tolerance))
    setTieOrder(payload.current.dominance_tiebreak ? 'dominance' : 'score')
    setMinBenchmarks(String(payload.current.min_benchmarks))
    setMinWeightPct(formatNumber(payload.current.min_weight_pct))
    setError(null)
  }, [payload])

  const totalWeight = useMemo(
    () =>
      payload.benchmarks.reduce((sum, benchmark) => {
        const value = parseNumber(drafts[benchmark.id] ?? '')
        return sum + (value != null && value > 0 ? value : 0)
      }, 0),
    [drafts, payload.benchmarks],
  )

  function applyDefaults() {
    setDrafts(toDrafts(payload.defaults.weights, payload.benchmarks))
    setScoring(payload.defaults.scoring)
    setMissingStrategy(payload.defaults.missing_strategy)
    setMissingScore(formatNumber(payload.defaults.missing_score))
    setPriorWeight(formatNumber(payload.defaults.bayes_prior_weight))
    setConfThreshold(formatNumber(payload.defaults.bayes_conf_threshold))
    setPenaltyMax(formatNumber(payload.defaults.bayes_penalty_max))
    setTieTolerance(formatNumber(payload.defaults.tie_tolerance))
    setTieOrder(payload.defaults.dominance_tiebreak ? 'dominance' : 'score')
    setMinBenchmarks(String(payload.defaults.min_benchmarks))
    setMinWeightPct(formatNumber(payload.defaults.min_weight_pct))
    setError(null)
  }

  function applyEqualWeights() {
    const count = payload.benchmarks.length
    if (count === 0) return
    const equal = Math.round((100 / count) * 100) / 100
    setDrafts(
      Object.fromEntries(payload.benchmarks.map((benchmark) => [benchmark.id, formatNumber(equal)])),
    )
    setError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const weights: Record<string, number> = {}
    for (const benchmark of payload.benchmarks) {
      const value = parseNumber(drafts[benchmark.id] ?? '')
      if (value == null || value < 0) {
        setError(`榜单「${benchmark.name}」的权重需要是非负数字`)
        return
      }
      weights[benchmark.id] = value
    }
    if (Object.values(weights).every((value) => value <= 0)) {
      setError('至少需要给一个榜单设置大于 0 的权重')
      return
    }
    const parsedMissingScore = parseNumber(missingScore)
    if (parsedMissingScore == null || parsedMissingScore < 0 || parsedMissingScore > 100) {
      setError('缺失项分数需要在 0 到 100 之间')
      return
    }
    const parsedPriorWeight = parseNumber(priorWeight)
    if (parsedPriorWeight == null || parsedPriorWeight < 0 || parsedPriorWeight > 100) {
      setError('先验权重需要在 0 到 100 之间')
      return
    }
    const parsedConfThreshold = parseNumber(confThreshold)
    if (parsedConfThreshold == null || parsedConfThreshold < 1 || parsedConfThreshold > 100) {
      setError('置信阈值需要在 1% 到 100% 之间')
      return
    }
    const parsedPenaltyMax = parseNumber(penaltyMax)
    if (parsedPenaltyMax == null || parsedPenaltyMax < 0 || parsedPenaltyMax > 100) {
      setError('低覆盖惩罚上限需要在 0 到 100 分之间')
      return
    }
    const parsedTieTolerance = parseNumber(tieTolerance)
    if (parsedTieTolerance == null || parsedTieTolerance < 0 || parsedTieTolerance > 10) {
      setError('同档容差需要在 0 到 10 分之间')
      return
    }
    const parsedMinBenchmarks = Number(minBenchmarks)
    if (!Number.isInteger(parsedMinBenchmarks) || parsedMinBenchmarks < 1) {
      setError('最少覆盖榜单数需要是大于 0 的整数')
      return
    }
    const parsedMinWeight = parseNumber(minWeightPct)
    if (parsedMinWeight == null || parsedMinWeight < 0 || parsedMinWeight > 100) {
      setError('最低权重覆盖率需要在 0 到 100% 之间')
      return
    }

    const settings: AnalysisSettings = {
      weights,
      scoring,
      missing_strategy: missingStrategy,
      missing_score: parsedMissingScore,
      bayes_prior_weight: parsedPriorWeight,
      bayes_conf_threshold: parsedConfThreshold,
      bayes_penalty_max: parsedPenaltyMax,
      tie_tolerance: parsedTieTolerance,
      dominance_tiebreak: tieOrder === 'dominance',
      min_benchmarks: parsedMinBenchmarks,
      min_weight_pct: parsedMinWeight,
    }
    setSaving(true)
    const result = await saveAnalysisSettings(settings)
    setSaving(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    onSaved?.()
  }

  const totalIsNormalized = Math.abs(totalWeight - 100) < 0.05

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className={cn('space-y-4', className)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            计分方式
            <InfoHint size="sm" label="计分方式说明">
              稳健标准分（推荐）以每张榜的中位数为中心、1.4826×MAD 为尺度，换算为 50 + 15×z
              并截断在 ±3 个稳健标准差；名次百分位按名次换算；相对榜首分用该榜最高分归一。
            </InfoHint>
          </label>
          <Select value={scoring} onValueChange={(value) => setScoring(value as AnalysisScoring)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCORING_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            缺失成绩处理
            <InfoHint size="sm" label="缺失成绩处理说明">
              模型没有某个精选榜成绩时：推荐按经验贝叶斯向全榜中位基线收缩并按覆盖率惩罚；也可以不补分也不计入分母，或按
              0 分、固定分计入全部权重，或直接不允许进入总排行榜。
            </InfoHint>
          </label>
          <Select
            value={missingStrategy}
            onValueChange={(value) => setMissingStrategy(value as MissingStrategy)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MISSING_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {missingStrategy === 'fixed' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
              缺失项分数
              <InfoHint size="sm" label="缺失项分数说明">
                0 到 100 之间的保守分，会乘以缺失榜的权重计入总权重。
              </InfoHint>
            </label>
            <div className="relative">
              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                value={missingScore}
                onChange={(event) => setMissingScore(event.target.value)}
                className="h-9 pr-8 text-[13px]"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
                分
              </span>
            </div>
          </div>
        </div>
      )}

      {missingStrategy === 'bayes' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
              先验权重
              <InfoHint size="sm" label="先验权重说明">
                缺失项向各榜中位数基线收缩的伪权重，相对七榜总权重 100。越大越保守。
              </InfoHint>
            </label>
            <Input
              type="number"
              min={0}
              max={100}
              step={1}
              value={priorWeight}
              onChange={(event) => setPriorWeight(event.target.value)}
              className="h-9 text-[13px]"
            />
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
              置信阈值
              <InfoHint size="sm" label="置信阈值说明">
                权重覆盖率低于此值时，按缺口比例的平方扣分；覆盖率达到阈值则不扣分。
              </InfoHint>
            </label>
            <div className="relative">
              <Input
                type="number"
                min={1}
                max={100}
                step={1}
                value={confThreshold}
                onChange={(event) => setConfThreshold(event.target.value)}
                className="h-9 pr-8 text-[13px]"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
                %
              </span>
            </div>
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
              惩罚上限
              <InfoHint size="sm" label="惩罚上限说明">
                覆盖率极低时最多扣多少分，实际扣分 = 上限 × 缺口²。
              </InfoHint>
            </label>
            <div className="relative">
              <Input
                type="number"
                min={0}
                max={100}
                step={1}
                value={penaltyMax}
                onChange={(event) => setPenaltyMax(event.target.value)}
                className="h-9 pr-8 text-[13px]"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
                分
              </span>
            </div>
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            各榜权重
            <InfoHint size="sm" label="权重说明">
              系统推荐配比已预先填好。直接修改百分比即可，保存时会按比例归一化为 100%。
            </InfoHint>
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={applyEqualWeights}
              disabled={saving}
              className="h-7 gap-1 px-2 text-[11px]"
            >
              <Scale className="size-3" />
              全部等权
            </Button>
            <Badge variant={totalIsNormalized ? 'soft' : 'warning'} size="sm" className="tnum">
              合计 {formatNumber(totalWeight)}%{totalIsNormalized ? '' : ' · 保存时归一化'}
            </Badge>
          </div>
        </div>
        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
          {payload.benchmarks.map((benchmark) => {
            const Icon = resolveIcon(benchmark.category_icon)
            return (
              <div
                key={benchmark.id}
                className="flex min-w-0 items-center gap-2.5 rounded-[16px] bg-foreground/[0.028] px-3 py-2"
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-[10px]"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${benchmark.color} 14%, var(--card))`,
                    color: benchmark.color,
                  }}
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="truncate text-[12.5px] font-medium">{benchmark.name}</span>
                    <InfoHint size="sm" label={`${benchmark.name}说明`}>
                      {benchmark.rationale || benchmark.description}
                    </InfoHint>
                  </div>
                </div>
                <span className="tnum hidden shrink-0 text-[10.5px] text-muted-foreground lg:inline">
                  推荐 {formatNumber(benchmark.default_weight_pct)}%
                </span>
                <div className="relative w-[86px] shrink-0">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={drafts[benchmark.id] ?? ''}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [benchmark.id]: event.target.value,
                      }))
                    }
                    aria-label={`${benchmark.name} 权重`}
                    className="h-8 pr-6 text-right font-mono text-[12px]"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[10.5px] text-muted-foreground">
                    %
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            同档容差
            <InfoHint size="sm" label="同档容差说明">
              综合分相差小于此值的模型视为同档；填 0 则关闭同档处理，按精确分数区分名次。
            </InfoHint>
          </label>
          <div className="relative">
            <Input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={tieTolerance}
              onChange={(event) => setTieTolerance(event.target.value)}
              className="h-9 pr-8 text-[13px]"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
              分
            </span>
          </div>
        </div>
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            同档内排序
            <InfoHint size="sm" label="同档内排序说明">
              共同榜单优势优先：同档内，若模型在双方共同参加的每一项榜单上都严格更高，就排在前面；其余按综合分、覆盖与共同榜单净胜排序。
            </InfoHint>
          </label>
          <Select
            value={tieOrder}
            onValueChange={(value) => setTieOrder(value as 'dominance' | 'score')}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="dominance">共同榜单优势优先（推荐）</SelectItem>
              <SelectItem value="score">综合分与覆盖优先</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            入榜门槛 · 最少覆盖榜数
            <InfoHint size="sm" label="最少覆盖榜数说明">
              覆盖的精选榜单少于这个数量的模型，不进入总排行榜。
            </InfoHint>
          </label>
          <Input
            type="number"
            min={1}
            max={payload.benchmarks.length}
            step={1}
            value={minBenchmarks}
            onChange={(event) => setMinBenchmarks(event.target.value)}
            className="h-9 text-[13px]"
          />
        </div>
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            入榜门槛 · 最低权重覆盖率
            <InfoHint size="sm" label="最低权重覆盖率说明">
              所覆盖榜单的权重合计占总权重的比例低于此值时，模型不进入总排行榜。
            </InfoHint>
          </label>
          <div className="relative">
            <Input
              type="number"
              min={0}
              max={100}
              step={1}
              value={minWeightPct}
              onChange={(event) => setMinWeightPct(event.target.value)}
              className="h-9 pr-8 text-[13px]"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-muted-foreground">
              %
            </span>
          </div>
        </div>
      </div>

      {error && (
        <p className="rounded-[12px] bg-destructive/10 px-3 py-2 text-[12px] leading-relaxed text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={applyDefaults} disabled={saving}>
          <RotateCcw />
          恢复推荐配置
        </Button>
        <Button type="submit" size="sm" disabled={saving}>
          <Save />
          {saving ? '保存中…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
