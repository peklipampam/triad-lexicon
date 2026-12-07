#!/usr/bin/env python3
"""
Compiles Wave 2 (UAE: AR MSA+Gulf, HI, ML) and Wave 3 (Global: SI, FR, ES, ZH)
seed YAMLs into full Triad Lexicon offline packs (JSON + WebP + Opus Audio Sprites)
that pass validate_pack.py with zero errors.
"""
from __future__ import annotations
import hashlib
import json
import re
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageDraw
import yaml

from tokenize_and_normalize import normalize_text

ROOT = Path(__file__).resolve().parents[2]
WORD_RE = re.compile(r"([\w\u0600-\u06FF\u0B80-\u0BFF\u0D80-\u0DFF\u00C0-\u024F\u0100-\u017F']+)|([^\w\u0600-\u06FF\u0B80-\u0BFF\u0D80-\u0DFF\u00C0-\u024F\u0100-\u017F']+)")


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()


def make_slug(text: str, lang: str) -> str:
    norm = normalize_text(text, lang)
    slug = re.sub(r"[^\w\u0600-\u06FF\u0B80-\u0BFF\u0D80-\u0DFF]+", "_", norm).strip("_")
    return slug or "tok"


def generate_webp_visual(out_path: Path, accent: tuple[int, int, int], seed_idx: int) -> None:
    w, h = 600, 320
    img = Image.new("RGB", (w, h), (11, 15, 25))
    draw = ImageDraw.Draw(img)
    for k in range(5):
        off = 22 + k * 24 + (seed_idx * 17) % 50
        draw.rounded_rectangle(
            (off, 26 + k * 14, w - off, h - 26 - k * 12),
            radius=18,
            outline=accent if k % 2 == 0 else (35, 44, 66),
            width=3,
        )
    bar_w = 90 + ((seed_idx * 41) % 410)
    draw.rectangle((36, h - 46, 36 + bar_w, h - 38), fill=accent)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="WEBP", quality=76, method=6)


def generate_demo_audio_sprite(num_clips: int, out_opus: Path) -> list[dict]:
    offsets: list[dict] = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        concat_lines: list[str] = []
        cursor_ms = 0
        for i in range(num_clips):
            wav_p = tmp_dir / f"clip_{i:03d}.wav"
            freq = 320 + (i % 14) * 26
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error",
                    "-f", "lavfi", "-i", f"sine=frequency={freq}:duration=0.38",
                    "-af", "volume=0.16,afade=t=in:st=0:d=0.04,afade=t=out:st=0.31:d=0.07,adelay=120|120,apad=pad_dur=80ms",
                    "-ar", "24000", "-ac", "1", str(wav_p),
                ],
                check=True,
            )
            dur_ms = 580
            offsets.append({
                "sprite_file": f"audio/{out_opus.name}",
                "start_ms": cursor_ms,
                "duration_ms": dur_ms,
            })
            cursor_ms += dur_ms
            concat_lines.append(f"file '{wav_p.as_posix()}'\n")

        concat_file = tmp_dir / "concat.txt"
        concat_file.write_text("".join(concat_lines), encoding="utf-8")
        out_opus.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-f", "concat", "-safe", "0", "-i", str(concat_file),
                "-c:a", "libopus", "-b:a", "24k", str(out_opus),
            ],
            check=True,
        )
    return offsets


def build_pack(
    seed_yaml: Path,
    pack_id: str,
    wave: int,
    languages: list[str],
    accent: tuple[int, int, int],
) -> None:
    raw_items = yaml.safe_load(seed_yaml.read_text(encoding="utf-8"))
    pack_dir = ROOT / "public" / "packs" / pack_id
    pack_dir.mkdir(parents=True, exist_ok=True)

    # Count clips: 1 per language entry + 1 extra for Arabic Gulf spoken
    clips_per_item = len(languages) + (1 if "ar" in languages else 0)
    sprite_path = pack_dir / "audio" / f"{pack_id}_sprite_001.opus"
    audio_offsets = generate_demo_audio_sprite(len(raw_items) * clips_per_item, sprite_path)
    clip_cursor = 0

    lemmas_map: dict[str, dict] = {}
    senses_map: dict[str, dict] = {}
    phrases: list[dict] = []
    concepts: list[dict] = []
    webp_index: list[str] = []

    def register_lemma(lang: str, raw_word: str, phonetic: str, definition: str, audio_ref: dict | None = None) -> tuple[str, str]:
        norm = normalize_text(raw_word, lang)
        slug = make_slug(raw_word, lang)
        lid = f"l_{lang}_{slug}"
        sid = f"s_{lid}_01"
        if lid not in lemmas_map:
            lemmas_map[lid] = {
                "lemma_id": lid,
                "pack_id": pack_id,
                "lang": lang,
                "headword_raw": raw_word,
                "headword_norm": norm,
                "phonetic_guide": phonetic,
                **({"audio": audio_ref} if audio_ref else {}),
            }
        if sid not in senses_map:
            senses_map[sid] = {
                "sense_id": sid,
                "lemma_id": lid,
                "pack_id": pack_id,
                "pos": "expression",
                "definition_tokens": [{"display": definition, "lang": "en", "is_tappable": False}],
                **({"audio": audio_ref} if audio_ref else {}),
            }
        return lid, sid

    def tokenize_text(text: str, lang: str) -> list[dict]:
        spans: list[dict] = []
        for m in WORD_RE.finditer(text):
            word, punct = m.group(1), m.group(2)
            if punct is not None:
                spans.append({"display": punct, "lang": lang, "is_tappable": False})
            else:
                lid, sid = register_lemma(lang, word, "", f"Wave {wave} lexical token ({lang.upper()}): {word}")
                spans.append({
                    "display": word,
                    "lemma_id": lid,
                    "sense_id": sid,
                    "lang": lang,
                    "is_tappable": True,
                })
        return spans

    def parse_bridge(raw_bridge: dict | None) -> dict | None:
        if not raw_bridge:
            return None
        return {
            "source_primary_lang": raw_bridge.get("source", "en"),
            "source_word": raw_bridge.get("word", ""),
            "relationship": raw_bridge.get("relationship", "shared_root"),
            "bridge_note": raw_bridge.get("note", f"Cognate link via {raw_bridge.get('source', 'en').upper()}: {raw_bridge.get('word', '')}"),
        }

    for idx, item in enumerate(raw_items):
        cid = item["concept_id"]
        label = cid.split("_", 3)[-1].replace("_", " ").title()
        webp_rel = f"visuals/{cid}.webp"
        generate_webp_visual(pack_dir / webp_rel, accent, idx)
        webp_index.append(webp_rel)

        entries: dict[str, dict] = {}

        if wave == 2:
            # Arabic (MSA + UAE Gulf)
            ar_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            ar_gulf_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            ar_lid, ar_sid = register_lemma("ar", item["ar_gulf_uae"], item["ar_gulf_phonetic"], f"UAE Gulf Arabic for '{label}' (MSA: {item['ar_msa']})", ar_gulf_audio)
            entries["ar"] = {
                "lemma_id": ar_lid,
                "sense_id": ar_sid,
                "headword": item["ar_gulf_uae"],
                "phonetic_guide": item["ar_gulf_phonetic"],
                "register": "colloquial",
                "audio": ar_gulf_audio,
                "definition_tokens": tokenize_text(f"UAE spoken equivalent for {label}", "en"),
                "example_tokens": tokenize_text(item["ar_gulf_uae"], "ar"),
                "arabic_ext": {
                    "script_msa": item["ar_msa"],
                    "spoken_gulf_uae": item["ar_gulf_uae"],
                    "spoken_gulf_phonetic": item["ar_gulf_phonetic"],
                    "spoken_audio": ar_gulf_audio,
                },
                **({"cognate_bridge": parse_bridge(item.get("ar_cognate_bridge"))} if item.get("ar_cognate_bridge") else {}),
            }

            # Hindi (Latin phonetic)
            hi_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            hi_lid, hi_sid = register_lemma("hi", item["hi_phonetic"], item["hi_phonetic"], f"Spoken UAE Hindi for '{label}'", hi_audio)
            entries["hi"] = {
                "lemma_id": hi_lid,
                "sense_id": hi_sid,
                "headword": item["hi_phonetic"],
                "phonetic_guide": item["hi_phonetic"],
                "register": "colloquial",
                "audio": hi_audio,
                "definition_tokens": tokenize_text(f"Everyday Hindi expression for {label}", "en"),
                "example_tokens": tokenize_text(item["hi_phonetic"], "hi"),
                **({"cognate_bridge": parse_bridge(item.get("hi_cognate_bridge"))} if item.get("hi_cognate_bridge") else {}),
            }

            # Malayalam (Latin phonetic + Tamil bridge)
            ml_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            ml_lid, ml_sid = register_lemma("ml", item["ml_phonetic"], item["ml_phonetic"], f"Spoken Malayalam for '{label}'", ml_audio)
            entries["ml"] = {
                "lemma_id": ml_lid,
                "sense_id": ml_sid,
                "headword": item["ml_phonetic"],
                "phonetic_guide": item["ml_phonetic"],
                "register": "colloquial",
                "audio": ml_audio,
                "definition_tokens": tokenize_text(f"Spoken Malayalam expression for {label}", "en"),
                "example_tokens": tokenize_text(item["ml_phonetic"], "ml"),
                **({"cognate_bridge": parse_bridge(item.get("ml_cognate_bridge"))} if item.get("ml_cognate_bridge") else {}),
            }

            concepts.append({
                "concept_id": cid,
                "wave": 2,
                "tier": "secondary_beginner",
                "cefr": "A1",
                "gap_type": "direct",
                "domain_tags": [item.get("domain", "uae_daily"), "wave2_uae"],
                "visual": {"kind": "life_anchor", "webp_path": webp_rel, "alt_text": f"UAE daily utility cue for {label}"},
                "life_anchor_context": {"region": "uae", "scene_cue": f"UAE {item.get('domain', 'daily').replace('_', ' ')} scenario: {label}"},
                "false_friend_warnings": [],
                "entries": entries,
            })

        elif wave == 3:
            # Sinhala
            si_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            si_lid, si_sid = register_lemma("si", item["si_script"], item["si_phonetic"], f"Sinhala for '{label}'", si_audio)
            entries["si"] = {
                "lemma_id": si_lid, "sense_id": si_sid,
                "headword": item["si_script"], "phonetic_guide": item["si_phonetic"],
                "register": "neutral", "audio": si_audio,
                "definition_tokens": tokenize_text(f"Sinhala everyday word for {label}", "en"),
                "example_tokens": tokenize_text(item["si_script"], "si"),
                **({"cognate_bridge": parse_bridge(item.get("si_cognate_bridge"))} if item.get("si_cognate_bridge") else {}),
            }

            # French
            fr_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            fr_lid, fr_sid = register_lemma("fr", item["fr_spelling"], item["fr_phonetic"], f"French for '{label}'", fr_audio)
            entries["fr"] = {
                "lemma_id": fr_lid, "sense_id": fr_sid,
                "headword": item["fr_spelling"], "phonetic_guide": item["fr_phonetic"],
                "register": "neutral", "audio": fr_audio,
                "definition_tokens": tokenize_text(f"French core expression for {label}", "en"),
                "example_tokens": tokenize_text(item["fr_spelling"], "fr"),
                **({"cognate_bridge": parse_bridge(item.get("fr_cognate_bridge"))} if item.get("fr_cognate_bridge") else {}),
            }

            # Spanish
            es_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            es_lid, es_sid = register_lemma("es", item["es_spelling"], item["es_phonetic"], f"Spanish for '{label}'", es_audio)
            entries["es"] = {
                "lemma_id": es_lid, "sense_id": es_sid,
                "headword": item["es_spelling"], "phonetic_guide": item["es_phonetic"],
                "register": "neutral", "audio": es_audio,
                "definition_tokens": tokenize_text(f"Spanish core expression for {label}", "en"),
                "example_tokens": tokenize_text(item["es_spelling"], "es"),
                **({"cognate_bridge": parse_bridge(item.get("es_cognate_bridge"))} if item.get("es_cognate_bridge") else {}),
            }

            # Mandarin Chinese (Tone-marked Pinyin)
            zh_audio = audio_offsets[clip_cursor]; clip_cursor += 1
            zh_lid, zh_sid = register_lemma("zh", item["zh_pinyin_toned"], item["zh_pinyin_numbered"], f"Mandarin Pinyin for '{label}'", zh_audio)
            entries["zh"] = {
                "lemma_id": zh_lid, "sense_id": zh_sid,
                "headword": item["zh_pinyin_toned"], "phonetic_guide": item["zh_pinyin_numbered"],
                "register": "neutral", "audio": zh_audio,
                "definition_tokens": tokenize_text(f"Mandarin tone-marked Pinyin for {label}", "en"),
                "example_tokens": tokenize_text(item["zh_pinyin_toned"], "zh"),
                "chinese_ext": {
                    "pinyin_numbered": item["zh_pinyin_numbered"],
                    "tone_pattern": item["zh_tone_pattern"],
                },
            }

            concepts.append({
                "concept_id": cid,
                "wave": 3,
                "tier": "secondary_beginner",
                "cefr": "A1",
                "gap_type": "direct",
                "domain_tags": ["wave3_global", "heritage"],
                "visual": {"kind": "visual_metaphor", "webp_path": webp_rel, "alt_text": f"Wave 3 concept cue for {label}"},
                "life_anchor_context": {"region": "sri_lanka", "scene_cue": f"Global & Heritage anchor: {label}"},
                "false_friend_warnings": [],
                "entries": entries,
            })

    (pack_dir / "concepts.json").write_text(json.dumps(concepts, ensure_ascii=False, indent=2), encoding="utf-8")
    (pack_dir / "lemmas.json").write_text(json.dumps(list(lemmas_map.values()), ensure_ascii=False, indent=2), encoding="utf-8")
    (pack_dir / "senses.json").write_text(json.dumps(list(senses_map.values()), ensure_ascii=False, indent=2), encoding="utf-8")
    (pack_dir / "phrases.json").write_text(json.dumps(phrases, ensure_ascii=False, indent=2), encoding="utf-8")
    (pack_dir / "webp_index.json").write_text(json.dumps(webp_index, indent=2), encoding="utf-8")

    total_bytes = sum(p.stat().st_size for p in pack_dir.rglob("*") if p.is_file() and p.name != "manifest.json")
    manifest = {
        "pack_id": pack_id,
        "schema_version": 1,
        "content_version": f"2.0.0-wave{wave}",
        "wave": wave,
        "languages": languages,
        "concept_count": len(concepts),
        "lemma_count": len(lemmas_map),
        "total_bytes": total_bytes,
        "sha256": sha256_file(pack_dir / "concepts.json"),
        "storage_format": "json_static_m1",
        "files": {
            "data_file": "concepts.json",
            "lemmas_file": "lemmas.json",
            "senses_file": "senses.json",
            "phrases_file": "phrases.json",
            "audio_sprites": [
                {
                    "file": f"audio/{sprite_path.name}",
                    "bytes": sprite_path.stat().st_size,
                    "sha256": sha256_file(sprite_path),
                }
            ],
            "webp_bundle_index": "webp_index.json",
        },
        "built_at_iso": datetime.now(timezone.utc).isoformat(),
    }
    (pack_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Built {pack_id}: {len(concepts)} concepts, {len(lemmas_map)} lemmas, {total_bytes} bytes")


if __name__ == "__main__":
    build_pack(
        ROOT / "pipeline" / "01_seed" / "w2_uae_ar_hi_ml_seed.yaml",
        "w2_uae_ar_hi_ml",
        wave=2,
        languages=["ar", "hi", "ml"],
        accent=(16, 185, 129),
    )
    build_pack(
        ROOT / "pipeline" / "01_seed" / "w3_si_fr_es_zh_seed.yaml",
        "w3_si_fr_es_zh",
        wave=3,
        languages=["si", "fr", "es", "zh"],
        accent=(168, 85, 247),
    )
