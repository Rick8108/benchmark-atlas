use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

use crate::config::{
    AnalysisScoring, AnalysisSettings, AppMeta, CategoryConfig, MissingStrategy, SourceConfig,
    SourceKind,
};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Benchmark {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub description: String,
    pub category: String,
    pub source_id: String,
    pub source_name: String,
    pub publisher: String,
    pub homepage: String,
    pub score_label: String,
    pub unit: String,
    pub score_max: Option<f64>,
    pub higher_is_better: bool,
    pub featured: bool,
    pub tags: Vec<String>,
    pub license: Option<String>,
    pub fetched_at: DateTime<Utc>,
    pub updated_at: Option<String>,
    pub row_count: usize,
    pub top_model: Option<TopModelRef>,
    pub notes: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TopModelRef {
    pub model_id: String,
    pub model_name: String,
    pub score: f64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ScoreRow {
    pub rank: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_rank: Option<u32>,
    #[serde(default)]
    pub model_id: String,
    pub model_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub raw_id: Option<String>,
    pub organization: Option<String>,
    pub score: f64,
    #[serde(default)]
    pub normalized: f64,
    pub delta: Option<f64>,
    pub rank_delta: Option<i32>,
    #[serde(default)]
    pub is_new: bool,
    pub cost_usd: Option<f64>,
    pub cost_unit: Option<String>,
    pub tokens: Option<f64>,
    pub duration_seconds: Option<f64>,
    pub harness: Option<String>,
    pub effort: Option<String>,
    pub release_date: Option<String>,
    pub is_open: Option<bool>,
    pub country: Option<String>,
    #[serde(default)]
    pub extra: BTreeMap<String, f64>,
    pub note: Option<String>,
    pub source_url: Option<String>,
}

impl ScoreRow {
    pub fn new(model_name: impl Into<String>, score: f64) -> Self {
        Self {
            rank: 0,
            source_rank: None,
            model_id: String::new(),
            model_name: model_name.into(),
            raw_id: None,
            organization: None,
            score,
            normalized: 0.0,
            delta: None,
            rank_delta: None,
            is_new: false,
            cost_usd: None,
            cost_unit: None,
            tokens: None,
            duration_seconds: None,
            harness: None,
            effort: None,
            release_date: None,
            is_open: None,
            country: None,
            extra: BTreeMap::new(),
            note: None,
            source_url: None,
        }
    }

    /// Stable identity inside a benchmark used to compare snapshots.
    pub fn key(&self) -> String {
        format!(
            "{}|{}|{}",
            self.model_id,
            self.effort
                .as_deref()
                .unwrap_or("")
                .trim()
                .to_lowercase(),
            self.harness
                .as_deref()
                .unwrap_or("")
                .trim()
                .to_lowercase()
        )
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BenchmarkData {
    pub benchmark: Benchmark,
    pub rows: Vec<ScoreRow>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RowPreview {
    pub rank: u32,
    pub model_id: String,
    pub model_name: String,
    pub organization: Option<String>,
    pub score: f64,
    pub normalized: f64,
    pub unit: String,
    pub delta: Option<f64>,
    pub is_open: Option<bool>,
    pub cost_usd: Option<f64>,
    pub cost_unit: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BenchmarkSummary {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub description: String,
    pub category: String,
    pub source_id: String,
    pub source_name: String,
    pub publisher: String,
    pub homepage: String,
    pub score_label: String,
    pub unit: String,
    pub score_max: Option<f64>,
    pub featured: bool,
    pub tags: Vec<String>,
    pub license: Option<String>,
    pub fetched_at: DateTime<Utc>,
    pub updated_at: Option<String>,
    pub row_count: usize,
    pub top_model: Option<TopModelRef>,
    pub top_rows: Vec<RowPreview>,
    pub notes: Vec<String>,
}

impl BenchmarkSummary {
    pub fn from_data(data: &BenchmarkData, preview_len: usize) -> Self {
        let b = &data.benchmark;
        Self {
            id: b.id.clone(),
            name: b.name.clone(),
            short_name: b.short_name.clone(),
            description: b.description.clone(),
            category: b.category.clone(),
            source_id: b.source_id.clone(),
            source_name: b.source_name.clone(),
            publisher: b.publisher.clone(),
            homepage: b.homepage.clone(),
            score_label: b.score_label.clone(),
            unit: b.unit.clone(),
            score_max: b.score_max,
            featured: b.featured,
            tags: b.tags.clone(),
            license: b.license.clone(),
            fetched_at: b.fetched_at,
            updated_at: b.updated_at.clone(),
            row_count: b.row_count,
            top_model: b.top_model.clone(),
            top_rows: data
                .rows
                .iter()
                .take(preview_len)
                .map(|r| RowPreview {
                    rank: r.rank,
                    model_id: r.model_id.clone(),
                    model_name: r.model_name.clone(),
                    organization: r.organization.clone(),
                    score: r.score,
                    normalized: r.normalized,
                    unit: b.unit.clone(),
                    delta: r.delta,
                    is_open: r.is_open,
                    cost_usd: r.cost_usd,
                    cost_unit: r.cost_unit.clone(),
                })
                .collect(),
            notes: b.notes.clone(),
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ModelScore {
    pub benchmark_id: String,
    pub benchmark_name: String,
    pub benchmark_short: String,
    pub category: String,
    pub source_id: String,
    pub source_name: String,
    pub rank: u32,
    pub score: f64,
    pub unit: String,
    pub score_label: String,
    pub normalized: f64,
    pub cost_usd: Option<f64>,
    pub cost_unit: Option<String>,
    pub harness: Option<String>,
    pub effort: Option<String>,
    pub is_open: Option<bool>,
    pub release_date: Option<String>,
    pub is_new: bool,
    pub delta: Option<f64>,
    pub rank_delta: Option<i32>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct ModelProfile {
    pub id: String,
    pub name: String,
    pub organization: Option<String>,
    pub is_open: Option<bool>,
    pub country: Option<String>,
    pub release_date: Option<String>,
    pub coverage: usize,
    pub sources: Vec<String>,
    pub best_rank: u32,
    pub normalized_index: f64,
    pub is_new: bool,
    pub scores: Vec<ModelScore>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UsageTotals {
    pub tokens: f64,
    pub cost_usd: f64,
    pub unique_users: f64,
    pub sessions: f64,
    pub tokens_per_session: f64,
    pub cost_per_session: f64,
    pub cache_ratio: f64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UsagePoint {
    pub date: String,
    pub tokens: f64,
    pub users: f64,
    pub sessions: f64,
    pub cost_usd: f64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UsageSnapshot {
    pub source_id: String,
    pub title: String,
    pub subtitle: String,
    pub model_id: String,
    pub model_name: String,
    pub provider: String,
    pub page_url: String,
    pub updated_at: Option<DateTime<Utc>>,
    pub rank: Option<u32>,
    pub previous_rank: Option<u32>,
    pub total_models: Option<u32>,
    pub token_share: Option<f64>,
    pub token_change_pct: Option<f64>,
    pub weekly_retention: Option<f64>,
    pub totals: UsageTotals,
    pub series: Vec<UsagePoint>,
    pub fetched_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SourcePayload {
    pub benchmarks: Vec<BenchmarkData>,
    #[serde(default)]
    pub usage: Option<UsageSnapshot>,
    #[serde(default)]
    pub notes: Vec<String>,
}

impl SourcePayload {
    pub fn from_benchmarks(benchmarks: Vec<BenchmarkData>) -> Self {
        Self {
            benchmarks,
            usage: None,
            notes: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct SnapshotStats {
    pub models: usize,
    pub benchmarks: usize,
    pub rows: usize,
    pub open_models: usize,
    pub categories: usize,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Snapshot {
    pub generated_at: DateTime<Utc>,
    pub stats: SnapshotStats,
    pub benchmarks: Vec<BenchmarkData>,
    pub models: Vec<ModelProfile>,
    #[serde(default)]
    pub usage: Vec<UsageSnapshot>,
    /// Benchmark ids highlighted in the overview chart selector, in config order.
    #[serde(default)]
    pub hero_benchmark_ids: Vec<String>,
}

impl Snapshot {
    pub fn benchmark(&self, id: &str) -> Option<&BenchmarkData> {
        self.benchmarks.iter().find(|b| b.benchmark.id == id)
    }

    pub fn model(&self, id: &str) -> Option<&ModelProfile> {
        self.models.iter().find(|m| m.id == id)
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct SourceRuntime {
    pub status: String,
    pub last_success_at: Option<DateTime<Utc>>,
    pub last_attempt_at: Option<DateTime<Utc>>,
    pub duration_ms: Option<u64>,
    pub benchmarks_count: usize,
    pub rows_count: usize,
    pub latest_updated_at: Option<String>,
    pub error: Option<String>,
    pub total_runs: u64,
    pub successful_runs: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SourceRunResult {
    pub source_id: String,
    pub source_name: String,
    pub status: String,
    pub duration_ms: u64,
    pub benchmarks: usize,
    pub rows: usize,
    pub message: String,
    pub error: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SyncRun {
    pub id: String,
    pub kind: String,
    pub scope: Option<String>,
    pub started_at: DateTime<Utc>,
    pub finished_at: DateTime<Utc>,
    pub duration_ms: u64,
    pub status: String,
    pub sources_ok: usize,
    pub sources_failed: usize,
    pub records: usize,
    pub message: String,
    pub results: Vec<SourceRunResult>,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct ProgressState {
    pub active: bool,
    pub run_id: Option<String>,
    pub kind: Option<String>,
    pub scope: Option<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub total: usize,
    pub completed: usize,
    pub current_source_ids: Vec<String>,
    pub results: Vec<SourceRunResult>,
    pub message: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct PersistedStore {
    pub snapshot: Option<Snapshot>,
    #[serde(default)]
    pub runs: Vec<SyncRun>,
    #[serde(default)]
    pub source_runtime: BTreeMap<String, SourceRuntime>,
}

// ——— API payloads ———

#[derive(Clone, Debug, Serialize)]
pub struct MetaPayload {
    pub app: AppMeta,
    pub categories: Vec<CategoryConfig>,
    pub refresh_minutes: u64,
    pub overview: crate::config::OverviewConfig,
}

#[derive(Clone, Debug, Serialize)]
pub struct StatusCounts {
    pub models: usize,
    pub benchmarks: usize,
    pub rows: usize,
    pub sources_total: usize,
    pub sources_online: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct StatusPayload {
    pub ready: bool,
    pub syncing: bool,
    pub generated_at: Option<DateTime<Utc>>,
    pub progress: ProgressState,
    pub next_run_at: DateTime<Utc>,
    pub refresh_minutes: u64,
    pub counts: StatusCounts,
}

#[derive(Clone, Debug, Serialize)]
pub struct OverviewStats {
    pub models: usize,
    pub benchmarks: usize,
    pub rows: usize,
    pub open_models: usize,
    pub sources_total: usize,
    pub sources_online: usize,
    pub last_sync_ms: Option<u64>,
    pub last_sync_at: DateTime<Utc>,
    pub refresh_minutes: u64,
    pub total_usage_tokens: Option<f64>,
}

#[derive(Clone, Debug, Serialize)]
pub struct SourceBrief {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub publisher: String,
    pub status: String,
    pub kind: SourceKind,
    pub last_success_at: Option<DateTime<Utc>>,
    pub benchmarks_count: usize,
    pub rows_count: usize,
    pub error: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct CategorySummary {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub icon: String,
    pub benchmark_count: usize,
    pub benchmark_ids: Vec<String>,
    pub leader: Option<RowPreview>,
}

#[derive(Clone, Debug, Serialize)]
pub struct OverviewPayload {
    pub generated_at: DateTime<Utc>,
    pub stats: OverviewStats,
    pub categories: Vec<CategorySummary>,
    pub benchmarks: Vec<BenchmarkSummary>,
    pub recent: Vec<BenchmarkSummary>,
    pub spotlight: Vec<ModelProfile>,
    pub usage: Vec<UsageSnapshot>,
    pub sources: Vec<SourceBrief>,
    pub hero_benchmark_ids: Vec<String>,
    pub analysis: AnalysisPayload,
}

#[derive(Clone, Debug, Serialize, Default)]
pub struct AnalysisBenchmark {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub category: String,
    pub category_name: String,
    pub category_icon: String,
    pub color: String,
    pub description: String,
    pub focus: String,
    pub rationale: String,
    pub weight: f64,
    pub weight_pct: f64,
    pub source_name: String,
    pub publisher: String,
    pub homepage: String,
    pub unit: String,
    pub score_label: String,
    pub updated_at: Option<String>,
    pub row_count: usize,
    pub covered_models: usize,
    pub top_model: Option<TopModelRef>,
}

#[derive(Clone, Debug, Serialize, Default)]
pub struct AnalysisComponent {
    pub benchmark_id: String,
    pub raw_score: Option<f64>,
    pub normalized: Option<f64>,
    pub contribution: Option<f64>,
    pub unit: String,
    pub weight_pct: f64,
}

#[derive(Clone, Debug, Serialize, Default)]
pub struct AnalysisEntry {
    pub rank: u32,
    /// 1-based tolerance band (or exact-score group when `tie_tolerance == 0`).
    pub tier: u32,
    pub tier_size: usize,
    pub pair_balance: Option<f64>,
    pub model_id: String,
    pub model_name: String,
    pub organization: Option<String>,
    pub is_open: Option<bool>,
    pub is_new: bool,
    pub score: f64,
    pub coverage: usize,
    pub total_benchmarks: usize,
    pub coverage_weight_pct: f64,
    pub is_complete: bool,
    /// Empirical-Bayes diagnostics (only populated for the `bayes` strategy).
    pub observed_mean: Option<f64>,
    pub confidence_pct: Option<f64>,
    pub prior_mean: Option<f64>,
    pub prior_weight: Option<f64>,
    pub prior_term: Option<f64>,
    pub sparse_penalty: Option<f64>,
    pub is_estimated: bool,
    pub components: Vec<AnalysisComponent>,
}

#[derive(Clone, Debug, Serialize, Default)]
pub struct AnalysisPayload {
    pub name: String,
    pub tagline: String,
    pub description: String,
    pub formula: String,
    pub relative_score: String,
    pub scoring: AnalysisScoring,
    pub missing_strategy: MissingStrategy,
    pub missing_score: f64,
    pub bayes_prior_weight: f64,
    pub bayes_conf_threshold: f64,
    pub bayes_penalty_max: f64,
    pub tie_tolerance: f64,
    pub dominance_tiebreak: bool,
    pub notes: Vec<String>,
    pub min_benchmarks: usize,
    pub min_weight_pct: f64,
    pub total_weight: f64,
    pub total_benchmarks: usize,
    pub tracked_models: usize,
    pub qualified_models: usize,
    pub benchmarks: Vec<AnalysisBenchmark>,
    pub leaderboard: Vec<AnalysisEntry>,
}

#[derive(Clone, Debug, Serialize, Default)]
pub struct AnalysisSettingsBenchmark {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub category: String,
    pub category_name: String,
    pub category_icon: String,
    pub color: String,
    pub description: String,
    pub focus: String,
    pub rationale: String,
    pub unit: String,
    pub score_label: String,
    pub covered_models: usize,
    pub default_weight_pct: f64,
    pub current_weight_pct: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct AnalysisSettingsPayload {
    pub configured: bool,
    pub defaults: AnalysisSettings,
    pub current: AnalysisSettings,
    pub benchmarks: Vec<AnalysisSettingsBenchmark>,
}

#[derive(Clone, Debug, Serialize)]
pub struct BenchmarksPayload {
    pub generated_at: DateTime<Utc>,
    pub categories: Vec<CategoryConfig>,
    pub benchmarks: Vec<BenchmarkSummary>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ModelsPayload {
    pub generated_at: DateTime<Utc>,
    pub models: Vec<ModelProfile>,
    pub spotlight_model_ids: Vec<String>,
    pub compare_defaults: Vec<String>,
    pub total: usize,
}

#[derive(Clone, Debug, Serialize)]
pub struct SourceBenchmarkRef {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub category: String,
    pub row_count: usize,
    pub updated_at: Option<String>,
    pub fetched_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize)]
pub struct SourceDetail {
    pub config: SourceConfig,
    pub runtime: SourceRuntime,
    pub benchmarks: Vec<SourceBenchmarkRef>,
    pub health: String,
}

#[derive(Clone, Debug, Serialize)]
pub struct SourcesPayload {
    pub generated_at: Option<DateTime<Utc>>,
    pub refresh_minutes: u64,
    pub next_run_at: DateTime<Utc>,
    pub syncing: bool,
    pub progress: ProgressState,
    pub sources: Vec<SourceDetail>,
    pub runs: Vec<SyncRun>,
}
