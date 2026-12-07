#!/usr/bin/env python3
"""
Workstream B5: Weekly Quick-Capture JSON ingestion script.
Converts exported Android Quick-Capture JSON into pending_enrichment.yaml.
"""
from __future__ import annotations
import json
import sys
from pathlib import Path


def ingest(export_json: Path, out_yaml: Path) -> int:
    payload = json.loads(export_json.read_text(encoding="utf-8"))
    captures = payload.get("captures", [])
    lines = ["# Weekly Quick-Capture Pending Enrichment\n"]
    for item in captures:
        lines.append(f"- qcard_id: {item['qcard_id']}\n")
        lines.append(f"  lang: {item['lang']}\n")
        lines.append(f"  raw_text: {json.dumps(item['raw_text'], ensure_ascii=False)}\n")
        lines.append(f"  context_chip: {item['context_chip']}\n")
        lines.append(f"  user_note: {json.dumps(item.get('user_note') or '', ensure_ascii=False)}\n")
    out_yaml.parent.mkdir(parents=True, exist_ok=True)
    out_yaml.write_text("".join(lines), encoding="utf-8")
    return len(captures)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python3 ingest_quick_capture.py <export.json> <pending_enrichment.yaml>")
        sys.exit(1)
    count = ingest(Path(sys.argv[1]), Path(sys.argv[2]))
    print(f"Ingested {count} Quick-Capture entries -> {sys.argv[2]}")
