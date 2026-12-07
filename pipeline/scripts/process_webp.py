#!/usr/bin/env python3
"""
Workstream B4: WebP Visual Pipeline.
Resizes images to max 600px, strips EXIF, compresses to WebP <= 25 KB target (45 KB hard ceiling).
"""
from __future__ import annotations
import sys
from pathlib import Path
from PIL import Image

MAX_DIM = 600
TARGET_BYTES = 25 * 1024
HARD_MAX_BYTES = 45 * 1024


def process_image(src: Path, dst_webp: Path) -> int:
    with Image.open(src) as img:
        rgb = img.convert("RGB")
        rgb.thumbnail((MAX_DIM, MAX_DIM), Image.Resampling.LANCZOS)
        dst_webp.parent.mkdir(parents=True, exist_ok=True)

        for quality in (78, 68, 58, 48):
            rgb.save(dst_webp, format="WEBP", quality=quality, method=6)
            size = dst_webp.stat().st_size
            if size <= TARGET_BYTES:
                return size

        final_size = dst_webp.stat().st_size
        if final_size > HARD_MAX_BYTES:
            raise ValueError(f"{dst_webp.name} exceeded 45 KB ceiling ({final_size} bytes)")
        return final_size


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python3 process_webp.py <input_image> <output.webp>")
        sys.exit(1)
    sz = process_image(Path(sys.argv[1]), Path(sys.argv[2]))
    print(f"Processed {sys.argv[2]} ({sz} bytes)")
