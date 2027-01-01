"""Market Map (market-map/; owner-approved mocks, 25 and 26 Dec 2026: docs/proposals/market-map-2.html and market-map-3-src/): the ports, mines, refineries,
pipelines, exchanges and sea routes that move markets, over satellite imagery, in the Markets group.

The places and lines are kept in data/market-map/ (its README says where each comes from and when). What moves comes from the
caches the rest of the site already reads: the transits of the 28 chokepoints and the ships from Hedge Fund Data's Ships, and
commodity prices from the dashboards, the listed owners' last close from the company pages, the earthquakes, storms and
volcanoes of Now (tools/events_data.py) and the heat seen from space (tools/orbit_data.py). Without them the page still opens: a strait then says "Data pending" and a price is left out.

The figures go out as scripts beside the page (the site publishes no data files): data.js comes with it, and lines.js, net.js, ships.js,
world.js and heat.js when they are first needed, and cams.js and camw.js (the cameras: tools/cams_data.py keeps where they are,
and each picture or stream is asked of its own source by the reader's browser) when Cameras is first opened. assets/market-map.js draws them with MapLibre, the maps' own copy (assets/hf/vendor/).
"""
import datetime as dt
import hashlib
import html
import json

import page_hedgefund as hf

SLUG = "market-map"
PRICES = ("Brent crude", "WTI crude", "Natural gas", "Gold", "Silver", "Copper", "Wheat", "Corn")
# The reports the straits' cards open (data/reports/index.json).
REPORTS = ("2026-190-shipping-still-at-war", "2026-146-oil-at-95", "2026-83-oil-shocks-compared", "2026-66-oil-gulf", "2026-188-food-and-farm")
FRESH = 24  # hours: an older copy of the events or of the heat is left out, not shown as now
NOW = '<span class="bd n"></span>'
CLOSE = '<svg viewBox="0 0 14 14"><path d="M1 1l12 12M13 1L1 13"/></svg>'
CHEVRON = '<svg class="c" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4"/></svg>'


def read(site, name):
    return json.loads((site.ROOT / "data" / SLUG / name).read_text(encoding="utf-8"))


def straits(ships):
    """The chokepoints' daily transits, cut at the last day any of them has: (first day, days, chokepoints)."""
    pw = ships["PW"]
    n = pw["n"]
    while n > 1 and all(c["t"][n - 1] is None for c in pw["cp"]):
        n -= 1
    return pw["dates"][0], n, [{"name": c["name"], "lat": c["lat"], "lon": c["lon"], "t": c["t"][:n], "tk": c["tk"][:n]} for c in pw["cp"]]


def prices(site, first, n):
    """Each commodity's price on every one of those days, its last one carried over days without a session."""
    rec = (site.load_dash_data() or {}).get("commodities") or {}
    detail = rec.get("detail") or {}
    days = [(first + dt.timedelta(i)).isoformat() for i in range(n)]
    out = {}
    for s in detail.get("series") or []:
        if s.get("name") not in PRICES:
            continue
        got = dict(zip(detail["dates"], s["values"]))
        v = next((got[d] for d in sorted(got, reverse=True) if d < days[0] and got[d] is not None), None)
        row = []
        for d in days:
            v = got.get(d) if got.get(d) is not None else v
            row.append(v)
        if row[0] is not None:
            out[s["name"]] = row
    return out


def fresh(copy):
    """The copy, if it was fetched in the last day."""
    try:
        at = dt.datetime.strptime(copy["fetched"], "%Y-%m-%dT%H:%M:%SZ")
    except (TypeError, KeyError, ValueError):
        return None
    return copy if dt.datetime.now(dt.timezone.utc).replace(tzinfo=None) - at < dt.timedelta(hours=FRESH) else None


def owners(site):
    """The listed owners: name, ticker, how the sources write them, and the last close where the site has a page for them."""
    data = site.load_companies()
    known = {site.co_slug(t): data["co"][t] for t in data["order"]} if data else {}
    out = {}
    for slug, (name, ticker, pattern) in read(site, "owners.json").items():
        rec, px, move = known.get(slug), "", ""
        if rec:
            m = site.co_metrics(rec)
            px, move = site.price_txt(m["price"], rec.get("currency") or "USD"), site.signed(m["chg_pct"], 2, "%")
        out[slug] = [name, ticker, pattern, px, move, 1 if rec else 0]
    return out


def cameras(site):
    """Where the cameras are, by source; Windy's, many more, apart. Without the cache, the streams placed by hand, unchecked."""
    src = (hf.cache(site, "cams.json") or {}).get("src") or {}
    rows = {k: v["cams"] for k, v in src.items() if v.get("cams")}
    if "yt" not in rows:
        rows["yt"] = [[c["p"][0], c["p"][1], c["n"], c["id"], c["k"], c["by"]] for c in read(site, "cams.json")["yt"]]
    return {k: v for k, v in rows.items() if k != "windy"}, rows.get("windy")


def script(site, name, var, data):
    raw = (f"window.{var}=" + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n").encode("utf-8")
    folder = site.OUT / SLUG
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_bytes(raw)
    return f"{name}?v={hashlib.sha1(raw).hexdigest()[:10]}"


def pages(site):
    ships = hf.ships(site)
    if ships:
        first, n, cp = straits(ships)
    else:
        first, n, cp = "2026-01-01", 1, [{**c, "t": [], "tk": []} for c in read(site, "straits.json")]
    day0 = dt.date.fromisoformat(first)
    last = day0 + dt.timedelta(n - 1)
    index = {r["slug"]: r for r in json.loads((site.ROOT / "data" / "reports" / "index.json").read_text(encoding="utf-8"))["reports"]}
    lines = read(site, "lines.json")
    late = {"lines": script(site, "lines.js", "MMLINES", lines), "net": script(site, "net.js", "MMNET", read(site, "net.json"))}
    counts = {k: len(v) for k, v in lines.items()}
    if ships:
        ais = ships["AIS"]
        at = dt.datetime.strptime(ais["sampled"], "%Y-%m-%dT%H:%M:%SZ")
        late["ships"] = script(site, "ships.js", "MMSHIPS", {"at": f"{at.day} {at:%b %Y}, {at:%H:%M} UTC", "v": [v[:8] for v in ais["v"]]})
        counts["ship"] = len(ais["v"])
    # What each country sells and its borders are half of the figures, so they come when a country is first needed.
    ct = read(site, "countries.json")
    late["world"] = script(site, "world.js", "MMWORLD", {
        "ct": {k: {x: c[x] for x in ("x", "d", "g") if x in c} for k, c in ct["countries"].items()}, "dep": read(site, "trade.json")})
    heat = fresh((hf.cache(site, "orbit.json") or {}).get("thermal"))
    if heat:
        late["heat"] = script(site, "heat.js", "MMHEAT", [[p[0], p[1], round(p[2])] for p in heat["points"]])
    cams, windy = cameras(site)
    late["cams"] = script(site, "cams.js", "MMCAMS", cams)
    if windy:
        late["camw"] = script(site, "camw.js", "MMCAMW", windy)
    now = hf.cache(site, "events.json") or {}
    events = [{k: v for k, v in e.items() if k not in ("id", "r")} for part in ("quakes", "storms") if fresh(now.get(part)) for e in now[part]["events"]]
    back = read(site, "wayback.json")
    data = script(site, "data.js", "MMDATA", {
        "d0": first, "n": n, "last": f"{last.day} {last:%b}", "cp": cp, "px": prices(site, day0, n) if ships else {},
        "rep": {k: [index[k]["title"], f'{(d := dt.date.fromisoformat(index[k]["date"])).day} {d:%b %Y}'] for k in REPORTS if k in index},
        "places": read(site, "places.json"), "sea": read(site, "sea.json"), "cnt": counts, "late": late,
        "ev": events, "iso": ct["names"], "ct": {k: [c["n"], c.get("t")] for k, c in ct["countries"].items()}, "co": owners(site),
        "wb": back["releases"], "tm": back["then"], "cam": {**{k: len(v) for k, v in cams.items()}, **({"windy": len(windy)} if windy else {})},
        "img": {k: f"../assets/map-{k}.{x}?v={site.ver(f'map-{k}.{x}')}" for k, x in (("world", "jpg"), ("lanes", "webp"))}})
    buttons = "".join(f'<button type="button" data-d="{k}" aria-expanded="false"><span>{t}</span>{CHEVRON if k != "n" else NOW}</button>'
                      for k, t in (("n", "Now"), ("p", "Portfolio"), ("m", "Market"), ("l", "Layers"), ("s", "Sea"), ("e", "Explore"), ("c", "Cameras")))
    body = f"""<main id="main" class="mm" data-league-api="{html.escape(site.SUPABASE_URL)}" data-league-key="{html.escape(site.SUPABASE_KEY)}">
<div class="map" id="mm-map"></div>
<p class="no">This map needs WebGL, which this browser has switched off.</p>
<div class="bar gl"><h1>Market Map</h1><label class="sr"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l4 4"/></svg><input id="mm-q" type="search" placeholder="Search" aria-label="Search a place, a company or a country" autocomplete="off"></label>{buttons}</div>
<div class="dd gl" id="mm-dd"></div><aside class="cd gl" id="mm-cd" aria-live="polite"></aside>
<div class="zm gl"><button type="button" data-z="1" aria-label="Zoom in"><svg viewBox="0 0 16 16"><path d="M8 2v12M2 8h12"/></svg></button><button type="button" data-z="-1" aria-label="Zoom out"><svg viewBox="0 0 16 16"><path d="M2 8h12"/></svg></button><button type="button" data-z="0" aria-label="The whole world"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c-4 4-4 8 0 12M8 2c4 4 4 8 0 12"/></svg></button>
<button type="button" id="mm-ms" data-d="d" aria-label="Measure a distance" title="Measure a distance" aria-pressed="false"><svg viewBox="0 0 16 16"><path d="M1.500 11L11 1.500 14.500 5 5 14.500zM4 8.500l1.500 1.500M6.500 6l1.500 1.500M9 3.500L10.500 5"/></svg></button><button type="button" id="mm-sv" aria-label="Save as an image" title="Save as an image"><svg viewBox="0 0 16 16"><path d="M8 2v8M4.500 7L8 10.500 11.500 7M2.500 13.500h11"/></svg></button></div>
<div class="ft"><div translate="no"><span id="mm-sl"></span><div class="sc" id="mm-sc"></div></div><span id="mm-ll" class="n" translate="no"></span><span class="a">Imagery: {html.escape(hf.tiles()["att"].replace("Imagery ", ""))}</span></div>
<div class="tip gl" id="mm-tip" translate="no"></div>
<div class="rp tm gl" id="mm-tm"><button type="button" class="pl" aria-label="Play"></button><div class="t"><p class="n"><span id="mm-tn" translate="no"></span><span id="mm-td" data-i18n-run></span></p><input type="range" id="mm-tr" min="0" value="0" aria-label="Photograph"><p class="y n"><span id="mm-ta" data-i18n-run></span><span id="mm-tz" data-i18n-run></span></p></div><button type="button" class="x2" aria-label="Close">{CLOSE}</button></div>
<div class="pill gl" id="mm-pl"></div><div class="st-c gl" id="mm-st" aria-live="polite"></div>
<div class="rp gl" id="mm-rp"><button type="button" class="pl" aria-label="Play"></button><div class="t"><p class="n"><span id="mm-rd" data-i18n-run></span><span id="mm-rh" data-i18n-run></span><span id="mm-rb2" data-i18n-run></span></p><input type="range" id="mm-rr" min="6" value="6" aria-label="Day"></div><button type="button" class="x2" aria-label="Close">{CLOSE}</button></div>
<div class="ms-b gl" id="mm-mb"><span id="mm-mt"></span><button type="button" id="mm-mc">Clear</button></div>
</main>"""
    v = site.ver
    head = (f'\n<link rel="stylesheet" href="../assets/hf/vendor/maplibre-gl.css?v={v("hf/vendor/maplibre-gl.css")}">'
            f'<link rel="stylesheet" href="../assets/market-map.css?v={v("market-map.css")}">'
            f'\n<meta name="hf-tiles" content="{html.escape(json.dumps(hf.tiles(), separators=(",", ":")), quote=True)}">'
            f'\n<script src="{data}" defer></script>')
    return {f"{SLUG}/": site.shell(
        title="Market Map: Andra Markets",
        desc="The ports, mines, refineries, pipelines, exchanges and sea routes that move markets, on a satellite map, with what is happening near them now, what each country sells and what the world would lose without it.",
        body=body, home="../", base="../", path=f"{SLUG}/", footer=False, head=head, scripts=("hf/vendor/maplibre-gl.js", "league-api.js", "market-map.js"))}
