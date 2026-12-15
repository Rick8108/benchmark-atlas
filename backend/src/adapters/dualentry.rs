use anyhow::{anyhow, Result};
use regex::Regex;

use crate::adapters::{base_benchmark, AdapterContext};
use crate::models::{BenchmarkData, ScoreRow, SourcePayload};
use crate::util::http_get_text;

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let html = http_get_text(ctx.http, &ctx.source.url, "text/html, */*").await?;
    let pattern = Regex::new(
        r#"(?s)\{\s*model:\s*"([^"]+)",\s*provider:\s*"([^"]+)",\s*license:\s*"([^"]+)",\s*accuracy:\s*([0-9.]+),\s*consistency:\s*([0-9.]+),\s*costTask:\s*([0-9.]+),\s*costRun:\s*([0-9.]+),\s*duration:\s*([0-9.]+)\s*\}"#,
    )?;

    struct Parsed {
        model: String,
        provider: String,
        is_open: bool,
        accuracy: f64,
        consistency: f64,
        cost_task: f64,
        cost_run: f64,
        duration: f64,
    }

    let mut parsed: Vec<Parsed> = Vec::new();
    for cap in pattern.captures_iter(&html) {
        let get = |i: usize| cap.get(i).map(|m| m.as_str()).unwrap_or("");
        let Some(accuracy) = get(4).parse::<f64>().ok() else {
            continue;
        };
        parsed.push(Parsed {
            model: get(1).trim().to_string(),
            provider: get(2).trim().to_string(),
            is_open: get(3).eq_ignore_ascii_case("open"),
            accuracy,
            consistency: get(5).parse().unwrap_or(0.0),
            cost_task: get(6).parse().unwrap_or(0.0),
            cost_run: get(7).parse().unwrap_or(0.0),
            duration: get(8).parse().unwrap_or(0.0),
        });
    }
    if parsed.is_empty() {
        return Err(anyhow!("DualEntry 页面未匹配到榜单数据，结构可能已变化"));
    }
    parsed.sort_by(|a, b| {
        b.accuracy
            .partial_cmp(&a.accuracy)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    let mut rows = Vec::new();
    let mut prev_score: Option<f64> = None;
    let mut prev_rank: u32 = 0;
    for (idx, item) in parsed.iter().enumerate() {
        let rank = match prev_score {
            Some(ps) if (ps - item.accuracy).abs() < 1e-9 => prev_rank,
            _ => (idx + 1) as u32,
        };
        prev_score = Some(item.accuracy);
        prev_rank = rank;

        let mut row = ScoreRow::new(item.model.clone(), item.accuracy);
        row.raw_id = Some(item.model.clone());
        row.rank = rank;
        row.source_rank = Some(rank);
        row.organization = Some(item.provider.clone()).filter(|s| !s.is_empty());
        row.is_open = Some(item.is_open);
        row.cost_usd = Some(item.cost_task);
        row.cost_unit = Some("per_task".into());
        row.duration_seconds = Some(item.duration);
        row.extra.insert("consistency".into(), item.consistency);
        row.extra.insert("cost_run_usd".into(), item.cost_run);
        row.source_url = Some(ctx.source.url.clone());
        rows.push(row);
    }

    let mut bench = base_benchmark(
        ctx,
        "dualentry-accounting",
        "DualEntry 会计实操基准",
        "DualEntry",
        ctx.source.setting_str("description").unwrap_or(""),
        "vertical",
        "准确率",
        "%",
        true,
        ctx.source.setting_strs("tags"),
        &ctx.source.url,
    );
    bench.notes.push(
        "101 道真实会计账务场景（8 大领域），确定性规则判分并在会计系统中完成实操；附带单题成本与耗时。"
            .into(),
    );
    Ok(SourcePayload::from_benchmarks(vec![BenchmarkData {
        benchmark: bench,
        rows,
    }]))
}
