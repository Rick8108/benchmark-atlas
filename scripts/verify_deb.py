#!/usr/bin/env python3
"""Verify the structure and checksums of an Atlas .deb without needing dpkg-deb.

Usage:
    python3 scripts/verify_deb.py dist/benchmark-atlas_1.2.0_amd64.deb
"""

from __future__ import annotations

import hashlib
import io
import sys
import tarfile
from pathlib import Path

REQUIRED_CONTROL = ["./control", "./md5sums", "./conffiles", "./postinst", "./prerm", "./postrm"]
REQUIRED_DATA = [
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
    "./usr/share/doc/benchmark-atlas/copyright",
    "./usr/share/doc/benchmark-atlas/THIRD_PARTY_NOTICES.md",
]


def parse_ar(data: bytes) -> dict[str, bytes]:
    if data[:8] != b"!<arch>\n":
        raise SystemExit("not an ar archive (missing !<arch> magic)")
    pos = 8
    members: dict[str, bytes] = {}
    while pos < len(data):
        header = data[pos : pos + 60]
        if len(header) < 60 or header[58:60] != b"`\n":
            raise SystemExit(f"invalid ar member header at byte {pos}")
        name = header[:16].decode("ascii").strip().rstrip("/")
        size = int(header[48:58].decode("ascii").strip())
        members[name] = data[pos + 60 : pos + 60 + size]
        pos += 60 + size + (size % 2)
    return members


def main() -> int:
    if len(sys.argv) != 2:
        raise SystemExit("usage: python3 scripts/verify_deb.py <file.deb>")
    path = Path(sys.argv[1])
    raw = path.read_bytes()
    members = parse_ar(raw)

    names = list(members)
    if names != ["debian-binary", "control.tar.gz", "data.tar.gz"]:
        raise SystemExit(f"unexpected ar members: {names}")
    if members["debian-binary"] != b"2.0\n":
        raise SystemExit("debian-binary must contain '2.0\\n'")

    # Control archive
    with tarfile.open(fileobj=io.BytesIO(members["control.tar.gz"]), mode="r:gz") as tar:
        control_names = set(tar.getnames())
        for required in REQUIRED_CONTROL:
            if required not in control_names:
                raise SystemExit(f"missing control member: {required}")
        control = tar.extractfile("./control").read().decode("utf-8")  # type: ignore[union-attr]
        conffiles = tar.extractfile("./conffiles").read().decode("utf-8").split()  # type: ignore[union-attr]
        md5sums = tar.extractfile("./md5sums").read().decode("utf-8").splitlines()  # type: ignore[union-attr]
    fields: dict[str, str] = {}
    for line in control.splitlines():
        if ": " in line and not line.startswith(" "):
            key, value = line.split(": ", 1)
            fields[key] = value
    for key in ["Package", "Version", "Architecture", "Maintainer", "Installed-Size", "Depends", "Description"]:
        if key not in fields:
            raise SystemExit(f"control file missing field: {key}")
    if fields["Package"] != "benchmark-atlas" or fields["Architecture"] != "amd64":
        raise SystemExit(f"unexpected package identity: {fields['Package']} / {fields['Architecture']}")
    if "/etc/benchmark-atlas/atlas.json" not in conffiles:
        raise SystemExit("atlas.json must be registered as a conffile")

    # Data archive + md5sums verification
    recorded_md5: dict[str, str] = {}
    for line in md5sums:
        digest, rel = line.split("  ", 1)
        recorded_md5[rel] = digest

    file_count = 0
    total_bytes = 0
    with tarfile.open(fileobj=io.BytesIO(members["data.tar.gz"]), mode="r:gz") as tar:
        tar_names = set(tar.getnames())
        for required in REQUIRED_DATA:
            if required not in tar_names:
                raise SystemExit(f"missing data member: {required}")
        for member in tar.getmembers():
            if not member.isfile():
                continue
            rel = member.name.lstrip("./")
            data = tar.extractfile(member).read()  # type: ignore[union-attr]
            file_count += 1
            total_bytes += len(data)
            if rel not in recorded_md5:
                raise SystemExit(f"md5sums missing entry for {rel}")
            if hashlib.md5(data).hexdigest() != recorded_md5[rel]:
                raise SystemExit(f"md5 mismatch for {rel}")
            if member.uid != 0 or member.gid != 0 or member.uname != "root":
                raise SystemExit(f"non-root ownership on {rel}")
        binary = tar.extractfile("./opt/benchmark-atlas/benchmark-atlas").read()  # type: ignore[union-attr]
        if binary[:4] != b"\x7fELF" or binary[4] != 2 or int.from_bytes(binary[18:20], "little") != 62:
            raise SystemExit("backend binary is not an x86-64 ELF")
        launcher = tar.extractfile("./usr/bin/benchmark-atlas").read().decode("utf-8")  # type: ignore[union-attr]
        if launcher.splitlines()[0] != "#!/usr/bin/env bash":
            raise SystemExit("launcher is not a bash script")
        launcher_mode = tar.getmember("./usr/bin/benchmark-atlas").mode
        if not launcher_mode & 0o111:
            raise SystemExit("launcher is not executable")
        desktop = tar.extractfile("./opt/benchmark-atlas/desktop.py").read().decode("utf-8")  # type: ignore[union-attr]
        if not desktop.startswith("#!/usr/bin/python3"):
            raise SystemExit("desktop.py is missing its python shebang")
        if not tar.getmember("./usr/bin/atlas-desktop").mode & 0o111:
            raise SystemExit("atlas-desktop launcher is not executable")
        if "Exec=/usr/bin/atlas-desktop" not in tar.extractfile("./usr/share/applications/atlas.desktop").read().decode("utf-8"):  # type: ignore[union-attr]
            raise SystemExit("atlas.desktop entry is missing its launcher")

    digest = hashlib.sha256(raw).hexdigest()
    print(f"OK  {path}")
    print(f"    package={fields['Package']} version={fields['Version']} arch={fields['Architecture']}")
    print(f"    sha256={digest}")
    print(f"    ar members={len(members)} data files={file_count} payload={total_bytes / 1024 / 1024:.2f} MiB")
    print(f"    conffiles={conffiles}")
    sha_file = path.with_suffix(path.suffix + ".sha256")
    if sha_file.exists():
        expected = sha_file.read_text(encoding="utf-8").split()[0]
        if expected != digest:
            raise SystemExit(f".sha256 sidecar mismatch: {expected} != {digest}")
        print(f"    sha256 sidecar OK ({sha_file.name})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
