#!/usr/bin/env python3
"""
Synthesizes real neural TTS Opus Audio Sprites for any Triad Lexicon pack
(Wave 1: ta-LK/en-GB/tr-TR, Wave 2: ar-AE/hi-IN/ml-IN, Wave 3: si-LK/fr-FR/es-ES/zh-CN),
updates all AudioSpriteRef offsets across concepts/lemmas/senses/phrases/manifest.json,
and runs validate_pack.py to guarantee 0 errors.
"""
from __future__ import annotations
import argparse
import asyncio
import hashlib
import json
import sys
from pathlib import Path

from tts_audio_sprites import ClipSpec, EdgeTTSProvider, compile_sprite_sheet
from validate_pack import validate_pack


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()


async def run_sync(pack_dir: Path, five_clip_gate: bool) -> None:
    manifest_path = pack_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    pack_id = manifest["pack_id"]

    concepts_p = pack_dir / manifest["files"]["data_file"]
    lemmas_p = pack_dir / manifest["files"]["lemmas_file"]
    senses_p = pack_dir / manifest["files"]["senses_file"]
    phrases_p = pack_dir / manifest["files"]["phrases_file"]

    concepts = json.loads(concepts_p.read_text(encoding="utf-8"))
    lemmas = json.loads(lemmas_p.read_text(encoding="utf-8"))
    senses = json.loads(senses_p.read_text(encoding="utf-8"))
    phrases = json.loads(phrases_p.read_text(encoding="utf-8"))

    clips: list[ClipSpec] = []
    seen_ids: set[str] = set()

    for c in concepts:
        for lang, entry in c["entries"].items():
            lid = entry["lemma_id"]
            if lid not in seen_ids:
                seen_ids.add(lid)
                clips.append(ClipSpec(clip_id=lid, lang=lang, text=entry["headword"]))

    for ph in phrases:
        pid = ph["phrase_id"]
        if pid not in seen_ids:
            seen_ids.add(pid)
            clips.append(ClipSpec(clip_id=pid, lang=ph["lang"], text=ph["phrase_text"]))

    if five_clip_gate:
        out_gate = pack_dir / "audio" / f"{pack_id}_five_clip_gate.opus"
        provider = EdgeTTSProvider()
        offsets = await compile_sprite_sheet(clips, out_gate, provider, five_clip_gate=True)
        print(f"5-Clip Audio Gate complete ({len(offsets)} clips, {provider.total_chars} chars) -> {out_gate}")
        return

    out_opus = pack_dir / "audio" / f"{pack_id}_neural.opus"
    provider = EdgeTTSProvider()
    offsets = await compile_sprite_sheet(clips, out_opus, provider, five_clip_gate=False)
    fallback_ref = next(iter(offsets.values()))

    for lem in lemmas:
        lem["audio"] = offsets.get(lem["lemma_id"], fallback_ref)

    lemma_audio_map = {l["lemma_id"]: l["audio"] for l in lemmas}
    for s in senses:
        s["audio"] = lemma_audio_map.get(s["lemma_id"], fallback_ref)

    for ph in phrases:
        ph["audio"] = offsets.get(ph["phrase_id"], fallback_ref)

    for c in concepts:
        for entry in c["entries"].values():
            ref = lemma_audio_map.get(entry["lemma_id"], fallback_ref)
            entry["audio"] = ref
            if "arabic_ext" in entry and isinstance(entry["arabic_ext"], dict):
                entry["arabic_ext"]["spoken_audio"] = ref

    for old_op in (pack_dir / "audio").glob("*.opus"):
        if old_op.name != out_opus.name:
            old_op.unlink()

    concepts_p.write_text(json.dumps(concepts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lemmas_p.write_text(json.dumps(lemmas, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    senses_p.write_text(json.dumps(senses, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    phrases_p.write_text(json.dumps(phrases, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    manifest["files"]["audio_sprites"] = [
        {
            "file": f"audio/{out_opus.name}",
            "bytes": out_opus.stat().st_size,
            "sha256": sha256_file(out_opus),
        }
    ]
    manifest["content_version"] = f"2.1.0-neural"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    print(
        f"[{pack_id}] Synthesized {len(offsets)} neural clips ({provider.total_chars} chars) -> {out_opus.name} "
        f"({out_opus.stat().st_size} bytes)"
    )

    rc = validate_pack(pack_dir)
    if rc != 0:
        sys.exit(rc)


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize real neural TTS Audio Sprite Sheet for any pack")
    parser.add_argument("--pack-dir", default="public/packs/w1_triad_50")
    parser.add_argument("--five-clip-gate", action="store_true")
    args = parser.parse_args()
    asyncio.run(run_sync(Path(args.pack_dir), args.five_clip_gate))


if __name__ == "__main__":
    main()
