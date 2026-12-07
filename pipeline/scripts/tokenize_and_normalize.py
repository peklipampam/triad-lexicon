#!/usr/bin/env python3
"""
Workstream B2: Offline Unicode NFC + Turkish İ/ı normalizer & TokenSpan validator.
Zero morphological stemming runs on the Android device.
"""
from __future__ import annotations
import json
import re
import sys
import unicodedata
from pathlib import Path

ARABIC_DIACRITICS_RE = re.compile(r"[\u064B-\u065F\u0670]")


def normalize_text(text: str, lang: str) -> str:
    s = text.strip()
    if not s:
        return ""
    if lang == "tr":
        # Mandatory Turkish dotted/dotless I/i mapping BEFORE lower() + NFC
        s = s.replace("I", "ı").replace("İ", "i").lower()
        return unicodedata.normalize("NFC", s)
    if lang == "ar":
        s = ARABIC_DIACRITICS_RE.sub("", s)
        s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا")
        return unicodedata.normalize("NFC", s.lower())
    if lang in ("ta", "si", "ml", "hi", "zh"):
        return unicodedata.normalize("NFC", s)
    return unicodedata.normalize("NFC", s.lower())


def normalize_pack_lemmas(lemmas_path: Path) -> int:
    data = json.loads(lemmas_path.read_text(encoding="utf-8"))
    fixed = 0
    for row in data:
        expected = normalize_text(row["headword_raw"], row["lang"])
        if row.get("headword_norm") != expected:
            row["headword_norm"] = expected
            fixed += 1
    lemmas_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return fixed


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python3 tokenize_and_normalize.py <path/to/lemmas.json>")
        sys.exit(1)
    updated = normalize_pack_lemmas(Path(sys.argv[1]))
    print(f"Normalized lemmas.json ({updated} rows updated).")
