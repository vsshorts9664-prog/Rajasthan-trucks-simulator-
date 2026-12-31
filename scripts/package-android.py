#!/usr/bin/env python3
"""Packages the Rajasthan Truck Simulator Capacitor Android project into a clean downloadable ZIP."""

import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "downloads"
OUT_ZIP = OUT_DIR / "rajasthan-truck-simulator-android.zip"
ROOT_FOLDER = "rajasthan-truck-simulator-android"

EXCLUDE_DIRS = {
    "node_modules",
    ".git",
    "dev-dist",
    "build",
    ".gradle",
    ".idea",
    "captures",
    "downloads",  # never recursively include the ZIP inside itself
}

EXCLUDE_FILES = {
    ".env",
    ".env.local",
    ".env.production",
    "keystore.properties",
    "local.properties",
    ".DS_Store",
}

EXCLUDE_EXTS = {
    ".jks",
    ".keystore",
    ".log",
    ".apk",
    ".aab",
}


def should_include(path: Path) -> bool:
    rel = path.relative_to(ROOT)
    parts = set(rel.parts)
    if parts & EXCLUDE_DIRS:
        return False
    if path.name in EXCLUDE_FILES:
        return False
    if path.suffix.lower() in EXCLUDE_EXTS:
        return False
    return True


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if OUT_ZIP.exists():
        OUT_ZIP.unlink()

    file_count = 0
    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for dirpath, dirnames, filenames in os.walk(ROOT):
            dir_path = Path(dirpath)
            dirnames[:] = [d for d in sorted(dirnames) if d not in EXCLUDE_DIRS]
            for name in sorted(filenames):
                full_path = dir_path / name
                if not should_include(full_path):
                    continue
                rel_path = full_path.relative_to(ROOT)
                arcname = f"{ROOT_FOLDER}/{rel_path.as_posix()}"
                zf.write(full_path, arcname)
                file_count += 1

    size_mb = OUT_ZIP.stat().st_size / (1024 * 1024)
    print(f"Created {OUT_ZIP} ({file_count} files, {size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
