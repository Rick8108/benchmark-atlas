use anyhow::{anyhow, Result};
use chrono::{DateTime, Utc};
use regex::Regex;

use crate::adapters::AdapterContext;
use crate::models::{SourcePayload, UsagePoint, UsageSnapshot, UsageTotals};
use crate::util::{clean_display_name, http_get_text, parse_number};

pub async fn fetch(ctx: &AdapterContext<'_>) -> Result<SourcePayload> {
    let html = http_get_text(ctx.http, &ctx.source.url, "text/html, */*").await?;
    let num = r"([0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)";

    let updated_at = Regex::new(r#"updatedAt:"([^"]+)""#)?
        .captures(&html)
        .and_then(|c| DateTime::parse_from_rfc3339(&c[1]).ok())
        .map(|d| d.with_timezone(&Utc));

    let get_num = |pattern: &str| -> Option<f64> {
        let re = Regex::new(pattern).ok()?;
        let cap = re.captures(&html)?;
        parse_number(&cap[1])
    };
    let get_str = |pattern: &str| -> Option<String> {
        let re = Regex::new(pattern).ok()?;
        let cap = re.captures(&html)?;
        Some(cap[1].to_string())
    };

    let model_slug = get_str(r#"stats:\$R\[\d+\]=\{[^}]*?model:"([^"]+)""#)
        .or_else(|| get_str(r#"model:"([^"]+)",slug:"[^"]+",provider:"#))
        .ok_or_else(|| anyhow!("OpenCode 数据页未找到模型统计，结构可能已变化"))?;
    let author = get_str(r#"author:"([^"]+)",rank:"#).unwrap_or_default();
    let rank = get_num(&format!(r#"rank:{num},previousRank:"#)).map(|v| v as u32);
    let previous_rank = get_num(&format!(r#"previousRank:{num},totalModels:"#)).map(|v| v as u32);
    let total_models = get_num(&format!(r#"totalModels:{num},tokenShare:"#)).map(|v| v as u32);
    let token_share = get_num(&format!(r#"tokenShare:{num},"#));
    let token_change_pct = get_num(&format!(r#"tokenChange:{num},"#));
    let weekly_retention = get_num(&format!(r#"weeklyRetention:\$R\[\d+\]=\{{[^}}]*?rate:{num}"#));

    let totals_re = Regex::new(
        r"totals:\$R\[\d+\]=\{sessions:([^,]+),uniqueUsers:([^,]+),tokens:([^,]+),cost:([^,]+),tokensPerSession:([^,]+),costPerSession:([^,]+),costPerMillion:([^,]+),cacheRatio:([^}]+)\}",
    )?;
    let totals_cap = totals_re
        .captures(&html)
        .ok_or_else(|| anyhow!("OpenCode 数据页未找到 totals 统计"))?;
    let totals = UsageTotals {
        sessions: parse_number(&totals_cap[1]).unwrap_or(0.0),
        unique_users: parse_number(&totals_cap[2]).unwrap_or(0.0),
        tokens: parse_number(&totals_cap[3]).unwrap_or(0.0),
        cost_usd: parse_number(&totals_cap[4]).unwrap_or(0.0),
        tokens_per_session: parse_number(&totals_cap[5]).unwrap_or(0.0),
        cost_per_session: parse_number(&totals_cap[6]).unwrap_or(0.0),
        cache_ratio: parse_number(&totals_cap[8]).unwrap_or(0.0),
    };

    let point_re = Regex::new(
        r#"\{date:"([^"]+)",start:"([^"]+)",end:"[^"]+",tokens:([^,]+),users:([^,]+),sessions:([^,]+),cost:([^}]+)\}"#,
    )?;
    let mut series: Vec<UsagePoint> = Vec::new();
    for cap in point_re.captures_iter(&html) {
        let Some(tokens) = parse_number(&cap[3]) else {
            continue;
        };
        series.push(UsagePoint {
            date: cap[2].to_string(),
            tokens,
            users: parse_number(&cap[4]).unwrap_or(0.0),
            sessions: parse_number(&cap[5]).unwrap_or(0.0),
            cost_usd: parse_number(&cap[6]).unwrap_or(0.0),
        });
    }
    if series.is_empty() {
        return Err(anyhow!("OpenCode 数据页未解析到每日用量序列"));
    }

    let model_name = ctx
        .source
        .setting_str("model_name")
        .map(|s| s.to_string())
        .unwrap_or_else(|| clean_display_name(&model_slug, None, &ctx.config.model_rules));

    let snapshot = UsageSnapshot {
        source_id: ctx.source.id.clone(),
        title: ctx
            .source
            .setting_str("title")
            .unwrap_or("OpenCode 用量观测")
            .to_string(),
        subtitle: ctx
            .source
            .setting_str("subtitle")
            .unwrap_or("")
            .to_string(),
        model_id: model_slug.clone(),
        model_name,
        provider: if author.is_empty() {
            ctx.source.publisher.clone()
        } else {
            author
        },
        page_url: ctx.source.url.clone(),
        updated_at,
        rank,
        previous_rank,
        total_models,
        token_share,
        token_change_pct,
        weekly_retention,
        totals,
        series,
        fetched_at: ctx.now,
    };

    Ok(SourcePayload {
        benchmarks: Vec::new(),
        usage: Some(snapshot),
        notes: Vec::new(),
    })
}
