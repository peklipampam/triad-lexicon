#!/usr/bin/env python3
"""
Workstream B3: Pluggable TTS Provider Interface + 5-Clip Quality Gate +
120 ms Bluetooth-safe Audio Sprite Sheet compiler (Opus via ffmpeg).
"""
from __future__ import annotations
import abc
import argparse
import asyncio
import json
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List

VOICE_MAP: Dict[str, str] = {
    "ta": "ta-LK-SaranyaNeural",   # Sri Lankan Tamil primary
    "en": "en-GB-SoniaNeural",
    "tr": "tr-TR-EmelNeural",
    "ar": "ar-AE-FatimaNeural",    # UAE Gulf Arabic (Wave 2)
    "hi": "hi-IN-SwaraNeural",
    "ml": "ml-IN-SobhanaNeural",
    "si": "si-LK-ThiliniNeural",
    "fr": "fr-FR-DeniseNeural",
    "es": "es-ES-ElviraNeural",
    "zh": "zh-CN-XiaoxiaoNeural",
}


@dataclass
class ClipSpec:
    clip_id: str
    lang: str
    text: str


class TTSProvider(abc.ABC):
    total_chars: int = 0

    @abc.abstractmethod
    async def synthesize_to_mp3(self, text: str, lang: str, out_path: Path) -> None:
        raise NotImplementedError


class EdgeTTSProvider(TTSProvider):
    async def synthesize_to_mp3(self, text: str, lang: str, out_path: Path) -> None:
        import edge_tts  # type: ignore

        voice = VOICE_MAP.get(lang, "en-GB-SoniaNeural")
        self.total_chars += len(text)
        communicate = edge_tts.Communicate(text, voice)
        await communicate.save(str(out_path))


class GoogleCloudTTSProvider(TTSProvider):
    """Fallback dialect-grade provider stub for ta-LK / ar-AE free-tier usage."""

    async def synthesize_to_mp3(self, text: str, lang: str, out_path: Path) -> None:
        raise NotImplementedError(
            "Configure GOOGLE_APPLICATION_CREDENTIALS and google-cloud-texttospeech to enable fallback."
        )


def probe_duration_ms(audio_path: Path) -> int:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(audio_path),
        ],
        text=True,
    ).strip()
    return int(round(float(out) * 1000))


def pad_and_convert_wav(src: Path, dst_wav: Path, lead_silence_ms: int = 120, trail_ms: int = 80) -> int:
    """Prepends 120 ms digital silence for Bluetooth A2DP wake safety + 80 ms trailing buffer."""
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(src),
            "-af",
            f"adelay={lead_silence_ms}|{lead_silence_ms},apad=pad_dur={trail_ms}ms",
            "-ar",
            "24000",
            "-ac",
            "1",
            str(dst_wav),
        ],
        check=True,
    )
    return probe_duration_ms(dst_wav)


async def compile_sprite_sheet(
    clips: List[ClipSpec],
    out_opus: Path,
    provider: TTSProvider,
    five_clip_gate: bool = False,
) -> Dict[str, dict]:
    selected = clips[:5] if five_clip_gate else clips
    offsets: Dict[str, dict] = {}

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        concat_list = tmp_dir / "concat.txt"
        cursor_ms = 0
        lines: List[str] = []

        for clip in selected:
            raw_mp3 = tmp_dir / f"{clip.clip_id}.mp3"
            padded_wav = tmp_dir / f"{clip.clip_id}.wav"
            await provider.synthesize_to_mp3(clip.text, clip.lang, raw_mp3)
            dur_ms = pad_and_convert_wav(raw_mp3, padded_wav, lead_silence_ms=120, trail_ms=80)
            offsets[clip.clip_id] = {
                "sprite_file": f"audio/{out_opus.name}",
                "start_ms": cursor_ms,
                "duration_ms": dur_ms,
            }
            cursor_ms += dur_ms
            lines.append(f"file '{padded_wav.as_posix()}'\n")

        concat_list.write_text("".join(lines), encoding="utf-8")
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
                str(concat_list),
                "-c:a",
                "libopus",
                "-b:a",
                "24k",
                "-vbr",
                "on",
                str(out_opus),
            ],
            check=True,
        )

    return offsets


def main() -> None:
    parser = argparse.ArgumentParser(description="Compile 120ms-padded Opus Audio Sprite Sheet")
    parser.add_argument("--clips-json", required=True, help="JSON list of {clip_id, lang, text}")
    parser.add_argument("--out-opus", required=True, help="Output .opus sprite path")
    parser.add_argument("--out-offsets", required=True, help="Output JSON offset map")
    parser.add_argument("--five-clip-gate", action="store_true", help="Only build first 5 clips for Android audio gate")
    args = parser.parse_args()

    raw = json.loads(Path(args.clips_json).read_text(encoding="utf-8"))
    clips = [ClipSpec(**item) for item in raw]
    provider = EdgeTTSProvider()
    offsets = asyncio.run(
        compile_sprite_sheet(clips, Path(args.out_opus), provider, five_clip_gate=args.five_clip_gate)
    )
    Path(args.out_offsets).write_text(json.dumps(offsets, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Compiled {len(offsets)} clips ({provider.total_chars} TTS chars) -> {args.out_opus}")


if __name__ == "__main__":
    main()
