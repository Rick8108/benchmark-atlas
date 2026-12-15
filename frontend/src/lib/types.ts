export type SourceKind = 'benchmarks' | 'usage'

export interface AppMeta {
  name: string
  short_name: string
  tagline: string
  description: string
  version: string
  attribution: string
}

export interface CategoryConfig {
  id: string
  name: string
  description: string
  color: string
  icon: string
}

export interface OverviewConfig {
  spotlight_model_ids: string[]
  compare_defaults: string[]
  hero_benchmark_ids: string[]
}

export interface MetaPayload {
  app: AppMeta
  categories: CategoryConfig[]
  refresh_minutes: number
  overview: OverviewConfig
}

export interface TopModelRef {
  model_id: string
  model_name: string
  score: number
}

export interface ScoreRow {
  rank: number
  source_rank?: number
  model_id: string
  model_name: string
  raw_id?: string
  organization: string | null
  score: number
  normalized: number
  delta: number | null
  rank_delta: number | null
  is_new: boolean
  cost_usd: number | null
  cost_unit: string | null
  tokens: number | null
  duration_seconds: number | null
  harness: string | null
  effort: string | null
  release_date: string | null
  is_open: boolean | null
  extra: Record<string, number>
  note: string | null
  source_url: string | null
}

export interface Benchmark {
  id: string
  name: string
  short_name: string
  description: string
  category: string
  source_id: string
  source_name: string
  publisher: string
  homepage: string
  score_label: string
  unit: string
  score_max: number | null
  higher_is_better: boolean
  featured: boolean
  tags: string[]
  license: string | null
  fetched_at: string
  updated_at: string | null
  row_count: number
  top_model: TopModelRef | null
  notes: string[]
}

export interface BenchmarkData {
  benchmark: Benchmark
  rows: ScoreRow[]
}

export interface RowPreview {
  rank: number
  model_id: string
  model_name: string
  organization: string | null
  score: number
  normalized: number
  unit: string
  delta: number | null
  is_open: boolean | null
  cost_usd: number | null
  cost_unit: string | null
}

export interface BenchmarkSummary {
  id: string
  name: string
  short_name: string
  description: string
  category: string
  source_id: string
  source_name: string
  publisher: string
  homepage: string
  score_label: string
  unit: string
  score_max: number | null
  featured: boolean
  tags: string[]
  license: string | null
  fetched_at: string
  updated_at: string | null
  row_count: number
  top_model: TopModelRef | null
  top_rows: RowPreview[]
  notes: string[]
}

export interface ModelScore {
  benchmark_id: string
  benchmark_name: string
  benchmark_short: string
  category: string
  source_id: string
  source_name: string
  rank: number
  score: number
  unit: string
  score_label: string
  normalized: number
  cost_usd: number | null
  cost_unit: string | null
  harness: string | null
  effort: string | null
  is_open: boolean | null
  release_date: string | null
  is_new: boolean
  delta: number | null
  rank_delta: number | null
}

export interface ModelProfile {
  id: string
  name: string
  organization: string | null
  is_open: boolean | null
  country: string | null
  release_date: string | null
  coverage: number
  sources: string[]
  best_rank: number
  normalized_index: number
  is_new: boolean
  scores: ModelScore[]
}

export interface UsageTotals {
  tokens: number
  cost_usd: number
  unique_users: number
  sessions: number
  tokens_per_session: number
  cost_per_session: number
  cache_ratio: number
}

export interface UsagePoint {
  date: string
  tokens: number
  users: number
  sessions: number
  cost_usd: number
}

export interface UsageSnapshot {
  source_id: string
  title: string
  subtitle: string
  model_id: string
  model_name: string
  provider: string
  page_url: string
  updated_at: string | null
  rank: number | null
  previous_rank: number | null
  total_models: number | null
  token_share: number | null
  token_change_pct: number | null
  weekly_retention: number | null
  totals: UsageTotals
  series: UsagePoint[]
  fetched_at: string
}

export interface SourceRunResult {
  source_id: string
  source_name: string
  status: 'ok' | 'error' | string
  duration_ms: number
  benchmarks: number
  rows: number
  message: string
  error: string | null
}

export interface SyncRun {
  id: string
  kind: string
  scope: string | null
  started_at: string
  finished_at: string
  duration_ms: number
  status: string
  sources_ok: number
  sources_failed: number
  records: number
  message: string
  results: SourceRunResult[]
}

export interface ProgressState {
  active: boolean
  run_id: string | null
  kind: string | null
  scope: string | null
  started_at: string | null
  total: number
  completed: number
  current_source_ids: string[]
  results: SourceRunResult[]
  message: string | null
}

export interface StatusCounts {
  models: number
  benchmarks: number
  rows: number
  sources_total: number
  sources_online: number
}

export interface StatusPayload {
  ready: boolean
  syncing: boolean
  generated_at: string | null
  progress: ProgressState
  next_run_at: string
  refresh_minutes: number
  counts: StatusCounts
}

export interface OverviewStats {
  models: number
  benchmarks: number
  rows: number
  open_models: number
  sources_total: number
  sources_online: number
  last_sync_ms: number | null
  last_sync_at: string
  refresh_minutes: number
  total_usage_tokens: number | null
}

export interface SourceBrief {
  id: string
  name: string
  short_name: string
  publisher: string
  status: string
  kind: SourceKind
  last_success_at: string | null
  benchmarks_count: number
  rows_count: number
  error: string | null
}

export interface CategorySummary {
  id: string
  name: string
  description: string
  color: string
  icon: string
  benchmark_count: number
  benchmark_ids: string[]
  leader: RowPreview | null
}

export interface AnalysisBenchmark {
  id: string
  name: string
  short_name: string
  category: string
  category_name: string
  category_icon: string
  color: string
  description: string
  focus: string
  rationale: string
  weight: number
  weight_pct: number
  source_name: string
  publisher: string
  homepage: string
  unit: string
  score_label: string
  updated_at: string | null
  row_count: number
  covered_models: number
  top_model: TopModelRef | null
}

export interface AnalysisComponent {
  benchmark_id: string
  raw_score: number | null
  normalized: number | null
  contribution: number | null
  unit: string
  weight_pct: number
}

export interface AnalysisEntry {
  rank: number
  tier: number
  tier_size: number
  pair_balance: number | null
  model_id: string
  model_name: string
  organization: string | null
  is_open: boolean | null
  is_new: boolean
  score: number
  coverage: number
  total_benchmarks: number
  coverage_weight_pct: number
  is_complete: boolean
  observed_mean: number | null
  confidence_pct: number | null
  prior_mean: number | null
  prior_weight: number | null
  prior_term: number | null
  sparse_penalty: number | null
  is_estimated: boolean
  components: AnalysisComponent[]
}

export type AnalysisScoring = 'relative' | 'percentile' | 'robust'
export type MissingStrategy = 'renormalize' | 'zero' | 'fixed' | 'exclude' | 'bayes'

export interface AnalysisSettings {
  weights: Record<string, number>
  scoring: AnalysisScoring
  missing_strategy: MissingStrategy
  missing_score: number
  bayes_prior_weight: number
  bayes_conf_threshold: number
  bayes_penalty_max: number
  tie_tolerance: number
  dominance_tiebreak: boolean
  min_benchmarks: number
  min_weight_pct: number
}

export interface AnalysisSettingsBenchmark {
  id: string
  name: string
  short_name: string
  category: string
  category_name: string
  category_icon: string
  color: string
  description: string
  focus: string
  rationale: string
  unit: string
  score_label: string
  covered_models: number
  default_weight_pct: number
  current_weight_pct: number
}

export interface AnalysisSettingsPayload {
  configured: boolean
  defaults: AnalysisSettings
  current: AnalysisSettings
  benchmarks: AnalysisSettingsBenchmark[]
}

export interface AnalysisPayload {
  name: string
  tagline: string
  description: string
  formula: string
  relative_score: string
  scoring: AnalysisScoring
  missing_strategy: MissingStrategy
  missing_score: number
  bayes_prior_weight: number
  bayes_conf_threshold: number
  bayes_penalty_max: number
  tie_tolerance: number
  dominance_tiebreak: boolean
  notes: string[]
  min_benchmarks: number
  min_weight_pct: number
  total_weight: number
  total_benchmarks: number
  tracked_models: number
  qualified_models: number
  benchmarks: AnalysisBenchmark[]
  leaderboard: AnalysisEntry[]
}

export interface OverviewPayload {
  generated_at: string
  stats: OverviewStats
  categories: CategorySummary[]
  benchmarks: BenchmarkSummary[]
  recent: BenchmarkSummary[]
  spotlight: ModelProfile[]
  usage: UsageSnapshot[]
  sources: SourceBrief[]
  hero_benchmark_ids: string[]
  analysis: AnalysisPayload
}

export interface BenchmarksPayload {
  generated_at: string
  categories: CategoryConfig[]
  benchmarks: BenchmarkSummary[]
}

export interface ModelsPayload {
  generated_at: string
  models: ModelProfile[]
  spotlight_model_ids: string[]
  compare_defaults: string[]
  total: number
}

export interface SourceConfig {
  id: string
  name: string
  publisher: string
  short_name: string
  description: string
  homepage: string
  url: string
  adapter: string
  category: string
  kind: SourceKind
  license: string | null
  tags: string[]
  enabled: boolean
  priority: number
  settings: Record<string, unknown>
}

export interface SourceRuntime {
  status: string
  last_success_at: string | null
  last_attempt_at: string | null
  duration_ms: number | null
  benchmarks_count: number
  rows_count: number
  latest_updated_at: string | null
  error: string | null
  total_runs: number
  successful_runs: number
}

export interface SourceBenchmarkRef {
  id: string
  name: string
  short_name: string
  category: string
  row_count: number
  updated_at: string | null
  fetched_at: string
}

export interface SourceDetail {
  config: SourceConfig
  runtime: SourceRuntime
  benchmarks: SourceBenchmarkRef[]
  health: string
}

export interface SourcesPayload {
  generated_at: string | null
  refresh_minutes: number
  next_run_at: string
  syncing: boolean
  progress: ProgressState
  sources: SourceDetail[]
  runs: SyncRun[]
}
