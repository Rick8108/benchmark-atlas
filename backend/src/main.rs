mod adapters;
mod aggregate;
mod api;
mod config;
mod models;
mod state;
mod util;

use anyhow::{Context, Result};
use axum::http::{header, HeaderValue, Method};
use axum::routing::get;
use axum::Router;
use std::net::SocketAddr;
use tower_http::compression::CompressionLayer;
use tower_http::cors::{Any, CorsLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;
use tower_http::trace::TraceLayer;
use tracing::info;
use tracing_subscriber::EnvFilter;

use crate::config::{config_dir, data_dir, static_dir, AppConfig};
use crate::state::AppState;

#[tokio::main]
async fn main() -> Result<()> {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("benchmark_atlas=info,tower_http=warn"));
    tracing_subscriber::fmt().with_env_filter(filter).with_target(false).init();

    let cfg_dir = config_dir();
    let data_path = data_dir();
    let static_path = static_dir();
    let config = AppConfig::load(&cfg_dir)
        .with_context(|| format!("无法加载配置目录 {}", cfg_dir.display()))?;
    let port: u16 = std::env::var("ATLAS_PORT")
        .or_else(|_| std::env::var("PORT"))
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8080);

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

    let api = api::routes();
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers(Any);

    let index_file = static_path.join("index.html");
    // Always revalidate HTML, API payloads and hashed assets so a rebuilt frontend is picked up immediately.
    let no_cache = SetResponseHeaderLayer::overriding(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-cache"),
    );
    let app = if index_file.exists() {
        let spa = ServeDir::new(&static_path).not_found_service(ServeFile::new(&index_file));
        Router::new()
            .nest("/api", api)
            .route("/healthz", get(|| async { "ok" }))
            .fallback_service(spa)
            .layer(no_cache)
            .layer(CompressionLayer::new())
            .layer(cors)
            .layer(TraceLayer::new_for_http())
            .with_state(state.clone())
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
            .with_state(state.clone())
    };

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .with_context(|| format!("无法监听 {addr}"))?;
    info!("Atlas ready at http://localhost:{port}");
    axum::serve(listener, app.into_make_service())
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}
