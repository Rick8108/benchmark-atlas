#!/usr/bin/python3
"""Atlas desktop window for Ubuntu/Debian (GTK 3 + WebKit2GTK 4.1).

Opens a native application window backed by the bundled Rust server on an
ephemeral localhost port; closing the window stops the server.
"""

from __future__ import annotations

import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
CONFIG_DIR = Path(os.environ.get("ATLAS_CONFIG_DIR", "/etc/benchmark-atlas"))
STATIC_DIR = APP_DIR / "frontend" / "dist"
BACKEND = APP_DIR / "benchmark-atlas"
ICON = APP_DIR / "icon.png"
SEED = Path("/usr/share/benchmark-atlas/seed/store.json")


def data_dir() -> Path:
    override = os.environ.get("ATLAS_DATA_DIR")
    if override:
        return Path(override)
    base = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(base) / "benchmark-atlas"


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def wait_for_health(port: int, backend: subprocess.Popen[bytes], timeout: float = 8.0) -> bool:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    deadline = time.time() + timeout
    while time.time() < deadline:
        if backend.poll() is not None:
            return False
        try:
            with opener.open(f"http://127.0.0.1:{port}/api/health", timeout=0.5) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.1)
    return False


def main() -> int:
    import gi

    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", "4.1")
    from gi.repository import Gtk, WebKit2

    if not BACKEND.is_file():
        print(f"Atlas backend not found: {BACKEND}", file=sys.stderr)
        return 1

    data_path = data_dir()
    data_path.mkdir(parents=True, exist_ok=True)
    store = data_path / "store.json"
    if not store.exists() and SEED.is_file():
        shutil.copyfile(SEED, store)

    port = free_port()
    env = os.environ.copy()
    env.update(
        {
            "ATLAS_PORT": str(port),
            "ATLAS_CONFIG_DIR": str(CONFIG_DIR),
            "ATLAS_DATA_DIR": str(data_path),
            "ATLAS_STATIC_DIR": str(STATIC_DIR),
            "RUST_LOG": env.get("RUST_LOG", "benchmark_atlas=info,tower_http=warn"),
        }
    )

    log_file = (data_path / "desktop-backend.log").open("ab", buffering=0)
    backend = subprocess.Popen([str(BACKEND)], env=env, stdout=log_file, stderr=log_file)
    ready = wait_for_health(port, backend)

    window = Gtk.Window(title="Atlas · 模型能力观测站")
    window.set_default_size(1440, 920)
    window.set_size_request(1024, 700)
    if ICON.is_file():
        try:
            window.set_icon_from_file(str(ICON))
        except Exception:
            pass

    view = WebKit2.WebView()
    try:
        view.get_settings().set_property("enable-developer-extras", False)
    except Exception:
        pass

    if ready:
        view.load_uri(f"http://127.0.0.1:{port}/")
    else:
        view.load_html(
            "<html><body style='font-family:sans-serif;padding:40px;background:#e9ecf1;color:#0b0d12'>"
            "<h1>Atlas 后端未能启动</h1>"
            "<p>请确认已安装 python3-gi、gir1.2-webkit2-4.1 和 gir1.2-gtk-3.0，"
            "并检查 ~/.local/share/benchmark-atlas/desktop-backend.log。</p>"
            "</body></html>",
            "about:blank",
        )

    window.add(view)
    window.connect("destroy", Gtk.main_quit)
    window.show_all()

    try:
        Gtk.main()
    finally:
        try:
            backend.terminate()
            backend.wait(timeout=3)
        except Exception:
            try:
                backend.kill()
            except Exception:
                pass
        try:
            log_file.close()
        except Exception:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
