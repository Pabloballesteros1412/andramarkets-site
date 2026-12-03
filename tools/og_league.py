#!/usr/bin/env python3
"""The share image of a place in the leagues (leagues/s/<division>-<place>/og.jpg), written at build
time by tools/build_site.py: 1200 x 630, the card the owner approved on the Leagues page (the "Share
your place" dialog of assets/leagues.js, drawCard): the field of stars, a glow rising from the foot,
the horse small at the top right, the place very large. A static site cannot draw one image per
player, so there is one per division and place: the points and the player's name are in the text the
player posts, not in the image."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "assets" / "fonts" / "inter-latin.woff2"
W, H = 1200, 630
INK, INK2 = (242, 243, 243), (163, 168, 170)
UP, DOWN = (31, 210, 122), (255, 75, 82)
_ground = None


def font(size, weight):
    f = ImageFont.truetype(str(FONT), size)
    # Inter has an optical size axis beside its weight: set each by its name
    axes = [(weight if "eight" in (x.get("name") or b"").decode("utf-8", "ignore") else x["default"]) if isinstance(x.get("name"), bytes)
            else (weight if "eight" in str(x.get("name")) else x["default"]) for x in f.get_variation_axes()]
    f.set_variation_by_axes(axes)
    return f


def ordinal(n):
    return f"{n}{'th' if 10 < n % 100 < 14 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def ground():
    """Black, the stars at 0.7 and the horse as it is, small, at the top right."""
    global _ground
    if _ground is None:
        img = Image.new("RGB", (W, H), (0, 0, 0))
        space = Image.open(ROOT / "assets" / "space.webp").convert("RGB")
        k = max(W / space.width, H / space.height)
        space = space.resize((round(space.width * k), round(space.height * k)), Image.LANCZOS)
        space = space.crop(((space.width - W) // 2, (space.height - H) // 2, (space.width - W) // 2 + W, (space.height - H) // 2 + H))
        img = Image.blend(img, space, 0.7)
        horse = Image.open(ROOT / "andra-horse.png").convert("RGB")
        horse = horse.resize((96, round(96 * horse.height / horse.width)), Image.LANCZOS)
        img.paste(horse, (W - 84 - 96, 60))
        _ground = img
    return _ground.copy()


def glow(img, colour, strength):
    """A light of one colour rising from the foot of the card, as on the page."""
    r = int(W * 0.6)
    g = Image.radial_gradient("L").resize((2 * r, 2 * r))            # black in the middle, white at the rim
    mask = Image.new("L", (W, H), 0)
    # the gradient reaches 181 where the circle ends: clear there, full at the centre
    mask.paste(g.point(lambda v: int(max(0, 181 - v) / 181 * 255 * strength)), (int(W * 0.4) - r, H - r))
    return Image.composite(Image.new("RGB", (W, H), colour), img, mask)


def render(division, place, of, zone, out, above="", below=""):
    """zone: "up" for a promotion place, "down" for a relegation place, "" otherwise; above and below:
    the divisions a promotion or a relegation leads to."""
    img = glow(ground(), DOWN if zone == "down" else UP, 0.5 if zone else 0.28)
    d = ImageDraw.Draw(img)
    d.text((84, 108), "Andra Markets Leagues", font=font(28, 400), fill=INK2, anchor="ls")
    big = font(190, 800)
    d.text((78, 330), ordinal(place), font=big, fill=INK, anchor="ls")
    d.text((78 + d.textlength(ordinal(place), font=big) + 26, 330), f"of {of}", font=font(40, 500), fill=INK2, anchor="ls")
    f44 = font(44, 600)
    d.text((84, 410), division, font=f44, fill=INK, anchor="ls")
    x = 84 + d.textlength(division, font=f44)
    if zone == "up":
        d.text((x, 410), f"  ·  in the promotion places to {above}", font=font(32, 500), fill=UP, anchor="ls")
    elif zone == "down":
        d.text((x, 410), f"  ·  in the relegation places to {below}", font=font(32, 500), fill=DOWN, anchor="ls")
    d.text((84, H - 60), "This week's table  ·  andramarkets.com/leagues", font=font(28, 400), fill=INK2, anchor="ls")
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "JPEG", quality=86, optimize=True)
