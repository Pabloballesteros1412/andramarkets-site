"""Your watchlist (watchlist/; owner-approved mock, 20 Dec 2026: docs/proposals/watchlist.html).

The companies and indicators a reader follows, kept in their account (the table watchlist,
docs/watchlist.sql, through assets/league-api.js). The page draws the companies, held in equal
parts, as one line of light against the S&P 500, and lists every row with its last 30 days, its
close or level and its moves over the day, a month and the year to date.

What the page can offer is written by the build to assets/watchlist-data.js (a .js file because
the deploy refuses JSON), read only by this page:
  companies  every company the risk tool covers: symbol, name, sector, currency, latest close, its
             page and the number of the file its prices are in. Prices are rebuilt in the browser
             from daily returns and that close. The returns of the last thirteen months are split
             into assets/wl-p-<n>.js, FILES small files, so a reader downloads the few that hold
             their companies and never a whole market (assets/lab-risk-us.js alone is 4.6 MB).
  ind        the series of the dashboards (.cache/dashboards/tiles.json): indices, sectors,
             currencies, commodities, volatility, credit spreads and inflation, the last year
             and a half of each, with its source and its dashboard.
Company pages carry the button that adds one (assets/watchlist-btn.js).
"""
import datetime as dt
import json
import re
import zlib

import dashboard_data as dd

# What each dashboard gives the watchlist: (dashboard key, group, unit, source). unit says how a move
# is written: pct (a change in percent), bp (a level in percent whose move is in basis points), pt
# (a monthly rate in percent whose move is in points, on the month before).
SETS = (
    ("global_indices", "Indices", "pct", "Yahoo Finance"),
    ("sector_heatmap", "Sectors", "pct", "Yahoo Finance, sector ETFs"),
    ("fx_majors", "Currencies", "pct", "Yahoo Finance"),
    ("commodities", "Commodities", "pct", "Front month, Yahoo Finance"),
    ("vol_term", "Volatility", "pct", "Cboe, Yahoo Finance"),
    ("credit_spreads", "Credit", "bp", "ICE BofA, FRED"),
    ("inflation_labour", "Macro", "pt", "BLS, FRED"),
)
KEEP_DAYS = 290  # weekdays kept of a daily series: a year to date and a year back, with room
KEEP_MONTHS = 26
FILES = 128  # the companies' returns, in this many files (about 23 companies each)
# Exchanges Yahoo quotes in a hundredth of the currency (pence, cents, agorot): the close is divided.
HUNDREDTHS = ((".L", "GBP"), (".JO", "ZAR"), (".TA", "ILS"))

COVERED = set()  # the companies the watchlist offers, set by page(): their pages carry the button

VOL_NAMES = {"9D": ("VIX 9-day", "^VIX9D"), "1M": ("VIX", "^VIX"), "3M": ("VIX 3-month", "^VIX3M"), "6M": ("VIX 6-month", "^VIX6M"),
             "VIX 1-day": ("VIX 1-day", "^VIX1D"), "VVIX": ("VVIX", "^VVIX")}


def pair(sym):
    """EUR/USD for EURUSD=X, USD/JPY for JPY=X; None for anything else."""
    if not sym.endswith("=X"):
        return None
    s = sym[:-2]
    return f"{s[:3]}/{s[3:]}" if len(s) == 6 else f"USD/{s}"


def names_of(key):
    """{dashboard series name: (watchlist name, symbol)} where the dashboard's name is not enough."""
    if key == "sector_heatmap":
        return {n: (f"{n} sector ({s})", s) for s, n in dd.SECTORS} | {"S&P 500 (SPY)": ("S&P 500 ETF (SPY)", "SPY")}
    if key == "fx_majors":
        # the rate as it is quoted, with the currency's name: "EUR/USD (Euro)", "USD/JPY (Japanese yen)"
        return {n: (f"{pair(s)} ({n})" if pair(s) else n, s) for s, n, *_ in dd.FX + dd.FX_MORE}
    if key == "global_indices":
        return {n: (n, s) for s, n in dd.INDICES + dd.INDICES_MORE}
    if key == "credit_spreads":  # the dashboard's lines are all spreads over Treasuries
        return {"High yield": ("US high yield spread", ""), "Investment grade": ("US investment grade spread", "")} \
            | {n: (f"{n} spread", "") for _, n in dd.CREDIT_MORE}
    if key == "vol_term":
        return VOL_NAMES
    return {}


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def indicators(site, dash):
    """Every series the watchlist can offer, from the dashboards' records, and the dates each
    dashboard's series share: ([series], {dashboard: [dates]})."""
    out, seen, days = [], set(), {}
    for key, group, unit, source in SETS:
        rec = dash.get(key) or {}
        det = rec.get("detail") or {}
        page = f"dashboards/{site.DASH_PAGES[key][0]}/"
        rename = names_of(key)
        if key == "inflation_labour":
            dates = det.get("dates") or []
            series = [{"name": m["name"] + ", year on year", "values": m["values"]} for m in det.get("measures") or []]
            if det.get("unrate"):
                series.append({"name": "Unemployment rate", "values": det["unrate"]})
            keep = KEEP_MONTHS
        else:
            hist = det.get("hist") if key in ("global_indices", "sector_heatmap", "fx_majors", "vol_term") else det
            hist = hist or {}
            dates, series, keep = hist.get("dates") or [], hist.get("series") or [], KEEP_DAYS
        if not dates:
            continue
        for s in series:
            name = str(s.get("name") or "")
            if not name or name.startswith("VIX less"):
                continue  # a difference between two series moves in points, not in percent
            label, sym = rename.get(name, (name, ""))
            vals = list(s.get("values") or [])[-keep:]
            ds = dates[-keep:]
            have = sum(v is not None for v in vals)
            if have < (13 if unit == "pt" else 25):
                continue
            ident = f"{key.split('_')[0]}:{slug(sym or name)}"[:40]
            if ident in seen:
                continue
            seen.add(ident)
            nums = [v for v in vals if v is not None]
            dec = 4 if key == "fx_majors" and max(nums) < 20 else 2 if max(nums) < 1000 else 1
            if unit == "pt":
                dec = 1
            item = {"id": ident, "n": label, "g": group, "src": source, "u": unit, "h": page, "dp": dec,
                    "dk": key, "v": [None if v is None else round(v, dec + 2) for v in vals]}
            if unit != "pct":
                item["lv"] = "%"
            if unit == "pt":
                item["mo"] = 1
            days[key] = ds
            out.append(item)
    return out, days


def data(site, risk, dash):
    """The watchlist's offer, or None when the companies' returns are not there."""
    pf = site.pf_data(risk)
    if not pf:
        return None
    last, axis, series = risk["_last"], risk["_axis"], risk["_series"]
    if site.PF_BENCH not in series:
        return None
    cut = max(0, len(axis) - KEEP_DAYS)

    def recent(sym):
        r = series[sym].split(",")
        return ",".join((r + [""] * (len(axis) - len(r)))[cut:]).rstrip(",")

    try:
        pages = set(json.loads(site.CO_DATA.read_text(encoding="utf-8")).get("companies") or {})
    except (OSError, ValueError):
        pages = set()
    companies, files = [], [{} for _ in range(FILES)]
    for c in pf["companies"]:
        s = c["s"]
        if s not in last or s not in series:
            continue
        n = zlib.crc32(s.encode()) % FILES
        close = last[s] / 100 if any(s.endswith(x) and c["u"] == u for x, u in HUNDREDTHS) else last[s]
        row = {"s": s, "n": site.co_name({"ticker": s, "name": c["n"]}), "k": c["k"], "u": c["u"], "l": round(close, 4), "f": n}
        if s in pages:
            row["h"] = f"companies/{site.co_slug(s)}/"
        companies.append(row)
        files[n][s] = recent(s)
    if not companies:
        return None
    ind, days = indicators(site, dash)
    return {"asof": risk["asof"], "start": axis[cut], "bench": recent(site.PF_BENCH),
            "companies": companies, "ind": ind, "days": days, "_files": files}


def write_data(site, payload):
    """The catalogue and the companies' returns; {file: version} is not needed: one ?v= serves them all."""
    head = "// Generated by tools/build_site.py. Do not edit.\n"
    stamp = zlib.crc32(json.dumps(payload["_files"], sort_keys=True).encode())
    for old in (site.OUT / "assets").glob("wl-p-*.js"):
        old.unlink()
    for n, part in enumerate(payload["_files"]):
        if part:
            (site.OUT / "assets" / f"wl-p-{n}.js").write_text(
                f"{head}Object.assign(window.ANDRA_WLP=window.ANDRA_WLP||{{}},{json.dumps(part, separators=(',', ':'))});\n", encoding="utf-8")
    payload = {k: v for k, v in payload.items() if k != "_files"} | {"v": f"{stamp:08x}"}
    name = "watchlist-data.js"
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    (site.OUT / "assets" / name).write_text(f"// Generated by tools/build_site.py. Do not edit.\nwindow.ANDRA_WL={raw};\n", encoding="utf-8")
    return f"{name}?v={site.ver(name)}"


def button(site, sym, name):
    """The company page's button, for a company the watchlist covers; nothing for any other."""
    if sym not in COVERED:
        return ""
    esc = site.esc
    return (f'<button class="btn" type="button" aria-pressed="false" data-wl="{esc(sym)}" data-wl-name="{esc(name)}" '
            f'data-league-api="{esc(site.SUPABASE_URL)}" data-league-key="{esc(site.SUPABASE_KEY)}">Add to watchlist</button>')


def page(site, risk, dash):
    """watchlist/index.html."""
    esc = site.esc
    payload = data(site, risk, dash)
    COVERED.clear()
    if payload:
        COVERED.update(c["s"] for c in payload["companies"])
        src = write_data(site, payload)
        boot = f' data-wl-data="{src}"'
    else:
        boot = ""
    chips = "".join(f'<button type="button" class="chip" aria-pressed="{"true" if n == 126 else "false"}" data-n="{n}">{t}</button>'
                    for n, t in ((22, "1M"), (66, "3M"), (126, "6M"), (252, "1Y")))
    shows = "".join(f'<button type="button" class="chip" data-f="{k}" aria-pressed="{"true" if k == "all" else "false"}">{t} <span class="chip__n" data-c="{k}"></span></button>'
                    for k, t in (("all", "All"), ("co", "Companies"), ("ind", "Indicators")))

    def table(k, first, second, level):
        return f"""<section class="wl-part" data-part="{k}" hidden>
      <h2 class="wl-h">{"Companies" if k == "co" else "Indicators"}</h2>
      <div class="co-tab__wrap">
        <table class="co-tab wl-tab">
          <colgroup><col class="wl-w0"><col class="wl-c1 wl-w1"><col class="wl-c2 wl-w2"><col class="wl-w3"><col class="wl-w4"><col class="wl-c3 wl-w4"><col class="wl-c4 wl-w4"><col class="wl-w5"></colgroup>
          <thead><tr><th scope="col">{first}</th><th scope="col" class="wl-c1">{second}</th><th scope="col" class="num wl-c2">30 days</th><th scope="col" class="num">{level}</th><th scope="col" class="num">Day</th><th scope="col" class="num wl-c3">1M</th><th scope="col" class="num wl-c4">YTD</th><th scope="col" class="num"><span class="visually-hidden">Remove</span></th></tr></thead>
          <tbody data-body="{k}"></tbody>
        </table>
      </div>
    </section>"""

    body = f"""<main id="main" class="page wl" data-base="../" data-league-api="{esc(site.SUPABASE_URL)}" data-league-key="{esc(site.SUPABASE_KEY)}"{boot}>
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Your watchlist</h1>
      <p class="lede">The companies and indicators you follow, at the last close.</p>
    </header>

    <div class="wl-gate" data-wl="out" hidden>
      <p>Your watchlist is kept in your account, so it is there on every device you sign in on.</p>
      <a class="btn" href="../account/">Sign in or create an account</a>
    </div>
    <p class="wl-gate" data-wl="wait" role="status">Opening your watchlist…</p>
    <noscript><p class="wl-gate">Your watchlist needs JavaScript.</p></noscript>

    <div data-wl="in" hidden>
      <section class="wl-sky" aria-labelledby="wl-sky-h" hidden>
        <div class="lens-h"><h2 class="visually-hidden" id="wl-sky-h">Your companies as one line</h2><p class="lens-read wl-read" aria-live="polite"></p><p class="lens-read wl-read2"></p></div>
        <canvas class="wl-cv" role="img" aria-label="Your companies, held in equal parts, against the S&amp;P 500."></canvas>
        <div class="wl-range filters" role="group" aria-label="Period">{chips}</div>
      </section>
      <p class="wl-empty" data-wl="empty" hidden></p>

      <form class="pf-field co-index__search wl-add" role="search">
        {site.icon("magnifying-glass")}
        <input type="search" aria-label="Add a company or an indicator" placeholder="Add a company or an indicator" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="wl-res" aria-autocomplete="list">
        <kbd>Enter</kbd>
      </form>
      <ul class="pf-list wl-res" id="wl-res" role="listbox" aria-label="Companies and indicators" hidden></ul>
      <p class="pf-status wl-note" role="status" aria-live="polite"></p>

      <div class="filters wl-show" role="group" aria-label="Show">{shows}</div>

      {table("co", "Company", "Sector", "Last close")}

      {table("ind", "Indicator", "Source", "Level")}

      <p class="report__src wl-src">Companies from Yahoo Finance, each in the currency it trades in; indices, sectors, currencies, commodities and volatility from Yahoo Finance; spreads and inflation from FRED. Your line holds your companies in equal parts from the first day shown, each in its own currency. A monthly figure shows its month, and its change is on the month before. Up to 50 rows, kept in your account. For information only. Not investment advice.</p>
    </div>
  </div>
</main>"""
    return site.shell(
        title="Your watchlist: Andra Markets",
        desc="The companies and indicators you follow on Andra Markets, kept in your account, at the last close.",
        body=body, home="../", base="../", path="watchlist/", scripts=("league-api.js", "watchlist.js"), index=False,
        head=f'\n<link rel="stylesheet" href="../assets/watchlist.css?v={site.ver("watchlist.css")}">')
