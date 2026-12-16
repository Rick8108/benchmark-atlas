use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct AppConfig {
    pub app: AppMeta,
    #[serde(default = "default_refresh_minutes")]
    pub refresh_minutes: u64,
    #[serde(default = "default_timeout_seconds")]
    pub request_timeout_seconds: u64,
    #[serde(default)]
    pub categories: Vec<CategoryConfig>,
    #[serde(default)]
    pub model_rules: ModelRules,
    #[serde(default)]
    pub overview: OverviewConfig,
    #[serde(default)]
    pub analysis: AnalysisConfig,
    pub sources: Vec<SourceConfig>,
    /// English overlays for human-facing config text (keyed by id). Chinese stays in the main fields.
    #[serde(default)]
    pub en: LocalizationConfig,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct LocalizationConfig {
    #[serde(default)]
    pub app: LocalizedApp,
    #[serde(default)]
    pub categories: BTreeMap<String, LocalizedCategory>,
    #[serde(default)]
    pub analysis: LocalizedAnalysis,
    #[serde(default)]
    pub sources: BTreeMap<String, LocalizedSource>,
    #[serde(default)]
    pub benchmarks: BTreeMap<String, LocalizedBenchmark>,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct LocalizedApp {
    #[serde(default)]
    pub tagline: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub attribution: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct LocalizedCategory {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct LocalizedAnalysis {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub tagline: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub formula: String,
    #[serde(default)]
    pub relative_score: String,
    #[serde(default)]
    pub notes: Vec<String>,
    #[serde(default)]
    pub benchmarks: BTreeMap<String, LocalizedAnalysisBenchmark>,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct LocalizedAnalysisBenchmark {
    #[serde(default)]
    pub focus: String,
    #[serde(default)]
    pub rationale: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct LocalizedSource {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub short_name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub usage_title: String,
    #[serde(default)]
    pub usage_subtitle: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct LocalizedBenchmark {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub score_label: String,
    #[serde(default)]
    pub unit: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub notes: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct AppMeta {
    pub name: String,
    pub short_name: String,
    pub tagline: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub attribution: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct CategoryConfig {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_category_color")]
    pub color: String,
    #[serde(default)]
    pub icon: String,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct ModelRules {
    #[serde(default)]
    pub effort_tokens: Vec<String>,
    #[serde(default)]
    pub noise_tokens: Vec<String>,
    #[serde(default)]
    pub prefix_noise: Vec<String>,
    #[serde(default)]
    pub prefix_aliases: BTreeMap<String, String>,
    #[serde(default)]
    pub drop_tokens: Vec<String>,
    #[serde(default)]
    pub brand_casing: BTreeMap<String, String>,
    #[serde(default)]
    pub hyphen_brand_tokens: Vec<String>,
    #[serde(default)]
    pub organization_aliases: BTreeMap<String, String>,
    #[serde(default)]
    pub entity_rules: Vec<EntityRule>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct EntityRule {
    pub prefix: String,
    #[serde(default)]
    pub organization: Option<String>,
    #[serde(default)]
    pub open: Option<bool>,
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct OverviewConfig {
    #[serde(default)]
    pub spotlight_model_ids: Vec<String>,
    #[serde(default)]
    pub compare_defaults: Vec<String>,
    #[serde(default)]
    pub hero_benchmark_ids: Vec<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AnalysisScoring {
    Relative,
    Percentile,
    /// Median/MAD robust standard score (50 = panel median, 15 = one robust sigma).
    Robust,
}

impl Default for AnalysisScoring {
    fn default() -> Self {
        Self::Robust
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MissingStrategy {
    /// Exclude missing benchmarks from the denominator (current default).
    Renormalize,
    /// Treat missing benchmarks as zero across the full weight.
    Zero,
    /// Impute a user-provided conservative score across the full weight.
    Fixed,
    /// Only models with a result on every selected benchmark qualify.
    Exclude,
    /// Empirical-Bayes shrinkage toward the benchmark median with a sparse-coverage penalty.
    Bayes,
}

impl Default for MissingStrategy {
    fn default() -> Self {
        Self::Renormalize
    }
}

fn default_missing_score() -> f64 {
    40.0
}

fn default_bayes_prior_weight() -> f64 {
    30.0
}

fn default_bayes_conf_threshold() -> f64 {
    65.0
}

fn default_bayes_penalty_max() -> f64 {
    18.0
}

fn default_dominance_tiebreak() -> bool {
    true
}

/// User-editable composite formula settings. Persisted separately from the
/// curated defaults in `config/atlas.json` so upgrades do not wipe preferences.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
pub struct AnalysisSettings {
    #[serde(default)]
    pub weights: BTreeMap<String, f64>,
    #[serde(default)]
    pub scoring: AnalysisScoring,
    #[serde(default)]
    pub missing_strategy: MissingStrategy,
    #[serde(default = "default_missing_score")]
    pub missing_score: f64,
    #[serde(default = "default_bayes_prior_weight")]
    pub bayes_prior_weight: f64,
    #[serde(default = "default_bayes_conf_threshold")]
    pub bayes_conf_threshold: f64,
    #[serde(default = "default_bayes_penalty_max")]
    pub bayes_penalty_max: f64,
    #[serde(default)]
    pub tie_tolerance: f64,
    #[serde(default = "default_dominance_tiebreak")]
    pub dominance_tiebreak: bool,
    #[serde(default)]
    pub min_benchmarks: usize,
    #[serde(default)]
    pub min_weight_pct: f64,
}

impl AnalysisSettings {
    /// Validate against the configured benchmark set and normalize weights to 100%.
    pub fn normalize(&mut self, cfg: &AnalysisConfig) -> Result<(), String> {
        let known: std::collections::BTreeSet<&str> =
            cfg.benchmarks.iter().map(|b| b.benchmark_id.as_str()).collect();
        for key in self.weights.keys() {
            if !known.contains(key.as_str()) {
                return Err(format!("未知的精选榜单：{key}"));
            }
        }
        let mut cleaned: BTreeMap<String, f64> = BTreeMap::new();
        let mut total = 0.0;
        for entry in &cfg.benchmarks {
            let weight = self.weights.get(&entry.benchmark_id).copied().unwrap_or(0.0);
            if !weight.is_finite() || weight < 0.0 {
                return Err(format!("榜单 `{}` 的权重必须是非负数字", entry.benchmark_id));
            }
            cleaned.insert(entry.benchmark_id.clone(), weight);
            total += weight;
        }
        if total <= 0.0 {
            return Err("至少需要给一个精选榜单设置大于 0 的权重".to_string());
        }
        let positive = cleaned.values().filter(|w| **w > 0.0).count();
        for weight in cleaned.values_mut() {
            *weight = (*weight / total * 100.0 * 100.0).round() / 100.0;
        }
        let rounded_sum: f64 = cleaned.values().sum();
        let diff = ((100.0 - rounded_sum) * 100.0).round() / 100.0;
        if diff.abs() > 1e-9 {
            if let Some(key) = cleaned
                .iter()
                .filter(|(_, weight)| **weight > 0.0)
                .max_by(|a, b| a.1.partial_cmp(b.1).unwrap_or(std::cmp::Ordering::Equal))
                .map(|(key, _)| key.clone())
            {
                if let Some(weight) = cleaned.get_mut(&key) {
                    *weight = ((*weight + diff) * 100.0).round() / 100.0;
                }
            }
        }
        self.weights = cleaned;
        self.min_benchmarks = self.min_benchmarks.clamp(1, positive.max(1));
        if !self.min_weight_pct.is_finite() {
            return Err("最低权重覆盖率必须是数字".to_string());
        }
        self.min_weight_pct = self.min_weight_pct.clamp(0.0, 100.0);
        if !self.missing_score.is_finite() {
            return Err("缺失项分数必须是数字".to_string());
        }
        self.missing_score = self.missing_score.clamp(0.0, 100.0);
        if !self.bayes_prior_weight.is_finite() {
            return Err("先验权重必须是数字".to_string());
        }
        self.bayes_prior_weight = self.bayes_prior_weight.clamp(0.0, 100.0);
        if !self.bayes_conf_threshold.is_finite() {
            return Err("置信阈值必须是数字".to_string());
        }
        self.bayes_conf_threshold = self.bayes_conf_threshold.clamp(1.0, 100.0);
        if !self.bayes_penalty_max.is_finite() {
            return Err("低覆盖惩罚上限必须是数字".to_string());
        }
        self.bayes_penalty_max = self.bayes_penalty_max.clamp(0.0, 100.0);
        if !self.tie_tolerance.is_finite() {
            return Err("同档容差必须是数字".to_string());
        }
        self.tie_tolerance = self.tie_tolerance.clamp(0.0, 10.0);
        Ok(())
    }
}

/// Curated benchmark set and weights for the overview composite index.
#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct AnalysisConfig {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub tagline: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub formula: String,
    #[serde(default)]
    pub relative_score: String,
    #[serde(default)]
    pub min_benchmarks: usize,
    #[serde(default)]
    pub min_weight_pct: f64,
    #[serde(default)]
    pub default_scoring: AnalysisScoring,
    #[serde(default)]
    pub default_missing_strategy: MissingStrategy,
    #[serde(default = "default_missing_score")]
    pub default_missing_score: f64,
    #[serde(default = "default_bayes_prior_weight")]
    pub default_bayes_prior_weight: f64,
    #[serde(default = "default_bayes_conf_threshold")]
    pub default_bayes_conf_threshold: f64,
    #[serde(default = "default_bayes_penalty_max")]
    pub default_bayes_penalty_max: f64,
    #[serde(default)]
    pub default_tie_tolerance: f64,
    #[serde(default = "default_dominance_tiebreak")]
    pub default_dominance_tiebreak: bool,
    #[serde(default)]
    pub notes: Vec<String>,
    #[serde(default)]
    pub benchmarks: Vec<AnalysisBenchmarkConfig>,
}

impl AnalysisConfig {
    /// System-recommended formula settings derived from `config/atlas.json`.
    pub fn default_settings(&self) -> AnalysisSettings {
        let weights = self
            .benchmarks
            .iter()
            .map(|b| (b.benchmark_id.clone(), b.weight))
            .collect();
        let mut settings = AnalysisSettings {
            weights,
            scoring: self.default_scoring,
            missing_strategy: self.default_missing_strategy,
            missing_score: self.default_missing_score,
            bayes_prior_weight: self.default_bayes_prior_weight,
            bayes_conf_threshold: self.default_bayes_conf_threshold,
            bayes_penalty_max: self.default_bayes_penalty_max,
            tie_tolerance: self.default_tie_tolerance,
            dominance_tiebreak: self.default_dominance_tiebreak,
            min_benchmarks: self.min_benchmarks,
            min_weight_pct: self.min_weight_pct,
        };
        let _ = settings.normalize(self);
        settings
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, Default)]
pub struct AnalysisBenchmarkConfig {
    pub benchmark_id: String,
    pub weight: f64,
    #[serde(default)]
    pub focus: String,
    #[serde(default)]
    pub rationale: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SourceConfig {
    pub id: String,
    pub name: String,
    pub publisher: String,
    #[serde(default)]
    pub short_name: String,
    pub description: String,
    pub homepage: String,
    pub url: String,
    pub adapter: String,
    pub category: String,
    #[serde(default)]
    pub kind: SourceKind,
    #[serde(default)]
    pub license: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub priority: i32,
    #[serde(default)]
    pub settings: serde_json::Value,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, Default, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SourceKind {
    #[default]
    Benchmarks,
    Usage,
}

impl SourceConfig {
    pub fn setting(&self, key: &str) -> Option<&serde_json::Value> {
        self.settings.get(key)
    }

    pub fn setting_str(&self, key: &str) -> Option<&str> {
        self.settings.get(key).and_then(|v| v.as_str())
    }

    pub fn setting_strs(&self, key: &str) -> Vec<String> {
        self.settings
            .get(key)
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default()
    }
}

fn default_refresh_minutes() -> u64 {
    360
}

fn default_timeout_seconds() -> u64 {
    60
}

fn default_true() -> bool {
    true
}

fn default_category_color() -> String {
    "#2563eb".to_string()
}

pub fn config_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("ATLAS_CONFIG_DIR") {
        return PathBuf::from(dir);
    }
    let local = PathBuf::from("config");
    if local.join("atlas.json").exists() {
        local
    } else {
        PathBuf::from("../config")
    }
}

pub fn data_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("ATLAS_DATA_DIR") {
        return PathBuf::from(dir);
    }
    let cfg = config_dir();
    if let Some(parent) = cfg.parent() {
        if cfg.ends_with("config") && !parent.as_os_str().is_empty() {
            return parent.join("data");
        }
    }
    PathBuf::from("data")
}

pub fn static_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("ATLAS_STATIC_DIR") {
        return PathBuf::from(dir);
    }
    let local = PathBuf::from("frontend/dist");
    if local.exists() {
        local
    } else {
        PathBuf::from("../frontend/dist")
    }
}

impl AppConfig {
    pub fn load(dir: &Path) -> Result<Self> {
        let path = dir.join("atlas.json");
        let raw = std::fs::read_to_string(&path)
            .with_context(|| format!("failed to read config at {}", path.display()))?;
        let mut cfg: AppConfig = serde_json::from_str(&raw)
            .with_context(|| format!("failed to parse config at {}", path.display()))?;
        if let Ok(minutes) = std::env::var("ATLAS_REFRESH_MINUTES") {
            if let Ok(parsed) = minutes.parse::<u64>() {
                cfg.refresh_minutes = parsed.max(1);
            }
        }
        Ok(cfg)
    }

    pub fn source(&self, id: &str) -> Option<&SourceConfig> {
        self.sources.iter().find(|s| s.id == id)
    }

    pub fn enabled_sources(&self) -> impl Iterator<Item = &SourceConfig> {
        self.sources.iter().filter(|s| s.enabled)
    }

    pub fn priority_of(&self, source_id: &str) -> i32 {
        self.source(source_id).map(|s| s.priority).unwrap_or(0)
    }
}
