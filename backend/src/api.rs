use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};
use std::sync::Arc;

use crate::state::AppState;

type ApiError = (StatusCode, Json<Value>);

fn api_error(status: StatusCode, message: impl Into<String>) -> ApiError {
    (status, Json(json!({ "error": message.into() })))
}

fn not_ready() -> ApiError {
    api_error(
        StatusCode::SERVICE_UNAVAILABLE,
        "数据基线尚未就绪，首次抓取完成后即可访问",
    )
}

fn sync_error(message: String) -> ApiError {
    if message.contains("不存在") {
        api_error(StatusCode::NOT_FOUND, message)
    } else if message.contains("正在进行") {
        api_error(StatusCode::CONFLICT, message)
    } else {
        api_error(StatusCode::BAD_REQUEST, message)
    }
}

async fn health(State(state): State<Arc<AppState>>) -> Json<Value> {
    Json(json!({
        "status": "ok",
        "version": state.config.app.version,
        "uptime_seconds": (Utc::now() - state.started_at).num_seconds().max(0),
    }))
}

async fn meta(State(state): State<Arc<AppState>>) -> Json<crate::models::MetaPayload> {
    Json(state.meta())
}

async fn status(State(state): State<Arc<AppState>>) -> Json<crate::models::StatusPayload> {
    Json(state.status().await)
}

async fn overview(
    State(state): State<Arc<AppState>>,
) -> Result<Json<crate::models::OverviewPayload>, ApiError> {
    state.overview().await.map(Json).ok_or_else(not_ready)
}

async fn benchmarks(
    State(state): State<Arc<AppState>>,
) -> Result<Json<crate::models::BenchmarksPayload>, ApiError> {
    state.benchmarks().await.map(Json).ok_or_else(not_ready)
}

async fn benchmark_detail(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<crate::models::BenchmarkData>, ApiError> {
    state
        .benchmark_detail(&id)
        .await
        .map(Json)
        .ok_or_else(|| api_error(StatusCode::NOT_FOUND, format!("榜单 `{id}` 不存在")))
}

async fn models(
    State(state): State<Arc<AppState>>,
) -> Result<Json<crate::models::ModelsPayload>, ApiError> {
    state.models().await.map(Json).ok_or_else(not_ready)
}

async fn model_detail(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Json<crate::models::ModelProfile>, ApiError> {
    state
        .model_detail(&id)
        .await
        .map(Json)
        .ok_or_else(|| api_error(StatusCode::NOT_FOUND, format!("模型 `{id}` 不存在")))
}

async fn sources(State(state): State<Arc<AppState>>) -> Json<crate::models::SourcesPayload> {
    Json(state.sources().await)
}

async fn sync_all(State(state): State<Arc<AppState>>) -> Result<Response, ApiError> {
    match state.trigger_sync("manual", None) {
        Ok(()) => Ok((
            StatusCode::ACCEPTED,
            Json(json!({ "accepted": true, "message": "已开始抓取全部数据源" })),
        )
            .into_response()),
        Err(err) => Err(sync_error(err)),
    }
}

async fn sync_source(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    match state.trigger_sync("source", Some(id.clone())) {
        Ok(()) => Ok((
            StatusCode::ACCEPTED,
            Json(json!({ "accepted": true, "message": format!("已开始抓取 {id}") })),
        )
            .into_response()),
        Err(err) => Err(sync_error(err)),
    }
}

async fn get_analysis_settings(
    State(state): State<Arc<AppState>>,
) -> Json<crate::models::AnalysisSettingsPayload> {
    Json(state.analysis_settings_payload().await)
}

async fn put_analysis_settings(
    State(state): State<Arc<AppState>>,
    Json(settings): Json<crate::config::AnalysisSettings>,
) -> Result<Json<crate::models::AnalysisSettingsPayload>, ApiError> {
    state
        .save_analysis_settings(settings)
        .await
        .map(Json)
        .map_err(|err| api_error(StatusCode::BAD_REQUEST, err))
}

async fn export(State(state): State<Arc<AppState>>) -> Result<Response, ApiError> {
    let snapshot = state.export_snapshot().await.ok_or_else(not_ready)?;
    let body = serde_json::to_vec_pretty(&snapshot)
        .map_err(|err| api_error(StatusCode::INTERNAL_SERVER_ERROR, err.to_string()))?;
    let mut response = Response::new(Body::from(body));
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    response.headers_mut().insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_static("attachment; filename=\"atlas-snapshot.json\""),
    );
    Ok(response)
}

pub fn routes() -> Router<Arc<AppState>> {
    Router::new()
        .route("/health", get(health))
        .route("/meta", get(meta))
        .route("/status", get(status))
        .route("/overview", get(overview))
        .route("/benchmarks", get(benchmarks))
        .route("/benchmarks/{id}", get(benchmark_detail))
        .route("/models", get(models))
        .route("/models/{id}", get(model_detail))
        .route("/sources", get(sources))
        .route("/sync", post(sync_all))
        .route("/sources/{id}/sync", post(sync_source))
        .route(
            "/settings/analysis",
            get(get_analysis_settings).put(put_analysis_settings),
        )
        .route("/export", get(export))
}
