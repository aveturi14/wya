#!/usr/bin/env python3
"""Turns the app captures in captures/ into the website's demo screens.

The site has no use for the app's back buttons, and the demos need a second
state of some screens. Both are done here, in pixels, with the app's own
fonts, so nothing has to be lined up in CSS. Needs Pillow. Rerun after
replacing a capture, and check the numbers below still match it.
Numbers are pixels of an 804 x 1624 capture (2x of the app area).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/screens"
W, H = 804, 1624


def font(name, size):
    return ImageFont.truetype(str(ROOT / f"public/fonts/{name}.ttf"), size)


def clear(im, top, bottom=H):
    """Paint a band with the page colour."""
    ImageDraw.Draw(im).rectangle((0, top, W, bottom - 1), fill=im.getpixel((2, 2)))


def lift(im, top, by, bottom=H):
    """Move the rows from top to bottom up by `by` pixels."""
    out = im.copy()
    clear(out, top - by, bottom)
    out.paste(im.crop((0, top, W, bottom)), (0, top - by))
    return out


def write(im, xy, text, face, size, fill, anchor="lm"):
    ImageDraw.Draw(im).text(xy, text, font=font(face, size), fill=fill, anchor=anchor)


def wipe(im, box, sample):
    ImageDraw.Draw(im).rectangle(box, fill=im.getpixel(sample))


def save(im, name, theme):
    im.save(OUT / f"{name}-{theme}.jpg", quality=90)


for theme in ("light", "dark"):
    dark = theme == "dark"
    ink = "#f5f5f7" if dark else "#0b0b0d"
    dim = "#a1a1aa" if dark else "#55555d"
    green = "#35c77c" if dark else "#14804f"

    def load(name):
        return Image.open(ROOT / f"captures/{name}-{theme}.jpg").convert("RGB")

    # Back button (and, on the chat, the composer the site draws itself).
    for name, top in (("vote", 1470), ("count", 1478), ("album", 1400),
                      ("talk", 1450), ("usual", 1440)):
        im = load(name)
        clear(im, top)
        save(im, name, theme)

    # Collection: the back button's row goes, so the buttons below now fit.
    after = lift(load("collect"), 150, 112)
    save(after, "collect", theme)
    before = after.copy()
    card = (400, 340)
    wipe(before, (60, 328, 745, 456), card)  # totals, waiting, needs
    write(before, (64, 347), "$50", "Geist_600SemiBold", 26, ink)
    width = font("Geist_600SemiBold", 26).getlength("$50")
    write(before, (64 + width, 347), " of $100 confirmed", "Geist_400Regular", 26, dim)
    write(before, (739, 347), "5 in · 2 paid", "Geist_400Regular", 26, dim, "rm")
    write(before, (64, 395), "2 waiting for you to confirm", "Geist_400Regular", 26, dim)
    write(before, (64, 443), "Needs 2 more people paid by Wed 17 Feb, 8pm",
          "Geist_400Regular", 26, dim)
    save(before, "collect-before", theme)

    # Bill: captured with the fries ticked. Same lift, nothing cut off below.
    ticked = lift(load("split"), 150, 112)
    clear(ticked, 1372)
    save(ticked, "split", theme)

    done = ticked.copy()
    button = done.getpixel((120, 1272))
    ImageDraw.Draw(done).rounded_rectangle((64, 1224, 740, 1320), 48, fill=button)
    write(done, (402, 1272), "Items confirmed · $19.50", "Geist_700Bold", 30,
          "#0b0b0d" if dark else "#f5f5f7", "mm")
    save(done, "split-done", theme)

    before = ticked.copy()
    before.paste(ticked.crop((56, 960, 112, 1012)), (56, 688))  # an empty box
    wipe(before, (128, 718, 400, 754), (450, 735))
    write(before, (128, 736), "$18.00 each", "Geist_400Regular", 26, dim)
    wipe(before, (560, 1112, 750, 1188), (500, 1155))
    wipe(before, (60, 1170, 400, 1206), (500, 1190))
    write(before, (743, 1136), "$6.00", "GeistMono_500Medium", 32, ink, "rm")
    write(before, (64, 1188), "$6.00 food", "Geist_400Regular", 24, dim)
    # not ticked yet, so the "You had" picker is closed and the rest sits higher
    before = lift(before, 918, 138, 1372)
    wipe(before, (60, 766, 744, 779), (500, 760))  # top edge of the picker
    save(before, "split-before", theme)

    # Money: the tab bar sits clear of the home indicator.
    money = lift(load("money"), 1464, 32)
    save(money, "money", theme)

    after = money.copy()
    wipe(after, (440, 205, 700, 265), (700, 160))
    write(after, (438, 234), "$25.00", "GeistMono_500Medium", 52, green)
    wipe(after, (130, 390, 752, 480), (700, 385))  # the Needs you card
    write(after, (148, 410), "Gus’s $25.00 confirmed", "Geist_600SemiBold", 30, ink)
    write(after, (148, 455), "Karaoke room · Karaoke night", "Geist_400Regular", 26, dim)
    wipe(after, (140, 600, 760, 682), (500, 590))  # Gus
    write(after, (153, 621), "Gus", "Geist_600SemiBold", 30, ink)
    write(after, (153, 661), "1 bill being split", "Geist_400Regular", 26, dim)
    write(after, (748, 622), "$0.00", "GeistMono_500Medium", 30, ink, "rm")
    write(after, (748, 658), "square", "Geist_400Regular", 24, dim, "rm")
    save(after, "money-after", theme)
