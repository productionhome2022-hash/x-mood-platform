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
    # Remove the source matte even when the WebP already has a partially
    # transparent alpha channel. The source's near-black background otherwise
    # appears as a rectangular inset on the square launcher canvas.
    pixels = source.load()
    for y in range(source.height):
        for x in range(source.width):
            red, green, blue, opacity = pixels[x, y]
            level = max(red, green, blue)
            if level <= 32:
                opacity = 0
            elif level < 72:
                opacity = round(opacity * (level - 32) / 40)
            pixels[x, y] = (red, green, blue, opacity)
    bbox = source.getchannel("A").getbbox()
    if bbox:
        source = source.crop(bbox)
    return source


def render_icon(symbol: Image.Image, size: int, width_ratio: float = 0.88, height_ratio: float = 0.56) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), BACKGROUND)
    # Keep comfortable optical padding; preserve the original symbol ratio.
    target = (int(size * width_ratio), int(size * height_ratio))
    artwork = symbol.copy()
    scale = min(target[0] / artwork.width, target[1] / artwork.height)
    output_size = (max(1, round(artwork.width * scale)), max(1, round(artwork.height * scale)))
    artwork = artwork.resize(output_size, Image.Resampling.LANCZOS)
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
    for filename, size, width_ratio, height_ratio in (
        ("x-mood-192.png", 192, 0.88, 0.56),
        ("x-mood-512.png", 512, 0.88, 0.56),
        ("x-mood-512-maskable.png", 512, 0.68, 0.48),
        ("apple-touch-icon.png", 180, 0.88, 0.56),
    ):
        render_icon(symbol, size, width_ratio, height_ratio).save(WEB_ICONS / filename, format="PNG", optimize=True)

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
