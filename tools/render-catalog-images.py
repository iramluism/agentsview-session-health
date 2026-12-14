#!/usr/bin/env python3
"""Prepare Orca catalog images (cover + composites) from plugin shots."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "images"


def crop_cover(window: Image.Image) -> Image.Image:
    w, h = window.size
    # Focus on the Session Health sidebar and nearby editor chrome.
    crop = window.crop((int(w * 0.42), 0, w, h))
    target_w, target_h = 1600, 1000  # 16:10
    return crop.resize((target_w, target_h), Image.Resampling.LANCZOS)


def fit_canvas(source: Image.Image, size: tuple[int, int], bg: tuple[int, int, int]) -> Image.Image:
    canvas = Image.new("RGB", size, bg)
    src = source.copy()
    src.thumbnail(size, Image.Resampling.LANCZOS)
    x = (size[0] - src.width) // 2
    y = (size[1] - src.height) // 2
    canvas.paste(src, (x, y))
    return canvas


def status_bar_composite(window: Image.Image) -> Image.Image:
    w, h = window.size
    strip = window.crop((0, h - 72, w, h))
    scale = min(1280 / strip.width, 1.0)
    if scale < 1.0:
        strip = strip.resize((int(strip.width * scale), int(strip.height * scale)), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", (1280, 800), (15, 17, 21))
    x = (1280 - strip.width) // 2
    y = 360
    canvas.paste(strip, (x, y))

    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 28)
        small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 20)
    except OSError:
        font = ImageFont.load_default()
        small = font

    draw.text((80, 80), "Session grade at a glance", fill=(235, 237, 243), font=font)
    draw.text(
        (80, 130),
        "The status bar chip refreshes with AgentsView session intelligence for the focused workspace.",
        fill=(151, 158, 170),
        font=small,
    )
    draw.text((80, 520), "Mod+Shift+H opens the panel · Mod+Alt+H opens AgentsView in the browser", fill=(151, 158, 170), font=small)
    return canvas


def main() -> None:
    IMAGES.mkdir(parents=True, exist_ok=True)
    window = Image.open(IMAGES / "window-full.png").convert("RGB")
    health = Image.open(IMAGES / "screenshot-health.png").convert("RGB")

    crop_cover(window).save(IMAGES / "cover.png", optimize=True)
    fit_canvas(window, (1280, 800), (15, 17, 21)).save(IMAGES / "screenshot-orca.png", optimize=True)
    status_bar_composite(window).save(IMAGES / "screenshot-status-bar.png", optimize=True)

    # Ensure the close-up panel meets catalog minimums.
    if health.width < 1280 or health.height < 800:
        health = fit_canvas(health, (1280, 800), (15, 17, 21))
        health.save(IMAGES / "screenshot-health.png", optimize=True)


if __name__ == "__main__":
    main()