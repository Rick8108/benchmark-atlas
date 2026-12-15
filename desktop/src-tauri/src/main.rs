#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use include_dir::{include_dir, Dir};
use std::fs;
use std::io;
use std::net::TcpListener;
use std::path::Path;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

static WEB: Dir<'static> = include_dir!("$CARGO_MANIFEST_DIR/../../frontend/dist");
const CONFIG_JSON: &str = include_str!("../../../config/atlas.json");
const SEED_STORE: &str = include_str!("../../../data/store.json");

fn prepare_runtime(root: &Path) -> io::Result<(std::path::PathBuf, std::path::PathBuf, std::path::PathBuf)> {
    let config_dir = root.join("config");
    let data_dir = root.join("data");
    let web_dir = root.join("web");

    fs::create_dir_all(&config_dir)?;
    fs::create_dir_all(&data_dir)?;
    fs::write(config_dir.join("atlas.json"), CONFIG_JSON)?;
    if !data_dir.join("store.json").exists() {
        fs::write(data_dir.join("store.json"), SEED_STORE)?;
    }

    WEB.extract(&web_dir)
        .map_err(|err| io::Error::other(format!("failed to extract bundled web assets: {err}")))?;

    Ok((config_dir, data_dir, web_dir))
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let root = app.path().app_data_dir()?;
            let (config_dir, data_dir, web_dir) = prepare_runtime(&root)?;

            let std_listener = TcpListener::bind(("127.0.0.1", 0))?;
            let port = std_listener.local_addr()?.port();

            tauri::async_runtime::spawn(async move {
                if let Err(err) =
                    benchmark_atlas::serve_std_listener(std_listener, config_dir, data_dir, web_dir).await
                {
                    eprintln!("Atlas backend stopped: {err:#}");
                }
            });

            let url = format!("http://127.0.0.1:{port}/")
                .parse()
                .map_err(|err| io::Error::other(format!("invalid local URL: {err}")))?;
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("Atlas · 模型能力观测站")
                .inner_size(1440.0, 920.0)
                .min_inner_size(1024.0, 700.0)
                .decorations(false)
                .shadow(true)
                .center()
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Atlas desktop");
}
