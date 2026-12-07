#!/usr/bin/env python3
"""
Workstream B6 / Deliverable 4: Hard Pre-Deploy Integrity Validator.
Exits non-zero if ANY tappable token is broken, ANY audio sprite offset exceeds duration,
ANY WebP exceeds 45 KB, or ANY headword_norm fails NFC / Turkish İ-ı normalization.
"""
from __future__ import annotations
import json
import subprocess
import sys
import unicodedata
from pathlib import Path

from tokenize_and_normalize import normalize_text

HARD_MAX_WEBP_BYTES = 45 * 1024


def ffprobe_duration_ms(path: Path) -> int:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return int(round(float(out) * 1000))


def validate_pack(pack_dir: Path) -> int:
    errors: list[str] = []

    manifest_path = pack_dir / "manifest.json"
    if not manifest_path.exists():
        print(f"FATAL: Missing {manifest_path}")
        return 1

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    concepts = json.loads((pack_dir / manifest["files"]["data_file"]).read_text(encoding="utf-8"))
    lemmas = json.loads((pack_dir / manifest["files"]["lemmas_file"]).read_text(encoding="utf-8"))
    senses = json.loads((pack_dir / manifest["files"]["senses_file"]).read_text(encoding="utf-8"))
    phrases = json.loads((pack_dir / manifest["files"]["phrases_file"]).read_text(encoding="utf-8"))

    lemma_ids = {l["lemma_id"] for l in lemmas}
    sense_ids = {s["sense_id"] for s in senses}
    phrase_ids = {p["phrase_id"] for p in phrases}

    # 1. Validate lemma normalization (Tamil NFC + Turkish İ/ı)
    for lem in lemmas:
        expected = normalize_text(lem["headword_raw"], lem["lang"])
        actual = lem.get("headword_norm", "")
        if actual != expected or actual != unicodedata.normalize("NFC", actual):
            errors.append(
                f"Normalization mismatch on {lem['lemma_id']}: got '{actual}', expected '{expected}'"
            )

    # 2. Cache actual audio sprite durations
    sprite_durations: dict[str, int] = {}
    for sp in manifest["files"]["audio_sprites"]:
        sp_path = pack_dir / sp["file"]
        if not sp_path.exists():
            errors.append(f"Missing audio sprite file: {sp['file']}")
            continue
        sprite_durations[sp["file"]] = ffprobe_duration_ms(sp_path)

    def check_audio_ref(ref: dict | None, owner: str) -> None:
        if not ref:
            return
        sf = ref.get("sprite_file")
        if sf not in sprite_durations:
            errors.append(f"{owner}: audio sprite '{sf}' not declared in manifest")
            return
        end_ms = ref["start_ms"] + ref["duration_ms"]
        if ref["start_ms"] < 0 or end_ms > sprite_durations[sf] + 25:
            errors.append(
                f"{owner}: audio offset [{ref['start_ms']}, {end_ms}] exceeds sprite duration {sprite_durations[sf]} ms"
            )

    def check_tokens(tokens: list[dict], owner: str) -> None:
        for idx, tok in enumerate(tokens):
            if not tok.get("is_tappable"):
                continue
            lid = tok.get("lemma_id")
            sid = tok.get("sense_id")
            pid = tok.get("phrase_id")
            if lid and lid not in lemma_ids:
                errors.append(f"{owner}[{idx}]: missing lemma_id '{lid}'")
            if sid and sid not in sense_ids:
                errors.append(f"{owner}[{idx}]: missing sense_id '{sid}'")
            if pid and pid not in phrase_ids:
                errors.append(f"{owner}[{idx}]: missing phrase_id '{pid}'")
            if not lid and not pid:
                errors.append(f"{owner}[{idx}]: tappable token has neither lemma_id nor phrase_id")

    # 3. Validate all ConceptNodes (visuals, audio refs, tokens)
    for c in concepts:
        cid = c["concept_id"]
        webp_path = pack_dir / c["visual"]["webp_path"]
        if not webp_path.exists():
            errors.append(f"{cid}: missing WebP visual '{c['visual']['webp_path']}'")
        else:
            sz = webp_path.stat().st_size
            if sz > HARD_MAX_WEBP_BYTES:
                errors.append(f"{cid}: WebP '{webp_path.name}' is {sz} bytes (> 45 KB max)")

        for lang, entry in c["entries"].items():
            check_audio_ref(entry.get("audio"), f"{cid}.{lang}")
            check_tokens(entry.get("definition_tokens", []), f"{cid}.{lang}.def")
            check_tokens(entry.get("example_tokens", []), f"{cid}.{lang}.ex")

    # 4. Validate recursive tokens inside Senses and Phrases
    for s in senses:
        check_audio_ref(s.get("audio"), s["sense_id"])
        check_tokens(s.get("definition_tokens", []), f"{s['sense_id']}.def")
        check_tokens(s.get("example_tokens", []), f"{s['sense_id']}.ex")

    for p in phrases:
        check_audio_ref(p.get("audio"), p["phrase_id"])
        check_tokens(p.get("definition_tokens", []), f"{p['phrase_id']}.def")
        check_tokens(p.get("example_tokens", []), f"{p['phrase_id']}.ex")

    if errors:
        print(f"VALIDATION FAILED ({len(errors)} errors):")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(
        f"VALIDATION PASSED: {len(concepts)} concepts, {len(lemmas)} lemmas, "
        f"{len(senses)} senses, {len(phrases)} phrases, {len(sprite_durations)} audio sprites (0 errors)."
    )
    return 0


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("public/packs/w1_triad_50")
    sys.exit(validate_pack(target))
