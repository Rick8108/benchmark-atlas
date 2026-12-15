use anyhow::{anyhow, Context, Result};
use serde::Deserialize;
use std::collections::HashMap;
use std::io::{Cursor, Read};

use crate::adapters::{base_benchmark_from_parts, AdapterContext};
use crate::config::{ModelRules, SourceConfig};
use crate::models::{BenchmarkData, ScoreRow, SourcePayload};
use crate::util::{collapse_ws, extract_effort, http_get_bytes, parse_fraction, parse_number};

#[derive(Debug, Deserialize)]
struct Spec {
    id: String,
    name: String,
    #[serde(default)]
    short_name: String,
    file: String,
    #[serde(default)]
    category: String,
    #[serde(default)]
    description: String,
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
    score_column: Option<String>,
    #[serde(default)]
    scale: Option<f64>,
    #[serde(default)]
    notes: Vec<String>,
    #[serde(default)]
    harness_column: Option<String>,
}

#[derive(Debug, Clone)]
struct MetaRow {
    score_column: String,
    scale: Option<f64>,
}

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let specs_value = ctx
        .source
        .setting("specs")
        .cloned()
        .ok_or_else(|| anyhow!("epoch_hub 缺少 settings.specs 配置"))?;
    let specs: Vec<Spec> = serde_json::from_value(specs_value)
        .context("epoch_hub settings.specs 配置格式错误")?;
    let bytes = http_get_bytes(
        ctx.http,
        &ctx.source.url,
        "application/zip, application/octet-stream, */*",
    )
    .await?;
    let rules = ctx.config.model_rules.clone();
    let source = ctx.source.clone();
    let now = ctx.now;

    let benchmarks = tokio::task::spawn_blocking(move || -> Result<Vec<BenchmarkData>> {
        parse_archive(&bytes, &specs, &rules, &source, now)
    })
    .await
    .context("Epoch Hub 解析任务失败")??;

    if benchmarks.is_empty() {
        return Err(anyhow!("Epoch Hub 未解析到任何榜单"));
    }
    Ok(SourcePayload::from_benchmarks(benchmarks))
}

fn parse_archive(
    bytes: &[u8],
    specs: &[Spec],
    rules: &ModelRules,
    source: &SourceConfig,
    now: chrono::DateTime<chrono::Utc>,
) -> Result<Vec<BenchmarkData>> {
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).context("无法打开 Epoch 数据包")?;
    let meta_text = read_zip_text(&mut archive, "benchmark_metadata.csv").unwrap_or_default();
    let file_meta = parse_metadata(&meta_text);

    let mut out = Vec::new();
    for spec in specs {
        let text = read_zip_text(&mut archive, &spec.file)
            .with_context(|| format!("数据包缺少 {} ({})", spec.file, spec.id))?;
        let mut reader = csv::ReaderBuilder::new()
            .flexible(true)
            .trim(csv::Trim::All)
            .from_reader(text.as_bytes());
        let headers = reader
            .headers()
            .cloned()
            .with_context(|| format!("{} 缺少表头", spec.file))?;
        let header_names: Vec<String> = headers.iter().map(|h| h.to_string()).collect();
        let find = |names: &[&str]| -> Option<usize> {
            names
                .iter()
                .find_map(|n| header_names.iter().position(|h| h.eq_ignore_ascii_case(n)))
        };

        let meta = file_meta.get(&spec.file);
        let score_col_name = spec
            .score_column
            .clone()
            .or_else(|| meta.map(|m| m.score_column.clone()))
            .unwrap_or_else(|| "Score".to_string());
        let score_idx = header_names
            .iter()
            .position(|h| h.eq_ignore_ascii_case(&score_col_name))
            .ok_or_else(|| anyhow!("{} 中找不到分数列 `{}`", spec.file, score_col_name))?;
        let scale = spec.scale.or_else(|| meta.and_then(|m| m.scale));

        let model_version_idx = find(&["Model version", "Model"]).unwrap_or(0);
        let name_idx = find(&["Name", "Display name"]);
        let org_idx = find(&["Organization"]);
        let country_idx = find(&["Country"]);
        let date_idx = find(&["Release date", "Date"]);
        let effort_idx = find(&["Reasoning level", "Reasoning effort", "Reasoning"]);
        let harness_idx = spec
            .harness_column
            .as_ref()
            .and_then(|c| header_names.iter().position(|h| h == c))
            .or_else(|| find(&["Agent", "Harness", "Tool setting"]));
        let cost_idx = find(&[
            "Cost per task",
            "Estimated cost (USD)",
            "Average cost (USD)",
            "Mean cost (USD)",
            "Cost",
        ]);
        let tokens_idx = find(&["Tokens per task"]);
        let cost_col_name = cost_idx
            .map(|i| header_names[i].to_lowercase())
            .unwrap_or_default();
        let cost_unit = if cost_col_name.contains("cost") && !cost_col_name.contains("avg") {
            if cost_col_name.contains("task")
                || cost_col_name.contains("estimated")
                || cost_col_name.contains("average")
                || cost_col_name.contains("mean")
            {
                "per_task"
            } else {
                "per_eval"
            }
        } else {
            "per_task"
        };

        let mut rows: Vec<ScoreRow> = Vec::new();
        for rec in reader.records().flatten() {
            let get = |idx: Option<usize>| -> &str {
                idx.and_then(|i| rec.get(i)).unwrap_or("").trim()
            };
            let raw_version = get(Some(model_version_idx));
            let raw_name_col = get(name_idx);
            let raw_label = if raw_name_col.is_empty() {
                raw_version
            } else {
                raw_name_col
            };
            if raw_label.is_empty() {
                continue;
            }
            let Some(raw_score) = parse_fraction(rec.get(score_idx).unwrap_or("")) else {
                continue;
            };
            let score = normalize_score(raw_score, scale);
            if !score.is_finite() {
                continue;
            }

            let mut row = ScoreRow::new(raw_label, score);
            let raw_id = if raw_version.is_empty() {
                raw_label
            } else {
                raw_version
            };
            row.raw_id = Some(raw_id.to_string());

            let effort_col = get(effort_idx);
            row.effort = if !effort_col.is_empty() {
                Some(effort_col.to_string())
            } else {
                extract_effort(raw_id, rules)
            };

            let harness = get(harness_idx);
            if !harness.is_empty() {
                row.harness = Some(collapse_ws(harness));
            }
            let org = get(org_idx);
            if !org.is_empty() {
                row.organization = Some(org.replace(',', ", "));
            }
            let country = get(country_idx);
            if !country.is_empty() {
                row.country = Some(country.to_string());
            }
            if let Some(date_idx) = date_idx {
                let date = rec.get(date_idx).unwrap_or("").trim();
                if !date.is_empty() {
                    row.release_date = Some(date.chars().take(10).collect());
                }
            }
            if let Some(cost_idx) = cost_idx {
                if let Some(cost) = parse_number(rec.get(cost_idx).unwrap_or("")) {
                    if cost >= 0.0 && cost < 1_000_000_000.0 {
                        row.cost_usd = Some(cost);
                        row.cost_unit = Some(cost_unit.to_string());
                    }
                }
            }
            if let Some(tokens_idx) = tokens_idx {
                if let Some(tokens) = parse_number(rec.get(tokens_idx).unwrap_or("")) {
                    if tokens > 0.0 {
                        row.tokens = Some(tokens);
                    }
                }
            }

            for (idx, header) in header_names.iter().enumerate() {
                if idx == score_idx
                    || Some(idx) == cost_idx
                    || Some(idx) == tokens_idx
                    || Some(idx) == date_idx
                    || idx == model_version_idx
                {
                    continue;
                }
                let lower = header.to_lowercase();
                if lower.contains("rank")
                    || lower.contains("date")
                    || lower.contains("compute")
                    || lower == "id"
                    || lower.contains("version")
                {
                    continue;
                }
                let Some(val) = parse_fraction(rec.get(idx).unwrap_or("")) else {
                    continue;
                };
                if !val.is_finite() {
                    continue;
                }
                let key = slug_key(header);
                if !key.is_empty() {
                    row.extra.insert(key, val);
                }
            }
            rows.push(row);
        }

        if rows.is_empty() {
            return Err(anyhow!("{} ({}) 未解析到任何数据行", spec.file, spec.id));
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
        let mut bench = base_benchmark_from_parts(
            source,
            now,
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
        bench.notes.extend(spec.notes.clone());
        out.push(BenchmarkData {
            benchmark: bench,
            rows,
        });
    }
    Ok(out)
}

fn parse_metadata(text: &str) -> HashMap<String, MetaRow> {
    let mut map = HashMap::new();
    let mut reader = csv::ReaderBuilder::new()
        .flexible(true)
        .trim(csv::Trim::All)
        .from_reader(text.as_bytes());
    let headers = reader.headers().cloned().unwrap_or_default();
    let src_idx = headers.iter().position(|h| h == "source_file");
    let col_idx = headers.iter().position(|h| h == "score_column");
    let scale_idx = headers.iter().position(|h| h == "scale");
    if let (Some(src_idx), Some(col_idx), Some(scale_idx)) = (src_idx, col_idx, scale_idx) {
        for rec in reader.records().flatten() {
            let file = rec.get(src_idx).unwrap_or("").trim().to_string();
            let col = rec.get(col_idx).unwrap_or("").trim().to_string();
            if file.is_empty() || col.is_empty() {
                continue;
            }
            map.entry(file).or_insert_with(|| MetaRow {
                score_column: col,
                scale: parse_fraction(rec.get(scale_idx).unwrap_or("")),
            });
        }
    }
    map
}

fn read_zip_text(archive: &mut zip::ZipArchive<Cursor<&[u8]>>, name: &str) -> Result<String> {
    let mut file = archive
        .by_name(name)
        .with_context(|| format!("zip 中找不到 {name}"))?;
    let mut text = String::new();
    file.read_to_string(&mut text)?;
    Ok(text)
}

fn normalize_score(raw: f64, scale: Option<f64>) -> f64 {
    match scale {
        Some(s) => {
            let scaled = raw * s;
            if scaled > 1.5 {
                scaled
            } else {
                scaled * 100.0
            }
        }
        None => {
            if raw <= 1.5 {
                raw * 100.0
            } else {
                raw
            }
        }
    }
}

fn slug_key(header: &str) -> String {
    let mut out = String::new();
    let mut prev_underscore = false;
    for ch in header.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_underscore = false;
        } else if !prev_underscore && !out.is_empty() {
            out.push('_');
            prev_underscore = true;
        }
    }
    out.trim_matches('_').to_string()
}
