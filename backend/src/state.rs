use anyhow::{Context, Result};
use chrono::{DateTime, Duration as ChronoDuration, Utc};
use futures::stream::{FuturesUnordered, StreamExt};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::{Mutex, RwLock};
use tracing::{error, info, warn};

use crate::adapters::run_source;
use crate::aggregate;
use crate::config::{AppConfig, SourceConfig};
use crate::models::{
    BenchmarksPayload, MetaPayload, ModelsPayload, OverviewPayload, PersistedStore,
    ProgressState, Snapshot, SourcePayload, SourceRunResult, SourcesPayload,
    StatusCounts, StatusPayload, SyncRun,
};
use crate::util::DEFAULT_USER_AGENT;

pub struct AppState {
    pub config: Arc<AppConfig>,
    pub http: reqwest::Client,
    pub store: RwLock<PersistedStore>,
    pub progress: RwLock<ProgressState>,
    pub next_run_at: RwLock<DateTime<Utc>>,
    sync_guard: Arc<Mutex<()>>,
    pub data_dir: PathBuf,
    pub started_at: DateTime<Utc>,
}

impl AppState {
    pub fn new(config: AppConfig, data_dir: PathBuf) -> Arc<Self> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(config.request_timeout_seconds.max(15)))
            .connect_timeout(Duration::from_secs(15))
            .user_agent(DEFAULT_USER_AGENT)
            .pool_max_idle_per_host(8)
            .build()
            .expect("failed to build HTTP client");
        let _ = std::fs::create_dir_all(&data_dir);
        let store = load_store(&data_dir).unwrap_or_else(|err| {
            warn!("读取本地快照失败，将重新抓取：{err:#}");
            PersistedStore::default()
        });
        let now = Utc::now();
        let next_run_at = match store.snapshot.as_ref() {
            Some(snapshot) => {
                snapshot.generated_at + ChronoDuration::minutes(config.refresh_minutes as i64)
            }
            None => now,
        };
        Arc::new(Self {
            config: Arc::new(config),
            http,
            store: RwLock::new(store),
            progress: RwLock::new(ProgressState::default()),
            next_run_at: RwLock::new(next_run_at),
            sync_guard: Arc::new(Mutex::new(())),
            data_dir,
            started_at: now,
        })
    }

    fn store_path(&self) -> PathBuf {
        self.data_dir.join("store.json")
    }

    async fn persist(&self, store: &PersistedStore) -> Result<()> {
        let path = self.store_path();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let raw = serde_json::to_string(store).context("序列化快照失败")?;
        let tmp = path.with_extension("json.tmp");
        std::fs::write(&tmp, raw).with_context(|| format!("写入临时快照失败 {}", tmp.display()))?;
        if std::fs::rename(&tmp, &path).is_err() {
            std::fs::copy(&tmp, &path)
                .with_context(|| format!("替换快照失败 {}", path.display()))?;
            let _ = std::fs::remove_file(&tmp);
        }
        Ok(())
    }

    pub async fn status(&self) -> StatusPayload {
        let store = self.store.read().await;
        let progress = self.progress.read().await.clone();
        let next_run_at = *self.next_run_at.read().await;
        let snapshot = store.snapshot.as_ref();
        let sources_total = self.config.enabled_sources().count();
        let sources_online = self
            .config
            .enabled_sources()
            .filter(|s| {
                store
                    .source_runtime
                    .get(&s.id)
                    .map(|rt| rt.status == "ok")
                    .unwrap_or(false)
            })
            .count();
        StatusPayload {
            ready: snapshot.is_some(),
            syncing: progress.active,
            generated_at: snapshot.map(|s| s.generated_at),
            progress,
            next_run_at,
            refresh_minutes: self.config.refresh_minutes,
            counts: StatusCounts {
                models: snapshot.map(|s| s.stats.models).unwrap_or(0),
                benchmarks: snapshot.map(|s| s.stats.benchmarks).unwrap_or(0),
                rows: snapshot.map(|s| s.stats.rows).unwrap_or(0),
                sources_total,
                sources_online,
            },
        }
    }

    pub fn meta(&self) -> MetaPayload {
        MetaPayload {
            app: self.config.app.clone(),
            categories: self.config.categories.clone(),
            refresh_minutes: self.config.refresh_minutes,
            overview: self.config.overview.clone(),
        }
    }

    pub async fn overview(&self) -> Option<OverviewPayload> {
        let store = self.store.read().await;
        let snapshot = store.snapshot.as_ref()?;
        let progress = self.progress.read().await.clone();
        let next_run_at = *self.next_run_at.read().await;
        Some(aggregate::overview_payload(
            &self.config,
            snapshot,
            &store.source_runtime,
            &store.runs,
            next_run_at,
            progress.active,
            &progress.current_source_ids,
        ))
    }

    pub async fn benchmarks(&self) -> Option<BenchmarksPayload> {
        let store = self.store.read().await;
        let snapshot = store.snapshot.as_ref()?;
        Some(BenchmarksPayload {
            generated_at: snapshot.generated_at,
            categories: self.config.categories.clone(),
            benchmarks: aggregate::benchmark_summaries(snapshot, 3),
        })
    }

    pub async fn benchmark_detail(&self, id: &str) -> Option<crate::models::BenchmarkData> {
        let store = self.store.read().await;
        store.snapshot.as_ref()?.benchmark(id).cloned()
    }

    pub async fn models(&self) -> Option<ModelsPayload> {
        let store = self.store.read().await;
        let snapshot = store.snapshot.as_ref()?;
        Some(ModelsPayload {
            generated_at: snapshot.generated_at,
            total: snapshot.models.len(),
            models: snapshot.models.clone(),
            spotlight_model_ids: self.config.overview.spotlight_model_ids.clone(),
            compare_defaults: self.config.overview.compare_defaults.clone(),
        })
    }

    pub async fn model_detail(&self, id: &str) -> Option<crate::models::ModelProfile> {
        let store = self.store.read().await;
        let snapshot = store.snapshot.as_ref()?;
        if let Some(model) = snapshot.model(id) {
            return Some(model.clone());
        }
        let canonical = crate::util::canonical_model_id(id, &self.config.model_rules);
        snapshot.model(&canonical).cloned()
    }

    pub async fn sources(&self) -> SourcesPayload {
        let store = self.store.read().await;
        let progress = self.progress.read().await.clone();
        let next_run_at = *self.next_run_at.read().await;
        aggregate::sources_payload(
            &self.config,
            store.snapshot.as_ref(),
            &store.source_runtime,
            &store.runs,
            &progress,
            next_run_at,
        )
    }

    pub async fn export_snapshot(&self) -> Option<Snapshot> {
        self.store.read().await.snapshot.clone()
    }

    pub fn trigger_sync(self: &Arc<Self>, kind: &str, scope: Option<String>) -> Result<(), String> {
        if let Some(source_id) = scope.as_deref() {
            match self.config.source(source_id) {
                Some(src) if src.enabled => {}
                Some(_) => return Err(format!("数据源 `{source_id}` 已禁用")),
                None => return Err(format!("数据源 `{source_id}` 不存在")),
            }
        }
        let guard = match self.sync_guard.clone().try_lock_owned() {
            Ok(g) => g,
            Err(_) => return Err("已有抓取任务正在进行中，请稍候".to_string()),
        };
        let sources: Vec<SourceConfig> = self
            .config
            .enabled_sources()
            .filter(|s| {
                scope
                    .as_deref()
                    .map(|id| s.id == id)
                    .unwrap_or(true)
            })
            .cloned()
            .collect();
        if sources.is_empty() {
            return Err("没有可抓取的数据源".to_string());
        }
        let started_at = Utc::now();
        let run_id = format!("run-{}", started_at.timestamp_millis());
        let state = self.clone();
        let kind_owned = kind.to_string();
        let scope_owned = scope.clone();
        let total = sources.len();
        let active_ids: Vec<String> = sources.iter().map(|s| s.id.clone()).collect();

        // Set the progress state synchronously so /api/status reflects the run immediately.
        {
            let mut progress = self
                .progress
                .try_write()
                .map_err(|_| "状态繁忙，请稍后重试".to_string())?;
            *progress = ProgressState {
                active: true,
                run_id: Some(run_id.clone()),
                kind: Some(kind_owned.clone()),
                scope: scope_owned.clone(),
                started_at: Some(started_at),
                total,
                completed: 0,
                current_source_ids: active_ids,
                results: Vec::new(),
                message: Some("正在并行抓取数据源".to_string()),
            };
        }

        tokio::spawn(async move {
            let _guard = guard;
            run_sync_task(
                state,
                run_id,
                kind_owned,
                scope_owned,
                sources,
                started_at,
            )
            .await;
        });
        Ok(())
    }

    /// Trigger an initial sync at boot only when there is no snapshot or it is stale.
    pub async fn bootstrap(self: &Arc<Self>) {
        let should_sync = {
            let store = self.store.read().await;
            match store.snapshot.as_ref() {
                None => true,
                Some(_) => Utc::now() >= *self.next_run_at.read().await,
            }
        };
        if should_sync {
            if let Err(err) = self.trigger_sync("scheduled", None) {
                warn!("启动抓取未触发：{err}");
            }
        }
    }
}

async fn run_sync_task(
    state: Arc<AppState>,
    run_id: String,
    kind: String,
    scope: Option<String>,
    sources: Vec<SourceConfig>,
    started_at: DateTime<Utc>,
) {
    let task_start = Instant::now();
    let timeout_secs = state.config.request_timeout_seconds.saturating_mul(3).max(75);
    let total = sources.len();

    let mut futs = FuturesUnordered::new();
    for source in sources.clone() {
        let config = state.config.clone();
        let http = state.http.clone();
        futs.push(async move {
            let started = Instant::now();
            let ctx = crate::adapters::AdapterContext {
                config: &config,
                source: &source,
                http: &http,
                now: Utc::now(),
            };
            let result = match tokio::time::timeout(
                Duration::from_secs(timeout_secs),
                run_source(&ctx),
            )
            .await
            {
                Ok(Ok(payload)) => Ok(payload),
                Ok(Err(err)) => Err(format!("{err:#}")),
                Err(_) => Err(format!("抓取超时（{timeout_secs}s）")),
            };
            (source, result, started.elapsed().as_millis() as u64)
        });
    }

    let mut updates: Vec<(String, Result<SourcePayload, String>)> = Vec::new();
    let mut summaries: Vec<SourceRunResult> = Vec::new();

    while let Some((source, result, duration_ms)) = futs.next().await {
        let summary = match &result {
            Ok(payload) => {
                let benchmarks = payload.benchmarks.len();
                let rows: usize = if benchmarks > 0 {
                    payload.benchmarks.iter().map(|b| b.rows.len()).sum()
                } else {
                    payload
                        .usage
                        .as_ref()
                        .map(|u| u.series.len())
                        .unwrap_or(0)
                };
                let message = if benchmarks > 0 {
                    format!("已载入 {benchmarks} 个榜单 · {rows} 行记录")
                } else if let Some(usage) = &payload.usage {
                    format!("已载入 {} 的用量序列（{} 天）", usage.model_name, rows)
                } else {
                    "抓取成功，但未返回数据".to_string()
                };
                if benchmarks == 0 && payload.usage.is_none() {
                    // Treat an empty payload as a failure so stale data is preserved.
                    let err = "抓取结果为空".to_string();
                    updates.push((source.id.clone(), Err(err.clone())));
                    SourceRunResult {
                        source_id: source.id.clone(),
                        source_name: source.name.clone(),
                        status: "error".into(),
                        duration_ms,
                        benchmarks: 0,
                        rows: 0,
                        message: err.clone(),
                        error: Some(err),
                    }
                } else {
                    info!(source = %source.id, benchmarks, rows, duration_ms, "source fetched");
                    updates.push((source.id.clone(), result.clone()));
                    SourceRunResult {
                        source_id: source.id.clone(),
                        source_name: source.name.clone(),
                        status: "ok".into(),
                        duration_ms,
                        benchmarks,
                        rows,
                        message,
                        error: None,
                    }
                }
            }
            Err(err) => {
                warn!(source = %source.id, error = %err, "source fetch failed");
                updates.push((source.id.clone(), Err(err.clone())));
                SourceRunResult {
                    source_id: source.id.clone(),
                    source_name: source.name.clone(),
                    status: "error".into(),
                    duration_ms,
                    benchmarks: 0,
                    rows: 0,
                    message: err.clone(),
                    error: Some(err.clone()),
                }
            }
        };

        {
            let mut progress = state.progress.write().await;
            progress.completed += 1;
            progress.current_source_ids.retain(|id| id != &source.id);
            progress.results.push(summary.clone());
        }
        summaries.push(summary);
    }

    let finished_at = Utc::now();
    let old_snapshot = state.store.read().await.snapshot.clone();
    let new_snapshot = aggregate::build_snapshot(
        &state.config,
        old_snapshot.as_ref(),
        updates.clone(),
        finished_at,
    );

    // Reconcile per-source counts with the persisted snapshot so logs match the UI
    // after identity de-duplication inside the aggregation layer.
    for summary in summaries.iter_mut().filter(|s| s.status == "ok") {
        let benches: Vec<&crate::models::BenchmarkData> = new_snapshot
            .benchmarks
            .iter()
            .filter(|b| b.benchmark.source_id == summary.source_id)
            .collect();
        if !benches.is_empty() {
            summary.benchmarks = benches.len();
            summary.rows = benches.iter().map(|b| b.rows.len()).sum();
            summary.message = format!("已载入 {} 个榜单 · {} 行记录", summary.benchmarks, summary.rows);
        } else if let Some(usage) = new_snapshot
            .usage
            .iter()
            .find(|u| u.source_id == summary.source_id)
        {
            summary.benchmarks = 0;
            summary.rows = usage.series.len();
            summary.message = format!("已载入 {} 的用量序列（{} 天）", usage.model_name, summary.rows);
        }
    }

    let ok_count = summaries.iter().filter(|s| s.status == "ok").count();
    let failed_count = summaries.len().saturating_sub(ok_count);
    let records: usize = summaries
        .iter()
        .filter(|s| s.status == "ok")
        .map(|s| s.rows)
        .sum();
    let run_status = if failed_count == 0 {
        "ok"
    } else if ok_count == 0 {
        "error"
    } else {
        "partial"
    };
    let message = if scope.is_some() {
        let name = summaries
            .first()
            .map(|s| s.source_name.clone())
            .unwrap_or_else(|| "数据源".into());
        if failed_count == 0 {
            format!("{name} 同步完成")
        } else {
            format!("{name} 同步失败")
        }
    } else if failed_count == 0 {
        format!("全部 {ok_count} 个数据源同步完成")
    } else if ok_count == 0 {
        format!("全部 {failed_count} 个数据源同步失败")
    } else {
        format!("{ok_count} 个数据源成功，{failed_count} 个失败")
    };

    let run = SyncRun {
        id: run_id.clone(),
        kind: kind.clone(),
        scope: scope.clone(),
        started_at,
        finished_at,
        duration_ms: task_start.elapsed().as_millis() as u64,
        status: run_status.into(),
        sources_ok: ok_count,
        sources_failed: failed_count,
        records,
        message: message.clone(),
        results: summaries.clone(),
    };

    let persist_result: Result<PersistedStore> = {
        let mut store = state.store.write().await;
        store.snapshot = Some(new_snapshot);
        // Precompute per-source counts from the new snapshot before mutating runtime state.
        let source_stats: BTreeMap<String, (usize, usize, Option<String>)> = match store.snapshot.as_ref() {
            Some(snapshot) => {
                let mut map = BTreeMap::new();
                for summary in &summaries {
                    let benches: Vec<&crate::models::BenchmarkData> = snapshot
                        .benchmarks
                        .iter()
                        .filter(|b| b.benchmark.source_id == summary.source_id)
                        .collect();
                    let usage = snapshot
                        .usage
                        .iter()
                        .find(|u| u.source_id == summary.source_id);
                    let rows_count = if benches.is_empty() {
                        usage.map(|u| u.series.len()).unwrap_or(0)
                    } else {
                        benches.iter().map(|b| b.rows.len()).sum()
                    };
                    let latest_updated = benches
                        .iter()
                        .filter_map(|b| b.benchmark.updated_at.clone())
                        .max()
                        .or_else(|| {
                            usage
                                .and_then(|u| u.updated_at)
                                .map(|d| d.date_naive().to_string())
                        });
                    map.insert(
                        summary.source_id.clone(),
                        (benches.len(), rows_count, latest_updated),
                    );
                }
                map
            }
            None => BTreeMap::new(),
        };
        for summary in &summaries {
            let entry = store
                .source_runtime
                .entry(summary.source_id.clone())
                .or_default();
            entry.last_attempt_at = Some(finished_at);
            entry.duration_ms = Some(summary.duration_ms);
            entry.total_runs += 1;
            if summary.status == "ok" {
                entry.status = "ok".into();
                entry.successful_runs += 1;
                entry.last_success_at = Some(finished_at);
                entry.error = None;
                if let Some((benchmarks, rows, latest)) = source_stats.get(&summary.source_id) {
                    entry.benchmarks_count = *benchmarks;
                    entry.rows_count = *rows;
                    entry.latest_updated_at = latest.clone();
                }
            } else {
                entry.status = "error".into();
                entry.error = summary.error.clone();
            }
        }
        store.runs.insert(0, run);
        store.runs.truncate(80);
        let snapshot_for_save = PersistedStore {
            snapshot: store.snapshot.clone(),
            runs: store.runs.clone(),
            source_runtime: store.source_runtime.clone(),
        };
        let result = state.persist(&snapshot_for_save).await;
        result.map(|_| snapshot_for_save)
    };

    match persist_result {
        Ok(_) => info!(run_id = %run_id, status = %run_status, ok = ok_count, failed = failed_count, records, "sync finished"),
        Err(err) => error!(run_id = %run_id, error = %err, "failed to persist snapshot"),
    }

    {
        let mut next = state.next_run_at.write().await;
        *next = finished_at + ChronoDuration::minutes(state.config.refresh_minutes as i64);
    }
    {
        let mut progress = state.progress.write().await;
        progress.active = false;
        progress.completed = total;
        progress.total = total;
        progress.current_source_ids.clear();
        progress.results = summaries;
        progress.message = Some(message);
    }
}

fn load_store(data_dir: &PathBuf) -> Result<PersistedStore> {
    let path = data_dir.join("store.json");
    if !path.exists() {
        return Ok(PersistedStore::default());
    }
    let raw = std::fs::read_to_string(&path)
        .with_context(|| format!("读取快照失败 {}", path.display()))?;
    let store: PersistedStore = serde_json::from_str(&raw)
        .with_context(|| format!("解析快照失败 {}", path.display()))?;
    Ok(store)
}

pub async fn scheduler_loop(state: Arc<AppState>) {
    loop {
        tokio::time::sleep(Duration::from_secs(20)).await;
        let active = state.progress.read().await.active;
        if active {
            continue;
        }
        let next = *state.next_run_at.read().await;
        if Utc::now() >= next {
            let _ = state.trigger_sync("scheduled", None);
        }
    }
}
