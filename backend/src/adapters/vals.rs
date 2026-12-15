use anyhow::{anyhow, Context, Result};
use futures::future::join_all;
use regex::Regex;
use scraper::{ElementRef, Html, Selector};
use serde::Deserialize;

use crate::adapters::{base_benchmark, AdapterContext};
use crate::models::{BenchmarkData, ScoreRow, SourcePayload};
use crate::util::{
    collapse_ws, http_get_text, parse_cost, parse_duration_seconds, parse_fraction, parse_number,
};

#[derive(Debug, Deserialize)]
struct ValsBench {
    slug: String,
    id: String,
    name: String,
    #[serde(default)]
    short_name: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    category: String,
    #[serde(default)]
    score_label: String,
    #[serde(default)]
    unit: String,
    #[serde(default)]
    featured: bool,
    #[serde(default)]
    tags: Vec<String>,
    #[serde(default)]
    homepage: String,
    #[serde(default)]
    notes: Vec<String>,
}

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let specs_value = ctx
        .source
        .setting("benchmarks")
        .cloned()
        .ok_or_else(|| anyhow!("vals 缺少 settings.benchmarks 配置"))?;
    let specs: Vec<ValsBench> = serde_json::from_value(specs_value)
        .context("vals settings.benchmarks 配置格式错误")?;
    if specs.is_empty() {
        return Err(anyhow!("vals 未配置任何榜单"));
    }
    let base = ctx.source.url.trim_end_matches('/');
    let accept = "text/html,application/xhtml+xml, */*";

    let fetches = specs.iter().map(|spec| {
        let url = format!("{base}/{}", spec.slug);
        async move { http_get_text(ctx.http, &url, accept).await }
    });
    let pages = join_all(fetches).await;

    let mut benchmarks: Vec<BenchmarkData> = Vec::new();
    for (spec, page_res) in specs.iter().zip(pages.into_iter()) {
        let html_text = page_res.with_context(|| format!("读取 Vals 页面 {} 失败", spec.slug))?;
        let document = Html::parse_document(&html_text);
        let rows = parse_table(&document)
            .with_context(|| format!("解析 Vals 榜单 {} 失败", spec.slug))?;
        if rows.is_empty() {
            return Err(anyhow!("Vals 榜单 {} 未解析到数据行", spec.slug));
        }
        let score_label = if spec.score_label.is_empty() {
            "得分".to_string()
        } else {
            spec.score_label.clone()
        };
        let unit = if spec.unit.is_empty() {
            "%".to_string()
        } else {
            spec.unit.clone()
        };
        let mut bench = base_benchmark(
            ctx,
            &spec.id,
            &spec.name,
            &spec.short_name,
            &spec.description,
            &spec.category,
            &score_label,
            &unit,
            spec.featured,
            spec.tags.clone(),
            &spec.homepage,
        );
        bench.updated_at = parse_updated(&html_text);
        bench.notes.extend(spec.notes.clone());
        benchmarks.push(BenchmarkData {
            benchmark: bench,
            rows,
        });
    }

    Ok(SourcePayload::from_benchmarks(benchmarks))
}

fn parse_table(document: &Html) -> Result<Vec<ScoreRow>> {
    let table_sel = Selector::parse("table").unwrap();
    let th_sel = Selector::parse("th").unwrap();
    let tr_sel = Selector::parse("tr").unwrap();
    let cell_sel = Selector::parse("th, td").unwrap();
    let tbody_sel = Selector::parse("tbody").unwrap();

    let table = document
        .select(&table_sel)
        .next()
        .ok_or_else(|| anyhow!("页面中没有表格"))?;

    let header_cells: Vec<ElementRef> = table
        .select(&Selector::parse("thead tr").unwrap())
        .next()
        .map(|tr| tr.select(&th_sel).collect())
        .unwrap_or_else(|| {
            table
                .select(&tr_sel)
                .next()
                .map(|tr| tr.select(&th_sel).collect())
                .unwrap_or_default()
        });
    let headers: Vec<String> = header_cells
        .iter()
        .map(|th| collapse_ws(&th.text().collect::<Vec<_>>().join(" ")).to_lowercase())
        .collect();
    if headers.is_empty() {
        return Err(anyhow!("表格缺少表头"));
    }
    let find = |pred: &dyn Fn(&str) -> bool| headers.iter().position(|h| pred(h));
    let rank_idx = find(&|h| h == "rank").ok_or_else(|| anyhow!("缺少 Rank 列"))?;
    let model_idx = find(&|h| h == "model").ok_or_else(|| anyhow!("缺少 Model 列"))?;
    let harness_idx = find(&|h| h == "harness");
    let score_idx = find(&|h| h == "score" || h == "accuracy" || h.starts_with("accuracy"))
        .ok_or_else(|| anyhow!("缺少 Score/Accuracy 列"))?;
    let cost_idx = find(&|h| h.contains("cost"));
    let tokens_idx = find(&|h| h.contains("tokens"));
    let duration_idx = find(&|h| h.contains("duration"));

    let row_elements: Vec<ElementRef> = if let Some(tbody) = table.select(&tbody_sel).next() {
        tbody.select(&tr_sel).collect()
    } else {
        table.select(&tr_sel).collect()
    };

    let mut rows = Vec::new();
    for tr in row_elements {
        let tds: Vec<String> = tr
            .select(&cell_sel)
            .map(|td| collapse_ws(&td.text().collect::<Vec<_>>().join(" ")))
            .collect();
        if tds.len() <= score_idx.max(model_idx) {
            continue;
        }
        let Some(rank) = tds.get(rank_idx).and_then(|s| s.trim().parse::<u32>().ok()) else {
            continue;
        };
        let model = tds.get(model_idx).cloned().unwrap_or_default();
        if model.is_empty() {
            continue;
        }
        let Some(score) = tds.get(score_idx).and_then(|s| parse_fraction(s)) else {
            continue;
        };
        let mut row = ScoreRow::new(model.clone(), score);
        row.raw_id = Some(model);
        row.rank = rank;
        row.source_rank = Some(rank);
        if let Some(idx) = harness_idx {
            if let Some(h) = tds.get(idx) {
                let h = h.trim();
                if !h.is_empty() && h != "—" && h != "-" {
                    row.harness = Some(h.to_string());
                }
            }
        }
        if let Some(idx) = cost_idx {
            row.cost_usd = tds.get(idx).and_then(|s| parse_cost(s));
            row.cost_unit = row.cost_usd.map(|_| "per_test".to_string());
        }
        if let Some(idx) = tokens_idx {
            row.tokens = tds
                .get(idx)
                .and_then(|s| parse_number(s))
                .filter(|v| *v > 0.0);
        }
        if let Some(idx) = duration_idx {
            row.duration_seconds = tds.get(idx).and_then(|s| parse_duration_seconds(s));
        }
        rows.push(row);
    }
    Ok(rows)
}

fn parse_updated(html: &str) -> Option<String> {
    let re = Regex::new(r"Updated\s+(\d{1,2})/(\d{1,2})/(\d{4})").ok()?;
    let cap = re.captures(html)?;
    Some(format!(
        "{}-{:0>2}-{:0>2}",
        &cap[3],
        &cap[1],
        &cap[2]
    ))
}
