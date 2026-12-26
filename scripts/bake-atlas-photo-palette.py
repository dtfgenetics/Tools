#!/usr/bin/env python3
"""Bake PBR surface palettes from Donald-approved Plant Atlas plates.

Provenance honesty: the approved plates are photorealistic *generated
imagery* (manifest medium=photorealistic-generated-imagery,
isPhotograph=false), not photographs and not calibrated microscopy.
This script only samples their colours so the procedural 3D specimen
shares the plates' palette; it does not make the specimen photoreal.

Method (deterministic): decode each slot's .webp.b64 payload, downscale
to <=256px, keep pixels matching the surface's hue/saturation/value
filter, sort by luminance, and report the median RGB of 2000-pixel
windows at the 15th/50th/85th percentiles (deep/mid/bright).
Requires Pillow (pip install pillow); not part of npm test.
Usage: python3 scripts/bake-atlas-photo-palette.py
"""
import base64
import colorsys
import io
import json
import statistics
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "site/public-route-patch/atlas/assets"
MANIFEST = ASSETS / "atlas-visual-manifest-v1.json"

# surface -> (slotIds sampled, pixel filter name)
SOURCES = {
    "leaf_upper": (["ATLAS-REF-002", "DEV-004"], "green"),
    "leaf_lower": (["ATLAS-REF-002", "DEV-004"], "green"),
    "stem": (["ANA-002", "ANA-014"], "green"),
    "root": (["ATLAS-REF-003", "ANA-013"], "brown"),
    "bract": (["ATLAS-REF-004", "ANA-005"], "green"),
    "stigma": (["ANA-005", "ANA-015"], "warm_pale"),
    "trichome": (["MIC-002", "ATLAS-REF-004"], "pale"),
    "seed": (["DEV-001", "DEV-007"], "brown"),
}


def _hsv(p):
    return colorsys.rgb_to_hsv(*(x / 255 for x in p))


FILTERS = {
    "green": lambda p: 0.18 < _hsv(p)[0] < 0.45 and _hsv(p)[1] > 0.25 and 0.05 < _hsv(p)[2] < 0.95,
    "brown": lambda p: 0.03 < _hsv(p)[0] < 0.16 and _hsv(p)[1] > 0.15 and 0.08 < _hsv(p)[2] < 0.9,
    "pale": lambda p: _hsv(p)[2] > 0.55 and _hsv(p)[1] < 0.55,
    "warm_pale": lambda p: FILTERS["brown"](p) or FILTERS["pale"](p),
}


def slot_pixels(slot):
    raw = base64.b64decode((ASSETS / slot["payloadFile"]).read_text())
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    im.thumbnail((256, 256))
    return list(im.getdata())


def main():
    manifest = json.loads(MANIFEST.read_text())
    by_id = {s["slotId"]: s for s in manifest["slots"]}
    out = {}
    for surface, (slot_ids, filt) in SOURCES.items():
        keep = FILTERS[filt]
        px = []
        for slot_id in slot_ids:
            slot = by_id[slot_id]
            assert slot["approvalStatus"] == "approved" and slot["enabled"], slot_id
            px += [p for p in slot_pixels(slot) if keep(p)]
        px.sort(key=sum)
        stops = {}
        for name, q in (("deep", 0.15), ("mid", 0.5), ("bright", 0.85)):
            chunk = px[int(len(px) * q): int(len(px) * q) + 2000]
            stops[name] = [round(statistics.median([p[i] for p in chunk]) / 255, 3) for i in range(3)]
        out[surface] = {"slots": slot_ids, "filter": filt, "keptPixels": len(px), **stops}
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
