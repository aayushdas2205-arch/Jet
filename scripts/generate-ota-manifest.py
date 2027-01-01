#!/usr/bin/env python3
"""
Generate ota-manifest.json for JET 3D delta over-the-air web bundle updates.
Computes SHA-256 hashes and file sizes for index.html, css/**, and js/**.
"""
import argparse
import hashlib
import json
import os
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "ota-manifest.json"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def collect_files():
    files = []
    candidates = [ROOT / "index.html"]
    for folder in ("css", "js"):
        base = ROOT / folder
        if base.exists():
            for p in sorted(base.rglob("*")):
                if p.is_file() and not p.name.startswith("."):
                    candidates.append(p)
    for p in candidates:
        if not p.is_file():
            continue
        rel = p.relative_to(ROOT).as_posix()
        files.append({
            "path": rel,
            "size": p.stat().st_size,
            "sha256": sha256_file(p),
        })
    return files


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", default="", help="Human-readable version label")
    parser.add_argument("--build", type=int, default=0, help="Monotonic integer build number")
    parser.add_argument("--notes", default="", help="Short update description")
    args = parser.parse_args()

    prev = {}
    if OUT_FILE.exists():
        try:
            prev = json.loads(OUT_FILE.read_text(encoding="utf-8"))
        except Exception:
            prev = {}

    files = collect_files()
    prev_map = {f["path"]: f["sha256"] for f in prev.get("files", [])}
    curr_map = {f["path"]: f["sha256"] for f in files}

    if prev_map == curr_map and not args.build and not args.version:
        print("ota-manifest.json already up to date (no file changes).")
        return

    build = args.build if args.build > 0 else int(prev.get("build", 0)) + 1
    version = args.version or f"1.1.{build}"

    manifest = {
        "app": "JET 3D",
        "build": build,
        "version": version,
        "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "notes": args.notes or "Latest gameplay, performance, and stability updates.",
        "files": files,
    }

    OUT_FILE.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_FILE} (version={version}, build={build}, files={len(files)})")


if __name__ == "__main__":
    main()
