#!/usr/bin/env python3
"""
1-Click Gemini API Quick-Capture Auto-Enrichment Engine (Triad Lexicon v3.0 PWA)
Reads exported Android Quick-Capture JSON files from pipeline/02_captures/*.json,
calls Gemini 2.5 Flash to synthesize full TA/EN/TR Triad concepts (headwords,
phonetic guides, definitions, examples, false-friend warnings, life-anchor cues),
tokenizes & normalizes (Tamil NFC + Turkish İ/ı), appends to public/packs/w1_triad_50/,
validates with validate_pack.py (0 errors required), and archives processed JSON files.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageDraw

from tokenize_and_normalize import normalize_text
from validate_pack import validate_pack

ROOT = Path(__file__).resolve().parents[2]
WORD_RE = re.compile(r"([\w\u0B80-\u0BFF\u00C0-\u024F\u0100-\u017F']+)|([^\w\u0B80-\u0BFF\u00C0-\u024F\u0100-\u017F']+)")


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()


def make_slug(text: str, lang: str) -> str:
    norm = normalize_text(text, lang)
    slug = re.sub(r"[^\w\u0B80-\u0BFF]+", "_", norm).strip("_")
    return slug[:32] or "tok"


def generate_webp_cue(out_path: Path, seed_idx: int) -> None:
    w, h = 600, 320
    img = Image.new("RGB", (w, h), (11, 15, 25))
    draw = ImageDraw.Draw(img)
    accent = (56, 189, 248)
    for k in range(4):
        off = 28 + k * 28 + (seed_idx * 11) % 40
        draw.ellipse((off, 28 + k * 14, w - off, h - 28 - k * 12), outline=accent if k % 2 == 0 else (35, 44, 66), width=3)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="WEBP", quality=76, method=6)


def call_gemini_enrich(raw_text: str, lang: str, context_chip: str, user_note: str, dry_run: bool) -> dict:
    if dry_run:
        slug = re.sub(r"[^a-z0-9]+", "_", raw_text.lower()).strip("_") or "captured_term"
        return {
            "slug": slug,
            "cefr": "C1",
            "gap_type": "asymmetric_gap",
            "domain_tags": [context_chip, "quick_capture"],
            "region": "uae",
            "scene_cue": f"Captured during {context_chip}: {raw_text}",
            "false_friend_warnings": [],
            "ta": {
                "headword": f"{raw_text} (தமிழ்)",
                "phonetic_guide": slug,
                "register": "neutral",
                "definition": f"Tamil equivalent nuance for {raw_text}.",
                "example": f"இது {raw_text} சூழலில் பயன்படும்."
            },
            "en": {
                "headword": raw_text,
                "phonetic_guide": slug,
                "register": "formal",
                "definition": user_note or f"Precise C1/C2 English meaning of {raw_text}.",
                "example": f"We used {raw_text} during the {context_chip} discussion."
            },
            "tr": {
                "headword": f"{raw_text} (TR)",
                "phonetic_guide": slug,
                "register": "neutral",
                "definition": f"{raw_text} kavramının Türkçe C1 karşılığı.",
                "example": f"Bu ifade {context_chip} bağlamında sıkça kullanılır."
            }
        }

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is required (or pass --dry-run).")

    prompt = (
        f"You are a C1/C2 trilingual lexicographer for Sri Lankan Tamil (ta), English (en), and Turkish (tr).\n"
        f"Enrich this captured term into a strict JSON object with keys: "
        f"slug (lowercase ASCII snake_case), cefr (B2|C1|C2), gap_type (direct|asymmetric_gap|false_friend|idiom), "
        f"domain_tags (array of 2 short strings), region (sri_lanka|turkey|uae), scene_cue (1 short sentence), "
        f"false_friend_warnings (array of {{lang_a, lang_b, note}}), and ta, en, tr objects each containing "
        f"headword, phonetic_guide, register (formal|neutral|colloquial|literary), definition (1 crisp sentence), example (1 natural sentence).\n"
        f"Captured input: lang={lang}, raw_text={raw_text!r}, context={context_chip}, note={user_note!r}.\n"
        f"Return ONLY valid JSON."
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    body = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2}
    }).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "User-Agent": "TriadLexiconPipeline/3.0"
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    return json.loads(text)


def enrich_captures(captures_dir: Path, pack_dir: Path, dry_run: bool) -> int:
    json_files = sorted(p for p in captures_dir.glob("*.json") if p.is_file())
    if not json_files:
        print(f"No pending capture JSON files in {captures_dir}")
        return 0

    manifest_p = pack_dir / "manifest.json"
    manifest = json.loads(manifest_p.read_text(encoding="utf-8"))
    pack_id = manifest["pack_id"]

    concepts_p = pack_dir / manifest["files"]["data_file"]
    lemmas_p = pack_dir / manifest["files"]["lemmas_file"]
    senses_p = pack_dir / manifest["files"]["senses_file"]
    webp_idx_p = pack_dir / manifest["files"]["webp_bundle_index"]

    concepts: list[dict] = json.loads(concepts_p.read_text(encoding="utf-8"))
    lemmas: list[dict] = json.loads(lemmas_p.read_text(encoding="utf-8"))
    senses: list[dict] = json.loads(senses_p.read_text(encoding="utf-8"))
    webp_index = json.loads(webp_idx_p.read_text(encoding="utf-8"))

    lemmas_map = {l["lemma_id"]: l for l in lemmas}
    senses_map = {s["sense_id"]: s for s in senses}
    fallback_audio = concepts[0]["entries"]["en"]["audio"]
    next_num = len(concepts) + 1

    def register_lemma(lang: str, word: str, phonetic: str, definition: str) -> tuple[str, str]:
        norm = normalize_text(word, lang)
        lid = f"l_{lang}_{make_slug(word, lang)}"
        sid = f"s_{lid}_01"
        if lid not in lemmas_map:
            lemmas_map[lid] = {
                "lemma_id": lid,
                "pack_id": pack_id,
                "lang": lang,
                "headword_raw": word,
                "headword_norm": norm,
                "phonetic_guide": phonetic,
                "audio": fallback_audio,
            }
        if sid not in senses_map:
            senses_map[sid] = {
                "sense_id": sid,
                "lemma_id": lid,
                "pack_id": pack_id,
                "pos": "expression",
                "definition_tokens": [{"display": definition, "lang": lang, "is_tappable": False}],
                "audio": fallback_audio,
            }
        return lid, sid

    def tokenize(text: str, lang: str) -> list[dict]:
        spans: list[dict] = []
        for m in WORD_RE.finditer(text):
            w, punct = m.group(1), m.group(2)
            if punct is not None:
                spans.append({"display": punct, "lang": lang, "is_tappable": False})
            else:
                lid, sid = register_lemma(lang, w, "", f"Lexical token ({lang.upper()}): {w}")
                spans.append({"display": w, "lemma_id": lid, "sense_id": sid, "lang": lang, "is_tappable": True})
        return spans

    added = 0
    processed_dir = captures_dir / "processed"
    processed_dir.mkdir(parents=True, exist_ok=True)

    for jf in json_files:
        payload = json.loads(jf.read_text(encoding="utf-8"))
        for item in payload.get("captures", []):
            enriched = call_gemini_enrich(
                item["raw_text"],
                item.get("lang", "en"),
                item.get("context_chip", "office"),
                item.get("user_note") or "",
                dry_run=dry_run,
            )
            cid = f"c_{next_num:04d}_{enriched['slug']}"
            next_num += 1
            webp_rel = f"images/{cid}.webp"
            webp_full = pack_dir / webp_rel
            generate_webp_cue(webp_full, next_num)
            if isinstance(webp_index, dict):
                webp_index[webp_rel] = {
                    "bytes": webp_full.stat().st_size,
                    "sha256": sha256_file(webp_full),
                }
            else:
                webp_index.append(webp_rel)

            entries = {}
            for lg in ("ta", "en", "tr"):
                e = enriched[lg]
                lid, sid = register_lemma(lg, e["headword"], e.get("phonetic_guide", ""), e["definition"])
                entries[lg] = {
                    "lemma_id": lid,
                    "sense_id": sid,
                    "headword": e["headword"],
                    "phonetic_guide": e.get("phonetic_guide", ""),
                    "register": e.get("register", "neutral"),
                    "audio": fallback_audio,
                    "definition_tokens": tokenize(e["definition"], lg),
                    "example_tokens": tokenize(e["example"], lg),
                }

            concepts.append({
                "concept_id": cid,
                "wave": 1,
                "tier": "primary_advanced",
                "cefr": enriched.get("cefr", "C1"),
                "gap_type": enriched.get("gap_type", "asymmetric_gap"),
                "domain_tags": enriched.get("domain_tags", ["quick_capture"]),
                "visual": {"kind": "life_anchor", "webp_path": webp_rel, "alt_text": enriched.get("scene_cue", cid)},
                "life_anchor_context": {"region": enriched.get("region", "uae"), "scene_cue": enriched.get("scene_cue", "")},
                "false_friend_warnings": enriched.get("false_friend_warnings", []),
                "entries": entries,
            })
            added += 1

        if not dry_run:
            shutil.move(str(jf), str(processed_dir / jf.name))

    if added > 0 and not dry_run:
        concepts_p.write_text(json.dumps(concepts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        lemmas_p.write_text(json.dumps(list(lemmas_map.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        senses_p.write_text(json.dumps(list(senses_map.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        webp_idx_p.write_text(json.dumps(webp_index, indent=2) + "\n", encoding="utf-8")

        manifest["concept_count"] = len(concepts)
        manifest["lemma_count"] = len(lemmas_map)
        manifest["sha256"] = sha256_file(concepts_p)
        manifest["built_at_iso"] = datetime.now(timezone.utc).isoformat()
        manifest["content_version"] = f"3.0.{len(concepts)}"
        manifest_p.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

        rc = validate_pack(pack_dir)
        if rc != 0:
            sys.exit(rc)

    print(f"Enriched {added} Quick-Capture concept(s) (dry_run={dry_run}). Total concepts: {len(concepts)}")
    return added


def main() -> None:
    parser = argparse.ArgumentParser(description="Auto-enrich Quick-Capture JSON into Wave 1 Triad pack via Gemini API")
    parser.add_argument("--captures-dir", default="pipeline/02_captures")
    parser.add_argument("--pack-dir", default="public/packs/w1_triad_50")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    enrich_captures(Path(args.captures_dir), Path(args.pack_dir), args.dry_run)


if __name__ == "__main__":
    main()
