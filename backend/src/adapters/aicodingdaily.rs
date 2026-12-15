use anyhow::{anyhow, Result};
use regex::Regex;
use scraper::{Html, Selector};

use crate::adapters::{base_benchmark, AdapterContext};
use crate::models::{BenchmarkData, ScoreRow, SourcePayload};
use crate::util::{
    collapse_ws, extract_effort, http_get_text, parse_cost, parse_duration_seconds, parse_fraction,
    parse_number,
};

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let html = http_get_text(ctx.http, &ctx.source.url, "text/html, */*").await?;
    let document = Html::parse_document(&html);
    let table_sel = Selector::parse("table").unwrap();
    let table = document
        .select(&table_sel)
        .next()
        .ok_or_else(|| anyhow!("AI Coding Daily 页面未找到榜单表格"))?;

    let thead_row_sel = Selector::parse("thead tr").unwrap();
    let th_sel = Selector::parse("th").unwrap();
    let tr_sel = Selector::parse("tr").unwrap();
    let td_sel = Selector::parse("td").unwrap();
    let tbody_sel = Selector::parse("tbody").unwrap();

    let header_rows: Vec<_> = table.select(&thead_row_sel).collect();
    let second_header: Vec<String> = header_rows
        .get(1)
        .map(|tr| {
            tr.select(&th_sel)
                .map(|th| collapse_ws(&th.text().collect::<Vec<_>>().join(" ")))
                .collect()
        })
        .unwrap_or_default();
    let mut sub_keys: Vec<String> = second_header
        .iter()
        .map(|h| {
            let cutoff = h.find("(max").unwrap_or(h.len());
            slug_key(&h[..cutoff])
        })
        .filter(|k| !k.is_empty())
        .collect();

    let row_elements: Vec<_> = if let Some(tbody) = table.select(&tbody_sel).next() {
        tbody.select(&tr_sel).collect()
    } else {
        table.select(&tr_sel).collect()
    };

    let rules = &ctx.config.model_rules;
    let rel_time_re = Regex::new(
        r"(?i)^\s*(?:\d+\s+(?:second|minute|hour|day|week|month|year)s?\s+ago|just now|yesterday)\s*",
    )?;

    let mut rows = Vec::new();
    for tr in row_elements {
        let cells: Vec<String> = tr
            .select(&td_sel)
            .map(|td| collapse_ws(&td.text().collect::<Vec<_>>().join(" ")))
            .collect();
        if cells.len() < 9 {
            continue;
        }
        let Some(rank) = cells[0].trim().parse::<u32>().ok() else {
            continue;
        };
        let raw_model = cells[1].trim().to_string();
        if raw_model.is_empty() {
            continue;
        }
        let Some(score) = parse_fraction(&cells[2]) else {
            continue;
        };
        let mut row = ScoreRow::new(raw_model.clone(), score);
        row.raw_id = Some(raw_model.clone());
        row.rank = rank;
        row.source_rank = Some(rank);
        row.effort = extract_effort(&raw_model, rules);

        if let Some(cost) = cells.get(3).and_then(|c| parse_cost(c)) {
            row.cost_usd = Some(cost);
            row.cost_unit = Some("per_prompt".into());
        }
        if let Some(secs) = cells.get(4).and_then(|c| parse_duration_seconds(c)) {
            row.duration_seconds = Some(secs);
        }
        if let Some(tested) = cells.get(6) {
            let harness = rel_time_re.replace(tested, "").trim().to_string();
            if !harness.is_empty() {
                row.harness = Some(harness);
            }
        }

        let sub_count = cells.len().saturating_sub(7 + 1);
        if sub_keys.len() < sub_count {
            sub_keys.resize(sub_count, String::new());
            for (i, key) in sub_keys.iter_mut().enumerate() {
                if key.is_empty() {
                    *key = format!("sub_project_{}", i + 1);
                }
            }
        }
        for i in 0..sub_count {
            if let Some(value) = parse_number(&cells[7 + i]) {
                let key = sub_keys
                    .get(i)
                    .cloned()
                    .filter(|k| !k.is_empty())
                    .unwrap_or_else(|| format!("sub_project_{}", i + 1));
                row.extra.insert(key, value);
            }
        }
        if let Some(penalty) = cells.last().and_then(|c| parse_number(c)) {
            row.extra.insert("penalty".into(), penalty);
        }
        row.source_url = Some(ctx.source.url.clone());
        rows.push(row);
    }

    if rows.is_empty() {
        return Err(anyhow!("AI Coding Daily 表格未解析到任何有效行"));
    }

    let mut bench = base_benchmark(
        ctx,
        "aicodingdaily-coding",
        "LLM Coding Leaderboard",
        "AI Coding Daily",
        ctx.source.setting_str("description").unwrap_or(""),
        "coding",
        "总分",
        "分",
        true,
        ctx.source.setting_strs("tags"),
        &ctx.source.url,
    );
    bench.updated_at = parse_updated(&html);
    bench.notes.push(
        "每行代表一种「模型 × 推理强度 × Harness」组合；分数为真实多项目交付的总分（满分 100，含一致性惩罚），同时附带单 Prompt 成本与耗时。"
            .into(),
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

fn parse_updated(html: &str) -> Option<String> {
    let re = Regex::new(r"Last update:\s*([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,\s*(20\d{2})").ok()?;
    let cap = re.captures(html)?;
    let month = match &cap[1] {
        "January" => "01",
        "February" => "02",
        "March" => "03",
        "April" => "04",
        "May" => "05",
        "June" => "06",
        "July" => "07",
        "August" => "08",
        "September" => "09",
        "October" => "10",
        "November" => "11",
        "December" => "12",
        _ => return None,
    };
    Some(format!("{}-{}-{:0>2}", &cap[3], month, &cap[2]))
}
