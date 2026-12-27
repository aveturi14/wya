"""Generates every wya logo image from one drawing: "wya." as src/components/ui/Logo.tsx shows it
(Geist Bold, tight letters, pink dot), in the colours of src/constants/theme.ts.

    python3 -I scripts/make-brand-images.py

Writes the app images in assets/ (iOS icon, the Android adaptive icon layers, light and dark
splash, browser tab icon), public/ (link preview, home-screen icon) and the same three in
website/public/. Needs Pillow and node_modules installed.

    python3 -I scripts/make-brand-images.py --grain

writes only assets/grain.png, the film grain tiled over event posters (Phase 9.3).
"""

import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONTS = ROOT / "node_modules/@expo-google-fonts/geist"
BOLD = str(FONTS / "700Bold/Geist_700Bold.ttf")
MEDIUM = str(FONTS / "500Medium/Geist_500Medium.ttf")

# src/constants/theme.ts: page and text in light and dark, the quiet text, and the sticker pink
PAGE, INK, QUIET = "#FAFAFA", "#0B0B0D", "#55555D"
DARK_PAGE, WHITE, PINK = "#0B0B0D", "#F5F5F7", "#FF2E7A"
TRACKING = -0.05  # letter spacing in ems, as in Logo.tsx
SCALE = 4  # draw large, then downsample for smooth edges


def wordmark(width, color, dot=PINK):
    """ "wya." on transparency, cropped to its ink and exactly `width` px wide."""
    size = 1000
    font = ImageFont.truetype(BOLD, size)
    img = Image.new("RGBA", (size * 3, size * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x = size * 0.2
    for letter in "wya.":
        d.text((x, size * 1.3), letter, font=font, fill=dot if letter == "." else color, anchor="ls")
        x += font.getlength(letter) + size * TRACKING
    img = img.crop(img.getbbox())
    return img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)


def square(size, color, share, background=None, dot=PINK, radius=0):
    """The wordmark centred on a square, `share` of its width. No background means transparent."""
    big = size * SCALE
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    if background:
        ImageDraw.Draw(img).rounded_rectangle((0, 0, big - 1, big - 1), int(big * radius), fill=background)
    mark = wordmark(int(big * share), color, dot)
    img.alpha_composite(mark, ((big - mark.width) // 2, (big - mark.height) // 2))
    return img.resize((size, size), Image.LANCZOS)


def link_preview():
    """1200x630, everything centred: some apps crop the preview to its middle square."""
    w, h = 1200 * 2, 630 * 2
    img = Image.new("RGBA", (w, h), PAGE)
    mark = wordmark(540 * 2, INK)
    img.alpha_composite(mark, ((w - mark.width) // 2, 130 * 2))
    d = ImageDraw.Draw(img)
    d.text((w / 2, 430 * 2), "You're invited.", font=ImageFont.truetype(BOLD, 64 * 2), fill=INK, anchor="mm")
    line = "RSVP, see who's going, join the chat."
    d.text((w / 2, 510 * 2), line, font=ImageFont.truetype(MEDIUM, 30 * 2), fill=QUIET, anchor="mm")
    return img.resize((1200, 630), Image.LANCZOS).convert("RGB")


def brand_images():
    assets, public, site = ROOT / "assets", ROOT / "public", ROOT / "website/public"
    public.mkdir(exist_ok=True)

    def save(img, *paths):
        for path in paths:
            img.save(path, optimize=True)

    # iOS rejects icons with transparency, so the icon is flattened to RGB
    save(square(1024, WHITE, 0.74, DARK_PAGE).convert("RGB"), assets / "icon.png")
    save(square(180, WHITE, 0.74, DARK_PAGE).convert("RGB"), public / "apple-touch-icon.png", site / "apple-touch-icon.png")
    # Browser tab: Expo shrinks this to 16, 32 and 48, so the word fills as much of it as it can
    save(square(192, WHITE, 0.90, DARK_PAGE, radius=0.22), assets / "favicon.png", site / "favicon.png")
    # Android adaptive icon: launchers crop to the middle ~66%, so the mark stays small
    save(Image.new("RGB", (1024, 1024), DARK_PAGE), assets / "android-icon-background.png")
    save(square(1024, WHITE, 0.50), assets / "android-icon-foreground.png")
    save(square(1024, "#FFFFFF", 0.50, dot="#FFFFFF"), assets / "android-icon-monochrome.png")
    save(square(1024, INK, 0.66), assets / "splash-icon.png")
    save(square(1024, WHITE, 0.66), assets / "splash-icon-dark.png")
    save(link_preview(), public / "og.png", site / "og.png")


def grain():
    # Speckles of light and dark at low alpha, so the tile reads as grain on any poster
    # colour. Seeded, so re-running gives the same file.
    rng = random.Random(9)
    size = 160
    img = Image.new("RGBA", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            v = rng.randint(0, 255)
            a = int(abs(v - 128) / 128 * 70)
            px[x, y] = (v, v, v, a)
    img.save(ROOT / "assets/grain.png", optimize=True)


if __name__ == "__main__":
    if "--grain" in sys.argv:
        grain()
        print("wrote assets/grain.png")
        sys.exit(0)
    brand_images()
    print("wrote the logo images in assets/, public/ and website/public/")
