#!/usr/bin/env python3
"""Bake tileable PBR textures from Donald-approved Plant Atlas plates.

Provenance honesty: plates are photorealistic *generated imagery*
(manifest isPhotograph=false), not photographs. These textures carry real
plate pixels (veins, trichome frost, epidermal relief) onto the procedural
specimen; they do not make the specimen photoreal and are labelled as
plate-derived in atlas-photo-textures-v1.json.

Method (deterministic): decode approved .webp.b64 payloads, crop the
surface region named below, mirror-tile to 512x512 (seamless), derive a
tangent-space normal map from luminance relief and a roughness map from
local contrast (frosty/veiny = smoother). Emit WebP + .webp.b64 payloads
(snapshot push is UTF-8 only). Requires Pillow; not part of npm test.
Usage: python3 scripts/bake-atlas-photo-textures.py
"""
import base64
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "site/public-route-patch/atlas/assets"
SIZE = 512

# surface -> (slot payload, crop box as fractions, rotate degrees, albedo gain)
# Crops chosen on the approved plates: leaflet interior with midrib+lateral
# veins (rotated so midrib runs along V like leaflet UVs), frosty bract
# surface, stem node bark, root crown fibres.
SOURCES = {
    "leaf": ("ATLAS-REF-LEAF-ANATOMY-V03.webp.b64", (0.27, 0.155, 0.59, 0.315), 90, 1.06),
    "flower": ("ATLAS-REF-FLOWER-TRICHOME-V03.webp.b64", (0.08, 0.42, 0.72, 0.86), 0, 0.92),
    "stem": ("ANA-002-STEM-NODE-LONGITUDINAL-V03.webp.b64", (0.752, 0.335, 0.848, 0.585), 0, 1.0),
    "root": ("ANA-013-ROOT-CROWN-TAPROOT-PHOTOREAL-V01.webp.b64", (0.415, 0.30, 0.525, 0.62), 0, 1.0),
}


def load_plate(name):
    raw = base64.b64decode((ASSETS / name).read_text())
    return Image.open(io.BytesIO(raw)).convert("RGB")


def mirror_tile(img, size=SIZE):
    """Resize crop to half size and mirror into a seamless size x size tile."""
    half = img.resize((size // 2, size // 2), Image.LANCZOS)
    tile = Image.new("RGB", (size, size))
    tile.paste(half, (0, 0))
    tile.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (size // 2, 0))
    tile.paste(half.transpose(Image.FLIP_TOP_BOTTOM), (0, size // 2))
    tile.paste(half.transpose(Image.ROTATE_180), (size // 2, size // 2))
    return tile


def normal_from_luminance(img, strength=2.4):
    grey = img.convert("L").filter(ImageFilter.GaussianBlur(1.2))
    px = grey.load()
    w, h = grey.size
    out = Image.new("RGB", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            dx = (px[(x + 1) % w, y] - px[(x - 1) % w, y]) / 255.0 * strength
            dy = (px[x, (y + 1) % h] - px[x, (y - 1) % h]) / 255.0 * strength
            inv = 1.0 / (dx * dx + dy * dy + 1.0) ** 0.5
            op[x, y] = (
                int(255 * (0.5 - dx * inv * 0.5)),
                int(255 * (0.5 + dy * inv * 0.5)),
                int(255 * (0.5 + inv * 0.5)),
            )
    return out


def roughness_from_contrast(img, base=0.62, spread=0.3):
    grey = img.convert("L")
    blur = grey.filter(ImageFilter.GaussianBlur(6))
    gp, bp = grey.load(), blur.load()
    w, h = grey.size
    out = Image.new("L", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            detail = abs(gp[x, y] - bp[x, y]) / 255.0
            rough = max(0.25, min(0.95, base - detail * spread * 4))
            op[x, y] = int(255 * rough)
    return out.convert("RGB")


def save_payload(img, name, quality=82):
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=quality, method=6)
    raw = buf.getvalue()
    (ASSETS / f"{name}.webp.b64").write_text(base64.b64encode(raw).decode())
    return {"file": f"{name}.webp.b64", "bytes": len(raw),
            "sha256": hashlib.sha256(raw).hexdigest()}


def main():
    manifest = {"schemaVersion": 1, "kind": "plate-derived-pbr-textures",
                "honesty": "Derived from approved photorealistic generated plates (isPhotograph=false); not photographs, specimen remains stylized.",
                "size": SIZE, "surfaces": {}}
    for surface, (plate, box, rotate, gain) in SOURCES.items():
        img = load_plate(plate)
        w, h = img.size
        crop = img.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))
        if rotate:
            crop = crop.rotate(rotate, expand=True)
        albedo = mirror_tile(crop)
        albedo = ImageEnhance.Color(albedo).enhance(1.12)
        albedo = ImageEnhance.Brightness(albedo).enhance(gain)
        entry = {"sourcePlate": plate, "crop": box, "rotate": rotate}
        entry["albedo"] = save_payload(albedo, f"atlas-tex-{surface}-albedo")
        entry["normal"] = save_payload(normal_from_luminance(albedo), f"atlas-tex-{surface}-normal", 88)
        entry["roughness"] = save_payload(roughness_from_contrast(albedo), f"atlas-tex-{surface}-roughness", 80)
        manifest["surfaces"][surface] = entry
        print(surface, {k: v["bytes"] for k, v in entry.items() if isinstance(v, dict)})
    (ASSETS / "atlas-photo-textures-v1.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print("manifest written")


if __name__ == "__main__":
    main()
