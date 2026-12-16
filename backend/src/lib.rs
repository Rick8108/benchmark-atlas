pub mod adapters;
pub mod aggregate;
pub mod analysis;
pub mod api;
pub mod config;
pub mod i18n;
pub mod models;
pub mod state;
pub mod util;

use anyhow::{Context, Result};
use axum::http::{header, HeaderValue, Method};
use axum::routing::get;
use axum::Router;
use std::future::Future;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tower_http::compression::CompressionLayer;
use tower_http::cors::{Any, CorsLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;
use tower_http::trace::TraceLayer;
use tracing::info;

use crate::config::AppConfig;
use crate::state::AppState;

/// Serve Atlas using an already-bound listener until `shutdown` resolves.
pub async fn serve_listener_with_shutdown<F>(
    listener: tokio::net::TcpListener,
    cfg_dir: PathBuf,
    data_path: PathBuf,
    static_path: PathBuf,
    shutdown: F,
) -> Result<()>
where
    F: Future<Output = ()> + Send + 'static,
{
    let config = AppConfig::load(&cfg_dir)
        .with_context(|| format!("无法加载配置目录 {}", cfg_dir.display()))?;
    let state = AppState::new(config, data_path.clone());
    info!(
        config = %cfg_dir.display(),
        data = %data_path.display(),
        static_dir = %static_path.display(),
        "Atlas backend starting"
    );

    // Kick off a scheduled baseline/refresh when needed, then keep the background loop alive.
    state.bootstrap().await;
    {
        let scheduler_state = state.clone();
        tokio::spawn(async move {
            state::scheduler_loop(scheduler_state).await;
        });
    }

    let app = build_router(state, &static_path);
    axum::serve(listener, app.into_make_service())
        .with_graceful_shutdown(shutdown)
        .await?;
    Ok(())
}

/// Serve Atlas from a listener that stays up for the lifetime of the process.
pub async fn serve_listener(
    listener: tokio::net::TcpListener,
    cfg_dir: PathBuf,
    data_path: PathBuf,
    static_path: PathBuf,
) -> Result<()> {
    serve_listener_with_shutdown(listener, cfg_dir, data_path, static_path, std::future::pending()).await
}

/// Convert a standard (already bound) listener and serve it inside the current Tokio runtime.
/// Used by the desktop shell, which binds `127.0.0.1:0` synchronously during startup.
pub async fn serve_std_listener(
    listener: std::net::TcpListener,
    cfg_dir: PathBuf,
    data_path: PathBuf,
    static_path: PathBuf,
) -> Result<()> {
    listener
        .set_nonblocking(true)
        .context("无法将本地监听端口设为非阻塞")?;
    let listener = tokio::net::TcpListener::from_std(listener)
        .context("无法接管本地监听端口")?;
    serve_listener(listener, cfg_dir, data_path, static_path).await
}

fn build_router(state: Arc<AppState>, static_path: &Path) -> Router {
    let api = api::routes();
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::OPTIONS])
        .allow_headers(Any);

    let index_file = static_path.join("index.html");
    // Always revalidate HTML, API payloads and hashed assets so a rebuilt frontend is picked up immediately.
    let no_cache = SetResponseHeaderLayer::overriding(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-cache"),
    );
    if index_file.exists() {
        let spa = ServeDir::new(static_path).not_found_service(ServeFile::new(&index_file));
        Router::new()
            .nest("/api", api)
            .route("/healthz", get(|| async { "ok" }))
            .fallback_service(spa)
            .layer(no_cache)
            .layer(CompressionLayer::new())
            .layer(cors)
            .layer(TraceLayer::new_for_http())
            .with_state(state)
    } else {
        Router::new()
            .nest("/api", api)
            .route("/healthz", get(|| async { "ok" }))
            .fallback(|| async {
                (
                    axum::http::StatusCode::SERVICE_UNAVAILABLE,
                    [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
                    "Atlas API 已启动，但前端尚未构建。请在 frontend/ 运行 `npm run build` 后刷新。\n",
                )
            })
            .layer(no_cache)
            .layer(CompressionLayer::new())
            .layer(cors)
            .layer(TraceLayer::new_for_http())
            .with_state(state)
    }
}
