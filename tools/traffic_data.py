#!/usr/bin/env python3
"""Fetch the world's ship traffic of one day: the background of Ships (Hedge Fund Data).

Run by .github/workflows/hedgefund-data.yml. Writes, in the Actions cache (never committed):

    .cache/hf/traffic.json      schema "andra.traffic/1"
        day     the day shown. Global Fishing Watch publishes about four days late.
        cols    cells round the world (each about 0.2 degrees).
        rows    [latitude, cells]: west to east, a number is that many empty cells and a letter one
                cell, from "a" (little traffic) to "i" (the busiest 0.5%), on a logarithmic scale.

Source: AIS vessel presence, every kind of vessel, from Global Fishing Watch's 4Wings API: satellites and
receivers on land, so it reaches the open ocean. It is a grid of activity: no vessel can be told from it.
Its licence is CC BY-NC 4.0: free for a website without income, with "Powered by Global Fishing Watch"
beside the map. Ask them before the site charges or carries advertising, or drop the layer.

One fetch a day (273 small tiles). A failure keeps the last good copy with its own date.

    python3 tools/traffic_data.py [--force]

Environment:
    GFW_API_TOKEN   Global Fishing Watch API token (repository secret). Without it nothing is fetched.
"""
import datetime as dt
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dashboard_data import log  # noqa: E402

CACHE = Path(__file__).resolve().parent.parent / ".cache" / "hf" / "traffic.json"
SCHEMA = "andra.traffic/1"
API = "https://gateway.api.globalfishingwatch.org/v3/4wings/tile/heatmap/"
Z, SIDE = 4, 113  # tiles of zoom 4 are cut in 113 columns: cells of 0.2 degrees
LAG = 4           # days back: a day is complete by then (checked on 26 Dec 2026)
MIN_CELLS = 50_000


def tile(key, day, x, y, z=Z, end=None):
    q = urllib.parse.urlencode({"format": "MVT", "interval": "DAY", "temporal-aggregation": "true", "datasets[0]": "public-global-presence:latest",
                                "date-range": f"{day},{end or day + dt.timedelta(days=1)}"})
    req = urllib.request.Request(f"{API}{z}/{x}/{y}?{q}", headers={"Authorization": f"Bearer {key}", "User-Agent": "AndraMarketsSite/1.0"})
    for wait in (3, 8, 20, None):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return b""  # "Tile empty": land, or ice
            if wait is None or e.code not in (429, 500, 502, 503, 504):
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if wait is None:
                raise
        time.sleep(wait)


# A vector tile is a protocol buffer: these few lines read what this one holds. ------
def fields(b):
    i = 0
    def varint():
        nonlocal i
        n = s = 0
        while True:
            c = b[i]
            i += 1
            n |= (c & 127) << s
            s += 7
            if c < 128:
                return n
    while i < len(b):
        k = varint()
        w = k & 7
        if w == 0:
            v = varint()
        else:
            n = {1: 8, 5: 4}.get(w) or varint()
            v = b[i:i + n]
            i += n
        yield k >> 3, w, v


def packed(b):
    out, n, s = [], 0, 0
    for c in b:
        n |= (c & 127) << s
        s += 7
        if c < 128:
            out.append(n)
            n = s = 0
    return out


def number(b):
    import struct
    for f, w, v in fields(b):
        if f == 2:
            return struct.unpack("<f", v)[0]
        if f == 3:
            return struct.unpack("<d", v)[0]
        if f in (4, 5):
            return v
        if f == 6:
            return (v >> 1) ^ -(v & 1)
    return None


def cells(data):
    """(column, top, bottom, count) of each cell of a tile; top and bottom as a share of its height."""
    zz = lambda n: (n >> 1) ^ -(n & 1)
    for f, _, layer in fields(data):
        if f != 3:
            continue
        keys, vals, feats, extent = [], [], [], 4096
        for g, _, v in fields(layer):
            if g == 3:
                keys.append(v.decode())
            elif g == 4:
                vals.append(number(v))
            elif g == 5:
                extent = v
            elif g == 2:
                feats.append(v)
        for ft in feats:
            tags = geom = ()
            for g, _, v in fields(ft):
                if g == 2:
                    tags = packed(v)
                elif g == 4:
                    geom = packed(v)
            prop = {keys[a]: vals[b] for a, b in zip(tags[::2], tags[1::2])}
            # one rectangle: a move, three lines and a close
            x = y = i = 0
            ys = []
            while i < len(geom):
                op, n = geom[i] & 7, geom[i] >> 3
                i += 1
                if op == 7:
                    continue
                for _ in range(n):
                    x += zz(geom[i])
                    y += zz(geom[i + 1])
                    i += 2
                    ys.append(y)
            yield int(prop["cell"]) % SIDE, min(ys) / extent, max(ys) / extent, prop["count"]


def lat(y):
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y))))


def grid(tiles):
    """{latitude: {column: count}} from {(x, y): tile}."""
    out = {}
    for (x, y), data in tiles.items():
        for col, a, b, n in cells(data):
            row = round(lat((y + (a + b) / 2) / 2 ** Z), 1)
            out.setdefault(row, {})
            c = x * SIDE + col
            out[row][c] = max(n, out[row].get(c, 0))
    return out


def encode(g):
    every = sorted(n for r in g.values() for n in r.values())
    top = math.log(max(every[int(len(every) * .995)], 10))
    rows = []
    for la in sorted(g, reverse=True):
        s, last = "", -1
        for c in sorted(g[la]):
            if g[la][c] < 2:
                continue  # heard once in the day: noise
            gap = c - last - 1
            s += (str(gap) if gap else "") + "abcdefghi"[min(8, int(math.log(g[la][c]) / top * 9))]
            last = c
        if s:
            rows.append([la, s])
    return rows


def main():
    key = os.environ.get("GFW_API_TOKEN", "").strip()
    try:
        old = json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        old = {}
    day = dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=LAG)
    if not key:
        log("GFW_API_TOKEN is not set: the world's ship traffic keeps its last copy", "warning")
        return
    if old.get("schema") == SCHEMA and old.get("day", "") >= day.isoformat() and "--force" not in sys.argv:
        log(f"World ship traffic: {old['day']} is already here")
        return
    try:
        xy = [(x, y) for x in range(2 ** Z) for y in range(2 ** Z)]
        with ThreadPoolExecutor(6) as ex:
            tiles = dict(zip(xy, ex.map(lambda p: tile(key, day, *p), xy)))
        rows = encode(grid(tiles))
        n = sum(ch.isalpha() for _, s in rows for ch in s)
        if n < MIN_CELLS:
            raise ValueError(f"only {n} cells")
    except Exception as e:
        log(f"World ship traffic failed ({type(e).__name__}: {e}); keeping {old.get('day') or 'nothing'}", "warning")
        return
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    tmp = CACHE.with_suffix(".tmp")
    tmp.write_text(json.dumps({"schema": SCHEMA, "day": day.isoformat(), "cols": 2 ** Z * SIDE, "rows": rows}, separators=(",", ":")), encoding="utf-8")
    tmp.replace(CACHE)
    log(f"World ship traffic: {day}, {n:,} cells, {CACHE.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
