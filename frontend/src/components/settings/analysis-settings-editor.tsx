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
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type {
  AnalysisScoring,
  AnalysisSettings,
  AnalysisSettingsBenchmark,
  AnalysisSettingsPayload,
  MissingStrategy,
} from '@/lib/types'

const SCORING_OPTIONS: Array<{ value: AnalysisScoring; label: string; labelEn: string }> = [
  { value: 'robust', label: '稳健标准分（推荐）', labelEn: 'Robust standard score (recommended)' },
  { value: 'percentile', label: '名次百分位', labelEn: 'Rank percentile' },
  { value: 'relative', label: '相对榜首分', labelEn: 'Relative to leader' },
]

const MISSING_OPTIONS: Array<{ value: MissingStrategy; label: string; labelEn: string }> = [
  { value: 'bayes', label: '经验贝叶斯收缩（推荐）', labelEn: 'Empirical-Bayes shrinkage (recommended)' },
  { value: 'renormalize', label: '按已覆盖权重折算', labelEn: 'Renormalize over covered weight' },
  { value: 'zero', label: '缺失记 0 分', labelEn: 'Missing = 0' },
  { value: 'fixed', label: '缺失按固定分计入', labelEn: 'Missing = fixed score' },
  { value: 'exclude', label: '仅完整覆盖模型入榜', labelEn: 'Only fully covered models qualify' },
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
  submitLabel,
  onSaved,
  className,
}: AnalysisSettingsEditorProps) {
  const { saveAnalysisSettings } = useApp()
  const { t } = useI18n()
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
        setError(
          t(
            `榜单「${benchmark.name}」的权重需要是非负数字`,
            `Weight for “${benchmark.name}” must be a non-negative number`,
          ),
        )
        return
      }
      weights[benchmark.id] = value
    }
    if (Object.values(weights).every((value) => value <= 0)) {
      setError(t('至少需要给一个榜单设置大于 0 的权重', 'At least one benchmark needs a weight greater than 0'))
      return
    }
    const parsedMissingScore = parseNumber(missingScore)
    if (parsedMissingScore == null || parsedMissingScore < 0 || parsedMissingScore > 100) {
      setError(t('缺失项分数需要在 0 到 100 之间', 'Missing score must be between 0 and 100'))
      return
    }
    const parsedPriorWeight = parseNumber(priorWeight)
    if (parsedPriorWeight == null || parsedPriorWeight < 0 || parsedPriorWeight > 100) {
      setError(t('先验权重需要在 0 到 100 之间', 'Prior weight must be between 0 and 100'))
      return
    }
    const parsedConfThreshold = parseNumber(confThreshold)
    if (parsedConfThreshold == null || parsedConfThreshold < 1 || parsedConfThreshold > 100) {
      setError(t('置信阈值需要在 1% 到 100% 之间', 'Confidence threshold must be between 1% and 100%'))
      return
    }
    const parsedPenaltyMax = parseNumber(penaltyMax)
    if (parsedPenaltyMax == null || parsedPenaltyMax < 0 || parsedPenaltyMax > 100) {
      setError(t('低覆盖惩罚上限需要在 0 到 100 分之间', 'Sparse-coverage penalty cap must be between 0 and 100 points'))
      return
    }
    const parsedTieTolerance = parseNumber(tieTolerance)
    if (parsedTieTolerance == null || parsedTieTolerance < 0 || parsedTieTolerance > 10) {
      setError(t('同档容差需要在 0 到 10 分之间', 'Tie tolerance must be between 0 and 10 points'))
      return
    }
    const parsedMinBenchmarks = Number(minBenchmarks)
    if (!Number.isInteger(parsedMinBenchmarks) || parsedMinBenchmarks < 1) {
      setError(t('最少覆盖榜单数需要是大于 0 的整数', 'Minimum benchmark coverage must be an integer greater than 0'))
      return
    }
    const parsedMinWeight = parseNumber(minWeightPct)
    if (parsedMinWeight == null || parsedMinWeight < 0 || parsedMinWeight > 100) {
      setError(t('最低权重覆盖率需要在 0 到 100% 之间', 'Minimum weight coverage must be between 0% and 100%'))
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
  const resolvedSubmitLabel = submitLabel ?? t('保存设置', 'Save settings')

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className={cn('space-y-4', className)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            {t('计分方式', 'Scoring method')}
            <InfoHint size="sm" label={t('计分方式说明', 'Scoring method details')}>
              {t(
                '稳健标准分（推荐）以每张榜的中位数为中心、1.4826×MAD 为尺度，换算为 50 + 15×z 并截断在 ±3 个稳健标准差；名次百分位按名次换算；相对榜首分用该榜最高分归一。',
                'Robust standard score (recommended) centers each leaderboard on its median with a 1.4826×MAD scale, mapping to 50 + 15×z and clipping at ±3 robust sigmas. Rank percentile maps by rank; relative-to-leader normalizes by the benchmark top score.',
              )}
            </InfoHint>
          </label>
          <Select value={scoring} onValueChange={(value) => setScoring(value as AnalysisScoring)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SCORING_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {t(option.label, option.labelEn)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            {t('缺失成绩处理', 'Missing-score handling')}
            <InfoHint size="sm" label={t('缺失成绩处理说明', 'Missing-score handling details')}>
              {t(
                '模型没有某个精选榜成绩时：推荐按经验贝叶斯向全榜中位基线收缩并按覆盖率惩罚；也可以不补分也不计入分母，或按 0 分、固定分计入全部权重，或直接不允许进入总排行榜。',
                'When a model lacks a selected benchmark: empirical-Bayes shrinkage (recommended) pulls it toward the median baseline and penalizes low coverage. Alternatives include renormalizing over covered weight, counting 0 or a fixed score across all weights, or requiring full coverage.',
              )}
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
                  {t(option.label, option.labelEn)}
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
              {t('缺失项分数', 'Missing score')}
              <InfoHint size="sm" label={t('缺失项分数说明', 'Missing score details')}>
                {t(
                  '0 到 100 之间的保守分，会乘以缺失榜的权重计入总权重。',
                  'A conservative score from 0 to 100, applied with the weight of each missing benchmark.',
                )}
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
                {t('分', 'pts')}
              </span>
            </div>
          </div>
        </div>
      )}

      {missingStrategy === 'bayes' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
              {t('先验权重', 'Prior weight')}
              <InfoHint size="sm" label={t('先验权重说明', 'Prior weight details')}>
                {t(
                  '缺失项向各榜中位数基线收缩的伪权重，相对七榜总权重 100。越大越保守。',
                  'Pseudo-weight pulling missing entries toward each benchmark median baseline, relative to 100 total weight. Larger is more conservative.',
                )}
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
              {t('置信阈值', 'Confidence threshold')}
              <InfoHint size="sm" label={t('置信阈值说明', 'Confidence threshold details')}>
                {t(
                  '权重覆盖率低于此值时，按缺口比例的平方扣分；覆盖率达到阈值则不扣分。',
                  'Below this weight coverage, a quadratic penalty applies based on the shortfall; at or above it there is no penalty.',
                )}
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
              {t('惩罚上限', 'Penalty cap')}
              <InfoHint size="sm" label={t('惩罚上限说明', 'Penalty cap details')}>
                {t(
                  '覆盖率极低时最多扣多少分，实际扣分 = 上限 × 缺口²。',
                  'Maximum deduction at very low coverage. Actual deduction = cap × shortfall².',
                )}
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
                {t('分', 'pts')}
              </span>
            </div>
          </div>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            {t('各榜权重', 'Benchmark weights')}
            <InfoHint size="sm" label={t('权重说明', 'Weights details')}>
              {t(
                '系统推荐配比已预先填好。直接修改百分比即可，保存时会按比例归一化为 100%。',
                'Recommended weights are pre-filled. Edit percentages directly; saving normalizes them to 100%.',
              )}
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
              {t('全部等权', 'Equal weights')}
            </Button>
            <Badge variant={totalIsNormalized ? 'soft' : 'warning'} size="sm" className="tnum">
              {t(`合计 ${formatNumber(totalWeight)}%`, `Total ${formatNumber(totalWeight)}%`)}
              {totalIsNormalized ? '' : t(' · 保存时归一化', ' · normalized on save')}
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
                    <InfoHint size="sm" label={t(`${benchmark.name}说明`, `${benchmark.name} details`)}>
                      {benchmark.rationale || benchmark.description}
                    </InfoHint>
                  </div>
                </div>
                <span className="tnum hidden shrink-0 text-[10.5px] text-muted-foreground lg:inline">
                  {t(`推荐 ${formatNumber(benchmark.default_weight_pct)}%`, `Default ${formatNumber(benchmark.default_weight_pct)}%`)}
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
                    aria-label={t(`${benchmark.name} 权重`, `${benchmark.name} weight`)}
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
            {t('同档容差', 'Tie tolerance')}
            <InfoHint size="sm" label={t('同档容差说明', 'Tie tolerance details')}>
              {t(
                '综合分相差小于此值的模型视为同档；填 0 则关闭同档处理，按精确分数区分名次。',
                'Models whose composite scores differ by less than this share a tier. Set 0 to disable tiers and rank by exact score.',
              )}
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
              {t('分', 'pts')}
            </span>
          </div>
        </div>
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            {t('同档内排序', 'Ordering within a tier')}
            <InfoHint size="sm" label={t('同档内排序说明', 'Within-tier ordering details')}>
              {t(
                '共同榜单优势优先：同档内，若模型在双方共同参加的每一项榜单上都严格更高，就排在前面；其余按综合分、覆盖与共同榜单净胜排序。',
                'Shared-benchmark dominance first: within a tier, a model that is strictly higher on every benchmark both models took ranks first; otherwise sort by composite score, coverage and shared-benchmark pair balance.',
              )}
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
              <SelectItem value="dominance">{t('共同榜单优势优先（推荐）', 'Shared-benchmark dominance first (recommended)')}</SelectItem>
              <SelectItem value="score">{t('综合分与覆盖优先', 'Composite score and coverage first')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="flex items-center gap-1 text-[12px] font-medium text-foreground">
            {t('入榜门槛 · 最少覆盖榜数', 'Qualification · minimum benchmarks')}
            <InfoHint size="sm" label={t('最少覆盖榜数说明', 'Minimum benchmark coverage details')}>
              {t(
                '覆盖的精选榜单少于这个数量的模型，不进入总排行榜。',
                'Models covering fewer selected benchmarks than this do not enter the overall leaderboard.',
              )}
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
            {t('入榜门槛 · 最低权重覆盖率', 'Qualification · minimum weight coverage')}
            <InfoHint size="sm" label={t('最低权重覆盖率说明', 'Minimum weight coverage details')}>
              {t(
                '所覆盖榜单的权重合计占总权重的比例低于此值时，模型不进入总排行榜。',
                'Models whose covered benchmark weight falls below this share of total weight do not enter the overall leaderboard.',
              )}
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
          {t('恢复推荐配置', 'Restore recommended')}
        </Button>
        <Button type="submit" size="sm" disabled={saving}>
          <Save />
          {saving ? t('保存中…', 'Saving…') : resolvedSubmitLabel}
        </Button>
      </div>
    </form>
  )
}
