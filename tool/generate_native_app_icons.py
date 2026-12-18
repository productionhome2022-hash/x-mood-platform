#!/usr/bin/env python3
"""Generate Android launcher and PWA icons from the approved X-MOOD logo.

This utility deliberately does not read or write any iOS project files. Native
iOS Native asset generation is phase-gated to Phase 3; this utility is limited to Android and PWA and must not modify iOS project files during Phases 1 or 2.
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets" / "Xmodule platform logo web.webp"
ANDROID_ROOT = ROOT / "android" / "app" / "src" / "main" / "res"
WEB_ICONS = ROOT / "web" / "icons"
BACKGROUND = (5, 5, 31, 255)
ANDROID_SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def load_logo() -> Image.Image:
    if not SOURCE.is_file():
        raise SystemExit(f"Approved complete brand logo is missing: {SOURCE}")
    # Preserve the complete supplied logo, including its wordmark, colors and
    # effects. Never extract the standalone symbol, remove artwork or crop it.
    return Image.open(SOURCE).convert("RGBA")


def render_icon(logo: Image.Image, size: int, width_ratio: float = 0.88, height_ratio: float = 0.56) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), BACKGROUND)
    # Keep comfortable optical padding; preserve the complete logo's original aspect ratio.
    target = (int(size * width_ratio), int(size * height_ratio))
    artwork = logo.copy()
    scale = min(target[0] / artwork.width, target[1] / artwork.height)
    output_size = (max(1, round(artwork.width * scale)), max(1, round(artwork.height * scale)))
    artwork = artwork.resize(output_size, Image.Resampling.LANCZOS)
    x = (size - artwork.width) // 2
    y = (size - artwork.height) // 2
    canvas.alpha_composite(artwork, (x, y))
    return canvas.convert("RGB")


def main() -> None:
    logo = load_logo()
    for density, size in ANDROID_SIZES.items():
        output = ANDROID_ROOT / f"mipmap-{density}" / "ic_launcher.png"
        output.parent.mkdir(parents=True, exist_ok=True)
        render_icon(logo, size).save(output, format="PNG", optimize=True)

    WEB_ICONS.mkdir(parents=True, exist_ok=True)
    for filename, size, width_ratio, height_ratio in (
        ("x-mood-192.png", 192, 0.88, 0.56),
        ("x-mood-512.png", 512, 0.88, 0.56),
        ("x-mood-512-maskable.png", 512, 0.68, 0.48),
        ("apple-touch-icon.png", 180, 0.88, 0.56),
    ):
        render_icon(logo, size, width_ratio, height_ratio).save(WEB_ICONS / filename, format="PNG", optimize=True)


if __name__ == "__main__":
    main()
