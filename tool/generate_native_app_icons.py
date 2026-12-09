#!/usr/bin/env python3
"""Generate native launcher icons from the approved X-MOOD symbol derivative.

The source artwork is never modified. Outputs are square PNGs with a dark
brand background and the supplied symbol centered using contain-fit.
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "Xmodule platform symbol web.webp"
ANDROID_ROOT = ROOT / "android" / "app" / "src" / "main" / "res"
IOS_CATALOG = ROOT / "ios" / "Runner" / "Assets.xcassets" / "AppIcon.appiconset"
WEB_ICONS = ROOT / "web" / "icons"
BACKGROUND = (5, 5, 31, 255)
ANDROID_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def load_symbol() -> Image.Image:
    if not SOURCE.is_file():
        raise SystemExit(f"Approved brand symbol is missing: {SOURCE}")
    source = Image.open(SOURCE).convert("RGBA")
    alpha = source.getchannel("A")
    if alpha.getextrema() != (255, 255):
        bbox = alpha.getbbox()
    else:
        rgb = source.convert("RGB")
        # Remove a flat/dark matte while retaining the luminous artwork.
        mask = rgb.point(lambda value: 255 if value > 22 else 0)
        bbox = mask.getbbox()
    if bbox:
        source = source.crop(bbox)
    return source


def render_icon(symbol: Image.Image, size: int) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), BACKGROUND)
    # Keep comfortable optical padding; preserve the original symbol ratio.
    target = (int(size * 0.88), int(size * 0.56))
    artwork = symbol.copy()
    artwork.thumbnail(target, Image.Resampling.LANCZOS)
    x = (size - artwork.width) // 2
    y = (size - artwork.height) // 2
    canvas.alpha_composite(artwork, (x, y))
    return canvas.convert("RGB")


def main() -> None:
    symbol = load_symbol()
    for density, size in ANDROID_SIZES.items():
        output = ANDROID_ROOT / f"mipmap-{density}" / "ic_launcher.png"
        output.parent.mkdir(parents=True, exist_ok=True)
        render_icon(symbol, size).save(output, format="PNG", optimize=True)

    WEB_ICONS.mkdir(parents=True, exist_ok=True)
    for filename, size in (("x-mood-192.png", 192), ("x-mood-512.png", 512), ("apple-touch-icon.png", 180)):
        render_icon(symbol, size).save(WEB_ICONS / filename, format="PNG", optimize=True)

    catalog_path = IOS_CATALOG / "Contents.json"
    if not catalog_path.is_file():
        raise SystemExit(f"iOS AppIcon catalog is missing: {catalog_path}")
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    for entry in catalog.get("images", []):
        filename = entry.get("filename")
        size_spec = entry.get("size")
        scale_spec = entry.get("scale")
        if not filename or not size_spec or not scale_spec:
            raise SystemExit(f"Unsupported iOS icon catalog entry: {entry}")
        points = float(size_spec.split("x", 1)[0])
        scale = int(scale_spec.removesuffix("x"))
        pixels = round(points * scale)
        if pixels <= 0:
            raise SystemExit(f"Invalid iOS icon dimensions: {entry}")
        output = IOS_CATALOG / filename
        render_icon(symbol, pixels).save(output, format="PNG", optimize=True)


if __name__ == "__main__":
    main()
