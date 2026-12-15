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
    pub sources: Vec<SourceConfig>,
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
