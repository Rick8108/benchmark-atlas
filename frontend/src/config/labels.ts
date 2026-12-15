export const COST_UNIT_LABELS: Record<string, string> = {
  per_task: '单题成本',
  per_test: '单题测试成本',
  per_prompt: '单 Prompt 成本',
  per_generation: '单次生成成本',
  per_eval: '单次评测成本',
  full_suite: '整套评测成本',
  total: '整套评测成本',
}

export const COST_UNIT_SHORT: Record<string, string> = {
  per_task: '/题',
  per_test: '/测试',
  per_prompt: '/Prompt',
  per_generation: '/次',
  per_eval: '/次评测',
  full_suite: '/整套',
  total: '/整套',
}

export const SOURCE_KIND_LABELS: Record<string, string> = {
  benchmarks: '榜单来源',
  usage: '生态用量',
}

export const RUN_KIND_LABELS: Record<string, string> = {
  manual: '手动全量',
  scheduled: '定时全量',
  source: '单源同步',
}

export const HEALTH_LABELS: Record<string, string> = {
  ok: '运行正常',
  syncing: '同步中',
  error: '抓取异常',
  idle: '等待首次抓取',
  disabled: '已停用',
  partial: '部分成功',
}

export const RUN_STATUS_LABELS: Record<string, string> = {
  ok: '成功',
  partial: '部分成功',
  error: '失败',
}

export interface ExtraMetricSpec {
  label: string
  kind: 'number' | 'percent' | 'usd' | 'seconds' | 'compact'
  suffix?: string
}

/** Human labels for benchmark-specific extra metrics stored in `row.extra`. */
export const EXTRA_METRICS: Record<string, ExtraMetricSpec> = {
  elo: { label: 'Elo', kind: 'number' },
  battles: { label: '对战数', kind: 'compact' },
  wins: { label: '胜场', kind: 'compact' },
  losses: { label: '负场', kind: 'compact' },
  bt_std_err: { label: 'Elo 标准误', kind: 'number' },
  avg_generation_time_ms: { label: '平均生成耗时', kind: 'seconds' },
  avg_cost_usd: { label: '平均成本', kind: 'usd' },
  consistency: { label: '一致性', kind: 'percent' },
  cost_run_usd: { label: '整轮成本', kind: 'usd' },
  penalty: { label: '一致性惩罚', kind: 'number' },
  ci_low: { label: 'CI 下界', kind: 'number' },
  ci_high: { label: 'CI 上界', kind: 'number' },
  ci_width: { label: 'CI 宽度', kind: 'number' },
  accuracy_se: { label: '标准误', kind: 'number' },
  partial_score: { label: '部分得分', kind: 'percent' },
  win_tie_rate: { label: '胜 + 平率', kind: 'percent' },
  runtime_seconds: { label: '整套运行耗时', kind: 'seconds' },
  step_budget: { label: '步数预算', kind: 'number' },
  steps_per_task: { label: '单题步数', kind: 'number' },
  pass_at_4: { label: 'Pass@4', kind: 'percent' },
  pass_at_1: { label: 'Pass@1', kind: 'percent' },
  laravel_code_quality: { label: 'Laravel 质量', kind: 'number' },
  react_ts_code_quality: { label: 'React-TS 质量', kind: 'number' },
  bug_finding_test: { label: 'Bug 发现', kind: 'number' },
  python_code_quality: { label: 'Python 质量', kind: 'number' },
  improve_speed: { label: '迭代速度', kind: 'number' },
  edge_case_testing: { label: '边界用例', kind: 'number' },
  long_agentic: { label: '长程 Agent', kind: 'number' },
  reasoning: { label: '推理', kind: 'number' },
  coding: { label: '编程', kind: 'number' },
  browser: { label: '浏览器', kind: 'number' },
  data_analysis: { label: '数据分析', kind: 'number' },
  research: { label: '研究', kind: 'number' },
  design: { label: '设计', kind: 'number' },
}

/** Extra keys we surface as compact chips inside leaderboard tables, in priority order. */
export const TABLE_EXTRA_KEYS = ['elo', 'consistency', 'partial_score', 'pass_at_4']
