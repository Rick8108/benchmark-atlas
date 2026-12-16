use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};
use std::sync::Arc;

use crate::config::AppConfig;
use crate::i18n::{
    localize_analysis_settings_payload, localize_benchmark_data, localize_benchmarks_payload,
    localize_error, localize_meta, localize_model_profile, localize_models_payload,
    localize_overview, localize_sources_payload, localize_status, Locale,
};
use crate::state::AppState;

type ApiError = (StatusCode, Json<Value>);

fn api_error(status: StatusCode, message: impl Into<String>) -> ApiError {
    (status, Json(json!({ "error": message.into() })))
}

fn not_ready(config: &AppConfig, locale: Locale) -> ApiError {
    api_error(
        StatusCode::SERVICE_UNAVAILABLE,
        localize_error(
            config,
            locale,
            "数据基线尚未就绪，首次抓取完成后即可访问",
        ),
    )
}

fn sync_error(message: String, config: &AppConfig, locale: Locale) -> ApiError {
    let status = if message.contains("不存在") {
        StatusCode::NOT_FOUND
    } else if message.contains("正在进行") {
        StatusCode::CONFLICT
    } else {
        StatusCode::BAD_REQUEST
    };
    api_error(status, localize_error(config, locale, &message))
}

async fn health(State(state): State<Arc<AppState>>) -> Json<Value> {
    Json(json!({
        "status": "ok",
        "version": state.config.app.version,
        "uptime_seconds": (Utc::now() - state.started_at).num_seconds().max(0),
    }))
}

async fn meta(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Json<crate::models::MetaPayload> {
    let locale = Locale::from_headers(&headers);
    Json(localize_meta(&state.config, state.meta(), locale))
}

async fn status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Json<crate::models::StatusPayload> {
    let locale = Locale::from_headers(&headers);
    Json(localize_status(&state.config, state.status().await, locale))
}

async fn overview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<crate::models::OverviewPayload>, ApiError> {
    let locale = Locale::from_headers(&headers);
    state
        .overview()
        .await
        .map(|payload| Json(localize_overview(&state.config, payload, locale)))
        .ok_or_else(|| not_ready(&state.config, locale))
}

async fn benchmarks(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<crate::models::BenchmarksPayload>, ApiError> {
    let locale = Locale::from_headers(&headers);
    state
        .benchmarks()
        .await
        .map(|payload| Json(localize_benchmarks_payload(&state.config, payload, locale)))
        .ok_or_else(|| not_ready(&state.config, locale))
}

async fn benchmark_detail(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<crate::models::BenchmarkData>, ApiError> {
    let locale = Locale::from_headers(&headers);
    state
        .benchmark_detail(&id)
        .await
        .map(|payload| Json(localize_benchmark_data(&state.config, payload, locale)))
        .ok_or_else(|| {
            api_error(
                StatusCode::NOT_FOUND,
                localize_error(&state.config, locale, &format!("榜单 `{id}` 不存在")),
            )
        })
}

async fn models(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<crate::models::ModelsPayload>, ApiError> {
    let locale = Locale::from_headers(&headers);
    state
        .models()
        .await
        .map(|payload| Json(localize_models_payload(&state.config, payload, locale)))
        .ok_or_else(|| not_ready(&state.config, locale))
}

async fn model_detail(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Json<crate::models::ModelProfile>, ApiError> {
    let locale = Locale::from_headers(&headers);
    state
        .model_detail(&id)
        .await
        .map(|payload| Json(localize_model_profile(&state.config, payload, locale)))
        .ok_or_else(|| {
            api_error(
                StatusCode::NOT_FOUND,
                localize_error(&state.config, locale, &format!("模型 `{id}` 不存在")),
            )
        })
}

async fn sources(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Json<crate::models::SourcesPayload> {
    let locale = Locale::from_headers(&headers);
    Json(localize_sources_payload(&state.config, state.sources().await, locale))
}

async fn sync_all(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let locale = Locale::from_headers(&headers);
    match state.trigger_sync("manual", None) {
        Ok(()) => Ok((
            StatusCode::ACCEPTED,
            Json(json!({
                "accepted": true,
                "message": localize_error(&state.config, locale, "已开始抓取全部数据源")
            })),
        )
            .into_response()),
        Err(err) => Err(sync_error(err, &state.config, locale)),
    }
}

async fn sync_source(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    let locale = Locale::from_headers(&headers);
    match state.trigger_sync("source", Some(id.clone())) {
        Ok(()) => Ok((
            StatusCode::ACCEPTED,
            Json(json!({
                "accepted": true,
                "message": localize_error(&state.config, locale, &format!("已开始抓取 {id}"))
            })),
        )
            .into_response()),
        Err(err) => Err(sync_error(err, &state.config, locale)),
    }
}

async fn get_analysis_settings(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Json<crate::models::AnalysisSettingsPayload> {
    let locale = Locale::from_headers(&headers);
    Json(localize_analysis_settings_payload(
        &state.config,
        state.analysis_settings_payload().await,
        locale,
    ))
}

async fn put_analysis_settings(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(settings): Json<crate::config::AnalysisSettings>,
) -> Result<Json<crate::models::AnalysisSettingsPayload>, ApiError> {
    let locale = Locale::from_headers(&headers);
    state
        .save_analysis_settings(settings)
        .await
        .map(|payload| Json(localize_analysis_settings_payload(&state.config, payload, locale)))
        .map_err(|err| {
            api_error(
                StatusCode::BAD_REQUEST,
                localize_error(&state.config, locale, &err),
            )
        })
}

async fn export(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let locale = Locale::from_headers(&headers);
    let snapshot = state
        .export_snapshot()
        .await
        .ok_or_else(|| not_ready(&state.config, locale))?;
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
