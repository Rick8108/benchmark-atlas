use anyhow::{anyhow, Context, Result};
use scraper::{ElementRef, Html, Selector};
use serde::Deserialize;
use std::collections::BTreeMap;

use crate::adapters::{base_benchmark, AdapterContext};
use crate::models::{Benchmark, BenchmarkData, ScoreRow, SourcePayload};
use crate::util::{http_get_text, parse_cost, parse_fraction};

#[derive(Debug, Deserialize)]
struct VariantSpec {
    key: String,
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
    notes: Vec<String>,
}

struct ColumnMap {
    date: Option<usize>,
    arc1: usize,
    arc2: usize,
    arc3: usize,
    cost: usize,
}

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let html_text = http_get_text(ctx.http, &ctx.source.url, "text/html, */*").await?;
    let document = Html::parse_document(&html_text);

    let specs_value = ctx
        .source
        .setting("variants")
        .cloned()
        .ok_or_else(|| anyhow!("arc_prize 缺少 settings.variants 配置"))?;
    let specs: Vec<VariantSpec> =
        serde_json::from_value(specs_value).context("arc_prize settings.variants 配置格式错误")?;

    let card_sel = Selector::parse(".leaderboard-model-card").unwrap();
    let tr_sel = Selector::parse("tr").unwrap();
    let td_sel = Selector::parse("td").unwrap();
    let th_sel = Selector::parse("th").unwrap();
    let name_sel = Selector::parse(".leaderboard-model-name").unwrap();

    let cards: Vec<ElementRef> = document.select(&card_sel).collect();
    if cards.is_empty() {
        return Err(anyhow!("ARC Prize 榜单页面未找到 leaderboard-model-card，结构可能已变化"));
    }

    let columns = detect_columns(&cards[0], &th_sel);
    let excluded_orgs: Vec<String> = ctx
        .source
        .setting_strs("exclude_organizations")
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let mut rows_by_key: BTreeMap<String, Vec<ScoreRow>> = BTreeMap::new();

    for card in &cards {
        let key_raw = card.value().attr("data-model-key").unwrap_or("[]");
        let key: Vec<serde_json::Value> = serde_json::from_str(key_raw).unwrap_or_default();
        let key_str = |idx: usize| -> Option<String> {
            key.get(idx)
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
        };
        let org = key_str(0);
        if let Some(org_name) = org.as_ref() {
            if excluded_orgs.iter().any(|ex| ex == &org_name.to_lowercase()) {
                continue;
            }
        }
        let fallback_name = card
            .select(&name_sel)
            .next()
            .map(|e| e.text().collect::<Vec<_>>().join("").trim().to_string())
            .unwrap_or_default();
        let model = key_str(1).unwrap_or(fallback_name);
        if model.is_empty() {
            continue;
        }
        let key_date = key_str(2).map(|s| s.chars().take(10).collect::<String>());

        for tr in card.select(&tr_sel) {
            let tds: Vec<String> = tr
                .select(&td_sel)
                .map(|td| td.text().collect::<Vec<_>>().join(" ").trim().to_string())
                .collect();
            if tds.len() < 6 {
                continue;
            }
            let cell = |idx: usize| -> &str { tds.get(idx).map(|s| s.as_str()).unwrap_or("") };
            let cost = parse_cost(cell(columns.cost));
            let date = columns
                .date
                .and_then(|i| tds.get(i))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .or_else(|| key_date.clone());
            let effort_cell = tds.first().map(|s| s.trim().to_string()).filter(|s| !s.is_empty());

            for (map_key, col_idx) in [
                ("arc1", columns.arc1),
                ("arc2", columns.arc2),
                ("arc3", columns.arc3),
            ] {
                let raw = cell(col_idx);
                let Some(score) = parse_fraction(raw) else {
                    continue;
                };
                if raw.trim().is_empty() || raw.trim() == "—" || raw.trim() == "-" {
                    continue;
                }
                let mut row = ScoreRow::new(model.clone(), score);
                row.raw_id = Some(model.clone());
                row.organization = org.clone();
                row.release_date = date.clone();
                row.cost_usd = cost;
                row.cost_unit = cost.map(|_| "total".to_string());
                row.effort = effort_cell.clone();
                row.note = Some("ARC Prize 官方榜单公布结果".into());
                row.source_url = Some("https://arcprize.org/leaderboard".into());
                rows_by_key.entry(map_key.to_string()).or_default().push(row);
            }
        }
    }

    let mut benchmarks: Vec<BenchmarkData> = Vec::new();
    for spec in specs {
        let Some(rows) = rows_by_key.remove(&spec.key) else {
            continue;
        };
        if rows.is_empty() {
            continue;
        }
        let score_label = if spec.score_label.is_empty() {
            "通过率".to_string()
        } else {
            spec.score_label.clone()
        };
        let unit = if spec.unit.is_empty() {
            "%".to_string()
        } else {
            spec.unit.clone()
        };
        let mut bench: Benchmark = base_benchmark(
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
            "https://arcprize.org/leaderboard",
        );
        bench.notes.extend(spec.notes.clone());
        benchmarks.push(BenchmarkData {
            benchmark: bench,
            rows,
        });
    }

    if benchmarks.is_empty() {
        return Err(anyhow!("ARC Prize 未解析到任何成绩行"));
    }
    Ok(SourcePayload::from_benchmarks(benchmarks))
}

fn detect_columns(first_card: &ElementRef, th_sel: &Selector) -> ColumnMap {
    let headers: Vec<String> = first_card
        .select(th_sel)
        .map(|th| th.text().collect::<Vec<_>>().join(" ").trim().to_lowercase())
        .collect();
    let find = |pred: &dyn Fn(&str) -> bool| headers.iter().position(|h| pred(h));
    let date = find(&|h| h == "date");
    let arc1 = find(&|h| h == "arc-agi-1");
    let arc2 = find(&|h| h == "arc-agi-2");
    let arc3 = find(&|h| h.starts_with("arc-agi-3") && h.contains("standard"));
    let cost = find(&|h| h == "cost");
    ColumnMap {
        date,
        arc1: arc1.unwrap_or(2),
        arc2: arc2.unwrap_or(3),
        arc3: arc3.unwrap_or(4),
        cost: cost.unwrap_or(7),
    }
}
