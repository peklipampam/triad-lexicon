#!/usr/bin/env python3
"""
Builds the verified 10-concept Milestone 1 demo pack (public/packs/w1_triad_50/),
PWA icons (public/icons/), and sample seed YAML (pipeline/01_seed/w1_triad_50_sample.yaml).
Passes validate_pack.py with 0 errors out of the box.
"""
from __future__ import annotations
import hashlib
import json
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageDraw

from tokenize_and_normalize import normalize_text

ROOT = Path(__file__).resolve().parents[2]
PACK_DIR = ROOT / "public" / "packs" / "w1_triad_50"
ICONS_DIR = ROOT / "public" / "icons"
SEED_PATH = ROOT / "pipeline" / "01_seed" / "w1_triad_50_sample.yaml"


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()


def generate_icons() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    for size in (192, 512):
        img = Image.new("RGB", (size, size), (11, 15, 25))
        draw = ImageDraw.Draw(img)
        pad = int(size * 0.14)
        # Draw minimalist glowing triangle representing TA / EN / TR Triad
        pts = [
            (size // 2, pad),
            (size - pad, size - pad),
            (pad, size - pad),
        ]
        draw.polygon(pts, outline=(56, 189, 248), width=max(4, size // 32))
        r = max(8, size // 16)
        colors = [(245, 158, 11), (56, 189, 248), (244, 63, 94)]
        for (x, y), col in zip(pts, colors):
            draw.ellipse((x - r, y - r, x + r, y + r), fill=col)
        img.save(ICONS_DIR / f"icon-{size}.png", format="PNG")


def generate_webp_visual(out_path: Path, accent: tuple[int, int, int], seed_idx: int) -> None:
    w, h = 600, 320
    img = Image.new("RGB", (w, h), (13, 18, 30))
    draw = ImageDraw.Draw(img)
    # Minimal geometric dark-mode visual metaphor
    for k in range(5):
        off = 24 + k * 28 + (seed_idx * 9) % 40
        draw.ellipse(
            (off, 30 + k * 14, w - off, h - 30 - k * 10),
            outline=accent if k % 2 == 0 else (35, 44, 66),
            width=3,
        )
    draw.rectangle((40, h - 54, 40 + ((seed_idx + 2) * 44) % 480, h - 46), fill=accent)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="WEBP", quality=78, method=6)


def generate_demo_audio_sprite(num_clips: int, out_opus: Path) -> list[dict]:
    """Generates a real valid Opus Audio Sprite with 120 ms leading silence per clip."""
    offsets: list[dict] = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        concat_lines: list[str] = []
        cursor_ms = 0
        for i in range(num_clips):
            wav_p = tmp_dir / f"clip_{i:03d}.wav"
            freq = 330 + (i % 12) * 35
            # 120ms silence + 420ms soft sine tone + 80ms trailing silence = 620ms
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-loglevel",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    f"sine=frequency={freq}:duration=0.42",
                    "-af",
                    "volume=0.18,afade=t=in:st=0:d=0.04,afade=t=out:st=0.35:d=0.07,adelay=120|120,apad=pad_dur=80ms",
                    "-ar",
                    "24000",
                    "-ac",
                    "1",
                    str(wav_p),
                ],
                check=True,
            )
            dur_ms = 620
            offsets.append(
                {
                    "sprite_file": f"audio/{out_opus.name}",
                    "start_ms": cursor_ms,
                    "duration_ms": dur_ms,
                }
            )
            cursor_ms += dur_ms
            concat_lines.append(f"file '{wav_p.as_posix()}'\n")

        concat_file = tmp_dir / "concat.txt"
        concat_file.write_text("".join(concat_lines), encoding="utf-8")
        out_opus.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(concat_file),
                "-c:a",
                "libopus",
                "-b:a",
                "24k",
                str(out_opus),
            ],
            check=True,
        )
    return offsets


def build_pack() -> None:
    generate_icons()
    (PACK_DIR / "data").mkdir(parents=True, exist_ok=True)
    (PACK_DIR / "images").mkdir(parents=True, exist_ok=True)
    (PACK_DIR / "audio").mkdir(parents=True, exist_ok=True)

    # 10 realistic C1/C2 Primary Triad concepts (gaps, false friends, idioms)
    raw_concepts = [
        {
            "id": "c_0001_nuance",
            "cefr": "C1",
            "gap_type": "asymmetric_gap",
            "tags": ["communication", "engineering"],
            "region": "turkey",
            "cue": "Explaining subtle architecture trade-offs in a Turkish design review.",
            "accent": (56, 189, 248),
            "ff": [],
            "ta": ("நுட்பம்", "nut-PAM", "ஒரு கருத்தின் மெல்லிய வேறுபாடு.", "வடிவமைப்பின் நுட்பம் முக்கியம்."),
            "en": ("nuance", "NYOO-ahns", "A subtle distinction in meaning or tone.", "Every architecture trade-off carries nuance."),
            "tr": ("incelik", "in-je-LIK", "Bir anlamdaki ince ayrım ve zarafet.", "Teknik tasarımda incelik fark yaratır."),
        },
        {
            "id": "c_0002_pragmatic",
            "cefr": "C1",
            "gap_type": "asymmetric_gap",
            "tags": ["engineering", "decision"],
            "region": "uae",
            "cue": "Choosing a working UAE launch over endless theoretical refactoring.",
            "accent": (16, 185, 129),
            "ff": [],
            "ta": ("நடைமுறைசார்", "na-dai-mu-rai-SAAR", "கோட்பாட்டை விட செயலுக்கு முன்னுரிமை.", "நடைமுறைசார் தீர்வு சிறந்தது."),
            "en": ("pragmatic", "prag-MAT-ik", "Dealing with problems realistically rather than theoretically.", "We took a pragmatic approach to shipping."),
            "tr": ("sağduyulu", "saah-du-yu-LU", "Gerçekçi ve uygulanabilir çözüme odaklı.", "Sağduyulu karar projeyi kurtardı."),
        },
        {
            "id": "c_0003_sympathetic_ff",
            "cefr": "C1",
            "gap_type": "false_friend",
            "tags": ["false_friend", "social"],
            "region": "turkey",
            "cue": "Turkish 'sempatik' means warm/likeable, NOT English 'sympathetic' (compassionate).",
            "accent": (244, 63, 94),
            "ff": [{"lang_a": "tr", "lang_b": "en", "note": "TR 'sempatik' = warm/likeable; EN 'sympathetic' = compassionate (TR: anlayışlı/şefkatli)."}],
            "ta": ("பரிவுள்ள", "pa-ri-VUL-la", "பிறர் துயரத்தை உணர்ந்து உதவும் குணம்.", "அவர் மிகவும் பரிவுள்ள மனிதர்."),
            "en": ("sympathetic", "sim-pa-THET-ik", "Showing genuine compassion for someone's hardship.", "She was sympathetic during the outage."),
            "tr": ("anlayışlı", "an-la-yish-LI", "Başkasının zor durumunu kavrayıp destek olan.", "Zor günde çok anlayışlı davrandı."),
        },
        {
            "id": "c_0004_actual_ff",
            "cefr": "C1",
            "gap_type": "false_friend",
            "tags": ["false_friend", "news"],
            "region": "turkey",
            "cue": "Turkish 'aktüel' means current/topical, NOT English 'actual' (real/true).",
            "accent": (245, 158, 11),
            "ff": [{"lang_a": "tr", "lang_b": "en", "note": "TR 'aktüel' = current/topical; EN 'actual' = real/factual (TR: gerçek/fiili)."}],
            "ta": ("உண்மையான", "un-mai-YAA-na", "நடைமுறையில் உண்மையாக உள்ள நிலை.", "உண்மையான செலவு குறைவு."),
            "en": ("actual", "AK-choo-uhl", "Existing in fact rather than assumed.", "The actual latency was under ten milliseconds."),
            "tr": ("fiili", "fee-LEE", "Varsayılan değil gerçekte var olan.", "Fiili maliyet tahminden düşüktü."),
        },
        {
            "id": "c_0005_burn_midnight_oil",
            "cefr": "C2",
            "gap_type": "idiom",
            "tags": ["idiom", "work"],
            "region": "uae",
            "cue": "Debugging a release late at night in Dubai before launch morning.",
            "accent": (245, 158, 11),
            "ff": [],
            "ta": ("இரவு பகலாக உழை", "i-ra-vu pa-ga-laa-ga u-ZHAI", "இலக்கை அடைய இரவும் பகலும் உழைப்பது.", "வெளியீட்டிற்காக இரவு பகலாக உழைத்தோம்."),
            "en": ("burn the midnight oil", "burn thuh MID-night oil", "Work late into the night on a demanding task.", "We had to burn the midnight oil before launch."),
            "tr": ("geceyi gündüze katmak", "ge-je-yi gun-du-ze kat-MAK", "Bir işi bitirmek için durmadan çalışmak.", "Sürüm için geceyi gündüze kattık."),
        },
        {
            "id": "c_0006_fall_out_of_favor",
            "cefr": "C2",
            "gap_type": "idiom",
            "tags": ["idiom", "work"],
            "region": "turkey",
            "cue": "A once-popular framework losing trust after repeated breaking changes.",
            "accent": (244, 63, 94),
            "ff": [],
            "ta": ("மதிப்பை இழ", "ma-thip-pai i-ZHA", "முன்பு இருந்த நம்பிக்கையை இழப்பது.", "தவறான முடிவால் மதிப்பை இழந்தது."),
            "en": ("fall out of favor", "fawl out uv FAY-ver", "Lose approval or trust after previously being liked.", "Monolithic scripts began to fall out of favor."),
            "tr": ("gözden düşmek", "goz-den dush-MEK", "Eski değerini ve güvenini yitirmek.", "Hatalar yüzünden kütüphane gözden düştü."),
        },
        {
            "id": "c_0007_resilience",
            "cefr": "C1",
            "gap_type": "direct",
            "tags": ["engineering", "mindset"],
            "region": "sri_lanka",
            "cue": "Building systems and habits that recover quickly after unexpected disruptions.",
            "accent": (56, 189, 248),
            "ff": [],
            "ta": ("மீள்திறன்", "meel-thi-RAN", "நெருக்கடியிலிருந்து விரைவாக மீளும் ஆற்றல்.", "அமைப்பின் மீள்திறன் சிறப்பாக உள்ளது."),
            "en": ("resilience", "ri-ZIL-yuhns", "Capacity to recover rapidly from difficulties.", "Offline caching gives the app resilience."),
            "tr": ("dayanıklılık", "da-ya-nik-li-LIK", "Zorluklara karşı hızla toparlanma gücü.", "Sistemin dayanıklılığı test edildi."),
        },
        {
            "id": "c_0008_equivocate",
            "cefr": "C2",
            "gap_type": "asymmetric_gap",
            "tags": ["communication", "negotiation"],
            "region": "uae",
            "cue": "A vendor giving vague answers instead of committing to a delivery date.",
            "accent": (168, 85, 247),
            "ff": [],
            "ta": ("மழுப்பு", "ma-ZHUP-pu", "தெளிவான பதில் சொல்லாமல் தட்டிக்கழிப்பது.", "நேரடியாகச் சொல்லாமல் மழுப்பினார்."),
            "en": ("equivocate", "ih-KWIV-uh-kayt", "Use ambiguous language to avoid committing to the truth.", "Do not equivocate when timelines slip."),
            "tr": ("geçiştirmek", "ge-chish-tir-MEK", "Net yanıt vermeyip belirsiz sözlerle savuşturmak.", "Soruyu yuvarlak sözlerle geçiştirdi."),
        },
        {
            "id": "c_0009_seasoned",
            "cefr": "C1",
            "gap_type": "asymmetric_gap",
            "tags": ["maturity", "tamil_root"],
            "region": "sri_lanka",
            "cue": "Tamil 'பக்குவம்' (ripened wisdom/poise) gained through decades of experience.",
            "accent": (245, 158, 11),
            "ff": [],
            "ta": ("பக்குவம்", "pak-ku-VAM", "அனுபவத்தால் வரும் அமைதியான முதிர்ச்சி.", "அவரது பேச்சில் ஆழமான பக்குவம் உள்ளது."),
            "en": ("seasoned poise", "SEE-zuhnd poyz", "Calm maturity forged through long experience.", "A seasoned engineer stays calm during incidents."),
            "tr": ("olgunluk", "ol-gun-LUK", "Deneyimle kazanılan dengeli bilgelik.", "Kriz anında büyük olgunluk gösterdi."),
        },
        {
            "id": "c_0010_ubiquitous",
            "cefr": "C2",
            "gap_type": "direct",
            "tags": ["technology", "uae_daily"],
            "region": "uae",
            "cue": "Contactless mobile payments appearing in every corner of Dubai.",
            "accent": (56, 189, 248),
            "ff": [],
            "ta": ("எங்கும் நிறைந்த", "en-gum ni-RAIN-tha", "ஒரே நேரத்தில் எங்கும் காணப்படும் நிலை.", "திறன்பேசிகள் இன்று எங்கும் நிறைந்தவை."),
            "en": ("ubiquitous", "yoo-BIK-wi-tuhs", "Present or found everywhere at once.", "Mobile wallets have become ubiquitous."),
            "tr": ("her yerde hazır", "her yer-de ha-ZIR", "Aynı anda her ortamda bulunan yaygınlık.", "Dijital ödemeler her yerde yaygınlaştı."),
        },
    ]

    # Pre-generate 60 audio slices in one Opus sprite sheet (30 headwords + 30 extra lemmas/phrases)
    sprite_path = PACK_DIR / "audio" / "w1_demo_01.opus"
    audio_slices = generate_demo_audio_sprite(60, sprite_path)
    slice_idx = 0

    def next_audio() -> dict:
        nonlocal slice_idx
        ref = audio_slices[slice_idx % len(audio_slices)]
        slice_idx += 1
        return ref

    lemmas: dict[str, dict] = {}
    senses: dict[str, dict] = {}
    phrases: dict[str, dict] = {}
    concepts_out: list[dict] = []

    def ensure_lemma_sense(
        lang: str,
        raw_word: str,
        phonetic: str,
        pos: str,
        def_plain: str,
        triad: dict[str, str],
        sense_num: str = "01",
    ) -> tuple[str, str]:
        norm = normalize_text(raw_word, lang)
        slug = "".join(ch if ch.isalnum() else "_" for ch in norm).strip("_")[:28] or "tok"
        lemma_id = f"l_{lang}_{slug}"
        sense_id = f"s_{lemma_id}_{sense_num}"
        if lemma_id not in lemmas:
            lemmas[lemma_id] = {
                "lemma_id": lemma_id,
                "pack_id": "pack_w1_triad_50",
                "lang": lang,
                "headword_raw": raw_word,
                "headword_norm": norm,
                "phonetic_guide": phonetic,
                "audio": next_audio(),
            }
        if sense_id not in senses:
            senses[sense_id] = {
                "sense_id": sense_id,
                "lemma_id": lemma_id,
                "pack_id": "pack_w1_triad_50",
                "pos": pos,
                "definition_tokens": [
                    {"display": def_plain, "lang": lang, "is_tappable": False}
                ],
                "triad_links": triad,
                "audio": lemmas[lemma_id]["audio"],
            }
        return lemma_id, sense_id

    # Register multi-word idioms in phrases.json
    idiom_phrases = [
        (
            "p_en_burn_midnight_oil",
            "en",
            "burn the midnight oil",
            "Work late into the night to finish an important task.",
            {"ta": "இரவு பகலாக உழை", "en": "burn the midnight oil", "tr": "geceyi gündüze katmak"},
        ),
        (
            "p_en_fall_out_of_favor",
            "en",
            "fall out of favor",
            "Lose support or approval after previously being respected.",
            {"ta": "மதிப்பை இழ", "en": "fall out of favor", "tr": "gözden düşmek"},
        ),
        (
            "p_tr_gozden_dusmek",
            "tr",
            "gözden düşmek",
            "Eski güvenini ve değerini yitirmek.",
            {"ta": "மதிப்பை இழ", "en": "fall out of favor", "tr": "gözden düşmek"},
        ),
    ]
    for pid, lang, ptext, pdef, ptriad in idiom_phrases:
        phrases[pid] = {
            "phrase_id": pid,
            "pack_id": "pack_w1_triad_50",
            "lang": lang,
            "phrase_text": ptext,
            "phrase_norm": normalize_text(ptext, lang),
            "definition_tokens": [{"display": pdef, "lang": lang, "is_tappable": False}],
            "triad_links": ptriad,
            "audio": next_audio(),
        }

    def tokenize_sentence(
        sentence: str,
        lang: str,
        triad: dict[str, str],
        phrase_id: str | None = None,
        phrase_text: str | None = None,
    ) -> list[dict]:
        tokens: list[dict] = []
        parts = sentence.split(" ")
        for idx, raw in enumerate(parts):
            clean = raw.strip(".,!?;:\"'")
            punct = raw[len(clean):] if clean and raw.startswith(clean) else ""
            if clean and len(clean) >= 3:
                lid, sid = ensure_lemma_sense(
                    lang,
                    clean,
                    "",
                    "word",
                    f"Contextual form of '{clean}' in Triad Lexicon core pack.",
                    triad,
                )
                in_phrase = bool(
                    phrase_id and phrase_text and clean.lower() in phrase_text.lower().split()
                )
                tok = {
                    "display": clean,
                    "lemma_id": lid,
                    "sense_id": sid,
                    "lang": lang,
                    "is_tappable": True,
                }
                if in_phrase and phrase_id:
                    tok["phrase_id"] = phrase_id
                tokens.append(tok)
                if punct:
                    tokens.append({"display": punct, "lang": lang, "is_tappable": False})
            else:
                tokens.append({"display": raw, "lang": lang, "is_tappable": False})
            if idx < len(parts) - 1:
                tokens.append({"display": " ", "lang": lang, "is_tappable": False})
        return tokens

    for i, rc in enumerate(raw_concepts, start=1):
        webp_rel = f"images/{rc['id']}.webp"
        generate_webp_visual(PACK_DIR / webp_rel, rc["accent"], i)
        triad_map = {"ta": rc["ta"][0], "en": rc["en"][0], "tr": rc["tr"][0]}

        entries = {}
        for lang in ("ta", "en", "tr"):
            hw, phon, defn, ex = rc[lang]
            lid, sid = ensure_lemma_sense(lang, hw, phon, rc["gap_type"], defn, triad_map)

            pid = None
            ptext = None
            if rc["id"] == "c_0005_burn_midnight_oil" and lang == "en":
                pid, ptext = "p_en_burn_midnight_oil", "burn the midnight oil"
            elif rc["id"] == "c_0006_fall_out_of_favor" and lang == "en":
                pid, ptext = "p_en_fall_out_of_favor", "fall out of favor"
            elif rc["id"] == "c_0006_fall_out_of_favor" and lang == "tr":
                pid, ptext = "p_tr_gozden_dusmek", "gözden düşmek"

            entries[lang] = {
                "lemma_id": lid,
                "sense_id": sid,
                "headword": hw,
                "phonetic_guide": phon,
                "register": "formal" if rc["cefr"] == "C2" else "neutral",
                "audio": lemmas[lid]["audio"],
                "definition_tokens": tokenize_sentence(defn, lang, triad_map),
                "example_tokens": tokenize_sentence(ex, lang, triad_map, pid, ptext),
            }

        concepts_out.append(
            {
                "concept_id": rc["id"],
                "wave": 1,
                "tier": "primary_advanced",
                "cefr": rc["cefr"],
                "gap_type": rc["gap_type"],
                "domain_tags": rc["tags"],
                "visual": {
                    "kind": "visual_metaphor",
                    "webp_path": webp_rel,
                    "alt_text": f"Visual metaphor for {rc['en'][0]}",
                },
                "life_anchor_context": {
                    "region": rc["region"],
                    "scene_cue": rc["cue"],
                },
                "false_friend_warnings": rc["ff"],
                "entries": entries,
            }
        )

    concepts_path = PACK_DIR / "data" / "concepts.json"
    lemmas_path = PACK_DIR / "data" / "lemmas.json"
    senses_path = PACK_DIR / "data" / "senses.json"
    phrases_path = PACK_DIR / "data" / "phrases.json"
    webp_idx_path = PACK_DIR / "data" / "webp_index.json"

    concepts_path.write_text(json.dumps(concepts_out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lemmas_path.write_text(json.dumps(list(lemmas.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    senses_path.write_text(json.dumps(list(senses.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    phrases_path.write_text(json.dumps(list(phrases.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    webp_index = {
        c["visual"]["webp_path"]: {
            "bytes": (PACK_DIR / c["visual"]["webp_path"]).stat().st_size,
            "sha256": sha256_file(PACK_DIR / c["visual"]["webp_path"]),
        }
        for c in concepts_out
    }
    webp_idx_path.write_text(json.dumps(webp_index, indent=2) + "\n", encoding="utf-8")

    total_bytes = (
        concepts_path.stat().st_size
        + lemmas_path.stat().st_size
        + senses_path.stat().st_size
        + phrases_path.stat().st_size
        + sprite_path.stat().st_size
        + sum(v["bytes"] for v in webp_index.values())
    )

    manifest = {
        "pack_id": "pack_w1_triad_50",
        "schema_version": 1,
        "content_version": "1.0.0",
        "wave": 1,
        "languages": ["ta", "en", "tr"],
        "concept_count": len(concepts_out),
        "lemma_count": len(lemmas),
        "total_bytes": total_bytes,
        "sha256": sha256_file(concepts_path),
        "storage_format": "json_static_m1",
        "files": {
            "data_file": "data/concepts.json",
            "lemmas_file": "data/lemmas.json",
            "senses_file": "data/senses.json",
            "phrases_file": "data/phrases.json",
            "audio_sprites": [
                {
                    "file": "audio/w1_demo_01.opus",
                    "bytes": sprite_path.stat().st_size,
                    "sha256": sha256_file(sprite_path),
                }
            ],
            "webp_bundle_index": "data/webp_index.json",
        },
        "built_at_iso": datetime.now(timezone.utc).isoformat(),
    }
    (PACK_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # Write sample seed YAML
    SEED_PATH.parent.mkdir(parents=True, exist_ok=True)
    seed_lines = ["# Triad Lexicon Milestone 1 — Sample Real-Friction Seed YAML\n"]
    for rc in raw_concepts:
        seed_lines.append(
            f"- concept_id: {rc['id']}\n"
            f"  gap_type: {rc['gap_type']}\n"
            f"  cefr: {rc['cefr']}\n"
            f"  ta_hint: {json.dumps(rc['ta'][0], ensure_ascii=False)}\n"
            f"  en_hint: {json.dumps(rc['en'][0], ensure_ascii=False)}\n"
            f"  tr_hint: {json.dumps(rc['tr'][0], ensure_ascii=False)}\n"
            f"  life_anchor_region: {rc['region']}\n"
            f"  life_anchor_cue: {json.dumps(rc['cue'], ensure_ascii=False)}\n"
        )
    SEED_PATH.write_text("".join(seed_lines), encoding="utf-8")
    print(f"Built verified demo pack ({len(concepts_out)} concepts, {len(lemmas)} lemmas, {total_bytes} bytes).")


if __name__ == "__main__":
    build_pack()
