"""What the live pages open with, from .cache/live/live.json (tools/live_data.py): Live Markets' own files
(live-markets/data.js and candles.js), the homepage's tape and the coins of Crypto's map. The pages then ask the
site's API for the prices in view (assets/live-core.js, worker/src/markets.js).

The logos are sheets of images kept in the repository, assets/logos (tools/logos_js/sheets.js), and
data/logo_sheets.json says where each one is.
"""
import datetime as dt
import functools
import hashlib
import html
import json

ORDER = {"us": 0, "europe": 1, "asia": 2}


def read(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


@functools.lru_cache(1)
def _load(root):
    return read(root / "data" / "live_markets.json"), read(root / ".cache" / "live" / "live.json"), read(root / "data" / "logo_sheets.json")


def load(site):
    """(the fixed symbols, the prices, where each logo is)."""
    return _load(site.ROOT)


def dumps(x):
    return json.dumps(x, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")


def name_of(cfg, s):
    return cfg["names"].get(s, s)


def tape(site, key):
    """The seed of a tape: its symbols with their names, and their last prices."""
    cfg, live, _ = load(site)
    q = live.get("q") or {}
    return {"s": [[s, name_of(cfg, s)] for s in cfg[key] if s in q], "q": {s: q[s] for s in cfg[key] if s in q}}


def tape_html(site, key, defer=False):
    # nothing of it is text to translate: names and figures, set in the reader's format by assets/i18n.js
    return (f'<div class="lt{"" if defer else " lt--page"}" data-live-tape="lt-{key}" data-live-api="{html.escape(site.PROFILE_API)}"{" data-defer" if defer else ""} role="group" aria-label="Live quotes"></div>'
            f'<script type="application/json" id="lt-{key}">{dumps(tape(site, key))}</script>')


def sheets(site, names):
    """The address of each sheet used from the site's root, with its version; the scripts put the page's way there before it."""
    return [f"assets/logos/{n}.webp?v={site.ver(f'logos/{n}.webp')}" for n in names]


def logos(site, wanted):
    _, _, where = load(site)
    used = {s: where[s] for s in wanted if s in where and (site.ROOT / "assets" / "logos" / f"{where[s][0]}.webp").exists()}
    names = sorted({v[0] for v in used.values()})
    return sheets(site, names), {s: [names.index(v[0]), *v[1:]] for s, v in used.items()}


def coins(site, base):
    """[id, symbol, name, market value in billions, the same in words, price, change over 24 hours, Yahoo's symbol, address]."""
    d = read(site.ROOT / ".cache" / "crypto" / "crypto.json")
    if not site.CRYPTO_PUBLIC:
        return []
    match = load(site)[1].get("coins") or {}
    q = load(site)[1].get("q") or {}
    return [[c["id"], c["symbol"].upper(), c["name"], round(c["cap"] / 1e9, 3), site.money(c["cap"]), c["price"], round(c.get("day") or 0, 2),
             match.get(c["id"]) if match.get(c["id"]) in q else None, f"{base}crypto/{c['id']}/"] for c in d.get("coins") or [] if c.get("cap") and c.get("price")]


def line(c):
    """A session's line as letters: only its shape is drawn."""
    if len(c) < 2:
        return ""
    lo, hi = min(c), max(c)
    return "".join(chr(48 + round((v - lo) / ((hi - lo) or 1) * 74)) for v in c).replace("\\", "]")


def script(out, var, data):
    raw = f"window.{var}={dumps(data)};\n".encode("utf-8")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(raw)
    return hashlib.sha1(raw).hexdigest()[:10]


def world(site):
    """Each economy's figures for the map: {ISO: {n: name, gdp: [value, when], ...}}."""
    w = site.load_world()
    if not w:
        return None
    names = {m[0]: m[1] for m in site.WORLD_MARKETS}
    out = {}
    for iso, f in w["figures"].items():
        r = {k: [round(f[k]["v"], 2), site.world_when(f[k])] for k in ("gdp", "cpi", "unemp", "y10") if k in f and f[k].get("v") is not None}
        if r:
            out[iso] = {"n": names.get(iso, iso), **r}
    return out


@functools.lru_cache(1)
def outlines(path):
    """The countries of assets/earth-geo.js flat on a 720 by 310 map, as SVG paths."""
    src = path.read_text(encoding="utf-8")
    geo = json.loads(src[src.index("{"):src.rindex("}") + 1])

    def flat(ring):
        pts = []
        for x, y in zip(ring[0::2], ring[1::2]):
            a = (round((x + 180) * 2), round((84 - y) * 2.15))
            if pts and abs(a[0] - pts[-1][0]) > 300:
                return []
            if not pts or a != pts[-1]:
                pts.append(a)
        return pts

    out = {}
    for iso, rings in geo["c"].items():
        p = ""
        for r in rings:
            xs, ys = r[0::2], r[1::2]
            if (max(xs) - min(xs)) * (max(ys) - min(ys)) < .8 or max(ys) < -58:
                continue
            q = flat(r)
            if len(q) > 3:
                p += "M" + "L".join("%d %d" % a for a in q) + "z"
        if p:
            out[iso] = p
    border = ""
    b = geo["b"]
    for r in b if isinstance(b, list) else [z for v in b.values() for z in v]:
        xs, ys = r[0::2], r[1::2]
        if len(xs) < 4 or max(ys) < -58 or (max(xs) - min(xs)) + (max(ys) - min(ys)) < 1.6:
            continue
        q = flat(r)
        if len(q) > 2:
            border += "M" + "L".join("%d %d" % a for a in q)
    out["_b"] = border
    return out


def write(site):
    """live-markets/data.js, candles.js and map.js. Returns their versions, or None when there are no prices."""
    cfg, live, _ = load(site)
    folder = site.OUT / "live-markets"
    q = live.get("q") or {}
    if not q:
        for n in ("data.js", "candles.js", "map.js"):
            (folder / n).unlink(missing_ok=True)
        return None
    at, base = live["at"], "../"
    fixed = [s for s in dict.fromkeys([*cfg["minis"], *cfg["watch"], *cfg["tape"], *(s for g in cfg["quotes"].values() for s in g)]) if s in q]
    data = site.load_companies()
    rows, secs = [], []
    for t in data["order"] if data else []:
        rec = data["co"][t]
        if t not in q:
            continue
        m = site.co_metrics(rec)
        usd = m["mcap_usd"] or rec.get("cap")
        if not usd:
            continue
        sec = site.SHORT_SECTOR.get(rec["sector"], rec["sector"])
        if sec not in secs:
            secs.append(sec)
        slug = site.co_slug(t)
        plain = t.lower().replace(".", "-").replace("&", "-")
        rows.append([t, html.unescape(site.co_name(rec)), ORDER.get(rec["market"], 0), secs.index(sec), float(f"{usd / 1e9:.4g}"), site.money(usd),
                     f'{m["pe"]:.1f}x' if m["pe"] else "", *([slug] if slug != plain else [])])
    rows.sort(key=lambda r: -r[4])
    movers = {k: [r for r in v if r["s"] in q] for k, v in (live.get("movers") or {}).items()}
    full = dict.fromkeys([*fixed, *(r["s"] for v in movers.values() for r in v)])
    short = {r[0]: [q[r[0]]["p"], q[r[0]]["pv"], q[r[0]].get("v") or 0, max(0, round((at - (q[r[0]].get("t") or at)) / 60)), line(q[r[0]].get("c") or [])]
             for r in rows if r[0] not in full}
    cr = coins(site, base)
    for c in cr:
        if c[7]:
            full[c[7]] = None
    sh, where = logos(site, [*(r[0] for r in rows), *full, *("coin:" + c[0] for c in cr)])
    bars = script(folder / "candles.js", "ANDRA_BARS", live.get("candles") or {})
    geo = site.ROOT / "assets" / "earth-geo.js"
    maps = script(folder / "map.js", "ANDRA_MAP", outlines(geo)) if geo.exists() else ""
    v = script(folder / "data.js", "ANDRA_LIVE", {
        "at": at, "names": cfg["names"], "also": cfg["also"], "minis": cfg["minis"], "watch": cfg["watch"], "quotes": cfg["quotes"], "q": {s: q[s] for s in full}, "z": short,
        "sec": secs, "co": rows, "coins": cr, "movers": movers, "news": live.get("news") or [], "world": world(site), "sheets": sh, "logos": where,
        "bars": f"live-markets/candles.js?v={bars}"})
    return v, maps


def when(site):
    t = dt.datetime.fromtimestamp(load(site)[1].get("at") or 0, dt.timezone.utc)
    return f"{t.day} {t:%b, %H:%M} UTC"
