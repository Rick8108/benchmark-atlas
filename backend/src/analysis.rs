use std::cmp::Ordering;
use std::collections::HashMap;
use tracing::warn;

use crate::config::{
    AnalysisBenchmarkConfig, AnalysisConfig, AnalysisScoring, AnalysisSettings, AppConfig,
    MissingStrategy,
};
use crate::models::{
    AnalysisBenchmark, AnalysisComponent, AnalysisEntry, AnalysisPayload, ModelProfile, Snapshot,
    TopModelRef,
};

/// Robust z-scores are displayed as `50 + scale * z`, so 50 is the median.
/// The median/MAD standardization and clip follow the approach documented by
/// 781316853/llm-benchmark (MIT); see THIRD_PARTY_NOTICES.md.
const ROBUST_DISPLAY_SCALE: f64 = 15.0;
const ROBUST_Z_CLIP: f64 = 3.0;
/// Logistic head-to-head smoothing temperature in z-score units.
const H2H_TAU: f64 = 0.8;
const PAIR_BALANCE_SCALE: f64 = ROBUST_DISPLAY_SCALE * H2H_TAU;

struct SelectedBenchmark<'a> {
    entry: &'a AnalysisBenchmarkConfig,
    data: &'a crate::models::BenchmarkData,
    weight: f64,
    /// model_id -> (raw score, effective 0-100 score under the selected scoring mode)
    values: HashMap<String, (f64, f64)>,
    /// Median of the normalized single-benchmark scores, used as the Bayes prior.
    prior: Option<f64>,
    higher_is_better: bool,
}

/// Build the composite index using the system-recommended formula settings.
pub fn build_analysis(config: &AppConfig, snapshot: &Snapshot) -> AnalysisPayload {
    let settings = config.analysis.default_settings();
    build_analysis_with_settings(config, snapshot, &settings)
}

/// Build the composite index using persisted user settings.
pub fn build_analysis_with_settings(
    config: &AppConfig,
    snapshot: &Snapshot,
    settings: &AnalysisSettings,
) -> AnalysisPayload {
    let cfg = &config.analysis;

    let selected: Vec<SelectedBenchmark> = cfg
        .benchmarks
        .iter()
        .filter_map(|entry| {
            let weight = settings
                .weights
                .get(&entry.benchmark_id)
                .copied()
                .unwrap_or(entry.weight);
            if !weight.is_finite() || weight <= 0.0 {
                warn!(benchmark = %entry.benchmark_id, weight, "skipping analysis benchmark with non-positive weight");
                return None;
            }
            match snapshot.benchmark(&entry.benchmark_id) {
                Some(data) => {
                    let values = benchmark_values(snapshot, data, settings.scoring);
                    let prior = median_of(values.values().map(|(_, normalized)| *normalized));
                    Some(SelectedBenchmark {
                        entry,
                        data,
                        weight,
                        values,
                        prior,
                        higher_is_better: data.benchmark.higher_is_better,
                    })
                }
                None => {
                    warn!(benchmark = %entry.benchmark_id, "analysis benchmark not present in snapshot");
                    None
                }
            }
        })
        .collect();

    let total_weight: f64 = selected.iter().map(|s| s.weight).sum();
    let total_benchmarks = selected.len();
    let formula = formula_text(settings);
    let scoring_text = scoring_text(settings);
    let notes = effective_notes(cfg, settings);

    if total_benchmarks == 0 || total_weight <= 0.0 {
        return AnalysisPayload {
            name: cfg.name.clone(),
            tagline: cfg.tagline.clone(),
            description: cfg.description.clone(),
            formula,
            relative_score: scoring_text,
            scoring: settings.scoring,
            missing_strategy: settings.missing_strategy,
            missing_score: settings.missing_score,
            bayes_prior_weight: settings.bayes_prior_weight,
            bayes_conf_threshold: settings.bayes_conf_threshold,
            bayes_penalty_max: settings.bayes_penalty_max,
            tie_tolerance: settings.tie_tolerance,
            dominance_tiebreak: settings.dominance_tiebreak,
            notes,
            min_benchmarks: settings.min_benchmarks,
            min_weight_pct: settings.min_weight_pct,
            total_weight,
            total_benchmarks,
            tracked_models: snapshot.models.len(),
            qualified_models: 0,
            benchmarks: Vec::new(),
            leaderboard: Vec::new(),
        };
    }

    let weight_pct = |weight: f64| round1(weight / total_weight * 100.0);

    let benchmarks: Vec<AnalysisBenchmark> = selected
        .iter()
        .map(|selected_bench| {
            let b = &selected_bench.data.benchmark;
            let category = config.categories.iter().find(|c| c.id == b.category);
            let covered_models = snapshot
                .models
                .iter()
                .filter(|m| m.scores.iter().any(|s| s.benchmark_id == b.id))
                .count();
            AnalysisBenchmark {
                id: b.id.clone(),
                name: b.name.clone(),
                short_name: b.short_name.clone(),
                category: b.category.clone(),
                category_name: category.map(|c| c.name.clone()).unwrap_or_else(|| b.category.clone()),
                category_icon: category.map(|c| c.icon.clone()).unwrap_or_default(),
                color: category
                    .map(|c| c.color.clone())
                    .unwrap_or_else(|| "var(--chart-1)".to_string()),
                description: b.description.clone(),
                focus: selected_bench.entry.focus.clone(),
                rationale: selected_bench.entry.rationale.clone(),
                weight: selected_bench.weight,
                weight_pct: weight_pct(selected_bench.weight),
                source_name: b.source_name.clone(),
                publisher: b.publisher.clone(),
                homepage: b.homepage.clone(),
                unit: b.unit.clone(),
                score_label: b.score_label.clone(),
                updated_at: b.updated_at.clone(),
                row_count: b.row_count,
                covered_models,
                top_model: selected_bench.data.rows.first().map(|row| TopModelRef {
                    model_id: row.model_id.clone(),
                    model_name: row.model_name.clone(),
                    score: row.score,
                }),
            }
        })
        .collect();

    let min_benchmarks = settings.min_benchmarks.clamp(1, total_benchmarks.max(1));
    let min_weight_pct = settings.min_weight_pct.clamp(0.0, 100.0);

    let mut leaderboard: Vec<AnalysisEntry> = snapshot
        .models
        .iter()
        .filter_map(|model| {
            evaluate_model(
                model,
                &selected,
                settings,
                total_weight,
                min_benchmarks,
                min_weight_pct,
            )
        })
        .collect();

    rank_leaderboard(&mut leaderboard, &selected, settings);

    AnalysisPayload {
        name: cfg.name.clone(),
        tagline: cfg.tagline.clone(),
        description: cfg.description.clone(),
        formula,
        relative_score: scoring_text,
        scoring: settings.scoring,
        missing_strategy: settings.missing_strategy,
        missing_score: settings.missing_score,
        bayes_prior_weight: settings.bayes_prior_weight,
        bayes_conf_threshold: settings.bayes_conf_threshold,
        bayes_penalty_max: settings.bayes_penalty_max,
        tie_tolerance: settings.tie_tolerance,
        dominance_tiebreak: settings.dominance_tiebreak,
        notes,
        min_benchmarks,
        min_weight_pct,
        total_weight,
        total_benchmarks,
        tracked_models: snapshot.models.len(),
        qualified_models: leaderboard.len(),
        benchmarks,
        leaderboard,
    }
}

/// Compute each model's best raw score on a benchmark and convert it to the
/// configured 0-100 score.
fn benchmark_values(
    snapshot: &Snapshot,
    data: &crate::models::BenchmarkData,
    scoring: AnalysisScoring,
) -> HashMap<String, (f64, f64)> {
    let mut rows: Vec<(String, f64, f64)> = Vec::new();
    for model in &snapshot.models {
        if let Some(score) = model
            .scores
            .iter()
            .find(|s| s.benchmark_id == data.benchmark.id)
        {
            if score.score.is_finite() {
                rows.push((
                    model.id.clone(),
                    score.score,
                    score.normalized.clamp(0.0, 100.0),
                ));
            }
        }
    }
    if rows.is_empty() {
        return HashMap::new();
    }
    let higher_is_better = data.benchmark.higher_is_better;
    match scoring {
        AnalysisScoring::Relative => rows
            .into_iter()
            .map(|(id, raw, normalized)| (id, (raw, normalized)))
            .collect(),
        AnalysisScoring::Percentile => percentile_values(rows, higher_is_better),
        AnalysisScoring::Robust => robust_values(rows, higher_is_better),
    }
}

fn percentile_values(
    mut rows: Vec<(String, f64, f64)>,
    higher_is_better: bool,
) -> HashMap<String, (f64, f64)> {
    rows.sort_by(|a, b| {
        let order = if higher_is_better {
            b.1.partial_cmp(&a.1)
        } else {
            a.1.partial_cmp(&b.1)
        }
        .unwrap_or(Ordering::Equal);
        order.then_with(|| a.0.cmp(&b.0))
    });
    let n = rows.len();
    let mut out = HashMap::with_capacity(n);
    let mut rank = 0u32;
    let mut previous_score: Option<f64> = None;
    for (index, (model_id, raw_score, _)) in rows.iter().enumerate() {
        if previous_score
            .map(|previous| (previous - *raw_score).abs() > 1e-9)
            .unwrap_or(true)
        {
            rank = index as u32 + 1;
        }
        previous_score = Some(*raw_score);
        let percentile = if n <= 1 {
            100.0
        } else {
            (((n as f64 - rank as f64) / (n as f64 - 1.0)) * 100.0).clamp(0.0, 100.0)
        };
        out.insert(model_id.clone(), (*raw_score, percentile));
    }
    out
}

/// Robust single-benchmark score: center on the median, scale by 1.4826×MAD
/// with IQR and population-SD fallbacks, clip z at ±3, and map to 0-100 with
/// 50 as the panel median. A degenerate constant benchmark maps everyone to 50.
fn robust_values(
    rows: Vec<(String, f64, f64)>,
    higher_is_better: bool,
) -> HashMap<String, (f64, f64)> {
    let sign = if higher_is_better { 1.0 } else { -1.0 };
    let directed: Vec<f64> = rows.iter().map(|row| row.1 * sign).collect();
    let mut sorted = directed.clone();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));

    let center = median_sorted(&sorted);
    let mut deviations: Vec<f64> = directed
        .iter()
        .map(|value| (value - center).abs())
        .collect();
    deviations.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
    let mut scale = median_sorted(&deviations) * 1.4826;
    if !(scale > 0.0) {
        let q25 = quantile_nearest(&sorted, 0.25);
        let q75 = quantile_nearest(&sorted, 0.75);
        scale = (q75 - q25) / 1.349;
    }
    if !(scale > 0.0) {
        let mean = directed.iter().sum::<f64>() / directed.len() as f64;
        let variance = directed
            .iter()
            .map(|value| (value - mean).powi(2))
            .sum::<f64>()
            / directed.len() as f64;
        scale = variance.sqrt();
    }

    rows.into_iter()
        .zip(directed)
        .map(|((model_id, raw_score, _), directed_score)| {
            let normalized = if scale > 0.0 && scale.is_finite() {
                let z = ((directed_score - center) / scale).clamp(-ROBUST_Z_CLIP, ROBUST_Z_CLIP);
                (50.0 + ROBUST_DISPLAY_SCALE * z).clamp(0.0, 100.0)
            } else {
                50.0
            };
            (model_id, (raw_score, normalized))
        })
        .collect()
}

fn median_sorted(sorted: &[f64]) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let mid = sorted.len() / 2;
    if sorted.len() % 2 == 1 {
        sorted[mid]
    } else {
        (sorted[mid - 1] + sorted[mid]) / 2.0
    }
}

fn median_of<I: Iterator<Item = f64>>(values: I) -> Option<f64> {
    let mut sorted: Vec<f64> = values.filter(|value| value.is_finite()).collect();
    if sorted.is_empty() {
        return None;
    }
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(Ordering::Equal));
    Some(median_sorted(&sorted))
}

fn quantile_nearest(sorted: &[f64], p: f64) -> f64 {
    if sorted.is_empty() {
        return 0.0;
    }
    let index = ((sorted.len() as f64 - 1.0) * p).round() as usize;
    sorted[index.min(sorted.len() - 1)]
}

fn evaluate_model(
    model: &ModelProfile,
    selected: &[SelectedBenchmark<'_>],
    settings: &AnalysisSettings,
    total_weight: f64,
    min_benchmarks: usize,
    min_weight_pct: f64,
) -> Option<AnalysisEntry> {
    let total_benchmarks = selected.len();
    let mut coverage = 0usize;
    let mut covered_weight = 0.0f64;
    let mut weighted_sum = 0.0f64;
    let mut cells: Vec<Option<(f64, f64)>> = Vec::with_capacity(total_benchmarks);

    for selected_bench in selected {
        match selected_bench.values.get(&model.id) {
            Some(&(raw_score, normalized)) => {
                let normalized = normalized.clamp(0.0, 100.0);
                coverage += 1;
                covered_weight += selected_bench.weight;
                weighted_sum += normalized * selected_bench.weight;
                cells.push(Some((raw_score, normalized)));
            }
            None => cells.push(None),
        }
    }

    if coverage == 0 || coverage < min_benchmarks || covered_weight <= 0.0 {
        return None;
    }
    if covered_weight * 100.0 + 1e-9 < total_weight * min_weight_pct {
        return None;
    }
    if settings.missing_strategy == MissingStrategy::Exclude && coverage < total_benchmarks {
        return None;
    }

    let missing_score = settings.missing_score.clamp(0.0, 100.0);
    let missing_weight = (total_weight - covered_weight).max(0.0);
    let mut bayes_fields: Option<(f64, f64, f64, f64, f64, f64)> = None;
    let (score, denominator) = match settings.missing_strategy {
        MissingStrategy::Renormalize | MissingStrategy::Exclude => {
            (weighted_sum / covered_weight, covered_weight)
        }
        MissingStrategy::Zero => (weighted_sum / total_weight, total_weight),
        MissingStrategy::Fixed => (
            (weighted_sum + missing_weight * missing_score) / total_weight,
            total_weight,
        ),
        MissingStrategy::Bayes => {
            let observed_mean = weighted_sum / covered_weight;
            let prior_weight = settings.bayes_prior_weight.clamp(0.0, 100.0);
            let prior_numerator: f64 = selected
                .iter()
                .filter_map(|bench| bench.prior.map(|prior| bench.weight * prior))
                .sum();
            let prior_denominator: f64 = selected
                .iter()
                .filter(|bench| bench.prior.is_some())
                .map(|bench| bench.weight)
                .sum();
            let prior_mean = if prior_denominator > 0.0 {
                prior_numerator / prior_denominator
            } else {
                observed_mean
            };
            let denominator = covered_weight + prior_weight;
            let empirical_bayes = if denominator > 0.0 {
                (covered_weight * observed_mean + prior_weight * prior_mean) / denominator
            } else {
                observed_mean
            };
            let confidence = if total_weight > 0.0 {
                covered_weight / total_weight
            } else {
                0.0
            };
            let threshold = settings.bayes_conf_threshold.clamp(1.0, 100.0) / 100.0;
            let deficit = ((threshold - confidence) / threshold).max(0.0);
            let penalty = settings.bayes_penalty_max.clamp(0.0, 100.0) * deficit * deficit;
            let score = (empirical_bayes - penalty).max(0.0);
            let prior_term = if denominator > 0.0 {
                prior_weight * prior_mean / denominator
            } else {
                0.0
            };
            bayes_fields = Some((
                observed_mean,
                prior_mean,
                confidence * 100.0,
                prior_weight,
                prior_term,
                penalty,
            ));
            (score, if denominator > 0.0 { denominator } else { covered_weight })
        }
    };

    let components: Vec<AnalysisComponent> = selected
        .iter()
        .zip(cells)
        .map(|(selected_bench, cell)| {
            let weight_pct = round1(selected_bench.weight / total_weight * 100.0);
            match cell {
                Some((raw_score, normalized)) => AnalysisComponent {
                    benchmark_id: selected_bench.entry.benchmark_id.clone(),
                    raw_score: Some(raw_score),
                    normalized: Some(normalized),
                    contribution: Some(normalized * selected_bench.weight / denominator),
                    unit: selected_bench.data.benchmark.unit.clone(),
                    weight_pct,
                },
                None => AnalysisComponent {
                    benchmark_id: selected_bench.entry.benchmark_id.clone(),
                    raw_score: None,
                    normalized: None,
                    contribution: match settings.missing_strategy {
                        MissingStrategy::Zero => Some(0.0),
                        MissingStrategy::Fixed => {
                            Some(missing_score * selected_bench.weight / total_weight)
                        }
                        MissingStrategy::Renormalize
                        | MissingStrategy::Exclude
                        | MissingStrategy::Bayes => None,
                    },
                    unit: selected_bench.data.benchmark.unit.clone(),
                    weight_pct,
                },
            }
        })
        .collect();

    let is_estimated =
        matches!(settings.missing_strategy, MissingStrategy::Bayes) && coverage < total_benchmarks;
    let (observed_mean, prior_mean, confidence_pct, prior_weight, prior_term, sparse_penalty) =
        match bayes_fields {
            Some((observed, prior, confidence, weight, term, penalty)) => (
                Some(round1(observed)),
                Some(round1(prior)),
                Some(round1(confidence)),
                Some(round1(weight)),
                Some(round1(term)),
                Some(round1(penalty)),
            ),
            None => (None, None, None, None, None, None),
        };

    Some(AnalysisEntry {
        rank: 0,
        tier: 0,
        tier_size: 0,
        pair_balance: None,
        model_id: model.id.clone(),
        model_name: model.name.clone(),
        organization: model.organization.clone(),
        is_open: model.is_open,
        is_new: model.is_new,
        score: round1(score),
        coverage,
        total_benchmarks,
        coverage_weight_pct: round1(covered_weight / total_weight * 100.0),
        is_complete: coverage == total_benchmarks,
        observed_mean,
        confidence_pct,
        prior_mean,
        prior_weight,
        prior_term,
        sparse_penalty,
        is_estimated,
        components,
    })
}

fn rank_leaderboard(
    leaderboard: &mut Vec<AnalysisEntry>,
    selected: &[SelectedBenchmark<'_>],
    settings: &AnalysisSettings,
) {
    leaderboard.sort_by(|a, b| {
        cmp_score_desc(a.score, b.score)
            .then_with(|| b.coverage.cmp(&a.coverage))
            .then_with(|| cmp_f64_desc(a.coverage_weight_pct, b.coverage_weight_pct))
            .then_with(|| a.model_name.cmp(&b.model_name))
            .then_with(|| a.model_id.cmp(&b.model_id))
    });

    if settings.tie_tolerance > 1e-9 {
        let tolerance = settings.tie_tolerance;
        let scores: Vec<f64> = leaderboard.iter().map(|entry| entry.score).collect();
        let mut ranges: Vec<(usize, usize)> = Vec::new();
        let mut start = 0usize;
        let mut anchor = scores[0];
        for (index, score) in scores.iter().enumerate().skip(1) {
            if anchor - score >= tolerance - 1e-9 {
                ranges.push((start, index));
                start = index;
                anchor = *score;
            }
        }
        ranges.push((start, scores.len()));

        let mut ordered: Vec<AnalysisEntry> = Vec::with_capacity(scores.len());
        let mut iter = leaderboard.drain(..);
        for (tier_index, (range_start, range_end)) in ranges.into_iter().enumerate() {
            let tier_size = range_end - range_start;
            let mut tier: Vec<AnalysisEntry> = iter.by_ref().take(tier_size).collect();
            for entry in &mut tier {
                entry.tier = tier_index as u32 + 1;
                entry.tier_size = tier_size;
            }
            if tier_size > 1 && settings.dominance_tiebreak {
                for index in 0..tier.len() {
                    if let Some(balance) = pair_balance(&tier, index, selected) {
                        tier[index].pair_balance = Some(round1(balance * 100.0));
                    }
                }
                let mut remaining = tier;
                while !remaining.is_empty() {
                    let length = remaining.len();
                    let mut layer_flags = vec![false; length];
                    for index in 0..length {
                        let dominated = (0..length).any(|other| {
                            other != index && dominates(&remaining[other], &remaining[index], selected)
                        });
                        if !dominated {
                            layer_flags[index] = true;
                        }
                    }
                    let mut layer_indices: Vec<usize> = layer_flags
                        .iter()
                        .enumerate()
                        .filter_map(|(index, flag)| flag.then_some(index))
                        .collect();
                    if layer_indices.is_empty() {
                        layer_indices = (0..length).collect();
                    }
                    let mut layer = Vec::with_capacity(layer_indices.len());
                    let mut rest = Vec::with_capacity(length - layer_indices.len());
                    for (index, entry) in remaining.into_iter().enumerate() {
                        if layer_indices.contains(&index) {
                            layer.push(entry);
                        } else {
                            rest.push(entry);
                        }
                    }
                    layer.sort_by(|a, b| {
                        cmp_score_desc(a.score, b.score)
                            .then_with(|| b.coverage.cmp(&a.coverage))
                            .then_with(|| cmp_f64_desc(a.coverage_weight_pct, b.coverage_weight_pct))
                            .then_with(|| {
                                cmp_f64_desc(
                                    a.pair_balance.unwrap_or(0.0),
                                    b.pair_balance.unwrap_or(0.0),
                                )
                            })
                            .then_with(|| a.model_name.cmp(&b.model_name))
                            .then_with(|| a.model_id.cmp(&b.model_id))
                    });
                    ordered.extend(layer);
                    remaining = rest;
                }
            } else {
                tier.sort_by(|a, b| {
                    cmp_score_desc(a.score, b.score)
                        .then_with(|| b.coverage.cmp(&a.coverage))
                        .then_with(|| cmp_f64_desc(a.coverage_weight_pct, b.coverage_weight_pct))
                        .then_with(|| a.model_name.cmp(&b.model_name))
                        .then_with(|| a.model_id.cmp(&b.model_id))
                });
                ordered.extend(tier);
            }
        }
        for (index, entry) in ordered.iter_mut().enumerate() {
            entry.rank = index as u32 + 1;
        }
        drop(iter);
        *leaderboard = ordered;
    } else {
        let mut tier = 0u32;
        let mut index = 0usize;
        while index < leaderboard.len() {
            let group_start = index;
            let score = leaderboard[index].score;
            while index < leaderboard.len() && (leaderboard[index].score - score).abs() <= 1e-9 {
                index += 1;
            }
            tier += 1;
            let group_size = index - group_start;
            let rank = group_start as u32 + 1;
            for entry in &mut leaderboard[group_start..index] {
                entry.rank = rank;
                entry.tier = tier;
                entry.tier_size = group_size;
            }
        }
    }
}

fn dominates(
    a: &AnalysisEntry,
    b: &AnalysisEntry,
    selected: &[SelectedBenchmark<'_>],
) -> bool {
    let mut shared = 0usize;
    for (index, bench) in selected.iter().enumerate() {
        let a_raw = a.components.get(index).and_then(|component| component.raw_score);
        let b_raw = b.components.get(index).and_then(|component| component.raw_score);
        let (Some(a_raw), Some(b_raw)) = (a_raw, b_raw) else {
            continue;
        };
        shared += 1;
        let a_strictly_better = if bench.higher_is_better {
            a_raw > b_raw + 1e-9
        } else {
            a_raw + 1e-9 < b_raw
        };
        if !a_strictly_better {
            return false;
        }
    }
    shared > 0
}

fn head_to_head(
    a: &AnalysisEntry,
    b: &AnalysisEntry,
    selected: &[SelectedBenchmark<'_>],
) -> Option<f64> {
    let mut numerator = 0.0;
    let mut denominator = 0.0;
    for (index, bench) in selected.iter().enumerate() {
        let a_norm = a.components.get(index).and_then(|component| component.normalized);
        let b_norm = b.components.get(index).and_then(|component| component.normalized);
        if let (Some(a_norm), Some(b_norm)) = (a_norm, b_norm) {
            let diff = (a_norm - b_norm) / PAIR_BALANCE_SCALE;
            let probability = 1.0 / (1.0 + (-diff).exp());
            numerator += bench.weight * probability;
            denominator += bench.weight;
        }
    }
    (denominator > 0.0).then_some(numerator / denominator)
}

fn pair_balance(
    items: &[AnalysisEntry],
    index: usize,
    selected: &[SelectedBenchmark<'_>],
) -> Option<f64> {
    let mut sum = 0.0;
    let mut count = 0usize;
    for (other_index, other) in items.iter().enumerate() {
        if other_index == index {
            continue;
        }
        if let Some(value) = head_to_head(&items[index], other, selected) {
            sum += value;
            count += 1;
        }
    }
    (count > 0).then_some(sum / count as f64)
}

fn scoring_text(settings: &AnalysisSettings) -> String {
    scoring_text_locale(settings, crate::i18n::Locale::Zh)
}

pub(crate) fn scoring_text_locale(settings: &AnalysisSettings, locale: crate::i18n::Locale) -> String {
    use crate::i18n::Locale;
    match locale {
        Locale::Zh => {
            let scoring = match settings.scoring {
                AnalysisScoring::Relative => "单榜得分 = 模型分数 ÷ 该榜最高分 × 100",
                AnalysisScoring::Percentile => {
                    "单榜得分 =（该榜模型数 − 名次）÷（该榜模型数 − 1）× 100"
                }
                AnalysisScoring::Robust => {
                    "单榜得分 = clip(50 + 15 × 稳健 z 分, 0, 100)；z 分以中位数为中心、1.4826×MAD（退化时回退 IQR/标准差）为尺度，截断 ±3"
                }
            };
            let missing = match settings.missing_strategy {
                MissingStrategy::Renormalize => "缺失项不计入分母，按已覆盖权重折算",
                MissingStrategy::Zero => "缺失项按 0 分计入全部权重",
                MissingStrategy::Fixed => "缺失项按固定分计入全部权重",
                MissingStrategy::Exclude => "仅完整覆盖全部榜单的模型入榜",
                MissingStrategy::Bayes => "缺失项按经验贝叶斯向全榜中位基线收缩，低覆盖另计二次惩罚",
            };
            format!("{scoring}；{missing}")
        }
        Locale::En => {
            let scoring = match settings.scoring {
                AnalysisScoring::Relative => "Benchmark score = model score ÷ benchmark top score × 100",
                AnalysisScoring::Percentile => {
                    "Benchmark score = (models on benchmark − rank) ÷ (models on benchmark − 1) × 100"
                }
                AnalysisScoring::Robust => {
                    "Benchmark score = clip(50 + 15 × robust z, 0, 100); z is centered on the median with a 1.4826×MAD scale (falling back to IQR/std when degenerate), clipped at ±3"
                }
            };
            let missing = match settings.missing_strategy {
                MissingStrategy::Renormalize => "missing entries are excluded from the denominator and scores renormalize over covered weight",
                MissingStrategy::Zero => "missing entries count as 0 across all weight",
                MissingStrategy::Fixed => "missing entries count as a fixed score across all weight",
                MissingStrategy::Exclude => "only models covering every benchmark qualify",
                MissingStrategy::Bayes => {
                    "missing entries shrink toward the panel median baseline under empirical Bayes, with a separate sparse-coverage penalty"
                }
            };
            format!("{scoring}; {missing}")
        }
    }
}

fn formula_text(settings: &AnalysisSettings) -> String {
    formula_text_locale(settings, crate::i18n::Locale::Zh)
}

pub(crate) fn formula_text_locale(settings: &AnalysisSettings, locale: crate::i18n::Locale) -> String {
    use crate::i18n::Locale;
    match locale {
        Locale::Zh => match settings.missing_strategy {
            MissingStrategy::Renormalize => "Σ（单榜得分 × 权重）÷ 已覆盖权重".to_string(),
            MissingStrategy::Zero => "Σ（单榜得分 × 权重）÷ 总权重".to_string(),
            MissingStrategy::Fixed => format!(
                "（Σ（单榜得分 × 权重）+ 缺失权重 × {:.0}）÷ 总权重",
                settings.missing_score.clamp(0.0, 100.0)
            ),
            MissingStrategy::Exclude => "Σ（单榜得分 × 权重）÷ 总权重（仅完整覆盖）".to_string(),
            MissingStrategy::Bayes => format!(
                "（Σ（单榜得分 × 权重）+ {:.0} × 中位基准）÷（已覆盖权重 + {:.0}）− 稀疏惩罚（上限 {:.0} 分）",
                settings.bayes_prior_weight.clamp(0.0, 100.0),
                settings.bayes_prior_weight.clamp(0.0, 100.0),
                settings.bayes_penalty_max.clamp(0.0, 100.0)
            ),
        },
        Locale::En => match settings.missing_strategy {
            MissingStrategy::Renormalize => "Σ (benchmark score × weight) ÷ covered weight".to_string(),
            MissingStrategy::Zero => "Σ (benchmark score × weight) ÷ total weight".to_string(),
            MissingStrategy::Fixed => format!(
                "(Σ (benchmark score × weight) + missing weight × {:.0}) ÷ total weight",
                settings.missing_score.clamp(0.0, 100.0)
            ),
            MissingStrategy::Exclude => {
                "Σ (benchmark score × weight) ÷ total weight (full coverage only)".to_string()
            }
            MissingStrategy::Bayes => format!(
                "(Σ (benchmark score × weight) + {:.0} × median baseline) ÷ (covered weight + {:.0}) − sparse penalty (cap {:.0} pts)",
                settings.bayes_prior_weight.clamp(0.0, 100.0),
                settings.bayes_prior_weight.clamp(0.0, 100.0),
                settings.bayes_penalty_max.clamp(0.0, 100.0)
            ),
        },
    }
}

fn effective_notes(cfg: &AnalysisConfig, settings: &AnalysisSettings) -> Vec<String> {
    effective_notes_locale(cfg, settings, crate::i18n::Locale::Zh)
}

pub(crate) fn effective_notes_locale(
    cfg: &AnalysisConfig,
    settings: &AnalysisSettings,
    locale: crate::i18n::Locale,
) -> Vec<String> {
    use crate::i18n::Locale;
    let mut notes = Vec::new();
    match locale {
        Locale::Zh => {
            let missing_note = match settings.missing_strategy {
                MissingStrategy::Renormalize => {
                    "缺失项处理：不补分，也不计入分母；达到覆盖门槛的模型按已覆盖权重折算。".to_string()
                }
                MissingStrategy::Zero => {
                    "缺失项处理：按 0 分计入全部权重，缺榜会直接拉低综合得分。".to_string()
                }
                MissingStrategy::Fixed => format!(
                    "缺失项处理：按 {:.0} 分计入全部权重。",
                    settings.missing_score.clamp(0.0, 100.0)
                ),
                MissingStrategy::Exclude => {
                    "缺失项处理：只允许完整覆盖全部精选榜单的模型进入总排行榜。".to_string()
                }
                MissingStrategy::Bayes => format!(
                    "缺失项处理：经验贝叶斯按先验权重 {:.0} 向全榜中位基线收缩；覆盖率低于 {:.0}% 时按上限 {:.0} 分施加二次惩罚。",
                    settings.bayes_prior_weight.clamp(0.0, 100.0),
                    settings.bayes_conf_threshold.clamp(1.0, 100.0),
                    settings.bayes_penalty_max.clamp(0.0, 100.0)
                ),
            };
            notes.push(missing_note);
            if settings.scoring == AnalysisScoring::Robust {
                notes.push(
                    "稳健标准分：每张榜以全体上榜模型的中位数为中心，用 1.4826×MAD 衡量离散程度，单榜截断在 ±3 个稳健标准差，高分不再因离群值被放大。"
                        .to_string(),
                );
            }
            if settings.tie_tolerance > 1e-9 {
                let ordering = if settings.dominance_tiebreak {
                    "同档内，在双方共同参加的榜单上每一项都更高的模型优先，其后按综合分、覆盖与共同榜单净胜排序。"
                } else {
                    "同档内按综合分、覆盖与名称稳定排序。"
                };
                notes.push(format!(
                    "同档容差 {:.1} 分：综合分相差不到 {:.1} 分视为同档。{}",
                    settings.tie_tolerance, settings.tie_tolerance, ordering
                ));
            }
            notes.extend(cfg.notes.iter().cloned());
        }
        Locale::En => {
            let missing_note = match settings.missing_strategy {
                MissingStrategy::Renormalize => {
                    "Missing-score handling: no imputation and no denominator penalty; qualifying models are renormalized over covered weight."
                        .to_string()
                }
                MissingStrategy::Zero => {
                    "Missing-score handling: missing entries count as 0 across all weight, directly lowering the composite."
                        .to_string()
                }
                MissingStrategy::Fixed => format!(
                    "Missing-score handling: missing entries count as {:.0} across all weight.",
                    settings.missing_score.clamp(0.0, 100.0)
                ),
                MissingStrategy::Exclude => {
                    "Missing-score handling: only models covering every selected benchmark enter the overall leaderboard."
                        .to_string()
                }
                MissingStrategy::Bayes => format!(
                    "Missing-score handling: empirical Bayes shrinks missing entries toward the panel median baseline with prior weight {:.0}; below {:.0}% coverage a quadratic penalty applies up to {:.0} points.",
                    settings.bayes_prior_weight.clamp(0.0, 100.0),
                    settings.bayes_conf_threshold.clamp(1.0, 100.0),
                    settings.bayes_penalty_max.clamp(0.0, 100.0)
                ),
            };
            notes.push(missing_note);
            if settings.scoring == AnalysisScoring::Robust {
                notes.push(
                    "Robust standard score: each benchmark is centered on the median of all ranked models with 1.4826×MAD as the scale, and clipped at ±3 robust sigmas so high scores are no longer inflated by outliers."
                        .to_string(),
                );
            }
            if settings.tie_tolerance > 1e-9 {
                let ordering = if settings.dominance_tiebreak {
                    "Within a tier, models strictly higher on every benchmark both models took rank first, then by composite score, coverage and shared-benchmark pair balance."
                } else {
                    "Within a tier, models sort stably by composite score, coverage and name."
                };
                notes.push(format!(
                    "Tie tolerance {:.1} points: composite scores within {:.1} points share a tier. {}",
                    settings.tie_tolerance, settings.tie_tolerance, ordering
                ));
            }
            // Config-level English notes are appended by `i18n::localize_analysis_payload`.
        }
    }
    notes
}

fn round1(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

fn cmp_score_desc(a: f64, b: f64) -> std::cmp::Ordering {
    cmp_f64_desc(a, b)
}

fn cmp_f64_desc(a: f64, b: f64) -> std::cmp::Ordering {
    b.partial_cmp(&a).unwrap_or(std::cmp::Ordering::Equal)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{AnalysisBenchmarkConfig, AnalysisConfig, AppMeta, CategoryConfig};
    use crate::models::{
        Benchmark, BenchmarkData, ModelProfile, ModelScore, ScoreRow, Snapshot, SnapshotStats,
    };
    use chrono::Utc;

    fn config() -> AppConfig {
        AppConfig {
            app: AppMeta {
                name: "Atlas".into(),
                short_name: "Atlas".into(),
                tagline: "test".into(),
                description: String::new(),
                version: "test".into(),
                attribution: String::new(),
            },
            refresh_minutes: 360,
            request_timeout_seconds: 60,
            categories: vec![CategoryConfig {
                id: "reasoning".into(),
                name: "推理".into(),
                description: String::new(),
                color: "#111111".into(),
                icon: String::new(),
            }],
            model_rules: Default::default(),
            overview: Default::default(),
            analysis: AnalysisConfig {
                name: "Atlas Analysis".into(),
                tagline: "综合实力榜".into(),
                description: "测试".into(),
                formula: "加权平均".into(),
                relative_score: "相对分".into(),
                min_benchmarks: 2,
                min_weight_pct: 80.0,
                default_scoring: AnalysisScoring::Relative,
                default_missing_strategy: MissingStrategy::Renormalize,
                default_missing_score: 40.0,
                default_bayes_prior_weight: 30.0,
                default_bayes_conf_threshold: 65.0,
                default_bayes_penalty_max: 18.0,
                default_tie_tolerance: 0.0,
                default_dominance_tiebreak: true,
                notes: vec![],
                benchmarks: vec![
                    AnalysisBenchmarkConfig {
                        benchmark_id: "a".into(),
                        weight: 60.0,
                        focus: String::new(),
                        rationale: String::new(),
                    },
                    AnalysisBenchmarkConfig {
                        benchmark_id: "b".into(),
                        weight: 40.0,
                        focus: String::new(),
                        rationale: String::new(),
                    },
                ],
            },
            sources: vec![],
            en: Default::default(),
        }
    }

    fn benchmark(id: &str, top_score: f64) -> BenchmarkData {
        let mut top = ScoreRow::new("Top", top_score);
        top.model_id = "top".into();
        top.rank = 1;
        top.normalized = 100.0;
        BenchmarkData {
            benchmark: Benchmark {
                id: id.into(),
                name: id.into(),
                short_name: id.into(),
                description: "desc".into(),
                category: "reasoning".into(),
                source_id: "src".into(),
                source_name: "Source".into(),
                publisher: "Pub".into(),
                homepage: "https://example.com".into(),
                score_label: "score".into(),
                unit: "%".into(),
                score_max: Some(100.0),
                higher_is_better: true,
                featured: true,
                tags: vec![],
                license: None,
                fetched_at: Utc::now(),
                updated_at: None,
                row_count: 1,
                top_model: None,
                notes: vec![],
            },
            rows: vec![top],
        }
    }

    fn model(id: &str, name: &str, scores: Vec<(&str, f64, f64)>) -> ModelProfile {
        ModelProfile {
            id: id.into(),
            name: name.into(),
            organization: None,
            is_open: Some(true),
            country: None,
            release_date: None,
            coverage: scores.len(),
            sources: vec![],
            best_rank: 1,
            normalized_index: 0.0,
            is_new: false,
            scores: scores
                .into_iter()
                .map(|(benchmark_id, score, normalized)| ModelScore {
                    benchmark_id: benchmark_id.into(),
                    benchmark_name: benchmark_id.into(),
                    benchmark_short: benchmark_id.into(),
                    category: "reasoning".into(),
                    source_id: "src".into(),
                    source_name: "Source".into(),
                    rank: 1,
                    score,
                    unit: "%".into(),
                    score_label: "score".into(),
                    normalized,
                    cost_usd: None,
                    cost_unit: None,
                    harness: None,
                    effort: None,
                    is_open: None,
                    release_date: None,
                    is_new: false,
                    delta: None,
                    rank_delta: None,
                })
                .collect(),
        }
    }

    fn snapshot(models: Vec<ModelProfile>) -> Snapshot {
        Snapshot {
            generated_at: Utc::now(),
            stats: SnapshotStats::default(),
            benchmarks: vec![
                benchmark("a", 100.0),
                benchmark("b", 100.0),
                benchmark("c", 100.0),
            ],
            models,
            usage: vec![],
            hero_benchmark_ids: vec![],
        }
    }

    fn test_settings() -> AnalysisSettings {
        AnalysisSettings {
            weights: [("a".to_string(), 60.0), ("b".to_string(), 40.0)]
                .into_iter()
                .collect(),
            scoring: AnalysisScoring::Relative,
            missing_strategy: MissingStrategy::Renormalize,
            missing_score: 40.0,
            bayes_prior_weight: 30.0,
            bayes_conf_threshold: 65.0,
            bayes_penalty_max: 18.0,
            tie_tolerance: 0.0,
            dominance_tiebreak: true,
            min_benchmarks: 1,
            min_weight_pct: 0.0,
        }
    }

    #[test]
    fn weights_use_leader_relative_scores_and_renormalize_missing_results() {
        let cfg = config();
        let snap = snapshot(vec![
            model(
                "full",
                "Full",
                vec![("a", 100.0, 100.0), ("b", 80.0, 80.0)],
            ),
            model("partial", "Partial", vec![("a", 90.0, 90.0)]),
        ]);
        let payload = build_analysis(&cfg, &snap);
        assert_eq!(payload.total_weight, 100.0);
        assert_eq!(payload.total_benchmarks, 2);
        assert_eq!(payload.qualified_models, 1);
        let entry = &payload.leaderboard[0];
        assert_eq!(entry.model_id, "full");
        assert!((entry.score - 92.0).abs() < 1e-9);
        assert_eq!(entry.coverage, 2);
        assert!(entry.is_complete);
        assert_eq!(entry.components[0].contribution, Some(60.0));
        assert_eq!(entry.components[1].contribution, Some(32.0));
    }

    #[test]
    fn incomplete_or_ineligible_models_are_excluded_without_imputation() {
        let cfg = config();
        let snap = snapshot(vec![model(
            "partial",
            "Partial",
            vec![("a", 90.0, 90.0)],
        )]);
        let payload = build_analysis(&cfg, &snap);
        assert_eq!(payload.total_benchmarks, 2);
        assert_eq!(payload.qualified_models, 0);
        assert!(payload.benchmarks[0].top_model.is_some());
        assert_eq!(payload.benchmarks[0].covered_models, 1);
        assert_eq!(payload.benchmarks[1].covered_models, 0);
    }

    #[test]
    fn tied_scores_share_a_rank() {
        let cfg = config();
        let snap = snapshot(vec![
            model("a1", "Alpha", vec![("a", 80.0, 80.0), ("b", 80.0, 80.0)]),
            model("b1", "Beta", vec![("a", 80.0, 80.0), ("b", 80.0, 80.0)]),
            model("c1", "Gamma", vec![("a", 50.0, 50.0), ("b", 50.0, 50.0)]),
        ]);
        let payload = build_analysis(&cfg, &snap);
        assert_eq!(payload.leaderboard[0].rank, 1);
        assert_eq!(payload.leaderboard[1].rank, 1);
        assert_eq!(payload.leaderboard[2].rank, 3);
    }

    #[test]
    fn percentile_scoring_uses_rank_not_leader_ratio() {
        let cfg = config();
        let snap = snapshot(vec![
            model("m1", "M1", vec![("a", 100.0, 100.0), ("b", 100.0, 100.0)]),
            model("m2", "M2", vec![("a", 90.0, 90.0), ("b", 80.0, 80.0)]),
            model("m3", "M3", vec![("a", 50.0, 50.0), ("b", 60.0, 60.0)]),
        ]);
        let settings = AnalysisSettings {
            scoring: AnalysisScoring::Percentile,
            ..test_settings()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &settings);
        let m2 = payload
            .leaderboard
            .iter()
            .find(|e| e.model_id == "m2")
            .unwrap();
        assert!((m2.score - 50.0).abs() < 1e-9);
        assert_eq!(m2.components[0].normalized, Some(50.0));
        assert_eq!(m2.components[1].normalized, Some(50.0));
    }

    #[test]
    fn robust_scoring_uses_median_mad_and_degenerate_fallback() {
        let cfg = config();
        let snap = snapshot(vec![
            model("m1", "M1", vec![("a", 10.0, 0.0), ("b", 50.0, 100.0)]),
            model("m2", "M2", vec![("a", 20.0, 0.0), ("b", 50.0, 100.0)]),
            model("m3", "M3", vec![("a", 30.0, 0.0), ("b", 50.0, 100.0)]),
        ]);
        let settings = AnalysisSettings {
            scoring: AnalysisScoring::Robust,
            ..test_settings()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &settings);
        let m3 = payload
            .leaderboard
            .iter()
            .find(|e| e.model_id == "m3")
            .unwrap();
        let m2 = payload
            .leaderboard
            .iter()
            .find(|e| e.model_id == "m2")
            .unwrap();
        // a: median 20, MAD 10 -> scale 14.826, z for 30 is +0.6745 -> 60.12.
        // b: all 50 -> degenerate scale -> neutral 50.
        assert!((m3.components[0].normalized.unwrap() - 60.12).abs() < 0.05);
        assert!((m2.components[0].normalized.unwrap() - 50.0).abs() < 1e-9);
        assert!((m2.components[1].normalized.unwrap() - 50.0).abs() < 1e-9);
        assert!(m3.score > m2.score);
    }

    #[test]
    fn missing_strategies_change_scores_and_eligibility() {
        let cfg = config();
        let snap = snapshot(vec![
            model("full", "Full", vec![("a", 100.0, 100.0), ("b", 80.0, 80.0)]),
            model("partial", "Partial", vec![("a", 90.0, 90.0)]),
        ]);
        let base = test_settings();

        let zero = AnalysisSettings {
            missing_strategy: MissingStrategy::Zero,
            ..base.clone()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &zero);
        let partial = payload
            .leaderboard
            .iter()
            .find(|e| e.model_id == "partial")
            .unwrap();
        assert!((partial.score - 54.0).abs() < 1e-9);

        let fixed = AnalysisSettings {
            missing_strategy: MissingStrategy::Fixed,
            ..base.clone()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &fixed);
        let partial = payload
            .leaderboard
            .iter()
            .find(|e| e.model_id == "partial")
            .unwrap();
        assert!((partial.score - 70.0).abs() < 1e-9);

        let exclude = AnalysisSettings {
            missing_strategy: MissingStrategy::Exclude,
            ..base.clone()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &exclude);
        assert!(payload.leaderboard.iter().all(|e| e.model_id != "partial"));
    }

    #[test]
    fn bayes_shrinks_missing_scores_toward_median_and_penalizes_low_coverage() {
        let cfg = config();
        let snap = snapshot(vec![
            model("full", "Full", vec![("a", 100.0, 100.0), ("b", 80.0, 80.0)]),
            model("partial", "Partial", vec![("a", 90.0, 90.0)]),
        ]);
        let settings = AnalysisSettings {
            missing_strategy: MissingStrategy::Bayes,
            ..test_settings()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &settings);
        let full = payload
            .leaderboard
            .iter()
            .find(|e| e.model_id == "full")
            .unwrap();
        let partial = payload
            .leaderboard
            .iter()
            .find(|e| e.model_id == "partial")
            .unwrap();
        assert_eq!(full.prior_mean, Some(89.0));
        assert!((full.score - 91.3).abs() < 0.05);
        assert_eq!(full.confidence_pct, Some(100.0));
        assert_eq!(full.sparse_penalty, Some(0.0));
        assert!(!full.is_estimated);
        assert!((partial.score - 89.6).abs() < 0.05);
        assert_eq!(partial.confidence_pct, Some(60.0));
        assert_eq!(partial.observed_mean, Some(90.0));
        assert_eq!(partial.sparse_penalty, Some(0.1));
        assert!(partial.is_estimated);
    }

    #[test]
    fn tie_tolerance_can_order_same_tier_by_shared_benchmark_dominance() {
        let mut cfg = config();
        cfg.analysis.benchmarks = vec![
            AnalysisBenchmarkConfig {
                benchmark_id: "a".into(),
                weight: 22.5,
                focus: String::new(),
                rationale: String::new(),
            },
            AnalysisBenchmarkConfig {
                benchmark_id: "b".into(),
                weight: 22.5,
                focus: String::new(),
                rationale: String::new(),
            },
            AnalysisBenchmarkConfig {
                benchmark_id: "c".into(),
                weight: 55.0,
                focus: String::new(),
                rationale: String::new(),
            },
        ];
        let snap = snapshot(vec![
            model(
                "broad",
                "Broad",
                vec![("a", 80.0, 80.0), ("b", 80.0, 80.0), ("c", 100.0, 100.0)],
            ),
            model("sharp", "Sharp", vec![("a", 90.0, 90.0), ("b", 90.0, 90.0)]),
        ]);
        let weights = [("a".to_string(), 22.5), ("b".to_string(), 22.5), ("c".to_string(), 55.0)]
            .into_iter()
            .collect();
        let settings = AnalysisSettings {
            weights,
            scoring: AnalysisScoring::Relative,
            tie_tolerance: 1.5,
            dominance_tiebreak: true,
            ..test_settings()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &settings);
        assert_eq!(payload.leaderboard[0].model_id, "sharp");
        assert_eq!(payload.leaderboard[0].score, 90.0);
        assert_eq!(payload.leaderboard[0].tier, 1);
        assert_eq!(payload.leaderboard[0].tier_size, 2);
        assert_eq!(payload.leaderboard[1].model_id, "broad");
        assert_eq!(payload.leaderboard[1].score, 91.0);
        assert_eq!(payload.leaderboard[1].tier, 1);

        let no_dominance = AnalysisSettings {
            dominance_tiebreak: false,
            ..settings.clone()
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &no_dominance);
        assert_eq!(payload.leaderboard[0].model_id, "broad");

        let no_tolerance = AnalysisSettings {
            tie_tolerance: 0.0,
            ..settings
        };
        let payload = build_analysis_with_settings(&cfg, &snap, &no_tolerance);
        assert_eq!(payload.leaderboard[0].model_id, "broad");
        assert_eq!(payload.leaderboard[0].rank, 1);
    }

    #[test]
    fn weights_are_normalized_by_validation() {
        let cfg = config();
        let mut settings = AnalysisSettings {
            weights: [("a".to_string(), 30.0), ("b".to_string(), 10.0)]
                .into_iter()
                .collect(),
            ..test_settings()
        };
        settings.normalize(&cfg.analysis).unwrap();
        assert_eq!(settings.weights["a"], 75.0);
        assert_eq!(settings.weights["b"], 25.0);
        let snap = snapshot(vec![model(
            "full",
            "Full",
            vec![("a", 100.0, 100.0), ("b", 80.0, 80.0)],
        )]);
        let payload = build_analysis_with_settings(&cfg, &snap, &settings);
        let entry = &payload.leaderboard[0];
        assert!((entry.score - 95.0).abs() < 1e-9);
    }
}
