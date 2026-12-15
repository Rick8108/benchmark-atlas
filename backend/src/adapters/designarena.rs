use anyhow::{anyhow, Context, Result};
use regex::Regex;
use serde::Deserialize;

use crate::adapters::{base_benchmark, AdapterContext};
use crate::models::{BenchmarkData, ScoreRow, SourcePayload};
use crate::util::http_get_text;

#[derive(Debug, Deserialize)]
struct Entry {
    #[serde(rename = "modelId")]
    model_id: String,
    #[serde(default)]
    wins: Option<f64>,
    #[serde(default)]
    losses: Option<f64>,
    #[serde(default)]
    battles: Option<f64>,
    #[serde(rename = "winRate", default)]
    win_rate: Option<f64>,
    #[serde(default)]
    elo: Option<f64>,
    #[serde(rename = "btStdErr", default)]
    bt_std_err: Option<f64>,
    #[serde(rename = "avgGenerationTimeMs", default)]
    avg_generation_time_ms: Option<f64>,
    #[serde(rename = "avgCostUsd", default)]
    avg_cost_usd: Option<f64>,
}

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let html = http_get_text(ctx.http, &ctx.source.url, "text/html, */*").await?;
    let arena_category = ctx.source.setting_str("arena_category").unwrap_or("gamedev");
    let unescaped = html.replace("\\\"", "\"");

    let boards_pos = unescaped
        .find("\"boards\":[")
        .ok_or_else(|| anyhow!("DesignArena 页面未找到 boards 数据，结构可能已变化"))?;
    let category_marker = format!("\"arenaType\":\"models\",\"category\":\"{arena_category}\"");
    let board_pos = unescaped[boards_pos..]
        .find(&category_marker)
        .map(|p| boards_pos + p)
        .ok_or_else(|| anyhow!("DesignArena 未找到 {arena_category} 榜单数据"))?;
    let data_marker = "\"data\":[";
    let data_rel = unescaped[board_pos..]
        .find(data_marker)
        .ok_or_else(|| anyhow!("DesignArena 榜单缺少 data 数组"))?;
    let array_start = board_pos + data_rel + data_marker.len() - 1;
    let array_text = extract_json_array(&unescaped, array_start)?;
    let entries: Vec<Entry> =
        serde_json::from_str(&array_text).context("DesignArena 榜单 JSON 解析失败")?;
    if entries.is_empty() {
        return Err(anyhow!("DesignArena 榜单为空"));
    }

    let provider_labels = ctx
        .source
        .setting("provider_labels")
        .and_then(|v| v.as_object())
        .cloned()
        .unwrap_or_default();

    let mut rows = Vec::new();
    for (idx, entry) in entries.iter().enumerate() {
        let Some(win_rate) = entry.win_rate else {
            continue;
        };
        let meta = extract_model_meta(&unescaped, &entry.model_id);
        let display_name = meta
            .as_ref()
            .map(|m| m.display_name.clone())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| entry.model_id.clone());
        let provider_key = meta
            .as_ref()
            .map(|m| m.provider.clone())
            .unwrap_or_default();
        let provider_label = provider_labels
            .get(&provider_key)
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| title_case(&provider_key));

        let rank = (idx + 1) as u32;
        let mut row = ScoreRow::new(display_name, win_rate);
        row.raw_id = Some(entry.model_id.clone());
        row.rank = rank;
        row.source_rank = Some(rank);
        if !provider_label.is_empty() {
            row.organization = Some(provider_label);
        }
        row.is_open = meta.as_ref().and_then(|m| m.open_source);
        row.cost_usd = entry.avg_cost_usd;
        row.cost_unit = entry.avg_cost_usd.map(|_| "per_generation".to_string());
        row.duration_seconds = entry.avg_generation_time_ms.map(|ms| ms / 1000.0);
        if let Some(v) = entry.elo {
            row.extra.insert("elo".into(), v);
        }
        if let Some(v) = entry.battles {
            row.extra.insert("battles".into(), v);
        }
        if let Some(v) = entry.wins {
            row.extra.insert("wins".into(), v);
        }
        if let Some(v) = entry.losses {
            row.extra.insert("losses".into(), v);
        }
        if let Some(v) = entry.bt_std_err {
            row.extra.insert("bt_std_err".into(), v);
        }
        if let Some(v) = entry.avg_generation_time_ms {
            row.extra.insert("avg_generation_time_ms".into(), v);
        }
        if let Some(v) = entry.avg_cost_usd {
            row.extra.insert("avg_cost_usd".into(), v);
        }
        row.note = Some("按 Elo 排位；主分数为盲测对战胜率".into());
        row.source_url = Some(ctx.source.url.clone());
        rows.push(row);
    }

    if rows.is_empty() {
        return Err(anyhow!("DesignArena 榜单没有有效行"));
    }

    let setting = |key: &str, default: &str| -> String {
        ctx.source
            .setting_str(key)
            .unwrap_or(default)
            .to_string()
    };
    let mut bench = base_benchmark(
        ctx,
        &setting("benchmark_id", "designarena-game-dev"),
        &setting("name", "DesignArena · HTML 游戏开发"),
        &setting("short_name", "DesignArena"),
        ctx.source.setting_str("description").unwrap_or(""),
        ctx.source.setting_str("category").unwrap_or("design"),
        &setting("score_label", "盲测胜率"),
        &setting("unit", "%"),
        ctx.source
            .setting("featured")
            .and_then(|v| v.as_bool())
            .unwrap_or(true),
        ctx.source.setting_strs("tags"),
        ctx.source.setting_str("homepage").unwrap_or(&ctx.source.url),
    );
    bench.updated_at = parse_updated(&html);
    bench.notes.push(
        "官方按 Elo 排序；主分数为真实用户盲测对战胜率，elo、battles、平均生成成本等保存在附加指标中。"
            .into(),
    );
    Ok(SourcePayload::from_benchmarks(vec![BenchmarkData {
        benchmark: bench,
        rows,
    }]))
}

struct ModelMeta {
    display_name: String,
    provider: String,
    open_source: Option<bool>,
}

fn extract_model_meta(s: &str, model_id: &str) -> Option<ModelMeta> {
    let needle = format!("\"{model_id}\":{{\"id\":\"{model_id}\",\"displayName\":\"");
    let start = s.find(&needle)? + needle.len();
    let rest = &s[start..];
    let name_end = rest.find('"')?;
    let display_name = rest[..name_end].to_string();
    let after_name = &rest[name_end..];
    let provider = after_name
        .find("\"provider\":\"")
        .and_then(|p| {
            let p_start = p + "\"provider\":\"".len();
            let tail = &after_name[p_start..];
            tail.find('"').map(|e| tail[..e].to_string())
        })
        .unwrap_or_default();
    let open_source = after_name
        .find("\"openSource\":")
        .and_then(|p| {
            let tail = &after_name[p + "\"openSource\":".len()..];
            if tail.starts_with("true") {
                Some(true)
            } else if tail.starts_with("false") {
                Some(false)
            } else {
                None
            }
        });
    Some(ModelMeta {
        display_name,
        provider,
        open_source,
    })
}

fn extract_json_array(s: &str, open_bracket_idx: usize) -> Result<String> {
    let bytes = s.as_bytes();
    if bytes.get(open_bracket_idx) != Some(&b'[') {
        return Err(anyhow!("JSON 数组起点错误"));
    }
    let mut depth = 0i32;
    let mut in_string = false;
    let mut escape = false;
    let mut iter = s[open_bracket_idx..].char_indices().peekable();
    while let Some((offset, ch)) = iter.next() {
        if in_string {
            if escape {
                escape = false;
            } else if ch == '\\' {
                escape = true;
            } else if ch == '"' {
                in_string = false;
            }
            continue;
        }
        match ch {
            '"' => in_string = true,
            '[' => depth += 1,
            ']' => {
                depth -= 1;
                if depth == 0 {
                    let end = open_bracket_idx + offset + ch.len_utf8();
                    return Ok(s[open_bracket_idx..end].to_string());
                }
            }
            _ => {}
        }
    }
    Err(anyhow!("JSON 数组未闭合"))
}

fn title_case(s: &str) -> String {
    if s.is_empty() {
        return String::new();
    }
    match s {
        "openai" => "OpenAI".into(),
        "xai" => "xAI".into(),
        "zai" | "z-ai" => "Z.ai".into(),
        "deepseek" => "DeepSeek".into(),
        other => {
            let mut c = other.chars();
            match c.next() {
                Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
                None => String::new(),
            }
        }
    }
}

fn parse_updated(html: &str) -> Option<String> {
    let re = Regex::new(r"Updated ([A-Z][a-z]{2}) (\d{1,2}), (20\d{2})").ok()?;
    let cap = re.captures(html)?;
    let month = match &cap[1] {
        "Jan" => "01",
        "Feb" => "02",
        "Mar" => "03",
        "Apr" => "04",
        "May" => "05",
        "Jun" => "06",
        "Jul" => "07",
        "Aug" => "08",
        "Sep" => "09",
        "Oct" => "10",
        "Nov" => "11",
        "Dec" => "12",
        _ => return None,
    };
    Some(format!("{}-{}-{:0>2}", &cap[3], month, &cap[2]))
}
