use anyhow::{anyhow, Result};
use regex::Regex;
use std::collections::HashSet;
use std::sync::OnceLock;
use std::time::Duration;

use crate::config::{EntityRule, ModelRules};

pub const DEFAULT_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 AtlasBenchmarkBot/1.0";

pub async fn http_get_text(
    client: &reqwest::Client,
    url: &str,
    accept: &str,
) -> Result<String> {
    let bytes = http_get_bytes(client, url, accept).await?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

pub async fn http_get_bytes(
    client: &reqwest::Client,
    url: &str,
    accept: &str,
) -> Result<Vec<u8>> {
    let mut last_err: Option<anyhow::Error> = None;
    for attempt in 0..2 {
        let result = client
            .get(url)
            .header(reqwest::header::ACCEPT, accept)
            .header(reqwest::header::ACCEPT_LANGUAGE, "en-US,en;q=0.9")
            .send()
            .await;
        match result {
            Ok(resp) => {
                let status = resp.status();
                if status.is_success() {
                    match resp.bytes().await {
                        Ok(bytes) => return Ok(bytes.to_vec()),
                        Err(err) => last_err = Some(anyhow!("读取响应失败: {err}")),
                    }
                } else {
                    let body = resp.text().await.unwrap_or_default();
                    let snippet: String = body.chars().take(180).collect();
                    last_err = Some(anyhow!(
                        "HTTP {} — {}",
                        status.as_u16(),
                        snippet.replace('\n', " ")
                    ));
                    if status.as_u16() == 404 || status.as_u16() == 403 {
                        break;
                    }
                }
            }
            Err(err) => last_err = Some(anyhow!("请求失败: {err}")),
        }
        if attempt == 0 {
            tokio::time::sleep(Duration::from_millis(450)).await;
        }
    }
    Err(last_err.unwrap_or_else(|| anyhow!("未知请求错误")).context(format!("GET {url}")))
}

pub fn collapse_ws(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn parse_number(raw: &str) -> Option<f64> {
    let mut s = raw.trim().to_string();
    if s.is_empty() {
        return None;
    }
    let cleaned = s
        .replace(',', "")
        .replace('−', "-")
        .replace('\u{a0}', " ");
    let cleaned = cleaned.trim();
    let lower = cleaned.to_lowercase();
    if matches!(
        lower.as_str(),
        "—" | "-" | "–" | "n/a" | "na" | "none" | "null" | "" | "pending"
    ) {
        return None;
    }
    let mut multiplier = 1.0_f64;
    let mut core = cleaned.to_string();
    if let Some(last) = core.chars().last() {
        match last {
            'k' | 'K' => {
                multiplier = 1_000.0;
                core.pop();
            }
            'm' | 'M' => {
                multiplier = 1_000_000.0;
                core.pop();
            }
            'b' | 'B' => {
                multiplier = 1_000_000_000.0;
                core.pop();
            }
            't' | 'T' => {
                multiplier = 1_000_000_000_000.0;
                core.pop();
            }
            _ => {}
        }
    }
    core.retain(|c| c.is_ascii_digit() || c == '.' || c == '-' || c == '+' || c == 'e' || c == 'E');
    if core.is_empty() {
        return None;
    }
    s = core;
    s.parse::<f64>().ok().map(|v| v * multiplier)
}

/// Parse a number that may include a leading currency symbol and/or a trailing percent sign,
/// without applying K/M/B/T suffix multiplication (used for scores and costs where suffixes
/// are handled separately when needed).
pub fn parse_fraction(raw: &str) -> Option<f64> {
    let s = raw.trim().replace(',', "").replace('−', "-");
    let s = s.trim_end_matches('%').trim_start_matches('$').trim();
    if matches!(s, "—" | "-" | "–" | "" | "N/A" | "n/a") {
        return None;
    }
    s.parse::<f64>().ok()
}

/// Parse cost strings such as "$21.9K", "$1.0K", "$857.92", "$0.02 12% / week".
pub fn parse_cost(raw: &str) -> Option<f64> {
    let re = money_re();
    let cap = re.captures(raw)?;
    let number = cap.get(1)?.as_str().replace(',', "");
    let suffix = cap.get(2).map(|m| m.as_str()).unwrap_or("");
    let base: f64 = number.parse().ok()?;
    let mult = match suffix {
        "k" | "K" => 1_000.0,
        "m" | "M" => 1_000_000.0,
        "b" | "B" => 1_000_000_000.0,
        _ => 1.0,
    };
    Some(base * mult)
}

fn money_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\$\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*([kKmMbB])?").unwrap())
}

/// Parse durations like "32m31s", "1h58m", "2h05m", "02:47", "11:28", "1h 2m 3s".
pub fn parse_duration_seconds(raw: &str) -> Option<f64> {
    let s = raw.trim().to_lowercase();
    if s.is_empty() || matches!(s.as_str(), "—" | "-" | "–" | "n/a") {
        return None;
    }
    if s.contains(':') {
        let parts: Vec<&str> = s.split(':').collect();
        let mut total = 0.0_f64;
        for (idx, part) in parts.iter().enumerate() {
            let v: f64 = part.trim().parse().ok()?;
            let power = parts.len() - 1 - idx;
            total += v * 60_f64.powi(power as i32);
        }
        return Some(total);
    }
    let re = duration_re();
    let mut total = 0.0_f64;
    let mut found = false;
    for cap in re.captures_iter(&s) {
        found = true;
        let value: f64 = cap[1].parse().ok()?;
        let unit = &cap[2];
        total += match unit {
            "h" => value * 3600.0,
            "m" => value * 60.0,
            "s" => value,
            _ => 0.0,
        };
    }
    if found {
        Some(total)
    } else {
        None
    }
}

fn duration_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"(\d+(?:\.\d+)?)\s*(h|m|s)").unwrap())
}

// ————————————————————————————————————————————————————————————————
// Model identity
// ————————————————————————————————————————————————————————————————

fn noise_set(rules: &ModelRules) -> HashSet<String> {
    rules
        .effort_tokens
        .iter()
        .chain(rules.noise_tokens.iter())
        .chain(rules.drop_tokens.iter())
        .map(|t| t.to_lowercase())
        .collect()
}

fn effort_set(rules: &ModelRules) -> HashSet<String> {
    rules
        .effort_tokens
        .iter()
        .chain(rules.noise_tokens.iter())
        .map(|t| t.to_lowercase())
        .collect()
}

/// Build a stable identity for a model name so the same model can be joined across
/// leaderboards that spell it differently (`deepseek-v4.1-flash-1214`, `DeepSeek V4.1 Flash 1214 (Max)`).
pub fn canonical_model_id(raw: &str, rules: &ModelRules) -> String {
    let mut text = raw.trim().to_lowercase();
    if let Some((_, tail)) = text.rsplit_once('/') {
        if !tail.trim().is_empty() {
            text = tail.to_string();
        }
    }
    for re in date_strip_res() {
        text = re.replace_all(&text, " ").into_owned();
    }
    // Replace punctuation with spaces.
    let mut cleaned = String::with_capacity(text.len());
    for ch in text.chars() {
        if ch.is_alphanumeric() {
            cleaned.push(ch);
        } else {
            cleaned.push(' ');
        }
    }
    let mut words: Vec<String> = cleaned.split_whitespace().map(|s| s.to_string()).collect();

    // Strip leading vendor prefixes (phrases matched on word boundaries, longest first).
    let mut prefixes: Vec<Vec<String>> = rules
        .prefix_noise
        .iter()
        .map(|p| p.to_lowercase().split_whitespace().map(|s| s.to_string()).collect())
        .collect();
    prefixes.sort_by(|a, b| b.len().cmp(&a.len()));
    loop {
        let mut stripped = false;
        for prefix in &prefixes {
            if words.len() > prefix.len() && words[..prefix.len()] == prefix[..] {
                words.drain(..prefix.len());
                stripped = true;
                break;
            }
        }
        if !stripped {
            break;
        }
    }

    // Split alpha <-> digit boundaries inside tokens so `qwen3.8` and `Qwen 3.8` agree.
    let mut tokens: Vec<String> = Vec::new();
    for word in words {
        let mut current = String::new();
        let mut prev_kind: Option<u8> = None; // 1 = alpha, 2 = digit
        for ch in word.chars() {
            let kind = if ch.is_alphabetic() {
                1
            } else if ch.is_numeric() {
                2
            } else {
                0
            };
            if kind != 0 && prev_kind.is_some() && prev_kind != Some(kind) && !current.is_empty() {
                tokens.push(std::mem::take(&mut current));
            }
            if kind != 0 {
                current.push(ch);
                prev_kind = Some(kind);
            }
        }
        if !current.is_empty() {
            tokens.push(current);
        }
    }

    let noise = noise_set(rules);
    tokens.retain(|t| !noise.contains(t));

    // Expand short brand aliases (`opus 5.5` -> `claude opus 5.5`).
    if let Some(first) = tokens.first().cloned() {
        if let Some(alias) = rules.prefix_aliases.get(&first) {
            let expansion: Vec<String> = alias
                .to_lowercase()
                .split_whitespace()
                .map(|s| s.to_string())
                .collect();
            tokens.splice(0..1, expansion);
        }
    }

    if tokens.is_empty() {
        return raw.trim().to_lowercase();
    }
    tokens.join(" ")
}

fn date_strip_res() -> &'static [Regex] {
    static RES: OnceLock<Vec<Regex>> = OnceLock::new();
    RES.get_or_init(|| {
        vec![
            Regex::new(r"(?:19|20)\d{2}[-_/]\d{1,2}[-_/]\d{1,2}").unwrap(),
            Regex::new(r"\b(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\b").unwrap(),
        ]
    })
}

/// Normalize organization spellings using the configured alias table.
pub fn normalize_organization(raw: &str, rules: &ModelRules) -> String {
    let trimmed = raw.trim();
    if let Some(mapped) = rules.organization_aliases.get(trimmed) {
        return mapped.clone();
    }
    let lower = trimmed.to_lowercase();
    for (key, value) in &rules.organization_aliases {
        if key.to_lowercase() == lower {
            return value.clone();
        }
    }
    trimmed.to_string()
}

pub fn entity_for<'a>(canonical_id: &str, rules: &'a ModelRules) -> Option<&'a EntityRule> {
    let mut best: Option<&EntityRule> = None;
    for rule in &rules.entity_rules {
        let prefix = rule.prefix.to_lowercase();
        let matches = canonical_id == prefix
            || canonical_id
                .strip_prefix(&prefix)
                .map(|rest| rest.starts_with(' '))
                .unwrap_or(false);
        if matches {
            let better = best
                .map(|b| prefix.len() > b.prefix.len())
                .unwrap_or(true);
            if better {
                best = Some(rule);
            }
        }
    }
    best
}

/// Extract a reasoning-effort annotation such as `(High)` or a trailing `_max` suffix.
pub fn extract_effort(raw: &str, rules: &ModelRules) -> Option<String> {
    let efforts = effort_set(rules);
    let paren_re = paren_re();
    let mut found: Option<String> = None;
    for cap in paren_re.captures_iter(raw) {
        let group = cap.get(1).map(|m| m.as_str().trim()).unwrap_or("");
        let group_l = group.to_lowercase();
        let has_effort = group_l
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| !w.is_empty())
            .any(|w| efforts.contains(w));
        if has_effort {
            found = Some(group.to_string());
        }
    }
    if found.is_some() {
        return found;
    }
    if let Some((_, tail)) = raw.rsplit_once('_') {
        let t = tail.trim().to_lowercase();
        if efforts.contains(&t) && t != "unknown" && t != "none" {
            return Some(title_case(tail.trim()));
        }
    }
    None
}

fn paren_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"[\(\[]([^\)\]]+)[\)\]]").unwrap())
}

fn title_case(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase(),
        None => String::new(),
    }
}

fn looks_like_slug(s: &str) -> bool {
    !s.contains(' ') && (s.contains('-') || s.contains('_') || s.contains('/'))
}

fn prettify_segment(seg: &str, rules: &ModelRules) -> String {
    let lower = seg.to_lowercase();
    if let Some(mapped) = rules.brand_casing.get(&lower) {
        return mapped.clone();
    }
    // Leading `v` + version digits: v4.1 -> V4.1
    if let Some(rest) = lower.strip_prefix('v') {
        if rest.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false) {
            return format!("V{rest}");
        }
    }
    // Brand prefix glued to digits: qwen4 -> Qwen4, glm5 -> GLM5
    for (key, value) in &rules.brand_casing {
        if let Some(rest) = lower.strip_prefix(key.as_str()) {
            if !rest.is_empty()
                && rest
                    .chars()
                    .next()
                    .map(|c| c.is_ascii_digit() || c == '.')
                    .unwrap_or(false)
            {
                return format!("{value}{rest}");
            }
        }
    }
    if lower.chars().all(|c| c.is_ascii_digit() || c == '.') {
        return lower;
    }
    // Tokens like 35b / a3b: keep alpha runs upper-case, digit runs unchanged.
    let has_alpha = lower.chars().any(|c| c.is_alphabetic());
    let has_digit = lower.chars().any(|c| c.is_numeric());
    if has_alpha && has_digit && !lower.contains('.') {
        let mut out = String::new();
        let mut run = String::new();
        let mut run_is_digit = false;
        for ch in lower.chars() {
            let is_digit = ch.is_ascii_digit();
            if !run.is_empty() && is_digit != run_is_digit {
                out.push_str(&format_run(&run, run_is_digit, rules));
                run.clear();
            }
            run.push(ch);
            run_is_digit = is_digit;
        }
        if !run.is_empty() {
            out.push_str(&format_run(&run, run_is_digit, rules));
        }
        return out;
    }
    title_case(&lower)
}

fn format_run(run: &str, is_digit: bool, rules: &ModelRules) -> String {
    if is_digit {
        return run.to_string();
    }
    if let Some(mapped) = rules.brand_casing.get(run) {
        return mapped.clone();
    }
    run.to_uppercase()
}

fn prettify_slug(slug: &str, rules: &ModelRules) -> String {
    let mut base = slug.trim().to_string();
    if let Some((_, tail)) = base.rsplit_once('/') {
        if !tail.is_empty() {
            base = tail.to_string();
        }
    }
    let efforts = effort_set(rules);
    // Strip `_max`, `_xhigh` ... suffixes (only underscore-separated reasoning suffixes).
    loop {
        if let Some((head, tail)) = base.rsplit_once('_') {
            let t = tail.to_lowercase();
            if efforts.contains(&t) {
                base = head.to_string();
                continue;
            }
        }
        break;
    }
    // Strip 8-digit or dashed date suffixes from slugs: -2026-03-05, -20251101
    let mut base_clean = base.clone();
    for re in date_strip_res() {
        base_clean = re.replace_all(&base_clean, "").into_owned();
    }
    let base_clean = base_clean
        .trim_matches(|c| c == '-' || c == '_' || c == ' ')
        .to_string();
    let raw_segments: Vec<&str> = base_clean
        .split(|c| c == '-' || c == '_' || c == ' ')
        .filter(|s| !s.is_empty())
        .collect();
    let mut parts: Vec<String> = Vec::new();
    let mut i = 0;
    while i < raw_segments.len() {
        let seg = raw_segments[i];
        let lower = seg.to_lowercase();
        // Collapse consecutive single digits (e.g. 5-2 -> 5.2) into a version number.
        if lower.len() == 1 && lower.chars().all(|c| c.is_ascii_digit()) {
            let mut version = lower.clone();
            let mut j = i + 1;
            while j < raw_segments.len()
                && raw_segments[j].len() == 1
                && raw_segments[j].chars().all(|c| c.is_ascii_digit())
            {
                version.push('.');
                version.push_str(raw_segments[j]);
                j += 1;
            }
            if let Some(prev) = parts.last_mut() {
                if rules
                    .hyphen_brand_tokens
                    .iter()
                    .any(|b| prev.eq_ignore_ascii_case(b))
                {
                    prev.push('-');
                    prev.push_str(&version);
                    i = j;
                    continue;
                }
            }
            parts.push(version);
            i = j;
            continue;
        }
        let formatted = prettify_segment(seg, rules);
        // Join configured brand tokens with a following version number: GPT + 6.3 -> GPT-6.3.
        if let Some(prev) = parts.last_mut() {
            let starts_digit = formatted
                .chars()
                .next()
                .map(|c| c.is_ascii_digit())
                .unwrap_or(false);
            if starts_digit
                && rules
                    .hyphen_brand_tokens
                    .iter()
                    .any(|b| prev.eq_ignore_ascii_case(b))
            {
                prev.push('-');
                prev.push_str(&formatted);
                i += 1;
                continue;
            }
        }
        parts.push(formatted);
        i += 1;
    }
    parts.join(" ")
}

/// Turn a raw source label into a clean, human-readable display name.
/// `raw` may be a slug, an annotated label like `GPT-6.2 Astra (High)`, or a normal name.
pub fn clean_display_name(raw: &str, effort_hint: Option<&str>, rules: &ModelRules) -> String {
    let raw = raw.trim();
    if raw.is_empty() {
        return String::new();
    }
    let mut base = raw.to_string();
    if looks_like_slug(&base) {
        return collapse_ws(&prettify_slug(&base, rules));
    }

    let effects = effort_set(rules);
    // Remove bracketed groups that contain effort/noise annotations, e.g. "(High)", "(Max, Opus 4.8 Fallback)".
    let paren_re = paren_re();
    let mut removed_effort_group = false;
    loop {
        let mut changed = false;
        let caps: Vec<(usize, usize, String)> = paren_re
            .captures_iter(&base)
            .filter_map(|cap| {
                let m = cap.get(0)?;
                let inner = cap.get(1)?.as_str().to_lowercase();
                let contains_effort = inner
                    .split(|c: char| !c.is_alphanumeric())
                    .filter(|w| !w.is_empty())
                    .any(|w| effects.contains(w));
                if contains_effort {
                    Some((m.start(), m.end(), inner))
                } else {
                    None
                }
            })
            .collect();
        for (start, end, _) in caps.into_iter().rev() {
            base.replace_range(start..end, "");
            changed = true;
            removed_effort_group = true;
        }
        if !changed {
            break;
        }
    }

    // Strip a trailing effort annotation that was not bracketed, e.g. "Gemini 4 Neon Extra High".
    if let Some(hint) = effort_hint {
        let hint_l = hint.trim().to_lowercase();
        if !hint_l.is_empty() {
            let base_l = base.to_lowercase();
            if base_l.ends_with(&hint_l) {
                let cut = base.len() - hint_l.len();
                let boundary_ok = cut == 0
                    || base[..cut]
                        .chars()
                        .last()
                        .map(|c| c.is_whitespace() || c == '-' || c == '_')
                        .unwrap_or(true);
                if boundary_ok {
                    base.truncate(cut);
                }
            }
        }
    }

    // Trailing standalone effort word when a bracketed annotation was removed: "Claude Fable 5 Max (High)" -> keep? No, only cleanup punctuation.
    let _ = removed_effort_group;

    if looks_like_slug(base.trim()) {
        return collapse_ws(&prettify_slug(base.trim(), rules));
    }

    let base = base
        .trim()
        .trim_end_matches(['-', '_', ' ', ',', '·'])
        .trim_start_matches(['-', '_', ' ', ',', '·'])
        .to_string();
    collapse_ws(&base)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::ModelRules;

    fn test_rules() -> ModelRules {
        let mut brand_casing = std::collections::BTreeMap::new();
        for (k, v) in [
            ("gpt", "GPT"),
            ("claude", "Claude"),
            ("deepseek", "DeepSeek"),
            ("gemini", "Gemini"),
            ("glm", "GLM"),
            ("qwen", "Qwen"),
            ("kimi", "Kimi"),
            ("opus", "Opus"),
            ("fable", "Fable"),
            ("sonnet", "Sonnet"),
            ("flash", "Flash"),
            ("pro", "Pro"),
            ("max", "Max"),
            ("astra", "Astra"),
            ("neon", "Neon"),
        ] {
            brand_casing.insert(k.to_string(), v.to_string());
        }
        let mut prefix_aliases = std::collections::BTreeMap::new();
        prefix_aliases.insert("opus".into(), "claude opus".into());
        prefix_aliases.insert("fable".into(), "claude fable".into());
        prefix_aliases.insert("grogu".into(), "grok 4 6".into());
        ModelRules {
            effort_tokens: [
                "high", "medium", "low", "max", "xhigh", "minimal", "extra", "thinking",
            ]
            .iter()
            .map(|s| s.to_string())
            .collect(),
            noise_tokens: ["unknown", "none", "self", "hosted", "together", "it"]
                .iter()
                .map(|s| s.to_string())
                .collect(),
            prefix_noise: ["z ai", "zhipu ai", "moonshot ai", "spacexai"]
                .iter()
                .map(|s| s.to_string())
                .collect(),
            prefix_aliases,
            drop_tokens: vec!["v".into()],
            brand_casing,
            hyphen_brand_tokens: vec![],
            organization_aliases: Default::default(),
            entity_rules: vec![],
        }
    }

    #[test]
    fn canonical_merges_deepseek_versions() {
        let rules = test_rules();
        let ids = [
            "DeepSeek-V4.1-Flash-1214 (Max)",
            "DeepSeek V4.1 Flash 1214",
            "deepseek-v4.1-flash-1214",
            "DeepSeek-V4.1-Flash (1214)",
        ];
        for id in ids {
            assert_eq!(canonical_model_id(id, &rules), "deepseek 4 1 flash 1214");
        }
        assert_eq!(
            canonical_model_id("DeepSeek V4.1 Flash 1017", &rules),
            "deepseek 4 1 flash 1017"
        );
    }

    #[test]
    fn canonical_handles_effort_and_aliases() {
        let rules = test_rules();
        assert_eq!(canonical_model_id("Opus 5.5 (High)", &rules), "claude opus 5 5");
        assert_eq!(
            canonical_model_id("Claude Opus 5.5", &rules),
            "claude opus 5 5"
        );
        assert_eq!(
            canonical_model_id("Fable 5.2 (Medium)", &rules),
            "claude fable 5 2"
        );
        assert_eq!(canonical_model_id("claude-fable-5-2", &rules), "claude fable 5 2");
        assert_eq!(
            canonical_model_id("gpt-6.3-astra_max", &rules),
            "gpt 6 3 astra"
        );
        assert_eq!(
            canonical_model_id("Z.ai GLM-5.3 Flash", &rules),
            "glm 5 3 flash"
        );
        assert_eq!(canonical_model_id("grogu", &rules), "grok 4 6");
    }

    #[test]
    fn canonical_merges_provider_suffixes() {
        let rules = test_rules();
        assert_eq!(
            canonical_model_id("kimi-k3.1-pro-together_max", &rules),
            canonical_model_id("Kimi K3.1 Pro", &rules)
        );
        assert_eq!(canonical_model_id("Kimi K3.1 Pro", &rules), "kimi k 3 1 pro");
    }

    #[test]
    fn display_names_are_human_readable() {
        let rules = test_rules();
        assert_eq!(
            clean_display_name("deepseek-v4.1-flash-1214", None, &rules),
            "DeepSeek V4.1 Flash 1214"
        );
        assert_eq!(
            clean_display_name("claude-opus-5_max", None, &rules),
            "Claude Opus 5"
        );
        assert_eq!(
            clean_display_name("GPT-6.2 Astra (High)", Some("High"), &rules),
            "GPT-6.2 Astra"
        );
        assert_eq!(
            clean_display_name("DeepSeek-V4.1-Flash (1214)", None, &rules),
            "DeepSeek-V4.1-Flash (1214)"
        );
        assert_eq!(
            clean_display_name("Gemini 4 Neon Extra High", Some("Extra High"), &rules),
            "Gemini 4 Neon"
        );
    }
}
