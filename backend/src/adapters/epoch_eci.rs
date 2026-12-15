use anyhow::{anyhow, Context, Result};

use crate::adapters::{base_benchmark, AdapterContext};
use crate::models::{BenchmarkData, ScoreRow, SourcePayload};
use crate::util::{http_get_text, parse_fraction};

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let text = http_get_text(ctx.http, &ctx.source.url, "text/csv, text/plain, */*").await?;
    let mut reader = csv::ReaderBuilder::new()
        .flexible(true)
        .trim(csv::Trim::All)
        .from_reader(text.as_bytes());
    let headers = reader.headers().context("ECI CSV 缺少表头")?.clone();

    let col = |names: &[&str]| -> Option<usize> {
        names.iter().find_map(|n| headers.iter().position(|h| h.eq_ignore_ascii_case(n)))
    };
    let model_idx = col(&["Model", "model"]).ok_or_else(|| anyhow!("ECI CSV 缺少 Model 列"))?;
    let display_idx = col(&["Display name", "display_name"]);
    let eci_idx = col(&["eci"]).ok_or_else(|| anyhow!("ECI CSV 缺少 eci 列"))?;
    let low_idx = col(&["eci_ci_low"]);
    let high_idx = col(&["eci_ci_high"]);
    let date_idx = col(&["date"]);
    let org_idx = col(&["Organization"]);
    let country_idx = col(&["Country (of organization)", "Country"]);
    let access_idx = col(&["Accessibility group"]);
    let access_raw_idx = col(&["Model accessibility"]);

    let mut rows: Vec<ScoreRow> = Vec::new();
    for record in reader.records() {
        let record = match record {
            Ok(r) => r,
            Err(_) => continue,
        };
        let get = |idx: Option<usize>| idx.and_then(|i| record.get(i)).unwrap_or("").trim();
        let model = get(Some(model_idx));
        if model.is_empty() {
            continue;
        }
        let Some(eci) = parse_fraction(get(Some(eci_idx))) else {
            continue;
        };
        let display = {
            let d = get(display_idx);
            if d.is_empty() { model } else { d }
        };

        let mut row = ScoreRow::new(display, eci);
        row.raw_id = Some(model.to_string());
        let org = get(org_idx);
        if !org.is_empty() {
            row.organization = Some(org.to_string());
        }
        let country = get(country_idx);
        if !country.is_empty() {
            row.country = Some(country.to_string());
        }
        let date = get(date_idx);
        if !date.is_empty() {
            row.release_date = Some(date.chars().take(10).collect());
        }
        let access = get(access_idx);
        if !access.is_empty() {
            row.is_open = Some(access.eq_ignore_ascii_case("Open weights"));
        }
        let access_raw = get(access_raw_idx);
        if !access_raw.is_empty() {
            row.note = Some(format!("访问方式：{access_raw}"));
        }
        if let Some(v) = parse_fraction(get(low_idx)) {
            row.extra.insert("ci_low".into(), v);
        }
        if let Some(v) = parse_fraction(get(high_idx)) {
            row.extra.insert("ci_high".into(), v);
        }
        rows.push(row);
    }

    if rows.is_empty() {
        return Err(anyhow!("ECI 数据为空，疑似页面结构变更"));
    }

    let bench = base_benchmark(
        ctx,
        "epoch-eci",
        "Epoch Capabilities Index",
        "ECI",
        "",
        "composite",
        "综合能力指数",
        "ECI",
        true,
        vec!["IRT".into(), "综合指数".into(), "置信区间".into()],
        "https://epoch.ai/eci",
    );
    Ok(SourcePayload::from_benchmarks(vec![BenchmarkData {
        benchmark: bench,
        rows,
    }]))
}
