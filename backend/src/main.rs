use anyhow::{Context, Result};
use std::net::SocketAddr;
use tracing::info;
use tracing_subscriber::EnvFilter;

use benchmark_atlas::config::{config_dir, data_dir, static_dir};

#[tokio::main]
async fn main() -> Result<()> {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("benchmark_atlas=info,tower_http=warn"));
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .init();

    let cfg_dir = config_dir();
    let data_path = data_dir();
    let static_path = static_dir();
    let port: u16 = std::env::var("ATLAS_PORT")
        .or_else(|_| std::env::var("PORT"))
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8080);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .with_context(|| format!("无法监听 {addr}"))?;
    info!("Atlas ready at http://localhost:{port}");
    benchmark_atlas::serve_listener_with_shutdown(
        listener,
        cfg_dir,
        data_path,
        static_path,
        async {
            let _ = tokio::signal::ctrl_c().await;
        },
    )
    .await
}
