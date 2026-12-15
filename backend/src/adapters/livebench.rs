use anyhow::{anyhow, Context, Result};
use std::collections::{BTreeMap, HashMap};

use crate::adapters::{base_benchmark, AdapterContext};
use crate::models::{BenchmarkData, ScoreRow, SourcePayload};
use crate::util::{http_get_text, parse_fraction, parse_number};

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let base = ctx.source.url.trim_end_matches('/');
    let release = ctx
        .source
        .setting_str("release")
        .unwrap_or("latest")
        .to_string();
    let data_base = format!("{base}/data/{release}");

    let table_url = format!("{data_base}/table.csv");
    let cats_url = format!("{data_base}/categories.json");
    let cost_url = format!("{data_base}/cost.csv");
    let time_url = format!("{data_base}/llm_time.csv");

    let (table_res, cats_res, cost_res, time_res) = tokio::join!(
        http_get_text(ctx.http, &table_url, "text/csv, */*"),
        http_get_text(ctx.http, &cats_url, "application/json, */*"),
        http_get_text(ctx.http, &cost_url, "text/csv, */*"),
        http_get_text(ctx.http, &time_url, "text/csv, */*"),
    );
    let table = table_res.context("读取 LiveBench table.csv 失败")?;
    let cats_text = cats_res.context("读取 LiveBench categories.json 失败")?;
    let cost_text = cost_res.ok().unwrap_or_default();
    let time_text = time_res.ok().unwrap_or_default();

    let cats_json: serde_json::Value =
        serde_json::from_str(&cats_text).context("LiveBench categories.json 解析失败")?;
    let obj = cats_json
        .as_object()
        .ok_or_else(|| anyhow!("LiveBench categories 结构异常"))?;

    let mut categories: Vec<(String, Vec<String>, f64)> = Vec::new();
    for (key, value) in obj {
        if key.starts_with('_') {
            continue;
        }
        let cols: Vec<String> = value
            .as_array()
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        if cols.is_empty() {
            continue;
        }
        let weight = obj
            .get("_overall_weights")
            .and_then(|w| w.get(key))
            .and_then(|v| v.as_f64())
            .unwrap_or(1.0);
        categories.push((key.clone(), cols, weight));
    }
    if categories.is_empty() {
        return Err(anyhow!("LiveBench 分类配置为空"));
    }

    let suite_cols: Vec<String> = categories
        .iter()
        .flat_map(|(_, cols, _)| cols.iter().cloned())
        .collect();

    // cost.csv: total USD cost per suite for each model, keyed by suite column name.
    let mut cost_map: HashMap<String, (f64, BTreeMap<String, f64>)> = HashMap::new();
    if !cost_text.is_empty() {
        let mut reader = csv::ReaderBuilder::new()
            .flexible(true)
            .trim(csv::Trim::All)
            .from_reader(cost_text.as_bytes());
        let headers = reader.headers().cloned().unwrap_or_default();
        let model_idx = headers.iter().position(|h| h == "model").unwrap_or(0);
        let col_indices: Vec<(String, usize)> = suite_cols
            .iter()
            .filter_map(|c| headers.iter().position(|h| h == c).map(|i| (c.clone(), i)))
            .collect();
        for rec in reader.records().flatten() {
            let model = rec.get(model_idx).unwrap_or("").trim().to_string();
            if model.is_empty() {
                continue;
            }
            let mut suite_costs: BTreeMap<String, f64> = BTreeMap::new();
            let mut total = 0.0;
            for (name, idx) in &col_indices {
                if let Some(v) = parse_number(rec.get(*idx).unwrap_or("")) {
                    suite_costs.insert(name.clone(), v);
                    total += v;
                }
            }
            cost_map.insert(model, (total, suite_costs));
        }
    }

    // llm_time.csv: runtime seconds per suite for each model.
    let mut time_map: HashMap<String, f64> = HashMap::new();
    if !time_text.is_empty() {
        let mut reader = csv::ReaderBuilder::new()
            .flexible(true)
            .trim(csv::Trim::All)
            .from_reader(time_text.as_bytes());
        let headers = reader.headers().cloned().unwrap_or_default();
        let model_idx = headers.iter().position(|h| h == "model").unwrap_or(0);
        let col_indices: Vec<usize> = suite_cols
            .iter()
            .filter_map(|c| headers.iter().position(|h| h == c))
            .collect();
        for rec in reader.records().flatten() {
            let model = rec.get(model_idx).unwrap_or("").trim().to_string();
            if model.is_empty() {
                continue;
            }
            let mut total = 0.0;
            for idx in &col_indices {
                if let Some(v) = parse_fraction(rec.get(*idx).unwrap_or("")) {
                    total += v;
                }
            }
            if total > 0.0 {
                time_map.insert(model, total);
            }
        }
    }

    let mut reader = csv::ReaderBuilder::new()
        .flexible(true)
        .trim(csv::Trim::All)
        .from_reader(table.as_bytes());
    let headers = reader.headers().cloned().context("LiveBench table.csv 缺少表头")?;
    let header_names: Vec<String> = headers.iter().map(|h| h.to_string()).collect();
    let model_idx = header_names
        .iter()
        .position(|h| h.eq_ignore_ascii_case("model"))
        .ok_or_else(|| anyhow!("LiveBench 缺少 model 列"))?;

    let mut rows: Vec<ScoreRow> = Vec::new();
    for rec in reader.records().flatten() {
        let model = rec.get(model_idx).unwrap_or("").trim(); // borrow issue avoided below
        let model = model.to_string();
        if model.is_empty() {
            continue;
        }
        let mut weighted_sum = 0.0;
        let mut weight_total = 0.0;
        let mut cat_scores: BTreeMap<String, f64> = BTreeMap::new();
        for (cat_name, cols, weight) in &categories {
            let mut sum = 0.0;
            let mut count = 0usize;
            for col in cols {
                if let Some(idx) = header_names.iter().position(|h| h == col) {
                    if let Some(v) = parse_fraction(rec.get(idx).unwrap_or("")) {
                        sum += v;
                        count += 1;
                    }
                }
            }
            if count == 0 {
                continue;
            }
            let cat_score = sum / count as f64;
            cat_scores.insert(cat_name.clone(), cat_score);
            weighted_sum += cat_score * weight;
            weight_total += weight;
        }
        if weight_total <= 0.0 {
            continue;
        }
        let overall = weighted_sum / weight_total;
        let mut row = ScoreRow::new(model.clone(), overall);
        row.raw_id = Some(model.clone());
        for (k, v) in &cat_scores {
            row.extra.insert(slug_key(k), *v);
        }
        if let Some((total_cost, suites)) = cost_map.get(&model) {
            if *total_cost > 0.0 {
                row.cost_usd = Some(*total_cost);
                row.cost_unit = Some("full_suite".into());
            }
            for (suite, cost) in suites {
                row.extra.insert(format!("cost_{}", slug_key(suite)), *cost);
            }
        }
        if let Some(seconds) = time_map.get(&model) {
            row.extra.insert("runtime_seconds".into(), *seconds);
        }
        rows.push(row);
    }

    if rows.is_empty() {
        return Err(anyhow!("LiveBench 未解析到任何模型行"));
    }

    let mut bench = base_benchmark(
        ctx,
        "livebench-2",
        "LiveBench 2.0",
        "LiveBench",
        "",
        "composite",
        "加权综合得分",
        "分",
        true,
        vec!["动态评测".into(), "长程任务".into(), "成本透明".into()],
        "https://livebench.ai/",
    );
    if release.len() == 8 {
        bench.updated_at = Some(format!(
            "{}-{}-{}",
            &release[0..4],
            &release[4..6],
            &release[6..8]
        ));
    }
    let weight_desc: Vec<String> = categories
        .iter()
        .map(|(name, _, w)| {
            if (*w - 1.0).abs() > f64::EPSILON {
                format!("{name} ×{w}")
            } else {
                format!("{name} ×1")
            }
        })
        .collect();
    bench.notes.push(format!(
        "评测版本 {}；综合分按官方权重加权计算：{}。",
        release,
        weight_desc.join("、")
    ));
    bench.notes.push(
        "原始数据来自 LiveBench 官方 data 目录（table.csv / cost.csv / llm_time.csv）。".into(),
    );

    Ok(SourcePayload::from_benchmarks(vec![BenchmarkData {
        benchmark: bench,
        rows,
    }]))
}

fn slug_key(s: &str) -> String {
    let mut out = String::new();
    let mut prev = false;
    for ch in s.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev = false;
        } else if !prev && !out.is_empty() {
            out.push('_');
            prev = true;
        }
    }
    out.trim_matches('_').to_string()
}
