use axum::http::{header, HeaderMap};

use crate::config::{AnalysisSettings, AppConfig, CategoryConfig, SourceConfig};
use crate::models::{
    AnalysisPayload, AnalysisSettingsBenchmark, AnalysisSettingsPayload, Benchmark,
    BenchmarkData, BenchmarkSummary, BenchmarksPayload, CategorySummary, MetaPayload,
    ModelProfile, ModelScore, ModelsPayload, OverviewPayload, ProgressState, ScoreRow,
    SourceBenchmarkRef, SourceRunResult, SourcesPayload, StatusPayload, SyncRun, UsageSnapshot,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum Locale {
    #[default]
    Zh,
    En,
}

impl Locale {
    pub fn is_en(self) -> bool {
        matches!(self, Locale::En)
    }

    pub fn from_headers(headers: &HeaderMap) -> Self {
        headers
            .get(header::ACCEPT_LANGUAGE)
            .and_then(|value| value.to_str().ok())
            .map(parse_accept_language)
            .unwrap_or_default()
    }
}

pub fn parse_accept_language(raw: &str) -> Locale {
    let mut best: Option<(f32, Locale)> = None;
    for part in raw.split(',') {
        let mut pieces = part.trim().split(';');
        let tag = pieces.next().unwrap_or("").trim().to_lowercase();
        let mut quality = 1.0f32;
        for parameter in pieces {
            if let Some(value) = parameter.trim().strip_prefix("q=") {
                quality = value.trim().parse().unwrap_or(0.0);
            }
        }
        if quality <= 0.0 {
            continue;
        }
        let candidate = if tag.starts_with("zh") {
            Some(Locale::Zh)
        } else if tag.starts_with("en") {
            Some(Locale::En)
        } else {
            None
        };
        if let Some(locale) = candidate {
            if best.map(|(q, _)| quality > q).unwrap_or(true) {
                best = Some((quality, locale));
            }
        }
    }
    best.map(|(_, locale)| locale).unwrap_or_default()
}

// ————————————————————————————————————————————————————————————————
// Config overlays
// ————————————————————————————————————————————————————————————————

fn localize_category_config(config: &AppConfig, category: &mut CategoryConfig) {
    if let Some(en) = config.en.categories.get(&category.id) {
        if !en.name.is_empty() {
            category.name = en.name.clone();
        }
        if !en.description.is_empty() {
            category.description = en.description.clone();
        }
    }
}

fn localize_category_summary(config: &AppConfig, category: &mut CategorySummary) {
    if let Some(en) = config.en.categories.get(&category.id) {
        if !en.name.is_empty() {
            category.name = en.name.clone();
        }
        if !en.description.is_empty() {
            category.description = en.description.clone();
        }
    }
}

fn source_name_en(config: &AppConfig, name: &str) -> Option<String> {
    for source in &config.sources {
        if source.name == name || source.short_name == name {
            if let Some(en) = config.en.sources.get(&source.id) {
                if !en.name.is_empty() {
                    return Some(en.name.clone());
                }
            }
        }
    }
    None
}

fn localize_source_config(config: &AppConfig, source: &mut SourceConfig) {
    if let Some(en) = config.en.sources.get(&source.id) {
        if !en.name.is_empty() {
            source.name = en.name.clone();
        }
        if !en.short_name.is_empty() {
            source.short_name = en.short_name.clone();
        }
        if !en.description.is_empty() {
            source.description = en.description.clone();
        }
        if !en.tags.is_empty() {
            source.tags = en.tags.clone();
        }
    }
}

fn localize_benchmark_meta(config: &AppConfig, benchmark: &mut Benchmark) {
    if let Some(en) = config.en.benchmarks.get(&benchmark.id) {
        if !en.name.is_empty() {
            benchmark.name = en.name.clone();
        }
        if !en.description.is_empty() {
            benchmark.description = en.description.clone();
        }
        if !en.score_label.is_empty() {
            benchmark.score_label = en.score_label.clone();
        }
        if !en.unit.is_empty() {
            benchmark.unit = en.unit.clone();
        }
        if !en.tags.is_empty() {
            benchmark.tags = en.tags.clone();
        }
        if !en.notes.is_empty() {
            benchmark.notes = en.notes.clone();
        }
    }
    if benchmark.unit == "分" {
        benchmark.unit = "pts".to_string();
    }
    if let Some(name) = source_name_en(config, &benchmark.source_name) {
        benchmark.source_name = name;
    }
}

fn localize_benchmark_summary(config: &AppConfig, summary: &mut BenchmarkSummary) {
    if let Some(en) = config.en.benchmarks.get(&summary.id) {
        if !en.name.is_empty() {
            summary.name = en.name.clone();
        }
        if !en.description.is_empty() {
            summary.description = en.description.clone();
        }
        if !en.score_label.is_empty() {
            summary.score_label = en.score_label.clone();
        }
        if !en.unit.is_empty() {
            summary.unit = en.unit.clone();
        }
        if !en.tags.is_empty() {
            summary.tags = en.tags.clone();
        }
        if !en.notes.is_empty() {
            summary.notes = en.notes.clone();
        }
    }
    if summary.unit == "分" {
        summary.unit = "pts".to_string();
    }
    if let Some(name) = source_name_en(config, &summary.source_name) {
        summary.source_name = name;
    }
    for row in &mut summary.top_rows {
        row.unit = summary.unit.clone();
    }
}

fn localize_score_row(config: &AppConfig, row: &mut ScoreRow) {
    if let Some(note) = &row.note {
        let translated = translate_text(config, note);
        if translated != *note {
            row.note = Some(translated);
        }
    }
}

fn localize_model_score(config: &AppConfig, score: &mut ModelScore) {
    if let Some(en) = config.en.benchmarks.get(&score.benchmark_id) {
        if !en.name.is_empty() {
            score.benchmark_name = en.name.clone();
        }
        if !en.score_label.is_empty() {
            score.score_label = en.score_label.clone();
        }
        if !en.unit.is_empty() {
            score.unit = en.unit.clone();
        }
    }
    if score.unit == "分" {
        score.unit = "pts".to_string();
    }
    if let Some(name) = source_name_en(config, &score.source_name) {
        score.source_name = name;
    }
}

fn localize_model_profile_in_place(config: &AppConfig, profile: &mut ModelProfile) {
    for score in &mut profile.scores {
        localize_model_score(config, score);
    }
}

fn localize_usage(config: &AppConfig, usage: &mut UsageSnapshot) {
    if let Some(en) = config.en.sources.get(&usage.source_id) {
        if !en.usage_title.is_empty() {
            usage.title = en.usage_title.clone();
        }
        if !en.usage_subtitle.is_empty() {
            usage.subtitle = en.usage_subtitle.clone();
        }
    }
}

fn localize_analysis_benchmark(
    config: &AppConfig,
    id: &str,
    category: &str,
    name: &mut String,
    description: &mut String,
    score_label: &mut String,
    unit: &mut String,
    source_name: Option<&mut String>,
    category_name: &mut String,
    focus: &mut String,
    rationale: &mut String,
) {
    if let Some(en) = config.en.benchmarks.get(id) {
        if !en.name.is_empty() {
            *name = en.name.clone();
        }
        if !en.description.is_empty() {
            *description = en.description.clone();
        }
        if !en.score_label.is_empty() {
            *score_label = en.score_label.clone();
        }
        if !en.unit.is_empty() {
            *unit = en.unit.clone();
        }
    }
    if *unit == "分" {
        *unit = "pts".to_string();
    }
    if let Some(src) = source_name {
        if let Some(localized) = source_name_en(config, src) {
            *src = localized;
        }
    }
    if let Some(cat) = config.en.categories.get(category) {
        if !cat.name.is_empty() {
            *category_name = cat.name.clone();
        }
    }
    if let Some(entry) = config.en.analysis.benchmarks.get(id) {
        if !entry.focus.is_empty() {
            *focus = entry.focus.clone();
        }
        if !entry.rationale.is_empty() {
            *rationale = entry.rationale.clone();
        }
    }
}

pub fn localize_meta(config: &AppConfig, mut payload: MetaPayload, locale: Locale) -> MetaPayload {
    if !locale.is_en() {
        return payload;
    }
    let app = &config.en.app;
    if !app.tagline.is_empty() {
        payload.app.tagline = app.tagline.clone();
    }
    if !app.description.is_empty() {
        payload.app.description = app.description.clone();
    }
    if !app.attribution.is_empty() {
        payload.app.attribution = app.attribution.clone();
    }
    for category in &mut payload.categories {
        localize_category_config(config, category);
    }
    payload
}

fn localize_analysis_payload(config: &AppConfig, analysis: &mut AnalysisPayload) {
    let overlay = &config.en.analysis;
    if !overlay.name.is_empty() {
        analysis.name = overlay.name.clone();
    }
    if !overlay.tagline.is_empty() {
        analysis.tagline = overlay.tagline.clone();
    }
    if !overlay.description.is_empty() {
        analysis.description = overlay.description.clone();
    }
    let settings = AnalysisSettings {
        weights: Default::default(),
        scoring: analysis.scoring,
        missing_strategy: analysis.missing_strategy,
        missing_score: analysis.missing_score,
        bayes_prior_weight: analysis.bayes_prior_weight,
        bayes_conf_threshold: analysis.bayes_conf_threshold,
        bayes_penalty_max: analysis.bayes_penalty_max,
        tie_tolerance: analysis.tie_tolerance,
        dominance_tiebreak: analysis.dominance_tiebreak,
        min_benchmarks: analysis.min_benchmarks,
        min_weight_pct: analysis.min_weight_pct,
    };
    analysis.formula = crate::analysis::formula_text_locale(&settings, Locale::En);
    analysis.relative_score = crate::analysis::scoring_text_locale(&settings, Locale::En);
    let mut notes = crate::analysis::effective_notes_locale(&config.analysis, &settings, Locale::En);
    notes.extend(overlay.notes.iter().cloned());
    analysis.notes = notes;

    for benchmark in &mut analysis.benchmarks {
        localize_analysis_benchmark(
            config,
            &benchmark.id,
            &benchmark.category,
            &mut benchmark.name,
            &mut benchmark.description,
            &mut benchmark.score_label,
            &mut benchmark.unit,
            Some(&mut benchmark.source_name),
            &mut benchmark.category_name,
            &mut benchmark.focus,
            &mut benchmark.rationale,
        );
    }

    for entry in &mut analysis.leaderboard {
        for component in &mut entry.components {
            if let Some(en) = config.en.benchmarks.get(&component.benchmark_id) {
                if !en.unit.is_empty() {
                    component.unit = en.unit.clone();
                }
            }
            if component.unit == "分" {
                component.unit = "pts".to_string();
            }
        }
    }
}

pub fn localize_overview(
    config: &AppConfig,
    mut payload: OverviewPayload,
    locale: Locale,
) -> OverviewPayload {
    if !locale.is_en() {
        return payload;
    }
    for category in &mut payload.categories {
        localize_category_summary(config, category);
        if let Some(leader) = category.leader.as_mut() {
            if leader.unit == "分" {
                leader.unit = "pts".to_string();
            }
        }
    }
    for benchmark in &mut payload.benchmarks {
        localize_benchmark_summary(config, benchmark);
    }
    for benchmark in &mut payload.recent {
        localize_benchmark_summary(config, benchmark);
    }
    for model in &mut payload.spotlight {
        localize_model_profile_in_place(config, model);
    }
    for usage in &mut payload.usage {
        localize_usage(config, usage);
    }
    for source in &mut payload.sources {
        if let Some(en) = config.en.sources.get(&source.id) {
            if !en.name.is_empty() {
                source.name = en.name.clone();
            }
            if !en.short_name.is_empty() {
                source.short_name = en.short_name.clone();
            }
        }
        if let Some(err) = &source.error {
            source.error = Some(translate_text(config, err));
        }
    }
    localize_analysis_payload(config, &mut payload.analysis);
    payload
}

pub fn localize_benchmarks_payload(
    config: &AppConfig,
    mut payload: BenchmarksPayload,
    locale: Locale,
) -> BenchmarksPayload {
    if !locale.is_en() {
        return payload;
    }
    for category in &mut payload.categories {
        localize_category_config(config, category);
    }
    for benchmark in &mut payload.benchmarks {
        localize_benchmark_summary(config, benchmark);
    }
    payload
}

pub fn localize_benchmark_data(
    config: &AppConfig,
    mut data: BenchmarkData,
    locale: Locale,
) -> BenchmarkData {
    if !locale.is_en() {
        return data;
    }
    localize_benchmark_meta(config, &mut data.benchmark);
    for row in &mut data.rows {
        localize_score_row(config, row);
    }
    data
}

pub fn localize_models_payload(
    config: &AppConfig,
    mut payload: ModelsPayload,
    locale: Locale,
) -> ModelsPayload {
    if !locale.is_en() {
        return payload;
    }
    for model in &mut payload.models {
        localize_model_profile_in_place(config, model);
    }
    payload
}

pub fn localize_model_profile(
    config: &AppConfig,
    mut profile: ModelProfile,
    locale: Locale,
) -> ModelProfile {
    if !locale.is_en() {
        return profile;
    }
    localize_model_profile_in_place(config, &mut profile);
    profile
}

fn localize_source_benchmark_ref(config: &AppConfig, benchmark: &mut SourceBenchmarkRef) {
    if let Some(en) = config.en.benchmarks.get(&benchmark.id) {
        if !en.name.is_empty() {
            benchmark.name = en.name.clone();
        }
    }
}

fn localize_run_result(config: &AppConfig, result: &mut SourceRunResult) {
    if let Some(en) = config.en.sources.get(&result.source_id) {
        if !en.name.is_empty() {
            result.source_name = en.name.clone();
        }
    } else if let Some(name) = source_name_en(config, &result.source_name) {
        result.source_name = name;
    }
    result.message = translate_text(config, &result.message);
    if let Some(error) = &result.error {
        result.error = Some(translate_text(config, error));
    }
}

fn localize_progress(config: &AppConfig, progress: &mut ProgressState) {
    if let Some(message) = &progress.message {
        progress.message = Some(translate_text(config, message));
    }
    for result in &mut progress.results {
        localize_run_result(config, result);
    }
}

pub fn localize_sources_payload(
    config: &AppConfig,
    mut payload: SourcesPayload,
    locale: Locale,
) -> SourcesPayload {
    if !locale.is_en() {
        return payload;
    }
    localize_progress(config, &mut payload.progress);
    for detail in &mut payload.sources {
        localize_source_config(config, &mut detail.config);
        if let Some(error) = &detail.runtime.error {
            detail.runtime.error = Some(translate_text(config, error));
        }
        for benchmark in &mut detail.benchmarks {
            localize_source_benchmark_ref(config, benchmark);
        }
    }
    for run in &mut payload.runs {
        localize_run(config, run);
    }
    payload
}

fn localize_run(config: &AppConfig, run: &mut SyncRun) {
    run.message = translate_text(config, &run.message);
    for result in &mut run.results {
        localize_run_result(config, result);
    }
}

pub fn localize_status(
    config: &AppConfig,
    mut payload: StatusPayload,
    locale: Locale,
) -> StatusPayload {
    if !locale.is_en() {
        return payload;
    }
    localize_progress(config, &mut payload.progress);
    payload
}

pub fn localize_analysis_settings_payload(
    config: &AppConfig,
    mut payload: AnalysisSettingsPayload,
    locale: Locale,
) -> AnalysisSettingsPayload {
    if !locale.is_en() {
        return payload;
    }
    for benchmark in &mut payload.benchmarks {
        localize_analysis_settings_benchmark(config, benchmark);
    }
    payload
}

fn localize_analysis_settings_benchmark(
    config: &AppConfig,
    benchmark: &mut AnalysisSettingsBenchmark,
) {
    localize_analysis_benchmark(
        config,
        &benchmark.id,
        &benchmark.category,
        &mut benchmark.name,
        &mut benchmark.description,
        &mut benchmark.score_label,
        &mut benchmark.unit,
        None,
        &mut benchmark.category_name,
        &mut benchmark.focus,
        &mut benchmark.rationale,
    );
}

// ————————————————————————————————————————————————————————————————
// Text translation for runtime messages, notes and validation errors
// ————————————————————————————————————————————————————————————————

fn exact_translation(text: &str) -> Option<&'static str> {
    Some(match text {
        "抓取成功，但未返回数据" => "Fetch succeeded but returned no data",
        "抓取结果为空" => "Fetch result was empty",
        "正在并行抓取数据源" => "Fetching sources in parallel",
        "已开始抓取全部数据源" => "Started fetching all sources",
        "数据基线尚未就绪，首次抓取完成后即可访问" => {
            "Data baseline is not ready yet; it will be available once the first fetch completes"
        }
        "已有抓取任务正在进行中，请稍候" => "A fetch is already running, please wait",
        "没有可抓取的数据源" => "No sources available to fetch",
        "状态繁忙，请稍后重试" => "State is busy, please try again later",
        "数据源" => "source",
        "至少需要给一个精选榜单设置大于 0 的权重" => {
            "At least one selected benchmark needs a weight greater than 0"
        }
        "最低权重覆盖率必须是数字" => "Minimum weight coverage must be a number",
        "缺失项分数必须是数字" => "Missing score must be a number",
        "先验权重必须是数字" => "Prior weight must be a number",
        "置信阈值必须是数字" => "Confidence threshold must be a number",
        "低覆盖惩罚上限必须是数字" => "Sparse-coverage penalty cap must be a number",
        "同档容差必须是数字" => "Tie tolerance must be a number",
        "ARC Prize 官方榜单公布结果" => "Published on the official ARC Prize leaderboard",
        "按 Elo 排位；主分数为盲测对战胜率" => {
            "Ranked by Elo; primary score is blind head-to-head win rate"
        }
        "DesignArena 榜单 JSON 解析失败" => "Failed to parse DesignArena leaderboard JSON",
        "读取 LiveBench table.csv 失败" => "Failed to read LiveBench table.csv",
        "读取 LiveBench categories.json 失败" => "Failed to read LiveBench categories.json",
        "LiveBench categories.json 解析失败" => "Failed to parse LiveBench categories.json",
        "Epoch Hub 解析任务失败" => "Epoch Hub parse task failed",
        _ => return None,
    })
}

fn translate_main(config: &AppConfig, name: &str) -> String {
    if let Some(rest) = name.strip_prefix("数据源 `") {
        if let Some((id, tail)) = rest.split_once('`') {
            match tail.trim() {
                "已禁用" => return format!("Source `{id}` is disabled"),
                "不存在" => return format!("Source `{id}` does not exist"),
                _ => {}
            }
        }
    }
    if let Some(rest) = name.strip_prefix("榜单 `") {
        if let Some((id, tail)) = rest.split_once('`') {
            match tail.trim() {
                "不存在" => return format!("Benchmark `{id}` does not exist"),
                "的权重必须是非负数字" => {
                    return format!("Weight for benchmark `{id}` must be a non-negative number")
                }
                _ => {}
            }
        }
    }
    if let Some(rest) = name.strip_prefix("模型 `") {
        if let Some((id, tail)) = rest.split_once('`') {
            if tail.trim() == "不存在" {
                return format!("Model `{id}` does not exist");
            }
        }
    }
    if let Some(key) = name.strip_prefix("未知的精选榜单：") {
        return format!("Unknown selected benchmark: {key}");
    }
    if let Some(rest) = name.strip_prefix("已开始抓取 ") {
        return format!("Started fetching {rest}");
    }
    if let Some(rest) = name.strip_prefix("抓取超时（") {
        if let Some(secs) = rest.strip_suffix("s）") {
            return format!("Fetch timed out ({secs}s)");
        }
    }
    if let Some(rest) = name.strip_prefix("读取 Vals 页面 ") {
        if let Some((slug, tail)) = rest.split_once(" 失败") {
            let tail = tail.trim_start_matches(':').trim().replace("请求失败:", "Request failed:");
            return if tail.is_empty() {
                format!("Failed to read Vals page {slug}")
            } else {
                format!("Failed to read Vals page {slug}: {tail}")
            };
        }
    }
    if let Some(rest) = name.strip_prefix("解析 Vals 榜单 ") {
        if let Some(slug) = rest.strip_suffix(" 失败") {
            return format!("Failed to parse Vals leaderboard {slug}");
        }
    }
    for (prefix, replacement) in [
        ("创建配置目录失败：", "Failed to create settings directory: "),
        ("序列化设置失败：", "Failed to serialize settings: "),
        ("写入临时设置失败：", "Failed to write temporary settings: "),
        ("保存设置失败：", "Failed to save settings: "),
    ] {
        if let Some(rest) = name.strip_prefix(prefix) {
            return format!("{replacement}{rest}");
        }
    }
    if let Some(rest) = name.strip_prefix("已载入 ") {
        if let Some((count, tail)) = rest.split_once(" 个榜单 · ") {
            if let Some(rows) = tail.strip_suffix(" 行记录") {
                if count.chars().all(|c| c.is_ascii_digit())
                    && rows.chars().all(|c| c.is_ascii_digit())
                {
                    return format!("Loaded {count} benchmarks · {rows} rows");
                }
            }
        }
        if let Some((model, tail)) = rest.split_once(" 的用量序列（") {
            if let Some(days) = tail.strip_suffix(" 天）") {
                return format!("Loaded usage series for {model} ({days} days)");
            }
        }
    }
    if let Some(rest) = name.strip_prefix("全部 ") {
        if let Some(count) = rest.strip_suffix(" 个数据源同步完成") {
            return format!("All {count} sources synced successfully");
        }
        if let Some(count) = rest.strip_suffix(" 个数据源同步失败") {
            return format!("All {count} sources failed to sync");
        }
    }
    if let Some(pos) = name.find(" 个数据源成功，") {
        let ok = &name[..pos];
        let tail = &name[pos + " 个数据源成功，".len()..];
        if let Some(failed) = tail.strip_suffix(" 个失败") {
            if ok.chars().all(|c| c.is_ascii_digit()) && failed.chars().all(|c| c.is_ascii_digit()) {
                return format!("{ok} sources succeeded, {failed} failed");
            }
        }
    }
    if let Some(prefix) = name.strip_suffix(" 同步完成") {
        let prefix = source_name_en(config, prefix).unwrap_or_else(|| prefix.to_string());
        return format!("{prefix} sync completed");
    }
    if let Some(prefix) = name.strip_suffix(" 同步失败") {
        let prefix = source_name_en(config, prefix).unwrap_or_else(|| prefix.to_string());
        return format!("{prefix} sync failed");
    }
    name.to_string()
}

pub fn translate_text(config: &AppConfig, text: &str) -> String {
    if !text.chars().any(|c| ('\u{4e00}'..='\u{9fff}').contains(&c)) {
        return text.to_string();
    }
    if let Some(rest) = text.strip_prefix("访问方式：") {
        return format!("Access: {rest}");
    }
    if let Some(exact) = exact_translation(text) {
        return exact.to_string();
    }
    if let Some(name) = source_name_en(config, text) {
        return name;
    }
    let translated = translate_main(config, text);
    if translated != text {
        return translated;
    }
    if text.contains("请求失败:") {
        return text.replace("请求失败:", "Request failed:");
    }
    if let Some(name) = source_name_en(config, text) {
        return name;
    }
    text.to_string()
}

pub fn localize_error(config: &AppConfig, locale: Locale, message: &str) -> String {
    if locale.is_en() {
        translate_text(config, message)
    } else {
        message.to_string()
    }
}
