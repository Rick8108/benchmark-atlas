use chrono::{DateTime, Utc};
use std::cmp::Ordering;
use std::collections::{BTreeMap, HashMap, HashSet};

use crate::config::{AnalysisSettings, AppConfig};
use crate::models::{
    BenchmarkData, BenchmarkSummary, CategorySummary, ModelProfile, ModelScore, OverviewPayload,
    OverviewStats, ProgressState, RowPreview, Snapshot, SnapshotStats, SourceBenchmarkRef,
    SourceBrief, SourceDetail, SourcePayload, SourceRuntime, SourcesPayload, SyncRun,
    UsageSnapshot,
};
use crate::util::{
    canonical_model_id, clean_display_name, entity_for, extract_effort, normalize_organization,
};

/// Merge fetched payloads with the previous snapshot and rebuild all derived views.
pub fn build_snapshot(
    config: &AppConfig,
    old: Option<&Snapshot>,
    updates: Vec<(String, Result<SourcePayload, String>)>,
    now: DateTime<Utc>,
) -> Snapshot {
    let old_bench_map: BTreeMap<String, BenchmarkData> = old
        .map(|s| {
            s.benchmarks
                .iter()
                .map(|b| (b.benchmark.id.clone(), b.clone()))
                .collect()
        })
        .unwrap_or_default();
    let mut bench_map: BTreeMap<String, BenchmarkData> = old_bench_map.clone();
    let mut usage_map: BTreeMap<String, UsageSnapshot> = old
        .map(|s| {
            s.usage
                .iter()
                .map(|u| (u.source_id.clone(), u.clone()))
                .collect()
        })
        .unwrap_or_default();

    let baseline = old.is_none();

    for (source_id, result) in updates {
        let Ok(payload) = result else { continue };
        bench_map.retain(|_, data| data.benchmark.source_id != source_id);
        usage_map.remove(&source_id);
        if let Some(usage) = payload.usage {
            usage_map.insert(source_id.clone(), usage);
        }
        for mut data in payload.benchmarks {
            normalize_new_benchmark(&mut data, config);
            let old_bench = old_bench_map.get(&data.benchmark.id);
            apply_deltas(&mut data, old_bench, baseline);
            bench_map.insert(data.benchmark.id.clone(), data);
        }
    }

    // Enrich every row with Epoch ECI metadata and entity fallbacks.
    let eci_map = collect_eci_enrichment(&bench_map);
    for data in bench_map.values_mut() {
        for row in &mut data.rows {
            enrich_row(row, &eci_map, config);
        }
    }

    let mut benchmarks: Vec<BenchmarkData> = bench_map.into_values().collect();
    sort_benchmarks(&mut benchmarks, config);
    for data in &mut benchmarks {
        data.benchmark.row_count = data.rows.len();
    }

    let models = build_models(&benchmarks, config);

    // Use one canonical display name for a model across every leaderboard row.
    let canonical_names: HashMap<String, String> = models
        .iter()
        .map(|m| (m.id.clone(), m.name.clone()))
        .collect();
    let canonical_open: HashMap<String, Option<bool>> = models
        .iter()
        .map(|m| (m.id.clone(), m.is_open))
        .collect();
    let canonical_org: HashMap<String, Option<String>> = models
        .iter()
        .map(|m| (m.id.clone(), m.organization.clone()))
        .collect();
    for data in &mut benchmarks {
        for row in &mut data.rows {
            if let Some(name) = canonical_names.get(&row.model_id) {
                row.model_name = name.clone();
            }
            if row.is_open.is_none() {
                row.is_open = canonical_open.get(&row.model_id).copied().flatten();
            }
            if let Some(Some(org)) = canonical_org.get(&row.model_id) {
                row.organization = Some(org.clone());
            } else if row.organization.is_none() {
                row.organization = canonical_org.get(&row.model_id).cloned().flatten();
            }
        }
        data.benchmark.top_model = data.rows.first().map(|r| crate::models::TopModelRef {
            model_id: r.model_id.clone(),
            model_name: r.model_name.clone(),
            score: r.score,
        });
    }

    let mut usage: Vec<UsageSnapshot> = usage_map.into_values().collect();
    usage.sort_by(|a, b| {
        config
            .priority_of(&b.source_id)
            .cmp(&config.priority_of(&a.source_id))
    });

    let hero_benchmark_ids: Vec<String> = {
        let configured: Vec<String> = config
            .overview
            .hero_benchmark_ids
            .iter()
            .filter(|id| benchmarks.iter().any(|b| &b.benchmark.id == *id))
            .cloned()
            .collect();
        if configured.is_empty() {
            benchmarks
                .iter()
                .filter(|b| b.benchmark.featured)
                .take(5)
                .map(|b| b.benchmark.id.clone())
                .collect()
        } else {
            configured
        }
    };

    let stats = SnapshotStats {
        models: models.len(),
        benchmarks: benchmarks.len(),
        rows: benchmarks.iter().map(|b| b.rows.len()).sum(),
        open_models: models.iter().filter(|m| m.is_open == Some(true)).count(),
        categories: config.categories.len(),
    };

    Snapshot {
        generated_at: now,
        stats,
        benchmarks,
        models,
        usage,
        hero_benchmark_ids,
    }
}

fn normalize_new_benchmark(data: &mut BenchmarkData, config: &AppConfig) {
    let rules = &config.model_rules;
    let mut rows = Vec::with_capacity(data.rows.len());
    for mut row in data.rows.drain(..) {
        let raw_display = row.model_name.trim().to_string();
        if raw_display.is_empty() {
            continue;
        }
        if !row.score.is_finite() {
            continue;
        }
        let raw_id = row.raw_id.clone().unwrap_or_else(|| raw_display.clone());
        let canonical = canonical_model_id(&raw_id, rules);
        if canonical.is_empty() {
            continue;
        }
        let effort = row
            .effort
            .clone()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| extract_effort(&raw_id, rules))
            .or_else(|| extract_effort(&raw_display, rules))
            .map(|e| normalize_effort_label(&e));
        let clean = clean_display_name(&raw_display, effort.as_deref(), rules);
        let clean = if clean.is_empty() { raw_display } else { clean };
        row.model_id = canonical;
        row.model_name = clean;
        row.effort = effort;
        rows.push(row);
    }
    // Multiple source rows can collapse onto the same (model, effort, harness) identity
    // (e.g. Epoch re-runs with `_none` suffixes). Keep the best-scoring row per identity.
    let mut best: BTreeMap<String, crate::models::ScoreRow> = BTreeMap::new();
    for row in rows {
        let key = row.key();
        match best.get(&key) {
            Some(existing) if existing.score >= row.score - 1e-9 => {}
            _ => {
                best.insert(key, row);
            }
        }
    }
    data.rows = best.into_values().collect();
    finalize_ranking(&mut data.rows);
}

fn normalize_effort_label(raw: &str) -> String {
    match raw.trim().to_lowercase().as_str() {
        "xhigh" | "extra high" | "extra-high" => "Extra High".to_string(),
        "high" => "High".to_string(),
        "medium" | "med" => "Medium".to_string(),
        "low" => "Low".to_string(),
        "max" | "maximum" => "Max".to_string(),
        "minimal" => "Minimal".to_string(),
        "thinking" => "Thinking".to_string(),
        "none" | "unknown" => "None".to_string(),
        _ => raw.trim().to_string(),
    }
}

/// Sort and assign ranks. If the adapter provided ranks (e.g. Elo ordering, official rank),
/// keep that order; otherwise rank by descending score with ties sharing a rank.
fn finalize_ranking(rows: &mut [crate::models::ScoreRow]) {
    if rows.is_empty() {
        return;
    }
    let all_ranked = rows.iter().all(|r| r.source_rank.unwrap_or(0) > 0);
    if all_ranked {
        rows.sort_by(|a, b| {
            a.source_rank
                .unwrap_or(u32::MAX)
                .cmp(&b.source_rank.unwrap_or(u32::MAX))
                .then_with(|| cmp_score_desc(a.score, b.score))
                .then_with(|| a.model_name.cmp(&b.model_name))
        });
        for row in rows.iter_mut() {
            row.rank = row.source_rank.unwrap_or(0);
        }
    } else {
        rows.sort_by(|a, b| {
            cmp_score_desc(a.score, b.score)
                .then_with(|| a.model_name.cmp(&b.model_name))
                .then_with(|| a.effort.cmp(&b.effort))
        });
        let mut prev_score: Option<f64> = None;
        let mut prev_rank: u32 = 0;
        for (idx, row) in rows.iter_mut().enumerate() {
            let rank = match prev_score {
                Some(ps) if (ps - row.score).abs() < 1e-9 => prev_rank,
                _ => (idx + 1) as u32,
            };
            row.rank = rank;
            row.source_rank = Some(rank);
            prev_score = Some(row.score);
            prev_rank = rank;
        }
    }
    let top = rows
        .iter()
        .map(|r| r.score)
        .fold(f64::NEG_INFINITY, f64::max);
    for row in rows.iter_mut() {
        row.normalized = if top > 0.0 {
            (row.score / top * 100.0).clamp(0.0, 100.0)
        } else {
            0.0
        };
    }
}

fn cmp_score_desc(a: f64, b: f64) -> Ordering {
    b.partial_cmp(&a).unwrap_or(Ordering::Equal)
}

fn apply_deltas(
    data: &mut BenchmarkData,
    old_bench: Option<&BenchmarkData>,
    baseline: bool,
) {
    let Some(old_bench) = old_bench else {
        for row in &mut data.rows {
            row.is_new = false;
            row.delta = None;
            row.rank_delta = None;
        }
        return;
    };
    if baseline {
        for row in &mut data.rows {
            row.is_new = false;
            row.delta = None;
            row.rank_delta = None;
        }
        return;
    }
    let mut old_map: HashMap<String, (f64, u32)> = HashMap::new();
    for old_row in &old_bench.rows {
        let key = old_row.key();
        let candidate = (old_row.score, old_row.rank);
        match old_map.get(&key) {
            Some(existing) if existing.0 >= candidate.0 => {}
            _ => {
                old_map.insert(key, candidate);
            }
        }
    }
    for row in &mut data.rows {
        match old_map.get(&row.key()) {
            Some((prev_score, prev_rank)) => {
                row.delta = Some(row.score - prev_score);
                row.rank_delta = Some(*prev_rank as i32 - row.rank as i32);
                row.is_new = false;
            }
            None => {
                row.delta = None;
                row.rank_delta = None;
                row.is_new = true;
            }
        }
    }
}

#[derive(Default, Clone)]
struct EciEnrichment {
    organization: Option<String>,
    country: Option<String>,
    is_open: Option<bool>,
    release_date: Option<String>,
}

fn collect_eci_enrichment(bench_map: &BTreeMap<String, BenchmarkData>) -> HashMap<String, EciEnrichment> {
    let mut map: HashMap<String, EciEnrichment> = HashMap::new();
    let Some(eci) = bench_map.get("epoch-eci") else {
        return map;
    };
    for row in &eci.rows {
        let entry = map.entry(row.model_id.clone()).or_default();
        if entry.organization.is_none() {
            entry.organization = row.organization.clone();
        }
        if entry.country.is_none() {
            entry.country = row.country.clone();
        }
        if entry.is_open.is_none() {
            entry.is_open = row.is_open;
        }
        if entry.release_date.is_none() {
            entry.release_date = row.release_date.clone();
        }
    }
    map
}

fn enrich_row(
    row: &mut crate::models::ScoreRow,
    eci_map: &HashMap<String, EciEnrichment>,
    config: &AppConfig,
) {
    if let Some(org) = row.organization.clone() {
        row.organization = Some(normalize_organization(&org, &config.model_rules));
    }
    if let Some(eci) = eci_map.get(&row.model_id) {
        if row.organization.is_none() {
            row.organization = eci.organization.clone();
        }
        if row.country.is_none() {
            row.country = eci.country.clone();
        }
        if row.is_open.is_none() {
            row.is_open = eci.is_open;
        }
        if row.release_date.is_none() {
            row.release_date = eci.release_date.clone();
        }
    }
    if let Some(rule) = entity_for(&row.model_id, &config.model_rules) {
        if row.organization.is_none() {
            row.organization = rule.organization.clone();
        }
        if row.is_open.is_none() {
            row.is_open = rule.open;
        }
    }
}

fn sort_benchmarks(benchmarks: &mut [BenchmarkData], config: &AppConfig) {
    let cat_order: HashMap<String, usize> = config
        .categories
        .iter()
        .enumerate()
        .map(|(i, c)| (c.id.clone(), i))
        .collect();
    benchmarks.sort_by(|a, b| {
        let ca = cat_order
            .get(&a.benchmark.category)
            .copied()
            .unwrap_or(usize::MAX);
        let cb = cat_order
            .get(&b.benchmark.category)
            .copied()
            .unwrap_or(usize::MAX);
        ca.cmp(&cb)
            .then_with(|| b.benchmark.featured.cmp(&a.benchmark.featured))
            .then_with(|| {
                config
                    .priority_of(&b.benchmark.source_id)
                    .cmp(&config.priority_of(&a.benchmark.source_id))
            })
            .then_with(|| a.benchmark.name.cmp(&b.benchmark.name))
    });
}

#[derive(Default)]
struct ModelAcc {
    name_votes: BTreeMap<String, f64>,
    org_votes: BTreeMap<String, f64>,
    country_votes: BTreeMap<String, f64>,
    open_true: bool,
    open_false: bool,
    release_dates: Vec<String>,
    best: BTreeMap<String, (f64, u32, ModelScore)>,
}

fn build_models(benchmarks: &[BenchmarkData], config: &AppConfig) -> Vec<ModelProfile> {
    let bench_order: HashMap<String, usize> = benchmarks
        .iter()
        .enumerate()
        .map(|(i, b)| (b.benchmark.id.clone(), i))
        .collect();
    let mut accs: BTreeMap<String, ModelAcc> = BTreeMap::new();

    for data in benchmarks {
        let b = &data.benchmark;
        let priority = config.priority_of(&b.source_id).max(1) as f64;
        for row in &data.rows {
            if row.model_id.is_empty() {
                continue;
            }
            let acc = accs.entry(row.model_id.clone()).or_default();
            let mut weight = priority * if row.effort.is_none() { 1.0 } else { 0.7 };
            if row.model_name.contains(' ') {
                weight += 2.0;
            }
            if !row.model_name.contains('_') {
                weight += 0.5;
            }
            *acc.name_votes.entry(row.model_name.clone()).or_insert(0.0) += weight;
            if let Some(org) = row.organization.as_ref().filter(|s| !s.is_empty()) {
                *acc.org_votes.entry(org.clone()).or_insert(0.0) += weight;
            }
            if let Some(country) = row.country.as_ref().filter(|s| !s.is_empty()) {
                *acc.country_votes.entry(country.clone()).or_insert(0.0) += weight;
            }
            match row.is_open {
                Some(true) => acc.open_true = true,
                Some(false) => acc.open_false = true,
                None => {}
            }
            if let Some(date) = row.release_date.as_ref().filter(|s| !s.is_empty()) {
                if !acc.release_dates.contains(date) {
                    acc.release_dates.push(date.clone());
                }
            }
            let score = ModelScore {
                benchmark_id: b.id.clone(),
                benchmark_name: b.name.clone(),
                benchmark_short: b.short_name.clone(),
                category: b.category.clone(),
                source_id: b.source_id.clone(),
                source_name: b.source_name.clone(),
                rank: row.rank,
                score: row.score,
                unit: b.unit.clone(),
                score_label: b.score_label.clone(),
                normalized: row.normalized,
                cost_usd: row.cost_usd,
                cost_unit: row.cost_unit.clone(),
                harness: row.harness.clone(),
                effort: row.effort.clone(),
                is_open: row.is_open,
                release_date: row.release_date.clone(),
                is_new: row.is_new,
                delta: row.delta,
                rank_delta: row.rank_delta,
            };
            match acc.best.get(&b.id) {
                Some((existing_score, existing_rank, _))
                    if (*existing_score > row.score + 1e-9)
                        || ((*existing_score - row.score).abs() <= 1e-9
                            && *existing_rank <= row.rank) => {}
                _ => {
                    acc.best.insert(b.id.clone(), (row.score, row.rank, score));
                }
            }
        }
    }

    let mut models: Vec<ModelProfile> = accs
        .into_iter()
        .map(|(id, acc)| {
            let name = argmax(&acc.name_votes).unwrap_or_else(|| id.clone());
            let organization = argmax(&acc.org_votes);
            let country = argmax(&acc.country_votes);
            let is_open = if acc.open_true {
                Some(true)
            } else if acc.open_false {
                Some(false)
            } else {
                None
            };
            let release_date = acc.release_dates.iter().min().cloned();
            let mut scores: Vec<ModelScore> = acc.best.into_values().map(|(_, _, s)| s).collect();
            scores.sort_by_key(|s| bench_order.get(&s.benchmark_id).copied().unwrap_or(usize::MAX));
            let coverage = scores.len();
            let normalized_index = if coverage > 0 {
                scores.iter().map(|s| s.normalized).sum::<f64>() / coverage as f64
            } else {
                0.0
            };
            let best_rank = scores.iter().map(|s| s.rank).min().unwrap_or(0);
            let is_new = scores.iter().any(|s| s.is_new);
            let mut sources: Vec<String> = scores
                .iter()
                .map(|s| s.source_id.clone())
                .collect::<HashSet<_>>()
                .into_iter()
                .collect();
            sources.sort_by(|a, b| config.priority_of(b).cmp(&config.priority_of(a)));
            ModelProfile {
                id,
                name,
                organization,
                is_open,
                country,
                release_date,
                coverage,
                sources,
                best_rank,
                normalized_index,
                is_new,
                scores,
            }
        })
        .collect();

    models.sort_by(|a, b| {
        b.coverage
            .cmp(&a.coverage)
            .then_with(|| cmp_score_desc(a.normalized_index, b.normalized_index))
            .then_with(|| a.name.cmp(&b.name))
    });
    models
}

fn argmax(map: &BTreeMap<String, f64>) -> Option<String> {
    map.iter()
        .max_by(|a, b| {
            a.1.partial_cmp(b.1)
                .unwrap_or(Ordering::Equal)
                .then_with(|| b.0.cmp(a.0))
        })
        .map(|(k, _)| k.clone())
}

// ————————————————————————————————————————————————————————————————
// API projections
// ————————————————————————————————————————————————————————————————

pub fn benchmark_summaries(snapshot: &Snapshot, preview_len: usize) -> Vec<BenchmarkSummary> {
    snapshot
        .benchmarks
        .iter()
        .map(|b| BenchmarkSummary::from_data(b, preview_len))
        .collect()
}

pub fn overview_payload(
    config: &AppConfig,
    snapshot: &Snapshot,
    analysis_settings: &AnalysisSettings,
    runtime: &BTreeMap<String, SourceRuntime>,
    runs: &[SyncRun],
    _next_run_at: DateTime<Utc>,
    progress_active: bool,
    progress_current: &[String],
) -> OverviewPayload {
    let summaries = benchmark_summaries(snapshot, 3);
    let sources: Vec<SourceBrief> = config
        .sources
        .iter()
        .map(|s| {
            let rt = runtime.get(&s.id).cloned().unwrap_or_default();
            let status = resolve_health(s, &rt, progress_active, progress_current);
            SourceBrief {
                id: s.id.clone(),
                name: s.name.clone(),
                short_name: short_name_of(s),
                publisher: s.publisher.clone(),
                status,
                kind: s.kind,
                last_success_at: rt.last_success_at,
                benchmarks_count: rt.benchmarks_count,
                rows_count: rt.rows_count,
                error: rt.error,
            }
        })
        .collect();
    let sources_total = config.enabled_sources().count();
    let sources_online = sources
        .iter()
        .filter(|s| {
            config
                .source(&s.id)
                .map(|c| c.enabled)
                .unwrap_or(false)
                && (s.status == "ok" || s.status == "syncing")
        })
        .count();

    let last_run = runs.first();
    let categories: Vec<CategorySummary> = config
        .categories
        .iter()
        .map(|cat| {
            let ids: Vec<String> = snapshot
                .benchmarks
                .iter()
                .filter(|b| b.benchmark.category == cat.id)
                .map(|b| b.benchmark.id.clone())
                .collect();
            let leader = snapshot
                .benchmarks
                .iter()
                .filter(|b| b.benchmark.category == cat.id)
                .find(|b| b.benchmark.featured)
                .or_else(|| {
                    snapshot
                        .benchmarks
                        .iter()
                        .find(|b| b.benchmark.category == cat.id)
                })
                .and_then(|b| {
                    b.rows
                        .first()
                        .map(|r| row_preview(r, &b.benchmark.unit))
                });
            CategorySummary {
                id: cat.id.clone(),
                name: cat.name.clone(),
                description: cat.description.clone(),
                color: cat.color.clone(),
                icon: cat.icon.clone(),
                benchmark_count: ids.len(),
                benchmark_ids: ids,
                leader,
            }
        })
        .collect();

    let mut recent = summaries.clone();
    recent.sort_by(|a, b| recent_key(b).cmp(&recent_key(a)));
    recent.truncate(6);

    let mut spotlight: Vec<ModelProfile> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for wanted in &config.overview.spotlight_model_ids {
        let target = if snapshot.model(wanted).is_some() {
            wanted.clone()
        } else {
            canonical_model_id(wanted, &config.model_rules)
        };
        if let Some(model) = snapshot.model(&target) {
            if seen.insert(model.id.clone()) {
                spotlight.push(model.clone());
            }
        }
    }
    for model in &snapshot.models {
        if spotlight.len() >= 4 {
            break;
        }
        if seen.insert(model.id.clone()) {
            spotlight.push(model.clone());
        }
    }

    let total_usage_tokens = snapshot
        .usage
        .first()
        .map(|u| u.series.iter().map(|p| p.tokens).sum::<f64>())
        .filter(|v| *v > 0.0);

    OverviewPayload {
        generated_at: snapshot.generated_at,
        stats: OverviewStats {
            models: snapshot.stats.models,
            benchmarks: snapshot.stats.benchmarks,
            rows: snapshot.stats.rows,
            open_models: snapshot.stats.open_models,
            sources_total,
            sources_online,
            last_sync_ms: last_run.and_then(|r| {
                if r.kind == "manual" || r.kind == "scheduled" || r.scope.is_none() {
                    Some(r.duration_ms)
                } else {
                    None
                }
            }),
            last_sync_at: snapshot.generated_at,
            refresh_minutes: config.refresh_minutes,
            total_usage_tokens,
        },
        categories,
        benchmarks: summaries,
        recent,
        spotlight,
        usage: snapshot.usage.clone(),
        sources,
        hero_benchmark_ids: snapshot.hero_benchmark_ids.clone(),
        analysis: crate::analysis::build_analysis_with_settings(config, snapshot, analysis_settings),
    }
}

fn recent_key(b: &BenchmarkSummary) -> String {
    b.updated_at
        .clone()
        .unwrap_or_else(|| b.fetched_at.date_naive().format("%Y-%m-%d").to_string())
}

fn row_preview(r: &crate::models::ScoreRow, unit: &str) -> RowPreview {
    RowPreview {
        rank: r.rank,
        model_id: r.model_id.clone(),
        model_name: r.model_name.clone(),
        organization: r.organization.clone(),
        score: r.score,
        normalized: r.normalized,
        unit: unit.to_string(),
        delta: r.delta,
        is_open: r.is_open,
        cost_usd: r.cost_usd,
        cost_unit: r.cost_unit.clone(),
    }
}

pub fn short_name_of(s: &crate::config::SourceConfig) -> String {
    if s.short_name.is_empty() {
        s.name.clone()
    } else {
        s.short_name.clone()
    }
}

pub fn resolve_health(
    source: &crate::config::SourceConfig,
    runtime: &SourceRuntime,
    syncing: bool,
    current: &[String],
) -> String {
    if !source.enabled {
        return "disabled".into();
    }
    if syncing && current.iter().any(|id| id == &source.id) {
        return "syncing".into();
    }
    if runtime.status.is_empty() {
        "idle".into()
    } else {
        runtime.status.clone()
    }
}

pub fn sources_payload(
    config: &AppConfig,
    snapshot: Option<&Snapshot>,
    runtime: &BTreeMap<String, SourceRuntime>,
    runs: &[SyncRun],
    progress: &ProgressState,
    next_run_at: DateTime<Utc>,
) -> SourcesPayload {
    let sources: Vec<SourceDetail> = config
        .sources
        .iter()
        .map(|s| {
            let rt = runtime.get(&s.id).cloned().unwrap_or_default();
            let benchmarks: Vec<SourceBenchmarkRef> = snapshot
                .map(|snap| {
                    snap.benchmarks
                        .iter()
                        .filter(|b| b.benchmark.source_id == s.id)
                        .map(|b| SourceBenchmarkRef {
                            id: b.benchmark.id.clone(),
                            name: b.benchmark.name.clone(),
                            short_name: b.benchmark.short_name.clone(),
                            category: b.benchmark.category.clone(),
                            row_count: b.benchmark.row_count,
                            updated_at: b.benchmark.updated_at.clone(),
                            fetched_at: b.benchmark.fetched_at,
                        })
                        .collect()
                })
                .unwrap_or_default();
            let health = resolve_health(s, &rt, progress.active, &progress.current_source_ids);
            SourceDetail {
                config: s.clone(),
                runtime: rt,
                benchmarks,
                health,
            }
        })
        .collect();
    SourcesPayload {
        generated_at: snapshot.map(|s| s.generated_at),
        refresh_minutes: config.refresh_minutes,
        next_run_at,
        syncing: progress.active,
        progress: progress.clone(),
        sources,
        runs: runs.to_vec(),
    }
}
