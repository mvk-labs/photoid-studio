"""Download the optional high-precision RMBG-1.4 ONNX portrait matting model (~168 MB).

GitHub limits normal repository pushes to files under 100 MB, so `models/rmbg14.onnx`
is excluded from Git and fetched via this script when running from source.
Small fallback models (`yunet.onnx`, `pphumanseg.onnx`) are included directly in Git.
"""

from __future__ import annotations

import os
import sys
import urllib.request
from pathlib import Path

MODELS_DIR = Path(__file__).resolve().parent / "models"
TARGET = MODELS_DIR / "rmbg14.onnx"
RMBG14_URL = "https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model.onnx"


def download_rmbg14(force: bool = False) -> bool:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    if TARGET.is_file() and TARGET.stat().st_size > 100_000_000 and not force:
        print(f"[OK] {TARGET.name} zaten mevcut ({TARGET.stat().st_size / (1024 * 1024):.1f} MB).")
        return True

    tmp_path = TARGET.with_suffix(".onnx.tmp")
    print(f"Indiriliyor: {RMBG14_URL}")
    req = urllib.request.Request(RMBG14_URL, headers={"User-Agent": "PhotoID-Studio-Setup/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp, open(tmp_path, "wb") as out:
            total = int(resp.headers.get("Content-Length") or 0)
            downloaded = 0
            last_pct = -10
            while True:
                chunk = resp.read(1024 * 256)
                if not chunk:
                    break
                out.write(chunk)
                downloaded += len(chunk)
                if total > 0:
                    pct = int(downloaded * 100 / total)
                    if pct >= last_pct + 10:
                        last_pct = pct
                        print(f"  %{pct} ({downloaded / (1024 * 1024):.1f} / {total / (1024 * 1024):.1f} MB)", flush=True)
        os.replace(tmp_path, TARGET)
        print(f"[OK] Kaydedildi: {TARGET}")
        return True
    except Exception as exc:
        if tmp_path.is_file():
            tmp_path.unlink(missing_ok=True)
        print(f"[UYARI] RMBG-1.4 indirilemedi ({exc}). Uygulama yedek PP-HumanSeg modeliyle calisacaktir.")
        return False


if __name__ == "__main__":
    force_flag = "--force" in sys.argv
    ok = download_rmbg14(force=force_flag)
    sys.exit(0 if ok else 1)
