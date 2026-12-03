#!/usr/bin/env python3
"""The share image of a place in the leagues (leagues/s/<division>-<place>/og.jpg), written at build
time by tools/build_site.py: 1200 x 630, on the approved social image's ground and horse (og_note.base).
A static site cannot draw one image per player, so there is one per division and place: the link a
player shares from the Leagues page shows their place and division in the preview. The points and the
name are in the text the player posts, not in the image."""
from PIL import ImageDraw

import og_note

GREEN = (31, 210, 122)


def ordinal(n):
    return f"{n}{'th' if 10 < n % 100 < 14 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def render(division, place, of, zone, out):
    """zone: "up" for a promotion place, "down" for a relegation place, "" otherwise."""
    img = og_note.base()
    d = ImageDraw.Draw(img)
    d.text((72, 168), "Leagues", font=og_note.font(30, 500), fill=og_note.INK2)
    big = og_note.font(210, 800)
    d.text((66, 395), ordinal(place), font=big, fill=og_note.INK, anchor="ls")
    w = d.textlength(ordinal(place), font=big)
    d.text((66 + w + 26, 395), f"of {of}", font=og_note.font(44, 500), fill=og_note.INK2, anchor="ls")
    d.text((72, 470), division, font=og_note.font(56, 700), fill=og_note.INK, anchor="ls")
    line = {"up": "In the promotion places this week", "down": "In the relegation places this week"}.get(zone, "This week's table")
    d.text((72, 545), line, font=og_note.font(28, 450), fill=GREEN if zone == "up" else og_note.DOWN if zone == "down" else og_note.INK2, anchor="ls")
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "JPEG", quality=84, optimize=True)
