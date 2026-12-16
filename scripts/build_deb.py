#!/usr/bin/env python3
"""Build an Ubuntu 24.04 / Debian amd64 .deb for Atlas without requiring dpkg-deb.

The script assembles the control and data tarballs, writes a Debian-format ar
archive, and validates the result. It works on Windows, macOS and Linux, so the
same packaging logic can be used locally and in GitHub Actions.

Usage:
    python3 scripts/build_deb.py --binary /path/to/benchmark-atlas
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import io
import os
import tarfile
from pathlib import Path

VERSION = "1.2.0"
PACKAGE = "benchmark-atlas"
MAINTAINER = "Rick8108 <rick8108@outlook.com>"
HOMEPAGE = "https://github.com/Rick8108/benchmark-atlas"
ARCH = "amd64"

ROOT = Path(__file__).resolve().parent.parent

CONTROL = """Package: {package}
Version: {version}
Architecture: {arch}
Maintainer: {maintainer}
Installed-Size: {installed_size}
Depends: bash, coreutils, python3, python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1
Section: utils
Priority: optional
Homepage: {homepage}
Description: desktop benchmark observatory for open and closed AI models
 Atlas is a Rust-powered benchmark aggregator and desktop app for AI model
 evaluation. It actively fetches 24 public benchmarks and real-world usage
 signals from 9 live sources (Epoch AI, LiveBench, ARC Prize, Vals AI,
 DualEntry, DesignArena / Intelligence.ai, AI Coding Daily, OpenCode), unifies
 model identities, keeps cost semantics explicit, and renders everything in a
 native desktop window.
 .
 Why it exists: legacy leaderboards such as Artificial Analysis have tilted
 toward the closed-source camp and lost credibility as a neutral ground
 between open and closed models. Benchmarks still matter, so Atlas goes back
 to primary public sources and treats open and closed models with the same
 identity, cost and provenance rules. Code, data pipeline and binaries are
 fully open source.
 .
 This package installs the static Linux backend (musl, no OpenSSL runtime
 dependency), the prebuilt frontend, a native GTK/WebKit2 desktop launcher
 (atlas-desktop with an applications menu entry), the CLI launcher
 (/usr/bin/benchmark-atlas) and an optional systemd service.
"""

POSTINST = """#!/bin/sh
set -e
if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then
  systemctl daemon-reload >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi
echo "Atlas installed. Open 'Atlas' from the applications menu or run 'atlas-desktop'."
echo "CLI mode is still available via 'benchmark-atlas'; optional service: sudo systemctl enable --now benchmark-atlas"
exit 0
"""

PRERM = """#!/bin/sh
set -e
if [ "$1" = "remove" ] || [ "$1" = "deconfigure" ]; then
  if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then
    systemctl stop benchmark-atlas.service >/dev/null 2>&1 || true
    systemctl disable benchmark-atlas.service >/dev/null 2>&1 || true
  fi
fi
exit 0
"""

POSTRM = """#!/bin/sh
set -e
if [ -d /run/systemd/system ] && command -v systemctl >/dev/null 2>&1; then
  systemctl daemon-reload >/dev/null 2>&1 || true
fi
exit 0
"""


def epoch_seconds() -> int:
    raw = os.environ.get("SOURCE_DATE_EPOCH")
    if raw and raw.isdigit():
        return int(raw)
    return 1797379200  # 2026-12-16 00:00:00 UTC, deterministic builds


def add_dir(tar: tarfile.TarFile, name: str, mode: int, mtime: int) -> None:
    info = tarfile.TarInfo(name)
    info.type = tarfile.DIRTYPE
    info.mode = mode
    info.uid = 0
    info.gid = 0
    info.uname = "root"
    info.gname = "root"
    info.mtime = mtime
    tar.addfile(info)


def add_file(tar: tarfile.TarFile, name: str, data: bytes, mode: int, mtime: int) -> None:
    info = tarfile.TarInfo(name)
    info.type = tarfile.REGTYPE
    info.mode = mode
    info.uid = 0
    info.gid = 0
    info.uname = "root"
    info.gname = "root"
    info.mtime = mtime
    info.size = len(data)
    tar.addfile(info, io.BytesIO(data))


def add_symlink(tar: tarfile.TarFile, name: str, target: str, mtime: int) -> None:
    info = tarfile.TarInfo(name)
    info.type = tarfile.SYMTYPE
    info.linkname = target
    info.mode = 0o777
    info.uid = 0
    info.gid = 0
    info.uname = "root"
    info.gname = "root"
    info.mtime = mtime
    tar.addfile(info)


def tar_gz(entries: list[tuple[str, str, object]], mtime: int) -> bytes:
    """Create a deterministic .tar.gz. entries: (name, kind, payload)."""
    raw = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", compresslevel=9, mtime=mtime, fileobj=raw) as gz:
        with tarfile.open(fileobj=gz, mode="w", format=tarfile.GNU_FORMAT) as tar:
            for name, kind, payload in entries:
                if kind == "dir":
                    add_dir(tar, name, int(payload), mtime)
                elif kind == "file":
                    data, mode = payload  # type: ignore[misc]
                    add_file(tar, name, data, mode, mtime)
                elif kind == "symlink":
                    add_symlink(tar, name, str(payload), mtime)
                else:  # pragma: no cover
                    raise ValueError(f"unknown tar entry kind: {kind}")
    return raw.getvalue()


def ar_member(name: str, data: bytes, mtime: int) -> bytes:
    if len(data) % 2 == 1:
        data += b"\n"
    header = (
        f"{name:<16}{mtime:<12}{0:<6}{0:<6}{'100644':<8}{len(data):<10}`\n"
    ).encode("ascii")
    return header + data


def build_ar(members: list[tuple[str, bytes]], mtime: int) -> bytes:
    out = bytearray(b"!<arch>\n")
    for name, data in members:
        out.extend(ar_member(name, data, mtime))
    return bytes(out)


def build_deb(
    binary: Path,
    output: Path,
    version: str,
    dist_dir: Path,
    config_path: Path,
    seed_path: Path,
) -> Path:
    if not binary.is_file():
        raise SystemExit(f"Linux backend binary not found: {binary}")
    head = binary.read_bytes()[:20]
    if head[:4] != b"\x7fELF" or head[4] != 2 or int.from_bytes(head[18:20], "little") != 62:
        raise SystemExit(f"{binary} is not an x86-64 ELF executable")
    if not (dist_dir / "index.html").is_file():
        raise SystemExit(f"frontend build not found at {dist_dir}; run `npm run build` first")
    if not config_path.is_file():
        raise SystemExit(f"config not found: {config_path}")
    if not seed_path.is_file():
        raise SystemExit(f"seed snapshot not found: {seed_path}")

    mtime = epoch_seconds()
    files: dict[str, tuple[bytes, int]] = {}

    def put(path: str, data: bytes, mode: int = 0o644) -> None:
        files[path] = (data, mode)

    # Desktop shell, launchers, binary, unit, config, seed and documentation.
    put("usr/bin/benchmark-atlas", (ROOT / "packaging/linux/benchmark-atlas").read_bytes(), 0o755)
    put("usr/bin/atlas-desktop", (ROOT / "packaging/linux/atlas-desktop").read_bytes(), 0o755)
    put("opt/benchmark-atlas/benchmark-atlas", binary.read_bytes(), 0o755)
    put("opt/benchmark-atlas/desktop.py", (ROOT / "packaging/linux/desktop.py").read_bytes(), 0o755)
    put("opt/benchmark-atlas/icon.png", (ROOT / "packaging/linux/atlas.png").read_bytes(), 0o644)
    put("usr/share/applications/atlas.desktop", (ROOT / "packaging/linux/atlas.desktop").read_bytes(), 0o644)
    put("usr/share/icons/hicolor/256x256/apps/atlas.png", (ROOT / "packaging/linux/atlas.png").read_bytes(), 0o644)
    put("etc/benchmark-atlas/atlas.json", config_path.read_bytes(), 0o644)
    put("usr/share/benchmark-atlas/seed/store.json", seed_path.read_bytes(), 0o644)
    put("lib/systemd/system/benchmark-atlas.service", (ROOT / "packaging/linux/benchmark-atlas.service").read_bytes(), 0o644)
    put("usr/share/doc/benchmark-atlas/copyright", (ROOT / "packaging/linux/copyright").read_bytes(), 0o644)
    put("usr/share/doc/benchmark-atlas/README.md", (ROOT / "README.md").read_bytes(), 0o644)
    put("usr/share/doc/benchmark-atlas/LICENSE", (ROOT / "LICENSE").read_bytes(), 0o644)
    put(
        "usr/share/doc/benchmark-atlas/THIRD_PARTY_NOTICES.md",
        (ROOT / "THIRD_PARTY_NOTICES.md").read_bytes(),
        0o644,
    )

    # Frontend dist.
    for path in sorted(dist_dir.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(dist_dir).as_posix()
        put(f"opt/benchmark-atlas/frontend/dist/{rel}", path.read_bytes(), 0o644)

    # md5sums for all regular data files.
    md5_lines = []
    for path in sorted(files):
        digest = hashlib.md5(files[path][0]).hexdigest()
        md5_lines.append(f"{digest}  {path}")
    md5sums = ("\n".join(md5_lines) + "\n").encode("utf-8")

    installed_size = sum(len(data) for data, _ in files.values()) // 1024

    control_text = CONTROL.format(
        package=PACKAGE,
        version=version,
        arch=ARCH,
        maintainer=MAINTAINER,
        installed_size=installed_size,
        homepage=HOMEPAGE,
    ).encode("utf-8")

    control_entries: list[tuple[str, str, object]] = [
        ("./control", "file", (control_text, 0o644)),
        ("./md5sums", "file", (md5sums, 0o644)),
        ("./conffiles", "file", (b"/etc/benchmark-atlas/atlas.json\n", 0o644)),
        ("./postinst", "file", (POSTINST.encode("utf-8"), 0o755)),
        ("./prerm", "file", (PRERM.encode("utf-8"), 0o755)),
        ("./postrm", "file", (POSTRM.encode("utf-8"), 0o755)),
    ]
    control_tar = tar_gz(control_entries, mtime)

    # Build data entries with explicit directories.
    dirs: set[str] = set()
    for path in files:
        parts = path.split("/")[:-1]
        for i in range(1, len(parts) + 1):
            dirs.add("/".join(parts[:i]))

    data_entries: list[tuple[str, str, object]] = []
    tree: dict[str, list[str]] = {}
    for d in dirs:
        parent = d.rsplit("/", 1)[0] if "/" in d else ""
        tree.setdefault(parent, []).append(d)

    def emit_dir(d: str) -> None:
        data_entries.append((f"./{d}", "dir", 0o755))

    def walk(parent: str) -> None:
        for child in sorted(tree.get(parent, [])):
            emit_dir(child)
            if child in tree:
                walk(child)

    walk("")
    for path in sorted(files):
        data, mode = files[path]
        data_entries.append((f"./{path}", "file", (data, mode)))

    data_tar = tar_gz(data_entries, mtime)

    deb = build_ar(
        [
            ("debian-binary", b"2.0\n"),
            ("control.tar.gz", control_tar),
            ("data.tar.gz", data_tar),
        ],
        mtime,
    )

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(deb)
    sha = hashlib.sha256(deb).hexdigest()
    output.with_suffix(output.suffix + ".sha256").write_text(
        f"{sha}  {output.name}\n", encoding="utf-8"
    )

    validate_deb(output)
    print(f"[deb] built {output} ({len(deb) / 1024 / 1024:.2f} MiB)")
    print(f"[deb] sha256 {sha}")
    print(f"[deb] files {len(files)} · installed size {installed_size} KiB")
    return output


def parse_ar(data: bytes) -> dict[str, bytes]:
    if data[:8] != b"!<arch>\n":
        raise AssertionError("bad ar magic")
    pos = 8
    members: dict[str, bytes] = {}
    while pos < len(data):
        header = data[pos : pos + 60]
        if len(header) < 60 or header[58:60] != b"`\n":
            raise AssertionError(f"bad ar header at {pos}")
        name = header[:16].decode("ascii").strip().rstrip("/")
        size = int(header[48:58].decode("ascii").strip())
        payload = data[pos + 60 : pos + 60 + size]
        members[name] = payload
        pos += 60 + size + (size % 2)
    return members


def validate_deb(path: Path) -> None:
    members = parse_ar(path.read_bytes())
    assert list(members) == ["debian-binary", "control.tar.gz", "data.tar.gz"], list(members)
    assert members["debian-binary"] == b"2.0\n"
    with tarfile.open(fileobj=io.BytesIO(members["control.tar.gz"]), mode="r:gz") as tar:
        control_names = set(tar.getnames())
        for required in ["./control", "./md5sums", "./conffiles", "./postinst", "./prerm", "./postrm"]:
            assert required in control_names, f"missing {required} in control tar"
        control = tar.extractfile("./control").read().decode("utf-8")  # type: ignore[union-attr]
        for field in [
            "Package: benchmark-atlas",
            "Architecture: amd64",
            "Depends: bash, coreutils, python3, python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1",
        ]:
            assert field in control, f"missing {field} in control"
    with tarfile.open(fileobj=io.BytesIO(members["data.tar.gz"]), mode="r:gz") as tar:
        names = set(tar.getnames())
        for required in [
            "./usr/bin/benchmark-atlas",
            "./usr/bin/atlas-desktop",
            "./opt/benchmark-atlas/benchmark-atlas",
            "./opt/benchmark-atlas/desktop.py",
            "./opt/benchmark-atlas/frontend/dist/index.html",
            "./usr/share/applications/atlas.desktop",
            "./usr/share/icons/hicolor/256x256/apps/atlas.png",
            "./etc/benchmark-atlas/atlas.json",
            "./usr/share/benchmark-atlas/seed/store.json",
            "./lib/systemd/system/benchmark-atlas.service",
        ]:
            assert required in names, f"missing {required} in data tar"
        binary = tar.extractfile("./opt/benchmark-atlas/benchmark-atlas").read()  # type: ignore[union-attr]
        assert binary[:4] == b"\x7fELF" and binary[4] == 2 and int.from_bytes(binary[18:20], "little") == 62


def main() -> int:
    parser = argparse.ArgumentParser(description="Build the Ubuntu 24.04 amd64 .deb for Atlas")
    parser.add_argument(
        "--binary",
        default=str(ROOT / "backend/target/release/benchmark-atlas"),
        help="Path to the static x86-64 Linux backend binary",
    )
    parser.add_argument("--version", default=VERSION)
    parser.add_argument(
        "--output",
        default=None,
        help="Output .deb path (default: dist/benchmark-atlas_<version>_amd64.deb)",
    )
    parser.add_argument("--dist-dir", default=str(ROOT / "frontend/dist"))
    parser.add_argument("--config", default=str(ROOT / "config/atlas.json"))
    parser.add_argument("--seed", default=str(ROOT / "data/store.json"))
    args = parser.parse_args()

    output = (
        Path(args.output)
        if args.output
        else ROOT / "dist" / f"{PACKAGE}_{args.version}_{ARCH}.deb"
    )
    build_deb(
        binary=Path(args.binary),
        output=output,
        version=args.version,
        dist_dir=Path(args.dist_dir),
        config_path=Path(args.config),
        seed_path=Path(args.seed),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
