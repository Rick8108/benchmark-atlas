use anyhow::{bail, Result};
use chrono::{DateTime, Utc};

use crate::config::{AppConfig, SourceConfig};
use crate::models::{Benchmark, SourcePayload};

pub mod aicodingdaily;
pub mod arc_prize;
pub mod designarena;
pub mod dualentry;
pub mod epoch_eci;
pub mod epoch_hub;
pub mod livebench;
pub mod opencode_usage;
pub mod vals;

pub struct AdapterContext<'a> {
    pub config: &'a AppConfig,
    pub source: &'a SourceConfig,
    pub http: &'a reqwest::Client,
    pub now: DateTime<Utc>,
}

pub async fn run_source(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    match ctx.source.adapter.as_str() {
        "epoch_eci" => epoch_eci::fetch(ctx).await,
        "epoch_hub" => epoch_hub::fetch(ctx).await,
        "livebench" => livebench::fetch(ctx).await,
        "arc_prize" => arc_prize::fetch(ctx).await,
        "vals" => vals::fetch(ctx).await,
        "designarena" => designarena::fetch(ctx).await,
        "dualentry" => dualentry::fetch(ctx).await,
        "aicodingdaily" => aicodingdaily::fetch(ctx).await,
        "opencode_usage" => opencode_usage::fetch(ctx).await,
        other => bail!("未注册的抓取适配器 `{other}`"),
    }
}

pub fn notes_from_settings(source: &SourceConfig) -> Vec<String> {
    source.setting_strs("notes")
}

#[allow(clippy::too_many_arguments)]
pub fn base_benchmark(
    ctx: &AdapterContext<'_>,
    id: &str,
    name: &str,
    short_name: &str,
    description: &str,
    category: &str,
    score_label: &str,
    unit: &str,
    featured: bool,
    tags: Vec<String>,
    homepage: &str,
) -> Benchmark {
    base_benchmark_from_parts(
        ctx.source,
        ctx.now,
        id,
        name,
        short_name,
        description,
        category,
        score_label,
        unit,
        featured,
        tags,
        homepage,
    )
}

/// Pure version of [`base_benchmark`] that does not need an HTTP client, so it can be
/// called from blocking parser tasks.
#[allow(clippy::too_many_arguments)]
pub fn base_benchmark_from_parts(
    source: &SourceConfig,
    now: DateTime<Utc>,
    id: &str,
    name: &str,
    short_name: &str,
    description: &str,
    category: &str,
    score_label: &str,
    unit: &str,
    featured: bool,
    tags: Vec<String>,
    homepage: &str,
) -> Benchmark {
    Benchmark {
        id: id.to_string(),
        name: name.to_string(),
        short_name: if short_name.is_empty() {
            name.to_string()
        } else {
            short_name.to_string()
        },
        description: if description.is_empty() {
            source.description.clone()
        } else {
            description.to_string()
        },
        category: if category.is_empty() {
            source.category.clone()
        } else {
            category.to_string()
        },
        source_id: source.id.clone(),
        source_name: source.name.clone(),
        publisher: source.publisher.clone(),
        homepage: if homepage.is_empty() {
            source.homepage.clone()
        } else {
            homepage.to_string()
        },
        score_label: score_label.to_string(),
        unit: unit.to_string(),
        score_max: if unit == "%" || unit == "分" {
            Some(100.0)
        } else {
            None
        },
        higher_is_better: true,
        featured,
        tags,
        license: source.license.clone(),
        fetched_at: now,
        updated_at: None,
        row_count: 0,
        top_model: None,
        notes: notes_from_settings(source),
    }
}
