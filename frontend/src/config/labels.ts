import { currentLocale, pick, type Locale } from '@/lib/i18n'

interface BilingualLabel {
  zh: string
  en: string
}

function label(map: Record<string, BilingualLabel>, key: string, locale: Locale): string {
  const entry = map[key]
  if (!entry) return ''
  return locale === 'en' ? entry.en : entry.zh
}

export const COST_UNIT_LABELS: Record<string, BilingualLabel> = {
  per_task: { zh: '单题成本', en: 'Per-task cost' },
  per_test: { zh: '单题测试成本', en: 'Per-test cost' },
  per_prompt: { zh: '单 Prompt 成本', en: 'Per-prompt cost' },
  per_generation: { zh: '单次生成成本', en: 'Per-generation cost' },
  per_eval: { zh: '单次评测成本', en: 'Per-evaluation cost' },
  full_suite: { zh: '整套评测成本', en: 'Full-suite cost' },
  total: { zh: '整套评测成本', en: 'Full-suite cost' },
}

export const COST_UNIT_SHORT: Record<string, BilingualLabel> = {
  per_task: { zh: '/题', en: '/task' },
  per_test: { zh: '/测试', en: '/test' },
  per_prompt: { zh: '/Prompt', en: '/prompt' },
  per_generation: { zh: '/次', en: '/gen' },
  per_eval: { zh: '/次评测', en: '/eval' },
  full_suite: { zh: '/整套', en: '/suite' },
  total: { zh: '/整套', en: '/suite' },
}

export const SOURCE_KIND_LABELS: Record<string, BilingualLabel> = {
  benchmarks: { zh: '榜单来源', en: 'Leaderboard source' },
  usage: { zh: '生态用量', en: 'Ecosystem usage' },
}

export const RUN_KIND_LABELS: Record<string, BilingualLabel> = {
  manual: { zh: '手动全量', en: 'Manual full sync' },
  scheduled: { zh: '定时全量', en: 'Scheduled full sync' },
  source: { zh: '单源同步', en: 'Single-source sync' },
}

export const HEALTH_LABELS: Record<string, BilingualLabel> = {
  ok: { zh: '运行正常', en: 'Healthy' },
  syncing: { zh: '同步中', en: 'Syncing' },
  error: { zh: '抓取异常', en: 'Fetch error' },
  idle: { zh: '等待首次抓取', en: 'Awaiting first fetch' },
  disabled: { zh: '已停用', en: 'Disabled' },
  partial: { zh: '部分成功', en: 'Partial' },
}

export const RUN_STATUS_LABELS: Record<string, BilingualLabel> = {
  ok: { zh: '成功', en: 'Succeeded' },
  partial: { zh: '部分成功', en: 'Partial' },
  error: { zh: '失败', en: 'Failed' },
}

export function costUnitLabel(key: string, locale: Locale = currentLocale()): string {
  return label(COST_UNIT_LABELS, key, locale)
}

export function costUnitShort(key: string, locale: Locale = currentLocale()): string {
  return label(COST_UNIT_SHORT, key, locale)
}

export function sourceKindLabel(key: string, locale: Locale = currentLocale()): string {
  return label(SOURCE_KIND_LABELS, key, locale) || key
}

export function runKindLabel(key: string, locale: Locale = currentLocale()): string {
  return label(RUN_KIND_LABELS, key, locale) || key
}

export function healthLabel(key: string, locale: Locale = currentLocale()): string {
  return label(HEALTH_LABELS, key, locale) || key
}

export function runStatusLabel(key: string, locale: Locale = currentLocale()): string {
  return label(RUN_STATUS_LABELS, key, locale) || key
}

export interface ExtraMetricSpec {
  label: string
  labelEn: string
  kind: 'number' | 'percent' | 'usd' | 'seconds' | 'compact'
  suffix?: string
}

/** Human labels for benchmark-specific extra metrics stored in `row.extra`. */
export const EXTRA_METRICS: Record<string, ExtraMetricSpec> = {
  elo: { label: 'Elo', labelEn: 'Elo', kind: 'number' },
  battles: { label: '对战数', labelEn: 'Battles', kind: 'compact' },
  wins: { label: '胜场', labelEn: 'Wins', kind: 'compact' },
  losses: { label: '负场', labelEn: 'Losses', kind: 'compact' },
  bt_std_err: { label: 'Elo 标准误', labelEn: 'Elo std error', kind: 'number' },
  avg_generation_time_ms: { label: '平均生成耗时', labelEn: 'Avg generation time', kind: 'seconds' },
  avg_cost_usd: { label: '平均成本', labelEn: 'Avg cost', kind: 'usd' },
  consistency: { label: '一致性', labelEn: 'Consistency', kind: 'percent' },
  cost_run_usd: { label: '整轮成本', labelEn: 'Full-run cost', kind: 'usd' },
  penalty: { label: '一致性惩罚', labelEn: 'Consistency penalty', kind: 'number' },
  ci_low: { label: 'CI 下界', labelEn: 'CI lower', kind: 'number' },
  ci_high: { label: 'CI 上界', labelEn: 'CI upper', kind: 'number' },
  ci_width: { label: 'CI 宽度', labelEn: 'CI width', kind: 'number' },
  accuracy_se: { label: '标准误', labelEn: 'Standard error', kind: 'number' },
  partial_score: { label: '部分得分', labelEn: 'Partial score', kind: 'percent' },
  win_tie_rate: { label: '胜 + 平率', labelEn: 'Win + tie rate', kind: 'percent' },
  runtime_seconds: { label: '整套运行耗时', labelEn: 'Full-suite runtime', kind: 'seconds' },
  step_budget: { label: '步数预算', labelEn: 'Step budget', kind: 'number' },
  steps_per_task: { label: '单题步数', labelEn: 'Steps per task', kind: 'number' },
  pass_at_4: { label: 'Pass@4', labelEn: 'Pass@4', kind: 'percent' },
  pass_at_1: { label: 'Pass@1', labelEn: 'Pass@1', kind: 'percent' },
  laravel_code_quality: { label: 'Laravel 质量', labelEn: 'Laravel quality', kind: 'number' },
  react_ts_code_quality: { label: 'React-TS 质量', labelEn: 'React-TS quality', kind: 'number' },
  bug_finding_test: { label: 'Bug 发现', labelEn: 'Bug finding', kind: 'number' },
  python_code_quality: { label: 'Python 质量', labelEn: 'Python quality', kind: 'number' },
  improve_speed: { label: '迭代速度', labelEn: 'Iteration speed', kind: 'number' },
  edge_case_testing: { label: '边界用例', labelEn: 'Edge cases', kind: 'number' },
  long_agentic: { label: '长程 Agent', labelEn: 'Long agentic', kind: 'number' },
  reasoning: { label: '推理', labelEn: 'Reasoning', kind: 'number' },
  coding: { label: '编程', labelEn: 'Coding', kind: 'number' },
  browser: { label: '浏览器', labelEn: 'Browser', kind: 'number' },
  data_analysis: { label: '数据分析', labelEn: 'Data analysis', kind: 'number' },
  research: { label: '研究', labelEn: 'Research', kind: 'number' },
  design: { label: '设计', labelEn: 'Design', kind: 'number' },
}

export function extraMetricLabel(key: string, locale: Locale = currentLocale()): string {
  const spec = EXTRA_METRICS[key]
  if (!spec) return key.replace(/_/g, ' ')
  return pick(spec.label, spec.labelEn, locale)
}

/** Extra keys we surface as compact chips inside leaderboard tables, in priority order. */
export const TABLE_EXTRA_KEYS = ['elo', 'consistency', 'partial_score', 'pass_at_4']
