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

struct SelectedBenchmark<'a> {
    entry: &'a AnalysisBenchmarkConfig,
    data: &'a crate::models::BenchmarkData,
    weight: f64,
    /// model_id -> (raw score, effective 0-100 score under the selected scoring mode)
    values: HashMap<String, (f64, f64)>,
}

/// Build the composite index using the system-recommended formula settings.
pub fn build_analysis(config: &AppConfig, snapshot: &Snapshot) -> AnalysisPayload {
    let settings = config.analysis.default_settings();
    build_analysis_with_settings(config, snapshot, &settings)
}

/// Build the composite index using persisted user settings.
///
/// Weights come from `settings` (falling back to the curated defaults), the
/// per-benchmark score is either leader-relative or a rank percentile, and
/// missing results follow `settings.missing_strategy`.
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
                    Some(SelectedBenchmark {
                        entry,
                        data,
                        weight,
                        values,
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

    leaderboard.sort_by(|a, b| {
        cmp_score_desc(a.score, b.score)
            .then_with(|| b.coverage.cmp(&a.coverage))
            .then_with(|| cmp_f64_desc(a.coverage_weight_pct, b.coverage_weight_pct))
            .then_with(|| a.model_name.cmp(&b.model_name))
    });

    let mut rank = 0u32;
    let mut previous_score: Option<f64> = None;
    for (index, entry) in leaderboard.iter_mut().enumerate() {
        if previous_score.map(|score| (score - entry.score).abs() > 1e-9).unwrap_or(true) {
            rank = index as u32 + 1;
        }
        entry.rank = rank;
        previous_score = Some(entry.score);
    }

    AnalysisPayload {
        name: cfg.name.clone(),
        tagline: cfg.tagline.clone(),
        description: cfg.description.clone(),
        formula,
        relative_score: scoring_text,
        scoring: settings.scoring,
        missing_strategy: settings.missing_strategy,
        missing_score: settings.missing_score,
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
/// configured 0-100 score. Relative mode divides by the benchmark leader;
/// percentile mode uses the model's competition rank among all scored models.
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
    for (index, (model_id, raw_score, stored_normalized)) in rows.iter().enumerate() {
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
        let normalized = match scoring {
            AnalysisScoring::Relative => *stored_normalized,
            AnalysisScoring::Percentile => percentile,
        };
        out.insert(model_id.clone(), (*raw_score, normalized));
    }
    out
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
    let (score, denominator) = match settings.missing_strategy {
        MissingStrategy::Renormalize | MissingStrategy::Exclude => {
            (weighted_sum / covered_weight, covered_weight)
        }
        MissingStrategy::Zero => (weighted_sum / total_weight, total_weight),
        MissingStrategy::Fixed => (
            (weighted_sum + missing_weight * missing_score) / total_weight,
            total_weight,
        ),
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
                        MissingStrategy::Renormalize | MissingStrategy::Exclude => None,
                    },
                    unit: selected_bench.data.benchmark.unit.clone(),
                    weight_pct,
                },
            }
        })
        .collect();

    Some(AnalysisEntry {
        rank: 0,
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
        components,
    })
}

fn scoring_text(settings: &AnalysisSettings) -> String {
    let scoring = match settings.scoring {
        AnalysisScoring::Relative => "单榜得分 = 模型分数 ÷ 该榜最高分 × 100",
        AnalysisScoring::Percentile => {
            "单榜得分 =（该榜模型数 − 名次）÷（该榜模型数 − 1）× 100"
        }
    };
    let missing = match settings.missing_strategy {
        MissingStrategy::Renormalize => "缺失项不计入分母，按已覆盖权重折算",
        MissingStrategy::Zero => "缺失项按 0 分计入全部权重",
        MissingStrategy::Fixed => "缺失项按固定分计入全部权重",
        MissingStrategy::Exclude => "仅完整覆盖全部榜单的模型入榜",
    };
    format!("{scoring}；{missing}")
}

fn formula_text(settings: &AnalysisSettings) -> String {
    match settings.missing_strategy {
        MissingStrategy::Renormalize => "Σ（单榜得分 × 权重）÷ 已覆盖权重".to_string(),
        MissingStrategy::Zero => "Σ（单榜得分 × 权重）÷ 总权重".to_string(),
        MissingStrategy::Fixed => format!(
            "（Σ（单榜得分 × 权重）+ 缺失权重 × {:.0}）÷ 总权重",
            settings.missing_score.clamp(0.0, 100.0)
        ),
        MissingStrategy::Exclude => "Σ（单榜得分 × 权重）÷ 总权重（仅完整覆盖）".to_string(),
    }
}

fn effective_notes(cfg: &AnalysisConfig, settings: &AnalysisSettings) -> Vec<String> {
    let mut notes = cfg.notes.clone();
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
    };
    notes.insert(0, missing_note);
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
            benchmarks: vec![benchmark("a", 100.0), benchmark("b", 100.0)],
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
