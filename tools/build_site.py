#!/usr/bin/env python3
"""Build the Andra Markets site.

Light (default) and dark themes, switched by a header toggle and remembered
per visitor. Writes:

    index.html                 the homepage
    methodology/index.html     methodology (placeholder page)
    reports/index.html         every published close note
    reports/<date>/index.html  one page per close note, rendered from its text
    research/                  the Research Library: weekly reviews and research (data/reports)
    research/pdf/<slug>.pdf    each report's PDF, copied from data/reports/pdf
    interview-prep/            Markets Interview Prep (data/interview_prep.json)
    sources/, legal/, privacy/ data sources, legal notice, privacy and cookies
    contact/                   Contact us: the email address, LinkedIn and TikTok
    dashboards/<slug>/         one page per dashboard (assets/dashboard.js draws the chart)
    calendar/                  the calendar, five weeks (assets/calendar.js: tabs and filters)
    calendar/week/<monday>/    one page per week since the calendar started

    python3 tools/build_site.py

Close notes come from data/notes/*.json, written by tools/import_notes.py.
With none published, the home page keeps its placeholders. The tape shows the
latest note's closing levels. No note PDF or facts file is ever linked: the
site is free, and those downloads are reserved for paid subscribers later. The
Research Library is the exception: its reports are published as their PDFs.

Dashboard tiles draw real figures from .cache/dashboards/tiles.json, written
at deploy time by tools/dashboard_data.py, with their source and date; a tile
without a record shows its source and "Data pending". Lab charts are schematic
shapes, not market data, and labelled "Illustrative". The calendar reads
.cache/calendar/calendar.json, written by tools/calendar_data.py. Follow DESIGN.md.
"""
import base64
import datetime as dt
import hashlib
import html
import json
import math
import os
import random
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nyse  # noqa: E402
from calendar_data import MOVES as CAL_MOVES, SOURCES as CAL_SOURCES  # noqa: E402
from legal_content import LEGAL, LEGAL_UPDATED, PRIVACY, PRIVACY_ANALYTICS, PRIVACY_GA, PRIVACY_UPDATED  # noqa: E402
from world_data import AXES as WORLD_AXES, MARKETS as WORLD_MARKETS  # noqa: E402
import page_chart_of_the_day  # noqa: E402
import page_central_banks  # noqa: E402
import live_page_data  # noqa: E402
import page_live_markets  # noqa: E402
import page_market_map  # noqa: E402
import page_split_screen  # noqa: E402
import page_recession_watch  # noqa: E402
import page_market_history  # noqa: E402
import page_crypto  # noqa: E402

# Crypto is on the site (owner, 28 Nov 2026, with the group's seven sections and its front built). CRYPTO_HIDE=1
# builds without it: no Crypto pages, and the menu, homepage, footer and search leave the group out.
CRYPTO_PUBLIC = os.environ.get("CRYPTO_HIDE") != "1"
import page_interview_simulator  # noqa: E402
import page_firms  # noqa: E402
import page_application_tracker  # noqa: E402
import page_division_test  # noqa: E402
import page_terminal_survey  # noqa: E402
import page_cv_builder  # noqa: E402
import page_hedgefund  # noqa: E402
import i18n  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT
ICONS = ROOT / "assets" / "icons"

# Andra Markets social channels: the footer links to each one with a URL.
# Plain links only: no player or feed is embedded (owner, 30 Oct 2026: the
# Watch section and its TikTok embeds were removed so no third-party cookies
# are set).
LINKEDIN_URL = "https://www.linkedin.com/company/andramarkets/"
TIKTOK_URL = "https://www.tiktok.com/@andramarkets"
YOUTUBE_URL = ""  # No channel yet. Set the URL to bring back the footer link and icon.

SOCIALS = [
    ("LinkedIn", LINKEDIN_URL, "linkedin-logo"),
    ("TikTok", TIKTOK_URL, "tiktok-logo"),
    ("YouTube", YOUTUBE_URL, "youtube-logo"),
]

# The brand's contact address (also in the legal notice and privacy policy, tools/legal_content.py).
# The Contact us page (contact/) gives it with the social channels above (owner, 8 Nov 2026).
CONTACT_EMAIL = "andramarkets@gmail.com"

# Absolute site address, no trailing slash, e.g. "https://andramarkets.com".
# Social cards need it for og:image and canonical links: without it LinkedIn,
# X and WhatsApp show a shared link with no image. Left empty until the site
# has its own domain, so no account name is baked into the pages. Set it with
# the repository variable SITE_URL (Settings, Secrets and variables, Actions,
# Variables); the deploy passes it here.
SITE_URL = os.environ.get("SITE_URL", "").strip().rstrip("/")

# The profile API (worker/, a Cloudflare Worker) that the company pages call for live
# prices, fundamentals and news, with no trailing slash. The address is public
# (every visitor's browser calls it); the vendors' keys live in the Worker,
# never here. The repository variable PROFILE_API overrides it at deploy time.
PROFILE_API = (os.environ.get("PROFILE_API", "").strip()
               or "https://andra-profile-api.pabloballesteros141.workers.dev").rstrip("/")

# The cascades recorder (worker-cascades/, a Cloudflare Worker) that keeps Binance's liquidation
# cascades for Crypto, Liquidations to replay, with no trailing slash. Public, like PROFILE_API;
# the repository variable CASCADES_API overrides it at deploy time.
CASCADES_API = (os.environ.get("CASCADES_API", "").strip()
                or "https://andra-cascades.pabloballesteros141.workers.dev").rstrip("/")

# Accounts (owner, 2 Dec 2026): readers sign in on account/ with a link sent by email. The
# accounts are kept by Supabase Auth (a project in the EU); assets/account.js calls it from
# the browser. Both values are public: the key is the project's publishable key, made to be
# shipped in pages (the secret key is never used by the site and must never be written here).
# The repository variables SUPABASE_URL and SUPABASE_KEY override them at deploy time.
SUPABASE_URL = (os.environ.get("SUPABASE_URL", "").strip()
                or "https://dykflnzntjqfrkiickfl.supabase.co").rstrip("/")
SUPABASE_KEY = (os.environ.get("SUPABASE_KEY", "").strip()
                or "sb_publishable_kztY8CEl3PeBheWcl-69Gw_AqJYFYvk")
# The header's link to account/: "Sign in", or "Your account" once THEME_BOOT has found a session.
ACCOUNT_WORDS = '<span class="acct-out">Sign in</span><span class="acct-in">Your account</span>'

# Cloudflare Web Analytics (owner's choice, 9 Nov 2026): a count of visits that sets no
# cookies and keeps nothing in the visitor's browser, so it needs no consent and the cookie
# notice does not ask about it. The token is public (every page carries it). Set it with the repository variable
# CF_ANALYTICS_TOKEN (Cloudflare: Analytics & Logs, Web Analytics, Add a site); the whole
# snippet Cloudflare shows is accepted too. Without it no page carries the beacon and the
# privacy policy says the site counts nothing (privacy_page()).
_cf = os.environ.get("CF_ANALYTICS_TOKEN", "").strip()
_snippet = re.search(r'"token"\s*:\s*"([^"]*)"', _cf)
_cf = _snippet.group(1).strip() if _snippet else _cf
if _cf and not re.fullmatch(r"[0-9A-Za-z]{16,64}", _cf):
    sys.exit("CF_ANALYTICS_TOKEN is not a Cloudflare Web Analytics token (letters and digits only)")
ANALYTICS_TOKEN = _cf
BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js"
BEACON_REPORT = "https://cloudflareinsights.com"  # where the beacon sends the count (CSP connect-src)

# The cookie notice (owner-approved mock, 2 Dec 2026): assets/consent.js asks on every page
# before anything that may keep another company's cookies is loaded (Google Analytics). GA_ID is the site's Google Analytics property (owner, 2 Dec 2026; "G-..."
# from Google Analytics: Admin, Data streams); the id is public. The repository variable
# GA_ID points the site at another property. With no id at all there is nothing to ask:
# no notice is shown and the privacy policy says so (privacy_sections()).
GA_ID = os.environ.get("GA_ID", "").strip() or "G-WCE2TNGWQR"
if GA_ID and not re.fullmatch(r"G-[A-Z0-9]{4,16}", GA_ID):
    sys.exit("GA_ID is not a Google Analytics measurement id (G- and capital letters and digits)")
GA_SCRIPT = "https://www.googletagmanager.com/gtag/js"
GA_REPORT = "https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com"


# Chart helpers ---------------------------------------------------------------

def fit(series, w, h, pad=8, lo=None, hi=None):
    """Scale one or more series into a shared w x h box."""
    flat = [v for s in series for v in s]
    lo = min(flat) if lo is None else lo
    hi = max(flat) if hi is None else hi
    out = []
    for s in series:
        n = len(s)
        out.append([
            (pad + (w - 2 * pad) * i / (n - 1), pad + (h - 2 * pad) * (1 - (v - lo) / (hi - lo)))
            for i, v in enumerate(s)
        ])
    return out


def d(pts):
    return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)


def grid_lines(w, h, rows):
    return "".join(
        f'<line class="grid-line" x1="0" x2="{w}" y1="{h * i / rows:.1f}" y2="{h * i / rows:.1f}"/>'
        for i in range(1, rows)
    )


def svg(w, h, body, label, stretch=True):
    par = ' preserveAspectRatio="none"' if stretch else ""
    return f'<svg class="chart" viewBox="0 0 {w} {h}" role="img" aria-label="{label}, illustrative, not market data"{par}>{body}</svg>'


W, H = 320, 160  # dashboard tile charts


def c_momentum(w=640, h=260):
    rng = random.Random(4)
    y, vals, regimes, i0 = 0.0, [], [], 0
    for length, drift in [(60, 0.32), (35, -0.45), (70, 0.28), (25, -0.6), (55, 0.35), (55, -0.3)]:
        regimes.append((i0, i0 + length, drift))
        i0 += length
        for _ in range(length):
            y += drift + rng.gauss(0, 0.9)
            vals.append(y)
    pts, = fit([vals], w, h, 10)
    bands = "".join(
        f'<rect class="{"band-up" if dr > 0 else "band-down"}" x="{pts[a][0]:.1f}" y="0" width="{pts[min(b, len(pts) - 1)][0] - pts[a][0]:.1f}" height="{h}"/>'
        for a, b, dr in regimes
    )
    return svg(w, h, bands + grid_lines(w, h, 4) + f'<path class="line" d="{d(pts)}"/>', "Momentum strategy across trending and reversal regimes")


def c_payoff(w=640, h=260):
    # Long call: payoff at expiry (dashed) and value before expiry (solid).
    xs = [i / 99 for i in range(100)]
    k = 0.5
    payoff = [max(0, x - k) for x in xs]
    value = [0.09 * math.log1p(math.exp((x - k) / 0.09)) for x in xs]
    pa, pb = fit([payoff, value], w, h, 12, lo=-0.02, hi=0.55)
    zero = h - 12 - (h - 24) * (0.02 / 0.57)
    return svg(w, h, grid_lines(w, h, 4) + f'<line class="ref" x1="0" x2="{w}" y1="{zero:.1f}" y2="{zero:.1f}"/><path class="dash" d="{d(pa)}"/><path class="line" d="{d(pb)}"/>', "Call option value before expiry against its payoff at expiry")


def c_bond(w=640, h=260):
    # Price of a 10-year 4% annual bond against its yield (solid) and the
    # straight line duration predicts (dashed): convexity in one picture.
    def price(y):
        return sum(4 / (1 + y) ** t for t in range(1, 11)) + 100 / (1 + y) ** 10
    ys = [i / 99 * 0.10 for i in range(100)]
    p0, mod = price(0.04), 8.11 / 1.04
    curve = [price(y) for y in ys]
    line = [p0 * (1 - mod * (y - 0.04)) for y in ys]
    pa, pb = fit([curve, line], w, h, 12, lo=55, hi=145)
    return svg(w, h, grid_lines(w, h, 4) + f'<path class="dash" d="{d(pb)}"/><path class="line" d="{d(pa)}"/>', "Bond price against yield, with the duration line")


# Dashboard tiles with real data ---------------------------------------------
# Figures from tools/dashboard_data.py (.cache/dashboards/tiles.json). A tile
# without a record shows "Data pending": no dashboard tile is illustrative.

DASH_DATA = ROOT / ".cache" / "dashboards" / "tiles.json"


def load_dash_data():
    try:
        return json.loads(DASH_DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def data_svg(w, h, body, label, stretch=True):
    par = ' preserveAspectRatio="none"' if stretch else ""
    return f'<svg class="chart" viewBox="0 0 {w} {h}" role="img" aria-label="{esc(label)}"{par}>{body}</svg>'


d_path = d  # the path helper, renamed here: "d" is each tile's data below

def tip(text):
    return f"<title>{esc(text)}</title>"


def chg(v):
    return signed(v, 2, "%")


def pct(v, dec=2):
    return f"{v:.{dec}f}%".replace("-", MINUS)


def short_day(iso):
    d = dt.date.fromisoformat(iso)
    return f"{d.day} {d:%b}"


def month_name(iso):
    return f"{dt.date.fromisoformat(iso):%b %Y}"


def span(vals, pad_frac=0.12, floor=0.05):
    lo, hi = min(vals), max(vals)
    pad = max((hi - lo) * pad_frac, floor)
    return lo - pad, hi + pad


# Each tile names what it draws (owner-approved, 1 Nov 2026): names and values
# are written on the chart, so it reads without a pointer, on a phone too.
TW, TH = 320, 176  # tile chart box, in user units

# Heat cells (sectors, correlation): deep green or red, the same in both themes,
# deeper for a larger move; white type on them. A move that rounds to zero is grey.
HEAT_UP = ((0x0E, 0x4A, 0x2B), (0x11, 0x80, 0x3F))
HEAT_DOWN = ((0x5A, 0x17, 0x1C), (0xB3, 0x21, 0x2A))
HEAT_ZERO = (0x2A, 0x30, 0x35)


def heat(v, m, decimals=2, from_zero=False):
    if round(v, decimals) == 0:
        return "#%02x%02x%02x" % HEAT_ZERO
    lo, hi = HEAT_UP if v > 0 else HEAT_DOWN
    if from_zero:
        lo = HEAT_ZERO
    t = min(1.0, abs(v) / (m or 1))
    return "#%02x%02x%02x" % tuple(round(a + (b - a) * t) for a, b in zip(lo, hi))


def tsvg(body, label, h=TH):
    return f'<svg class="chart chart--tile" viewBox="0 0 {TW} {h:.0f}" role="img" aria-label="{esc(label)}">{body}</svg>'


def ttext(x, y, text, cls="chart__label", anchor=None):
    a = f' text-anchor="{anchor}"' if anchor else ""
    return f'<text class="{cls}" x="{x:.1f}" y="{y:.1f}"{a}>{text}</text>'


def tvalue(x, y, text, anchor=None):
    """A signed figure on a chart, red or green from its printed sign."""
    return ttext(x, y, text, f"chart__value {move_class(text)}".strip(), anchor)


def ladder(items, gap=15):
    """End-of-line labels [(y, svg)] pushed apart so none overlap."""
    items = sorted(items, key=lambda it: it[0])
    for i in range(1, len(items)):
        if items[i][0] - items[i - 1][0] < gap:
            items[i] = (items[i - 1][0] + gap, items[i][1])
    return items


def scale_y(vals, lo, hi, top, bottom):
    rng = (hi - lo) or 1
    return [bottom - (v - lo) / rng * (bottom - top) for v in vals]


def xs_for(n, width, left=0.0):
    return [left + (width * i / (n - 1) if n > 1 else 0) for i in range(n)]


SECTOR_SHORT = {"Cons. discretionary": "Cons. disc.", "Cons. staples": "Staples", "Communications": "Comms"}


def r_sector_heatmap(rec):
    rows = rec["data"]["rows"]
    cols, gap = 4, 3
    n_rows = -(-len(rows) // cols)
    cw, ch = (TW - gap * (cols - 1)) / cols, (TH - gap * (n_rows - 1)) / n_rows
    m = max(abs(v) for _, v in rows) or 1
    cells = []
    for i, (n, v) in enumerate(rows):
        x, y = (i % cols) * (cw + gap), (i // cols) * (ch + gap)
        cells.append(f'<g>{tip(f"{n}: {chg(v)}")}<rect x="{x:.1f}" y="{y:.1f}" width="{cw:.1f}" height="{ch:.1f}" style="fill:{heat(v, m)}"/>'
                     + ttext(x + 9, y + ch / 2 - 4, esc(SECTOR_SHORT.get(n, n)), "chart__heat")
                     + ttext(x + 9, y + ch / 2 + 13, chg(v), "chart__heat chart__heat--v") + "</g>")
    label = "S&P 500 sector ETFs ranked by the day's move: " + ", ".join(f"{n} {chg(v)}" for n, v in rows)
    return tsvg("".join(cells), label)


def r_hbars(rows, label):
    """Diverging bars with each name and its signed change: [(name, change)]."""
    rh = min(24.0, TH / len(rows))
    h = rh * len(rows)
    x0, half = 206, 66
    m = max(abs(v) for _, v in rows) or 1
    out = [f'<line class="ref" x1="{x0}" x2="{x0}" y1="0" y2="{h:.1f}"/>']
    for i, (name, v) in enumerate(rows):
        y = i * rh + rh / 2
        bw = max(1.0, half * abs(v) / m)
        x = x0 if v >= 0 else x0 - bw
        out.append(f'<g>{tip(f"{name}: {chg(v)}")}' + ttext(0, y + 4, esc(name))
                   + f'<rect class="{"up" if v >= 0 else "down"}" x="{x:.1f}" y="{y - 5:.1f}" width="{bw:.1f}" height="10"/>'
                   + tvalue(TW, y + 4, chg(v), "end") + "</g>")
    return tsvg("".join(out), label, h)


def r_global_indices(rec):
    rows = rec["data"]["rows"]
    label = "Equity index moves at each latest local close: " + ", ".join(
        f"{n} {chg(v)}" + ("" if day == rec["asof"] else f" ({short_day(day)})") for n, v, day in rows)
    return r_hbars([(n if day == rec["asof"] else f"{n}, {short_day(day)}", v) for n, v, day in rows], label)


def r_fx_majors(rec):
    rows = rec["data"]["rows"]
    label = "The US dollar's move against each major currency: " + ", ".join(f"{n} {chg(v)}" for n, v in rows)
    return r_hbars([(n, v) for n, v in rows], label)


TENOR = {"9D": "9 days", "1M": "1 month", "3M": "3 months", "6M": "6 months"}


def r_vol_term(rec):
    d = rec["data"]
    lo, hi = span(d["now"] + d["before"], 0.15, 0.5)
    # Expiries evenly spaced on the tile, so their names never collide (the
    # dashboard page spaces them by time).
    xs = xs_for(len(d["days"]), TW - 80, 24)
    yn, yb = scale_y(d["now"], lo, hi, 26, 140), scale_y(d["before"], lo, hi, 26, 140)
    now, then = short_day(rec["asof"]), short_day(d["then"])
    out = [f'<line class="grid-line" x1="0" x2="{TW}" y1="{y}" y2="{y}"/>' for y in (26, 83, 140)]
    out.append(f'<path class="dash" d="{d_path(list(zip(xs, yb)))}"/><path class="line" d="{d_path(list(zip(xs, yn)))}"/>')
    for x, y, lb, v, o in zip(xs, yn, d["labels"], d["now"], d["before"]):
        out.append(f'<g>{tip(f"{lb}: {v:.2f} ({then}: {o:.2f})")}<circle class="dot" cx="{x:.1f}" cy="{y:.1f}" r="3"/></g>'
                   + ttext(x, y - 10, f"{v:.2f}", "chart__value", "middle")
                   + ttext(x, TH - 6, TENOR.get(lb, lb), "chart__label", "middle"))
    out.append(ttext(xs[-1] + 8, yb[-1] + 4, then))
    label = (f"Cboe S&P 500 implied volatility by expiry on {now} against {then}: "
             + ", ".join(f"{lb} {v:.2f}" for lb, v in zip(d["labels"], d["now"])))
    return tsvg("".join(out), label)


def end_lines(series, lo, hi, plot_w, fmt, ref=None):
    """Lines across the plot with each one's name and last value at its end:
    series is [(name, values, style)]."""
    out = [f'<line class="grid-line" x1="0" x2="{plot_w}" y1="{y}" y2="{y}"/>' for y in (10, 88, 166)]
    if ref is not None:
        ry = scale_y([ref], lo, hi, 10, 166)[0]
        out.append(f'<line class="ref" x1="0" x2="{plot_w}" y1="{ry:.1f}" y2="{ry:.1f}"/>')
    labels = []
    for name, vals, style in series:
        ys = scale_y(vals, lo, hi, 10, 166)
        pts = list(zip(xs_for(len(vals), plot_w), ys))
        out.append(f'<path class="{style}" d="{d_path(pts)}"/>')
        if style == "line":
            out.append(f'<circle class="dot" cx="{pts[-1][0]:.1f}" cy="{pts[-1][1]:.1f}" r="2.6"/>')
        labels.append((ys[-1] + 4, f"{name} {fmt(vals[-1])}"))
    out += [ttext(plot_w + 10, y, text, "chart__value") for y, text in ladder(labels)]
    return "".join(out)


def r_commodities(rec):
    d = rec["data"]
    lo, hi = span(d["oil"] + d["gold"] + [100], 0.06, 0.5)
    body = end_lines([("WTI", d["oil"], "line"), ("Gold", d["gold"], "dash")], lo, hi, TW - 82, lambda v: f"{v:.1f}", ref=100)
    label = (f"WTI crude and gold front-month futures, rebased to 100 on {short_day(d['start'])}: "
             f"WTI {d['oil'][-1]:.1f}, gold {d['gold'][-1]:.1f} on {short_day(rec['asof'])}")
    return tsvg(body, label)


def r_credit_spreads(rec):
    d = rec["data"]
    body = end_lines([("HY", d["hy"], "line"), ("IG", d["ig"], "dash")], 0, max(d["hy"]) * 1.08, TW - 82, pct)
    label = (f"Option-adjusted spreads over Treasuries since {short_day(d['start'])}: high yield {pct(d['hy'][-1])}, "
             f"investment grade {pct(d['ig'][-1])} on {short_day(rec['asof'])}")
    return tsvg(body, label)


def r_inflation_labour(rec):
    d = rec["data"]
    infl = [v for _, v in d["cpi"]]
    jobs = d["jobs"]
    pw = TW - 70
    lo, hi = span(infl, 0.1, 0.2)
    pts = list(zip(xs_for(len(infl), pw), scale_y(infl, lo, hi, 10, 92)))
    out = [f'<path class="line" d="{d_path(pts)}"/><circle class="dot" cx="{pts[-1][0]:.1f}" cy="{pts[-1][1]:.1f}" r="2.6"/>',
           ttext(pw + 10, pts[-1][1] + 4, f"CPI {pct(infl[-1], 1)}", "chart__value")]
    m = max(abs(v) for _, v in jobs) or 1
    bw, base = pw / len(jobs), TH - 4
    for i, (day, v) in enumerate(jobs):
        bh = max(abs(v) / m * 52, 0.6)
        out.append(f'<rect class="{"up" if v >= 0 else "down"}" x="{i * bw + 0.8:.1f}" y="{base - bh:.1f}" width="{max(bw - 1.6, 0.6):.1f}" height="{bh:.1f}">'
                   f'{tip(f"{month_name(day)}: {signed(v, 0)}k jobs")}</rect>')
    out.append(ttext(pw + 10, base - 16, "Jobs") + tvalue(pw + 10, base - 1, f"{signed(jobs[-1][1], 0)}k"))
    label = (f"US consumer price inflation, year on year, {pct(infl[-1], 1)} in {month_name(d['cpi_month'])}, "
             f"above monthly payroll changes, {signed(jobs[-1][1], 0)} thousand in {month_name(d['jobs_month'])}")
    return tsvg("".join(out), label)


def r_correlation(rec):
    d = rec["data"]
    names, mx = d["names"], d["matrix"]
    n, gap, lw, th = len(names), 3, 44, 20
    cw, ch = (TW - lw - gap * (n - 2)) / (n - 1), (TH - th - gap * (n - 2)) / (n - 1)
    short = lambda name: esc(SHORT.get(name, name))  # noqa: E731
    out = [ttext(lw + col * (cw + gap) + cw / 2, 13, short(names[col]), "chart__label", "middle") for col in range(n - 1)]
    for r in range(1, n):
        y = th + (r - 1) * (ch + gap)
        out.append(ttext(0, y + ch / 2 + 4, short(names[r])))
        for col in range(r):
            x, v = lw + col * (cw + gap), mx[r][col]
            fig = f"{v:+.2f}".replace("-", MINUS) if round(v, 2) else "0.00"
            out.append(f'<g>{tip(f"{names[r]} and {names[col]}: {fig}")}'
                       f'<rect x="{x:.1f}" y="{y:.1f}" width="{cw:.1f}" height="{ch:.1f}" style="fill:{heat(v, 1, from_zero=True)}"/>'
                       + ttext(x + cw / 2, y + ch / 2 + 4, fig, "chart__heat", "middle") + "</g>")
    pairs = [f"{names[r]} and {names[col]} {mx[r][col]:+.2f}".replace("-", MINUS) for r in range(n) for col in range(r + 1, n)]
    label = f"Correlation of daily returns over {d['sessions']} sessions to {short_day(rec['asof'])}: " + ", ".join(pairs)
    return tsvg("".join(out), label)


def r_breadth(rec):
    d = rec["data"]
    net = [(day, adv - dec, adv, dec) for day, adv, dec, _ in d["sessions"]]
    pw, gap = TW - 48, 2
    m = max(abs(v) for _, v, _, _ in net) or 1
    bw = (pw - gap * (len(net) - 1)) / len(net)
    mid = (TH - 16) / 2
    out = [f'<line class="ref" x1="0" x2="{pw}" y1="{mid:.1f}" y2="{mid:.1f}"/>']
    for i, (day, v, adv, dec) in enumerate(net):
        bh = max(abs(v) / m * (mid - 4), 1.0)
        out.append(f'<rect class="{"up" if v >= 0 else "down"}" x="{i * (bw + gap):.1f}" y="{mid - bh if v >= 0 else mid:.1f}" width="{bw:.1f}" height="{bh:.1f}">'
                   f'{tip(f"{short_day(day)}: {adv} up, {dec} down")}</rect>')
    out.append(tvalue(TW, mid + 4, signed(net[-1][1], 0), "end"))
    out.append(ttext(0, TH - 2, short_day(net[0][0])) + ttext(pw, TH - 2, short_day(net[-1][0]), anchor="end"))
    label = (f"Advancers less decliners across the Andra Markets watchlist of {d['size']} US large caps, "
             f"{len(net)} sessions to {short_day(rec['asof'])}: " + ", ".join(f"{short_day(day)} {signed(v, 0)}" for day, v, _, _ in net))
    return tsvg("".join(out), label)


REAL = {
    "sector_heatmap": r_sector_heatmap,
    "vol_term": r_vol_term, "global_indices": r_global_indices, "fx_majors": r_fx_majors,
    "commodities": r_commodities, "credit_spreads": r_credit_spreads,
    "inflation_labour": r_inflation_labour, "breadth": r_breadth, "correlation": r_correlation,
}


def currency(name):
    return name[0].lower() + name[1:] if name in ("Euro", "Pound") else name


def tile_reading(key, rec):
    """What a tile leads with: one figure and one line, from the figures it draws.
    None when the record lacks what the line needs (the tile then shows its
    description); a reading never breaks the build."""
    try:
        return _tile_reading(key, rec)
    except (KeyError, IndexError, TypeError, ValueError, ZeroDivisionError):
        return None


def _tile_reading(key, rec):
    d = rec["data"]
    if key in ("sector_heatmap", "global_indices"):
        rows = [(r[0], r[1]) for r in d["rows"]]
        n, noun = len(rows), "sectors" if key == "sector_heatmap" else "benchmarks"
        down_day = sorted(v for _, v in rows)[n // 2] < 0
        lo, hi = min(rows, key=lambda r: r[1]), max(rows, key=lambda r: r[1])
        lead, other = (lo, hi) if down_day else (hi, lo)
        if down_day:
            rose = sum(1 for _, v in rows if round(v, 2) > 0)
            sub = f"Weakest of {n} {noun}. {rose} of {n} rose; {esc(other[0])} {mv(chg(other[1]))} led."
        else:
            fell = sum(1 for _, v in rows if round(v, 2) < 0)
            sub = f"Strongest of {n} {noun}. {fell} of {n} fell; {esc(other[0])} {mv(chg(other[1]))} lagged."
        return f"{esc(lead[0])} {mv(chg(lead[1]))}", sub
    if key == "fx_majors":
        rows = d["rows"]
        big = max(rows, key=lambda r: abs(r[1]))
        up = sum(1 for _, v in rows if round(v, 2) > 0)
        down = sum(1 for _, v in rows if round(v, 2) < 0)
        return (f"Dollar {mv(chg(big[1]))}",
                f"against the {currency(big[0])}, its largest move. Stronger against {up} of {len(rows)} majors, weaker against {down}.")
    if key == "vol_term":
        now, before, labels = d["now"], d["before"], d["labels"]
        i = labels.index("1M")
        if now[0] > now[i]:
            shape = "The 9-day sits above the 1-month: the front of the curve is inverted."
        elif now[-1] > now[0]:
            shape = "The curve slopes up: calm now, more uncertainty further out."
        else:
            shape = "The curve is flat across expiries."
        return f"VIX {now[i]:.2f}", f"{mv(signed(now[i] - before[i], 2))} points since {short_day(d['then'])}. {shape}"
    if key == "commodities":
        oil, gold = d["oil"], d["gold"]
        moves = [("WTI", (oil[-1] / oil[-2] - 1) * 100), ("Gold", (gold[-1] / gold[-2] - 1) * 100)]
        lead, other = sorted(moves, key=lambda m: -abs(m[1]))
        return (f"{lead[0]} {mv(chg(lead[1]))}",
                f"on the day; {other[0]} {mv(chg(other[1]))}. Since {short_day(d['start'])}: WTI {oil[-1]:.0f}, gold {gold[-1]:.0f} (start = 100).")
    if key == "credit_spreads":
        det = rec["detail"]
        hy = next(s["values"] for s in det["series"] if s["name"] == "High yield")
        base = det["dates"].index(next(x for x in det["dates"] if x >= months_back_iso(det["dates"][-1], 1)))
        bp = signed((hy[-1] - hy[base]) * 100, 0, "bp")
        return f"High yield {pct(d['hy'][-1])}", f"{mv(bp)} in a month. Investment grade {pct(d['ig'][-1])}."
    if key == "inflation_labour":
        cpi, jobs = [x for x in d["cpi"] if x[1] is not None], [x for x in d["jobs"] if x[1] is not None]
        when = "the same month" if jobs[-1][0] == cpi[-1][0] else month_name(jobs[-1][0])
        return (f"CPI {pct(cpi[-1][1], 1)}",
                f"year on year in {month_name(cpi[-1][0])}. Payrolls {mv(signed(jobs[-1][1], 0) + 'k')} in {when}.")
    if key == "breadth":
        day, adv, dec, _ = d["sessions"][-1]
        return f"Net {mv(signed(adv - dec, 0))}", f"{adv} advancers and {dec} decliners of {d['size']} on {short_day(day)}."
    if key == "correlation":
        names, r = d["names"], d["matrix"][0][1]
        a = abs(r)
        how = ("barely move together" if a < 0.2
               else ("move together, loosely" if r > 0 else "move apart, loosely") if a < 0.5
               else ("move closely together" if r > 0 else "move in opposite directions"))
        fig = f"{r:+.2f}".replace("-", MINUS) if round(r, 2) else "0.00"
        return (f"{esc(SHORT.get(names[0], names[0]))} and {esc(SHORT.get(names[1], names[1]))} {fig}",
                f"Stocks and long Treasuries {how} over {d['sessions']} sessions.")
    return None


def tile_asof(key, rec):
    """The tile's date: the month for monthly data, else the session."""
    if key == "inflation_labour":
        return month_name(rec["asof"])
    return day_med(dt.date.fromisoformat(rec["asof"]))


# Icons -----------------------------------------------------------------------

ICON_NAMES = ["warning-circle", "arrow-right", "arrow-up-right", "list", "x",
              "magnifying-glass", "check", "link", "pause", "play", "caret-down", "envelope-simple"] + [
    icon_name for _, url, icon_name in SOCIALS if url
]


def sprite():
    symbols = []
    for name in ICON_NAMES:
        path = re.search(r'd="([^"]+)"', (ICONS / f"{name}.svg").read_text()).group(1)
        symbols.append(f'<symbol id="i-{name}" viewBox="0 0 256 256"><path d="{path}"/></symbol>')
    return '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' + "".join(symbols) + "</svg>"


def icon(name):
    return f'<svg class="icon" aria-hidden="true"><use href="#i-{name}"/></svg>'


# Content ---------------------------------------------------------------------

# Tape: (label, instrument key, decimals). Levels are the latest note's
# closes (see TAPE in tools/import_notes.py). The 10-year is a yield, its
# change in basis points.
TAPE = [
    ("S&amp;P 500", "spx", 2),
    ("Nasdaq 100", "ndx", 2),
    ("Russell 2000", "rut", 2),
    ("Euro Stoxx 50", "sx5e", 2),
    ("Nikkei 225", "nky", 2),
    ("VIX", "vix", 2),
    ("US 10Y yield", "ust10y", 2),
    ("EUR/USD", "eurusd", 4),
    ("WTI crude", "wti", 2),
    ("Gold", "gold", 1),
]
RATES = {"ust10y"}

CATEGORIES = [
    ("rates", "Rates and credit", "Rates"),
    ("macro", "Macro and the Fed", "Macro"),
    ("equities", "Equities", "Equities"),
    ("cross", "Cross-asset", "Cross-asset"),
]

# (key, category, title, description, source). The key names the tile's record
# from tools/dashboard_data.py. A tile still waiting for its first figures
# shows its source and "Data pending", never a stand-in chart.
DASHBOARDS = [
    ("sector_heatmap", "equities", "Sector heatmap", "Every S&amp;P 500 sector, ranked by the day's move.", "Yahoo Finance, sector ETFs"),
    ("vol_term", "cross", "Volatility term structure", "Implied volatility across expiries, and how its shape is shifting.", "Cboe, Yahoo Finance"),
    ("global_indices", "equities", "Global indices", "Major equity benchmarks across the US, Europe and Asia.", "Yahoo Finance, local closes"),
    ("fx_majors", "cross", "FX majors", "The dollar against the major currencies.", "Yahoo Finance"),
    ("commodities", "cross", "Commodities", "Oil and gold, rebased to the same start.", "Futures, Yahoo Finance"),
    ("credit_spreads", "rates", "Credit spreads", "High yield and investment grade spreads over Treasuries.", "ICE BofA, FRED"),
    ("inflation_labour", "macro", "Inflation and labour", "Inflation prints alongside the monthly jobs report.", "BLS, FRED"),
    ("breadth", "equities", "Watchlist breadth", "Advancers less decliners across the Andra Markets watchlist of US large caps, session by session.", "Andra Markets watchlist, Yahoo Finance"),
    ("correlation", "cross", "Cross-asset correlation", "How stocks, bonds, the dollar and commodities move together.", "Yahoo Finance, daily returns"),
]

# Dashboard pages: key -> (slug, default range, how to read it, source).
DASH_PAGES = {
    "sector_heatmap": ("sector-heatmap", "1D",
        "Each bar is one of the eleven S&amp;P 500 sectors, through the Select Sector SPDR ETF that tracks it, over the chosen "
        "range. Leaders and laggards show where money is rotating: defensive sectors (staples, utilities, health care) tend to "
        "lead when investors are cautious, cyclical ones (technology, discretionary, financials, energy) when they are confident.",
        "Select Sector SPDR ETFs (XLK, XLF, XLV, XLY, XLP, XLE, XLI, XLB, XLRE, XLU, XLC), price change between daily closes, "
        "from Yahoo Finance. Prices only; dividends are not included."),
    "vol_term": ("volatility-term-structure", "1M",
        "Each dot is a Cboe index of the S&amp;P 500 volatility that options imply over a horizon: 9 days, 1, 3 and 6 months. "
        "Normally the line rises with the horizon (contango): calm now, more uncertainty further out. When near-term volatility "
        "rises above longer-term volatility (backwardation), the market is pricing stress now. The dashed line is the structure "
        "at the start of the range.",
        "Cboe VIX9D, VIX, VIX3M and VIX6M index closes, from Yahoo Finance. Levels are in volatility points (annualised percent)."),
    "global_indices": ("global-indices", "1D",
        "Each bar is a major equity benchmark's price change over the range, measured from each index's own local closes, so "
        "Asian, European and American markets are compared on their own sessions. Changes are in local currency and leave out "
        "dividends.",
        "S&amp;P 500, Euro Stoxx 50, DAX 40, FTSE 100, Nikkei 225, Hang Seng, Bovespa and S&amp;P/TSX closes, from Yahoo Finance."),
    "fx_majors": ("fx-majors", "1D",
        "Each bar is the US dollar's move against one major currency over the range. A bar to the right means the dollar "
        "gained: it buys more of that currency. A broad move in one direction says more about the dollar itself; a single "
        "outlier says more about that currency.",
        "Spot exchange rates (EUR/USD, USD/JPY, GBP/USD, USD/CHF, USD/CAD, AUD/USD), daily closes from Yahoo Finance. For pairs "
        "quoted against the dollar (EUR/USD) the sign is flipped so every bar reads as the dollar's move."),
    "commodities": ("commodities", "3M",
        "Both lines start at 100 on the first day of the range, so the gap between them is the difference in performance, "
        "not in price. Above 100 means a gain since then, below 100 a loss. Oil moves with growth and supply news; gold with "
        "real yields, the dollar and demand for safety, so the two often part ways.",
        "NYMEX WTI crude (CL) and COMEX gold (GC) front-month futures, daily closes, from Yahoo Finance. A session still trading "
        "is left out. The front month rolls to the next contract near expiry, which can add a small jump."),
    "credit_spreads": ("credit-spreads", "6M",
        "Each line is the extra yield companies pay over Treasuries of the same maturity: high yield (below investment grade) "
        "and investment grade. Spreads widen when investors fear defaults and tighten when they are confident, so a sudden "
        "widening in high yield is an early sign of stress.",
        "ICE BofA US High Yield and US Corporate option-adjusted spreads (BAMLH0A0HYM2, BAMLC0A0CM), daily, served by FRED. "
        "FRED carries ICE data with a short delay."),
    "inflation_labour": ("inflation-and-labour", "2Y",
        "The line is consumer price inflation: the change in the CPI over the same month a year earlier. The bars are the jobs "
        "the economy added or lost each month (nonfarm payrolls, in thousands). Together they are the two halves of the Fed's "
        "mandate: stable prices and maximum employment. Both are revised after release; the figures here are the latest vintage.",
        "US Bureau of Labor Statistics: CPI for all urban consumers, seasonally adjusted (CPIAUCSL), and total nonfarm "
        "payrolls (PAYEMS), served by FRED. A month without a release is left blank."),
    "breadth": ("watchlist-breadth", "1M",
        "Each bar is one trading session: the number of stocks on the Andra Markets watchlist that rose, less the number that "
        "fell. Tall green bars mean the gains were broad; an index that rises while most bars are red is being carried by a few "
        "large names. This is the watchlist's breadth, not the whole market's.",
        "The Andra Markets watchlist of US large caps, closes from Yahoo Finance, as recorded in each published close note's "
        "verified figures. History starts with the first archived note."),
    "correlation": ("cross-asset-correlation", "3M",
        "Each cell is the correlation of two assets' daily returns over the window, from +1 (they move together) to &minus;1 "
        "(they move in opposite directions). Stocks and bonds moving apart is the classic hedge; when they start moving "
        "together, a balanced portfolio loses its cushion.",
        "Daily closes from Yahoo Finance: S&amp;P 500, iShares 20+ Year Treasury Bond ETF (TLT), ICE US Dollar Index, WTI "
        "crude and gold front-month futures. Log returns over the sessions all five traded."),
}
SHORT = {"S&P 500": "S&P", "Long Treasuries": "TLT", "Dollar index": "USD", "WTI crude": "WTI", "Gold": "Gold"}


def latest_rows(key, rec):
    """The page's "Latest" table: (name, level, note) rows."""
    det, asof = rec["detail"], rec["asof"]
    if det["kind"] == "curve":
        cmp = det["compare"].get("1M") or next(iter(det["compare"].values()))
        rows = []
        for lb, v, o in zip(det["labels"], det["values"], cmp["values"]):
            rows.append((f"VIX {lb}", f"{v:.2f}", mv(f"{signed(v - o, 2)} since {short_day(cmp['date'])}")))
        return rows
    if det["kind"] == "perf":
        r = det["ranges"]["1D"]
        rows = sorted(zip(det["names"], r["values"], r["to"]), key=lambda x: -x[1])
        return [(esc(n), mv(chg(v)), "on the day" if t == asof else f"close of {short_day(t)}") for n, v, t in rows]
    if det["kind"] == "lines":
        out = []
        # The series shown when the page opens; the others are toggles.
        for sr in [x for x in det["series"] if x.get("on", True)]:
            v = sr["values"]
            dec = sr.get("dec", det.get("dec", 2))
            if det.get("rebase"):
                out.append((sr["name"], f"{v[-1]:,.{dec}f}", mv(f"{chg((v[-1] / v[-2] - 1) * 100)} on the day")))
                yr = det["dates"].index(next(x for x in det["dates"] if x >= months_back_iso(det["dates"][-1], 12)))
                out.append((f"{sr['name']}, 1 year", mv(chg((v[-1] / v[yr] - 1) * 100)), f"since {short_day(det['dates'][yr])}"))
            else:
                base = det["dates"].index(next(x for x in det["dates"] if x >= months_back_iso(det["dates"][-1], 1)))
                out.append((sr["name"], pct(v[-1], 2), mv(f"{signed((v[-1] - v[base]) * 100, 0, 'bp')} since {short_day(det['dates'][base])}")))
        return out
    if det["kind"] == "macro":
        cpi = [(dte, v) for dte, v in zip(det["dates"], det["cpi"]) if v is not None]
        jobs = [(dte, v) for dte, v in zip(det["dates"], det["jobs"]) if v is not None]
        avg3 = sum(v for _, v in jobs[-3:]) / 3
        return [("Inflation, y/y", pct(cpi[-1][1], 1), month_name(cpi[-1][0])),
                ("Month before", pct(cpi[-2][1], 1), month_name(cpi[-2][0])),
                ("Payrolls", mv(f"{signed(jobs[-1][1], 0)}k"), month_name(jobs[-1][0])),
                ("3-month average", mv(f"{signed(avg3, 0)}k"), f"to {month_name(jobs[-1][0])}")]
    if det["kind"] == "breadth":
        ss = det["sessions"]
        last = ss[-1]
        avg = sum(a - b for _, a, b, _ in ss[-20:]) / len(ss[-20:])
        return [("Advancers", str(last[1]), short_day(last[0])), ("Decliners", str(last[2]), short_day(last[0])),
                ("Net", mv(signed(last[1] - last[2], 0)), short_day(last[0])),
                ("Net, 20-session average", mv(signed(avg, 1)), f"of {sum(last[1:])} stocks")]
    if det["kind"] == "matrix":
        win = det["windows"].get("3M") or next(iter(det["windows"].values()))
        m, names = win["matrix"], det["names"]
        return [(f"S&amp;P 500 and {esc(names[j])}", signed(m[0][j], 2), f"{win['sessions']} sessions")
                for j in range(1, len(names))]
    return []


def months_back_iso(iso_day, n):
    d = dt.date.fromisoformat(iso_day)
    y, m = divmod(d.month - 1 - n, 12)
    y, m = d.year + y, m + 1
    for day in range(d.day, 27, -1):
        try:
            return dt.date(y, m, day).isoformat()
        except ValueError:
            continue
    return dt.date(y, m, min(d.day, 28)).isoformat()


def dash_ranges(det):
    if det["kind"] == "curve":
        return list(det["compare"])
    if det["kind"] == "perf":
        return list(det["ranges"])
    if det["kind"] == "matrix":
        return list(det["windows"])
    return det["ranges"]


# Each dashboard page's views: (id, label), the first is the tile's own. A view
# is offered only when the record carries its figures (see view_ok).
PERF_VIEWS = [("main", "Ranked"), ("rebased", "Rebased")]
CURVE_VIEWS = [("main", "Curve"), ("change", "Change"), ("time", "Over time")]
DASH_VIEWS = {
    "sector_heatmap": PERF_VIEWS, "global_indices": PERF_VIEWS, "fx_majors": PERF_VIEWS,
    "vol_term": CURVE_VIEWS,
    "commodities": [("main", "Rebased"), ("ranked", "Ranked")],
    "credit_spreads": [("main", "Levels"), ("change", "Change")],
    "inflation_labour": [("main", "Inflation and jobs"), ("unrate", "Unemployment")],
    "breadth": [("main", "Net"), ("cum", "Cumulative")],
    "correlation": [("main", "Matrix"), ("rolling", "Rolling")],
}
# What the comparison date does on each kind of chart.
DATE_LABEL = {"curve": "Compare with", "matrix": "Window ending"}


def view_ok(det, v):
    if v in ("rebased", "time"):
        return bool(det.get("hist"))
    if v == "spreads":
        return bool(det.get("spreads"))
    if v == "unrate":
        return any(x is not None for x in det.get("unrate") or [])
    return True


def dash_dates(det):
    """First and last date the comparison date can take."""
    if det.get("hist"):
        ds = det["hist"]["dates"]
    elif det["kind"] == "breadth":
        ds = [x[0] for x in det["sessions"]]
    else:
        ds = det.get("dates") or []
    return (ds[0], ds[-1]) if ds else (None, None)


# What each page adds beyond its tile: (how to read the extra views, extra sources).
DASH_MORE = {
    "sector_heatmap": ("Pick a date to measure every sector from that close, and switch sectors on or off; the S&amp;P 500 "
                       "itself (SPY) is there to compare. Rebased draws up to six sectors from 100 on the range's first "
                       "day, so the paths can be compared, not only the end points.", " SPDR S&amp;P 500 ETF (SPY) for comparison."),
    "vol_term": ("Pick a date to compare the curve with any session in the last two years. Change shows how far each "
                 "expiry has moved since then, in volatility points. Over time follows chosen expiries, and adds the "
                 "one-day VIX, the VVIX (the volatility of the VIX itself) and the VIX less the 3-month VIX: above zero, "
                 "the curve is in backwardation.", " Cboe VIX1D and VVIX from Yahoo Finance in the Over time view."),
    "global_indices": ("Twelve more benchmarks can be switched on: Nasdaq 100, Russell 2000, CAC 40, IBEX 35, FTSE MIB, SMI, "
                       "KOSPI, TAIEX, Nifty 50, S&amp;P/ASX 200, Shanghai Composite and IPC Mexico. Pick a date to measure "
                       "from that close; Rebased draws up to six from 100.", " The added indices from Yahoo Finance, in local currency."),
    "fx_majors": ("Ten more can be switched on: the New Zealand dollar, Swedish krona, Norwegian krone, Chinese yuan, "
                  "Mexican peso, Indian rupee, Brazilian real, Korean won, South African rand and the dollar index (DXY). "
                  "Pick a date to measure from that close; Rebased draws the dollar against up to six currencies from 100, "
                  "so a rising line is a stronger dollar.", " The added pairs and the ICE US Dollar Index from Yahoo Finance."),
    "commodities": ("Seven more futures can be switched on: Brent crude, natural gas, silver, copper, platinum, corn and "
                    "wheat, up to six lines at once. Pick a date to rebase from that day. Ranked shows every future's "
                    "change over the range, largest gain first.",
                    " Brent (BZ), natural gas (NG), silver (SI), copper (HG), platinum (PL), corn (ZC) and wheat (ZW) "
                    "front-month futures from Yahoo Finance; a session one of them skipped carries its last close."),
    "credit_spreads": ("Five more spreads can be switched on: BBB and BB, CCC and lower, euro high yield and emerging-market "
                       "corporates. Change shows how far each has moved since the range's start or a date you pick, in "
                       "basis points.", " ICE BofA BBB (BAMLC0A4CBBB), BB (BAMLH0A1HYBB), CCC and lower (BAMLH0A3HYC), "
                       "euro high yield (BAMLHE00EHYIOAS) and emerging markets corporate (BAMLEMCBPIOAS) spreads, served by FRED."),
    "inflation_labour": ("Core CPI, PCE prices and core PCE prices (the Fed's preferred gauge) can be drawn beside headline "
                         "CPI. Pick a month to start from. The Unemployment view draws the unemployment rate, the other half "
                         "of the labour picture.", " Core CPI (CPILFESL), PCE and core PCE price indexes from the Bureau of "
                         "Economic Analysis (PCEPI, PCEPILFE) and the unemployment rate (UNRATE), served by FRED."),
    "breadth": ("Cumulative adds up advancers less decliners from the range's start or a date you pick: the "
                "advance-decline line. A line that falls while the index rises means fewer stocks carry the gains.", ""),
    "correlation": ("Six more assets can be switched on: Nasdaq 100, Euro Stoxx 50, high yield bonds (HYG), the euro, copper "
                    "and bitcoin. Pick a date to see the window that ended then. Rolling follows the first asset switched on "
                    "against each of the others, over a trailing window the length of the range.",
                    " Nasdaq 100, Euro Stoxx 50, iShares iBoxx High Yield (HYG), EUR/USD, copper futures and bitcoin from "
                    "Yahoo Finance; returns on the sessions every chosen asset traded."),
}


def dashboard_page(key, cat, name, desc, source, rec):
    slug, default, how, long_source = DASH_PAGES[key]
    cat_label = {k: label for k, label, _ in CATEGORIES}[cat]
    crumbs = f'<p class="dd__crumbs"><a href="../">Dashboards</a> <span aria-hidden="true">/</span> {cat_label}</p>'
    # A record cached before the pages carried histories draws as pending until refetched.
    if rec and rec["detail"]["kind"] in ("perf", "matrix", "curve") and not rec["detail"].get("hist"):
        rec = None
    if rec:
        det = dict(rec["detail"])
        if key == "fx_majors":
            det["sign"] = True
        if det["kind"] == "matrix":
            det["short"] = [SHORT.get(n, n) for n in det["names"]]
        ranges = dash_ranges(det)
        cur = default if default in ranges else ranges[-1]
        chips = "".join(f'<button type="button" class="chip" data-range="{r}" aria-pressed="{"true" if r == cur else "false"}">{r}</button>'
                        for r in ranges)
        asof = tile_asof(key, rec)
        meta = f'{esc(rec["source"])}. As of {asof}.'
        payload = json.dumps(det, separators=(",", ":")).replace("<", "\\u003c")
        rows = latest_rows(key, rec)
        kpis = "".join(f'<li class="kpi__item"><span class="kpi__name">{n}</span><span class="kpi__level">{lv}</span>'
                       f'<span class="kpi__chg">{note}</span></li>' for n, lv, note in rows)
        views = [v for v in DASH_VIEWS.get(key, [("main", "")]) if view_ok(det, v[0])]
        view_chips = "".join(f'<button type="button" class="chip" data-view="{v}" aria-pressed="{"true" if i == 0 else "false"}">{lb}</button>'
                             for i, (v, lb) in enumerate(views))
        lo, hi = dash_dates(det)
        date_label = DATE_LABEL.get(det["kind"], "From")
        controls = (f'<div class="dd__ctl">'
                    + (f'<div class="dd__cgroup"><span class="cl__glabel" id="dd-view-l">View</span>'
                       f'<div class="filters dd__views" role="group" aria-labelledby="dd-view-l">{view_chips}</div></div>' if len(views) > 1 else "")
                    + f'<div class="dd__cgroup"><span class="cl__glabel" id="dd-range-l">Range</span>'
                      f'<div class="dd__rangerow"><div class="filters dd__ranges" role="group" aria-labelledby="dd-range-l">{chips}</div>'
                    + (f'<div class="dd__date"><label for="dd-from">{date_label}</label>'
                       f'<input id="dd-from" type="date" min="{lo}" max="{hi}"></div>' if lo else "")
                    + '</div></div>'
                    + '<div class="dd__cgroup dd__show" hidden><span class="cl__glabel" id="dd-show-l">Show</span>'
                      '<div class="dd__toggles" role="group" aria-labelledby="dd-show-l"></div></div>'
                    + '<p class="dd__status" role="status" aria-live="polite"></p></div>')
        figure = (controls
                  + f'<figure class="dd__chart"><div class="dd__plot" role="img" tabindex="0" aria-label="{esc(name)}"></div>'
                  f'<figcaption><p class="key dd__key"></p><p class="dd__read" aria-live="polite"></p></figcaption></figure>'
                  f'<noscript><p class="dd__pending">The chart needs JavaScript. The latest values are in the table.</p></noscript>'
                  f'<script type="application/json" id="dd-data">{payload}</script>')
        side = (f'<aside class="report__side dd__side" aria-labelledby="side-title">'
                f'<h2 class="report__side-title" id="side-title">Latest</h2><ul class="kpi">{kpis}</ul>'
                f'<p class="report__src">{esc(rec["source"])}, {asof}.</p></aside>')
        data_attrs = f' data-dash data-range="{cur}" data-title="{esc(name)}" data-asof="{asof}"'
        scripts = ("dashboard.js",)
    else:
        meta = f"{source}. Data pending."
        figure = '<div class="dd__plot dd__plot--pending"><p class="dd__pending">Data pending</p></div>'
        side, data_attrs, scripts = "", "", ()
    extra_how, more_src = DASH_MORE.get(key, ("", ""))
    more_how = f"<p>{extra_how}</p>" if rec and extra_how else ""
    if not rec:
        more_src = ""
    body = f"""<main id="main" class="page dd dboard"{data_attrs}>
  <div class="wrap dd__grid">
    <header class="page__head dd__head">
      {crumbs}
      <h1 class="page__title">{name}</h1>
      <p class="lede">{desc}</p>
    </header>
    <section class="dd__main" aria-label="Chart">{figure}</section>
    {side}
    <div class="page__body dd__text">
      <section aria-labelledby="dd-how"><h2 id="dd-how">How to read it</h2><p>{how}</p>{more_how}</section>
      <section aria-labelledby="dd-src"><h2 id="dd-src">Source</h2><p>{long_source}{more_src}</p><p>For information only. Not investment advice.</p></section>
    </div>
  </div>
</main>"""
    return shell(
        title=f"{name}: Andra Markets dashboard",
        # The tile line alone runs 40 to 60 characters: too short for a search or share snippet.
        desc=esc(f"{html.unescape(desc)} Interactive chart with time ranges and the latest figures, "
                 f"from {html.unescape(source)}. By Andra Markets."),
        body=body,
        home="../../",
        base="../../",
        path=f"dashboards/{slug}/",
        scripts=scripts,
    )


def ph(text):
    return f'<span class="ph">{text}</span>'


def fill(text):
    """Wrap every [placeholder] in a span."""
    return re.sub(r"(\[[^\]]+\])", r'<span class="ph">\1</span>', text)


# Close notes -----------------------------------------------------------------

NOTES = ROOT / "data" / "notes"
REPORTS = ROOT / "reports"

# Report page sections, in reading order: (field, heading).
SECTIONS = [
    ("takeaways", "Takeaways"),
    ("desk_view", "Desk view"),
    ("watching", "What we watch"),
    ("equities", "Equities"),
    ("rates", "Rates"),
    ("credit", "Credit"),
    ("fx", "FX"),
    ("commodities", "Commodities"),
    ("volatility", "Volatility"),
    ("digital", "Digital assets"),
    ("international", "International"),
    ("correlation", "Correlation"),
]


def load_notes():
    """Published notes, newest first."""
    notes = []
    for f in NOTES.glob("*.json"):
        rec = json.loads(f.read_text(encoding="utf-8"))
        if rec.get("published") is False:
            continue
        rec["day"] = dt.date.fromisoformat(rec["date"])
        notes.append(rec)
    return sorted(notes, key=lambda r: r["date"], reverse=True)


def esc(text):
    return html.escape(text, quote=True)


def day_long(d):
    return f"{d:%A} {d.day} {d:%B %Y}"


def day_med(d):
    return f"{d.day} {d:%b %Y}"


def read_minutes(rec):
    words = 0
    for v in rec["note"].values():
        for t in v if isinstance(v, list) else [v]:
            words += len(t.split())
    return max(1, math.ceil(words / 230))


def paragraphs(text):
    return "".join(f"<p>{esc(' '.join(p.split()))}</p>" for p in re.split(r"\n\s*\n", text) if p.strip())


MINUS = "\u2212"


def signed(v, decimals, unit=""):
    r = round(v, decimals)
    if r == 0:
        return f"{0:.{decimals}f}{unit}"
    return f"{'+' if r > 0 else MINUS}{abs(r):,.{decimals}f}{unit}"


def move_class(text):
    """"mv--up" or "mv--down" for a figure that shows a rise or a fall, read from
    its sign as printed (a figure that rounds to zero has none and stays in ink)."""
    t = re.sub(r"<[^>]+>", "", str(text)).lstrip("(")
    return "mv--up" if t.startswith("+") else "mv--down" if t.startswith(MINUS) else ""


def mv(text):
    """A rise or a fall in red or green, its sign kept (DESIGN.md, The Rise and Fall
    Rule). Colours the leading signed figure only: "+5bp since 3 Oct" keeps its
    words in ink."""
    m = re.match(r"([+\u2212][^\s,]*)(.*)", str(text), re.S)
    if not m:
        return text
    return f'<span class="mv {move_class(m.group(1))}">{m.group(1)}</span>{m.group(2)}'


def tape_items(rec):
    """Closing level and daily change for each tape instrument."""
    items, any_stale = [], False
    for label, key, dec in TAPE:
        row = (rec.get("closes") or {}).get(key) or {}
        last, chg = row.get("last"), row.get("chg")
        if last is None:
            level, change = "n/a", ""
        elif key in RATES:
            level = f"{last:.{dec}f}%"
            change = signed(chg, 0, "bp") if chg is not None else "n/a"
        else:
            level = f"{last:,.{dec}f}"
            change = signed(chg, 2, "%") if chg is not None else "n/a"
        if last is not None and row.get("stale"):
            change, any_stale = "Prior close", True
        items.append((label, level, change))
    return items, any_stale


# Market strip ------------------------------------------------------------------
# The tape between deploys: .cache/strip/strip.json, written by
# tools/strip_data.py every 15 minutes while the NYSE is open and once after
# the European and Asian closes. Shown in place of the latest note's closes
# when it is newer than that note's close; each figure carries its own time.

STRIP_DATA = ROOT / ".cache" / "strip" / "strip.json"


def strip_when(it):
    """"2:45 pm ET" for a market still trading, "Close, 22 Oct" once it has shut."""
    if it.get("state") == "open" and it.get("time"):
        return f'{clock(dt.datetime.fromisoformat(it["time"]).astimezone(NY))} ET'
    return f'Close, {short_day(it["day"])}'


def load_strip(latest):
    """(tape items, title, source line) from the strip, or None to use the note."""
    try:
        strip = json.loads(STRIP_DATA.read_text(encoding="utf-8"))
        updated = dt.datetime.fromisoformat(strip["updated"]).astimezone(NY)
        items = strip["items"]
    except (OSError, ValueError, KeyError, TypeError):
        return None
    if latest:
        close_h = 13 if nyse.close_time(latest["day"]) == "1:00 pm" else 16
        if updated <= dt.datetime.combine(latest["day"], dt.time(close_h), NY):
            return None  # the note's closes are newer
    closes = (latest or {}).get("closes") or {}
    rows, srcs = [], set()
    for label, key, dec in TAPE:
        it = items.get(key)
        if it and finite(it.get("last")) and finite(it.get("chg")):
            last, chg = it["last"], it["chg"]
            when = strip_when(it)
            srcs.add(it.get("src", "Yahoo Finance"))
        elif latest and finite((closes.get(key) or {}).get("last")):
            # Never fetched yet: the note's close, dated.
            last, chg = closes[key]["last"], (closes[key].get("chg") if finite(closes[key].get("chg")) else None)
            when = f'Close, {short_day(latest["date"])}'
        else:
            rows.append((label, "n/a", "", ""))
            continue
        if key in RATES:
            level = f"{last:.{dec}f}%"
            change = signed(chg, 0, "bp") if chg is not None else "n/a"
        else:
            level = f"{last:,.{dec}f}"
            change = signed(chg, 2, "%") if chg is not None else "n/a"
        rows.append((label, level, change, when))
    tape = "".join(
        f'<li class="tape__item"><span class="tape__name">{n}</span>'
        f'<span class="tape__level">{level}</span><span class="tape__chg {move_class(change)}">{change}</span>'
        f'<span class="tape__when">{when}</span></li>'
        for n, level, change, when in rows)
    title = f'Markets {day_med(updated.date())}, as of {clock(updated)} ET'
    ten = items.get("ust10y") or {}
    ten_src = ("FRED for the US 10Y yield" if ten.get("src") == "FRED"
               else "the CBOE 10-year yield index for the US 10Y yield" if ten else "")
    src = ("Last price and change on the previous close, each with its time or close date. Sources: Yahoo Finance"
           + (f", {ten_src}" if ten_src else "") + ". Futures and FX may be delayed.")
    return tape, title, src


def finite(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


# Page ------------------------------------------------------------------------

THEME_BOOT = (
    "(function(){var t='dark';"
    "document.documentElement.setAttribute('data-theme',t);"
    "var m=document.querySelector('meta[name=theme-color]');if(m)m.content='#000000'})();"
    # a signed-in reader (assets/account.js keeps the session): the header says Account, not Sign in
    "try{if(localStorage.getItem('andra-session'))document.documentElement.classList.add('signed')}catch(e){}"
    # inside a pane of Split screen (split-screen/): its gear changes the panes (assets/gear.css, assets/lang.js). Another site's frame throws.
    "try{if(self!==top&&/\\/split-screen\\/$/.test(top.location.pathname))document.documentElement.classList.add('in-pane')}catch(e){}"
)

# The space in three depths (assets/space.js) under the same conditions as that script: motion allowed.
SPACE_BOOT = ("try{if(window.requestAnimationFrame&&!matchMedia('(prefers-reduced-motion: reduce)').matches"
              ")document.documentElement.classList.add('has-space')}catch(e){}")
SPACE_HTML = ('<div class="space" aria-hidden="true"><i class="space__cloud"></i>'
              '<i class="space__far"></i><i class="space__near"></i></div>\n')

# Moving between pages. Leaving the homepage, its scene scales up and goes dark
# (assets/home.js, assets/home.css) and it leaves a note in sessionStorage; the section
# page's head picks it up before the first paint and marks html.arrive, so the page rises
# out of the dark (site.css, theme.css). Not under reduced motion; a note older than 8s is
# ignored.
ARRIVE_BOOT = (
    "(function(){try{var a=+sessionStorage.getItem('andra-arrive');sessionStorage.removeItem('andra-arrive');"
    "if(a&&Date.now()-a<8000&&!matchMedia('(prefers-reduced-motion: reduce)').matches)"
    "document.documentElement.classList.add('arrive')}catch(e){}})();"
)

# From one section page to another: a view transition across pages (Chrome, Edge, Safari;
# others change page as before). Every page but the homepage opts in, so the homepage keeps
# its own way out and the way back to it is unchanged. The header stays put, the page
# before fades and the next one rises into place; from the menu, the section's name flies into the new page's title (owner-
# approved, 1 Nov 2026; site.css has the motion).
VIEW_TRANSITION = "@media (prefers-reduced-motion: no-preference){@view-transition{navigation:auto;types:section}}"

# Towards the homepage and the account page (owner-approved, 7 Dec 2026): these two pages
# speak the homepage's language and have no site header, so they take no part in the move
# between sections. Before, the page left was simply cut; now it fades to black (300ms, home.css)
# and the homepage plays its short opening, or the account page rises out of the dark (ACCOUNT_BOOT).
HOME_VT = "@media (prefers-reduced-motion: no-preference){@view-transition{navigation:auto;types:home}}"

# The account page's head: it rises out of the dark when it comes from the homepage (ARRIVE_BOOT)
# and when it comes from another page by that fade to black.
ACCOUNT_BOOT = ARRIVE_BOOT + (
    "addEventListener('pagereveal',function(e){var v=e.viewTransition;if(!v)return;v.ready.catch(function(){});"
    "if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('arrive')});"
)

# The arriving half of that move, in the head so it runs before the page's first frame (the
# moment the browser takes its picture of the new page). assets/site.js leaves a note as the
# page before goes (andra-move: whether the move started from the menu, and whether it goes
# back in history). The new page marks the move "enter" (its main rises into place), "back"
# (it comes down instead) and, from the menu, "menu" when its title sits on one line, so the
# name can fly into it; a title that wraps would land as a different shape, so there the name
# simply fades. The expect link holds the first frame until main is parsed, title included.
MOVE_BOOT = (
    "addEventListener('pagereveal',function(e){var v=e.viewTransition;if(!v)return;"
    # a transition cut short (a second click, a map's own navigation) rejects ready: not an error
    "v.ready.catch(function(){});"
    "v.types.add('enter');var n=null;"
    "try{n=JSON.parse(sessionStorage.getItem('andra-move'));sessionStorage.removeItem('andra-move')}catch(x){}"
    "if(!n||!(Date.now()-n.at<8000))return;if(n.back)v.types.add('back');"
    "var h=n.menu&&document.querySelector('main .page__title');"
    "if(h&&h.offsetHeight&&h.offsetHeight<parseFloat(getComputedStyle(h).fontSize)*1.5)v.types.add('menu')});"
)

# Faster moves between pages: where the browser supports speculation rules (Chrome, Edge),
# a page's HTML is fetched while the pointer rests on its link (or, on phones, when the
# browser judges a link likely), so the click opens it without waiting for the network.
# Only the HTML is fetched: no script runs before the click, nothing is shown, and a PDF
# or a link that opens elsewhere is never fetched ahead. Other browsers ignore it.
SPECULATION = ('<script type="speculationrules">'
               '{"prefetch":[{"where":{"and":[{"href_matches":"/*"},'
               '{"not":{"selector_matches":"a[href$=\\".pdf\\"], a[download], a[target]"}}]},'
               '"eagerness":"moderate"}]}'
               '</script>')

# The homepage's opening (assets/home-scenes.css, assets/home.js), marked before the first paint: the full one once a visit, a
# shorter one after. Not for a link to one of its scenes. If the script never starts, everything shows after five seconds.
HOME_BOOT = ('(function(){var d=document.documentElement;if(location.hash||matchMedia("(prefers-reduced-motion: reduce)").matches)return;'
             'd.classList.add("opening");try{if(sessionStorage.getItem("andra-opened"))d.classList.add("opening--quick")}catch(e){}'
             'setTimeout(function(){d.classList.add("is-live")},5000)})();')

# /profile/'s redirect to Companies (profile_redirect()).
PROFILE_REDIRECT_JS = ("var t=new URLSearchParams(location.search).get('t');"
                       "location.replace('../companies/'+(t?'live/?t='+encodeURIComponent(t):''));")


# How many tools and simulators there are, in words (kept in step with LAB_N and SIM_N below, which the build checks).
NUM_WORD = {5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten", 16: "Sixteen", 17: "Seventeen", 18: "Eighteen", 19: "Nineteen", 20: "Twenty", 21: "Twenty-one"}
LAB_N, SIM_N = 11, 10   # the Lab's ten and the Portfolio monitor, which has its own page
TOOLS_N = NUM_WORD[LAB_N + SIM_N]
HOME_ARROW = ('<svg class="arr" viewBox="0 0 64 10" aria-hidden="true"><path d="M0 5h62M57 1l5 4-5 4" fill="none" '
              'stroke="currentColor" stroke-width="1"/></svg>')


# The homepage's tools, in its order: address, name, line, the film in assets/home/, and whether the film is shown whole.
HOME_TOOLS = (
    ("live-markets/", "Live Markets", "Shares, indices, currencies and crypto, live.", "live-markets", False),
    ("companies/", "Companies", "Every US-listed company, and how they connect.", "companies", True),
    ("hedge-fund-data/orbit/", "From Orbit", "Fires, gas flares and night lights, seen from space.", "orbit", False),
    ("hedge-fund-data/positioning/", "Positioning", "Where the big money is crowded, week by week.", "positioning", False),
    ("world/", "World Markets", "Fifty markets on one globe.", "world", True),
    ("crypto/bitcoin/", "Bitcoin", "Every rise and fall since 2010, beside gold and shares.", "bitcoin", False),
    ("simulators/trading-simulator/", "Simulator", "One real session, hidden, and $100,000 of paper money.", "simulator", False),
    ("careers/", "Careers", "Interviews, firms and dates: the way into the industry.", "careers", True))
HOME_ZOOMS = (2.4, 3.6, 4.8, 6, 7.2, 7.2)  # the map zoom of each picture of the dive (assets/home/map-0 to map-5)
HOME_POINTS = (7923, 4000, 6415, 7948, 687)  # in assets/home/points.bin: land, heat, aircraft, ships, business jets


def home_src(name):
    return f'assets/home/{name}?v={ver("home/" + name)}'


def home_film(name):
    """The address of a picture or film the script fetches after the page; phones get the smaller copy beside it (-s)."""
    return f'data-src="{home_src(name)}"'


def page(notes):
    """The homepage (owner-approved, 30 Dec 2026: docs/proposals/home-idea.html): what Andra is for, told in seven
    scenes that turn into one another (assets/home.css, assets/home-scenes.css, assets/home.js). Its figures are read from
    the same caches as the pages they link to; one whose data is missing is left out."""
    strait = json.loads((ROOT / "data" / "home_strait.json").read_text(encoding="utf-8"))
    # strait: ships a day through Hormuz from 23 Nov 2025 (IMF PortWatch); the line starts on 1 Dec 2025
    data = {"strait": strait, "from": 8, "points": HOME_POINTS, "world": home_src("points.bin"),
            "dust": f'assets/home-dust.js?v={ver("home-dust.js")}'}
    # the bar's group words open each group's map, as the site header does (owner, 7 Dec 2026)
    menu = "".join(f'<a href="{GROUP_MAPS[key][0] if key in GROUP_MAPS else links[0][1]}">{name}</a>' for key, name, _, links in NAV_GROUPS)
    go = lambda href, words: f'<a class="go" href="{href}">{words}{HOME_ARROW}</a>'
    lit = lambda text: " ".join(f'<span class="w">{w}</span>' for w in text.split())
    figures = "".join(f'<li><a href="hedge-fund-data/{slug}/" data-l="{kind}"><b>{value}</b><span>{label}</span></a></li>'
                      for slug, label, value, kind in page_hedgefund.home_figures(sys.modules[__name__]))
    zooms = "".join(f'<img data-z="{z}" {home_film(f"map-{i}.webp")} alt="" decoding="async">' for i, z in enumerate(HOME_ZOOMS))
    films = "".join(f'<video class="{"on" if i == 0 else ""}{" c" if whole else ""}" {home_film(f"tool-{film}.mp4")} muted loop playsinline '
                    f'preload="none" tabindex="-1"></video>' for i, (_, _, _, film, whole) in enumerate(HOME_TOOLS))
    tools = "".join(f'<li class="{"on" if i == 0 else ""}"><a href="{href}"><b>{name}</b><span>{line}</span></a></li>'
                    for i, (href, name, line, _, _) in enumerate(HOME_TOOLS))
    documents = len(universe_docs(load_library(), notes))
    earth = lambda name, first: (f'<source media="(max-aspect-ratio:4/5)" srcset="{home_src(f"earth-{name}-s.webp")}">'
                                 f'<img src="{home_src(f"earth-{name}.webp")}" alt=""{first}>')
    year = dt.datetime.now(dt.timezone.utc).year
    return shell(
        title="Andra Markets: close the information gap",
        desc="Markets pay whoever knows first. Andra Markets puts the map, the hedge fund data, the research and the tools professionals use in the hands of retail investors, free.",
        body=f"""<canvas id="am" aria-hidden="true"></canvas>
<header class="bar"><a class="brand" href="#top" aria-label="Andra Markets, home"><img src="assets/andra-mark-dark.png" alt="" width="140" height="160"><span>Andra Markets</span></a>
<nav class="nav" aria-label="Sections">{menu}<a href="forum/">Forum</a></nav>{gear_menu("")}<button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="sheet">Menu</button></header>
<nav class="sheet" id="sheet" aria-label="Menu">{menu}<a href="forum/">Forum</a><a href="contact/">Contact us</a><a href="account/">{ACCOUNT_WORDS}</a>{lang_row("langs sheet__langs")}</nav>
<main id="main">
<section class="s hero" id="top"><div class="pin"><div class="bgs"><picture class="bg nt">{earth("night", "")}</picture><picture class="bg dy">{earth("day", ' fetchpriority="high"')}</picture><i class="sun" aria-hidden="true"></i></div>
<div class="mid"><h1>Close the information gap.</h1><p class="gos">{go("account/", "Create a free account")}</p></div></div></section>
<section class="s say" id="record"><div class="pin"><img id="hs" src="{home_src("horse.webp")}" alt="" width="681" height="774"><div class="state"><p class="st1" data-i18n-words>{lit("Markets pay whoever knows first.")}</p></div></div></section>
<section class="s dive" id="map"><div class="pin"><div class="lv" aria-hidden="true">{zooms}</div><i class="sh sh0"></i><i class="sh sh1"></i><i class="sh sh2"></i><p class="here" aria-hidden="true">Strait of Hormuz</p><canvas id="hz" role="img" data-title="ships" aria-label="Ships a day through the Strait of Hormuz, December 2025 to December 2026: 78 a day on average in February, 3 in March"></canvas>
<div class="tx t0"><h2><a href="market-map/">Market Map</a></h2><p class="copy">The ports, mines, pipelines and sea routes that move prices.</p>{go("market-map/", "Open the map")}</div>
<div class="tx t1" id="strait"><h2>In February, 78 ships a day. In March, 3.</h2><p class="copy">Before the war, a fifth of the oil the world uses went through here.</p>{go("hedge-fund-data/ships/", "See the ships")}</div>
<p class="src">Seven-day average to 20 December 2026. Source: IMF PortWatch. <span>Map imagery: Esri, Maxar, Earthstar Geographics.</span></p></div></section>
<section class="s hfd" id="data"><div class="pin"><canvas id="gl" aria-hidden="true"></canvas><div class="tx"><h2><a href="hedge-fund-data/">Hedge Fund Data</a></h2><p class="copy">Ships, jets, satellites, filings, bets and readers.</p>{f'<ul class="hf">{figures}</ul>' if figures else ""}{go("hedge-fund-data/", "See the data")}</div></div></section>
<section class="s lib" id="library"><div class="pin"><div class="bg" aria-hidden="true"><img {home_film("galaxy.webp")} alt="" decoding="async"></div><div class="tx"><h2><a href="research/">Research Library</a></h2><p class="copy">{documents:,} documents, each one a star.</p>{go("research/", "Enter the library")}</div></div></section>
<section class="s tools" id="tools"><div class="pin"><div class="scr" aria-hidden="true">{films}</div><div class="tx"><h2>Then make up your own mind.</h2><ul class="tl">{tools}</ul>{go("tools-map/", "All the tools")}</div></div></section>
<canvas id="mo" aria-hidden="true"></canvas><section class="s end" id="contact"><div class="pin"><div class="bg" aria-hidden="true"><img {home_film("earth-close.webp")} alt="" decoding="async"></div><div class="mid"><h2>Now you know where to look.</h2><p class="lead">The map, the data and the library are all here. Free to use.</p><p class="gos">{go("account/", "Create a free account")}</p></div>
<footer class="foot"><span>&copy; {year} Andra Markets</span><span><a href="privacy/">Privacy and cookies</a></span></footer></div></section>
</main>
<script type="application/json" id="home-data">{json.dumps(data, separators=(",", ":")).replace("<", "\\u003c")}</script>""",
        home="",
        base="",
        scripts=("home.js",),
        nav=False,
        footer=False,
        scene=False,
        bare=("home.css", "home-scenes.css"),
        ld={"@context": "https://schema.org", "@graph": [
            ld_org(), dict({"@type": "WebSite", "name": "Andra Markets"}, **({"url": abs_url()} if SITE_URL else {}))]},
        head=(f'\n<link rel="preload" href="{home_src("earth-night-s.webp")}" as="image" type="image/webp" media="(max-aspect-ratio:4/5)">'
              f'\n<link rel="preload" href="{home_src("earth-night.webp")}" as="image" type="image/webp" media="not all and (max-aspect-ratio:4/5)">'
              f'\n<script>{HOME_BOOT}</script>'
              f'\n<style>{HOME_VT}</style>'
              # without JavaScript the scenes follow one another as plain screens, with their words lit
              '\n<noscript><link rel="stylesheet" href="assets/home-noscript.css"></noscript>'),
    )


def dashboards_index():
    """Every dashboard on one page (they were a homepage section until 31 Oct 2026)."""
    dash_data = load_dash_data()
    filters = f'<button type="button" class="chip" data-filter="all" data-label="All" aria-pressed="true">All <span class="chip__n">{len(DASHBOARDS)}</span></button>' + "".join(
        f'<button type="button" class="chip" data-filter="{key}" data-label="{label}" aria-pressed="false">{short} '
        f'<span class="chip__n">{sum(1 for x in DASHBOARDS if x[1] == key)}</span></button>'
        for key, label, short in CATEGORIES
    )
    cat_label = {k: label for k, label, _ in CATEGORIES}

    # Each tile leads with its reading (a figure and one line), then the chart with
    # its names and values written on it (owner-approved, 1 Nov 2026). A tile
    # without figures keeps its description and "Data pending".
    def tile(i, key, cat, name, desc, source):
        rec = dash_data.get(key)
        reading = tile_reading(key, rec) if rec else None
        if rec:
            figure = f'<div class="dash-tile__chart draw">{REAL[key](rec)}</div>'
            src = f'{cat_label[cat]}. {esc(rec["source"])}, {tile_asof(key, rec)}'
        else:
            figure = '<div class="dash-tile__chart dash-tile__chart--pending"><p>Data pending</p></div>'
            src = f"{cat_label[cat]}. {source}."
        lead = (f'<p class="dash-tile__fig">{reading[0]}</p><p class="dash-tile__sub">{reading[1]}</p>' if reading
                else f'<p class="dash-tile__sub">{desc}</p>')
        return (f'<li class="dash-tile reveal" data-cat="{cat}" style="--i:{i % 3}">'
                f'<a href="{DASH_PAGES[key][0]}/" class="dash-tile__link">'
                f'<div class="dash-tile__top"><h3 aria-level="2">{name}</h3><span class="dash-tile__go">{icon("arrow-up-right")}</span></div>'
                f'<div class="dash-tile__read">{lead}</div>{figure}'
                f'<p class="dash-tile__src">{src}</p></a></li>')

    tiles = "".join(tile(i, *t) for i, t in enumerate(DASHBOARDS))
    # The newest session among the daily tiles (inflation is monthly).
    days = [rec["asof"] for key, rec in dash_data.items() if key != "inflation_labour" and rec.get("asof")]
    asof = ""
    if days:
        last = dt.date.fromisoformat(max(days))
        asof = f'\n      <p class="page__asof">Figures to the close of {last:%A} {day_med(last)}. Each tile names its own source and date.</p>'
    body = f"""<main id="main" class="page">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Dashboards</h1>
      <p class="lede">Interactive views across rates, equities, macro and cross-asset. Open any one for its full history.</p>{asof}
    </header>
    <section class="dash dash-index" aria-label="All dashboards">
      <div class="filters" role="group" aria-label="Filter dashboards by category">{filters}</div>
      <p class="filters__status" role="status" aria-live="polite">Showing all {len(DASHBOARDS)} dashboards</p>
      <ul class="dash-grid">{tiles}</ul>
    </section>
  </div>
</main>"""
    return shell(title="Dashboards: Andra Markets",
                 desc="Interactive views across rates, equities, macro and cross-asset, each with its source and date.",
                 body=body, home="../", base="../", path="dashboards/", scripts=("dash-wall.js",))

# The header menu in four groups (owner-approved, 31 Oct 2026): each opens a panel the
# width of the page, its links with a line each. On phones and tablets the same markup
# is the menu sheet: the group names in a row and one group under them, its sections in
# the panel's cards one under another (owner-approved, 2 Nov 2026). Six sections in
# every group (owner-approved, 1 Nov 2026): Tools holds the sixteen Lab tools and
# Simulators in six themes. Each theme is a page of its own (owner, 4 Nov 2026: a link
# into the Lab page halfway down did not feel like a section), as in the other groups:
# TOOL_THEMES builds them.
# The picture of each group, drawn in lines in the middle of its menu: the same four scenes
# as the homepage (assets/home.js), as still drawings. The Research one is the S&P 500 at the
# close of every published note.
def _proj(p, yaw, pitch):
    x, y, z = p
    c, sn = math.cos(yaw), math.sin(yaw)
    x, z = c * x + sn * z, -sn * x + c * z
    c, sn = math.cos(pitch), math.sin(pitch)
    y, z = c * y - sn * z, sn * y + c * z
    k = 3.4 / (3.4 - z)
    return x * k, -y * k, z


def _paths(lines, yaw, pitch, hide_back=False):
    front, back = [], []
    for pts in lines:
        run, was_back = [], None
        for q in pts:
            X, Y, Z = _proj(q, yaw, pitch)
            is_back = hide_back and Z < 0
            if was_back is not None and is_back != was_back and run:
                (back if was_back else front).append(run + [(X, Y)])
                run = []
            run.append((X, Y))
            was_back = is_back
        if len(run) > 1:
            (back if was_back else front).append(run)
    d = lambda runs: "".join("M" + "L".join(f"{x:.3f},{y:.3f}" for x, y in r) for r in runs)
    return (f'<path class="bk" d="{d(back)}"/>' if back else "") + f'<path d="{d(front)}"/>'


_NAV_ART = {}


def nav_art(key):
    if key in _NAV_ART:
        return _NAV_ART[key]
    lin = lambda a, b, n: [a + (b - a) * i / n for i in range(n + 1)]
    if key == "markets":
        r, lines = 0.82, []
        for lat in (-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05):
            lines.append([(r * math.cos(lat) * math.cos(t), r * math.sin(lat), r * math.cos(lat) * math.sin(t)) for t in lin(0, math.tau, 96)])
        for k in range(12):
            lon = k / 12 * math.tau
            lines.append([(r * math.cos(t) * math.cos(lon), r * math.sin(t), r * math.cos(t) * math.sin(lon)) for t in lin(-1.5708, 1.5708, 48)])
        body = _paths(lines, 0.5, 0.28, hide_back=True)
        body += _paths([[(math.cos(t) * 1.16, math.sin(t) * 1.16 * 0.32, math.sin(t) * 1.16 * 0.95) for t in lin(0, math.tau, 120)]], 0.5, 0.28)
    elif key == "tools":
        def f(x, z):
            tm = (z + 1) / 2
            return (x * 0.98, (-0.42 + 0.62 * x * x * (1.25 - 0.75 * tm) + 0.2 * math.exp(-2.2 * tm) - 0.1 * x * (1 - tm)) * 0.9, z * 0.8)
        lines = [[f((k - 6) / 6, z) for z in lin(-1, 1, 40)] for k in range(13)] + [[f(x, (k - 5) / 5) for x in lin(-1, 1, 40)] for k in range(11)]
        body = _paths(lines, -0.5, 0.42)
    elif key == "research":
        vals = []
        for fp in sorted((ROOT / "data" / "notes").glob("*.json")):
            try:
                rec = json.loads(fp.read_text(encoding="utf-8"))
                v = (rec.get("closes") or {}).get("spx", {}).get("last")
                if v and rec.get("published", True):
                    vals.append(v)
            except Exception:
                pass
        vals = vals or [1, 1]
        lo, hi = min(vals), max(vals)
        sy = lambda v: (-0.5 + (v - lo) / ((hi - lo) or 1) * 1.05) * 0.85
        xs = [-0.92 + j / max(1, len(vals) - 1) * 1.84 for j in range(len(vals))]
        lines = [[(x, sy(v), 0) for x, v in zip(xs, vals)]] + [[(x, -0.62 * 0.85, 0), (x, sy(v), 0)] for x, v in zip(xs, vals)]
        body = _paths(lines, 0, 0)
    else:
        hs, lines = (0.28, 0.44, 0.36, 0.64, 0.56, 0.86, 0.78, 1.08, 1.3), []
        cx = ((len(hs) - 1) * 0.215 + 0.15) / 2
        for j, h in enumerate(hs):
            x0, zc = j * 0.215, (j % 3 - 1) * 0.08
            P = lambda x, y, z: ((x0 + x * 0.15 - cx) * 0.78, (-0.62 + y * h) * 0.92 + 0.02, (zc + (z - 0.5) * 0.15) * 0.9)
            for y in (0, 1):
                lines.append([P(0, y, 0), P(1, y, 0), P(1, y, 1), P(0, y, 1), P(0, y, 0)])
            for x, z in ((0, 0), (1, 0), (1, 1), (0, 1)):
                lines.append([P(x, 0, z), P(x, 1, z)])
            rows = max(2, round(h / 0.1))
            for rr in range(rows):
                y = (rr + 0.5) / rows
                lines.append([P(0, y, 1), P(1, y, 1), P(1, y, 0)])
        body = _paths(lines, -0.45, 0.16)
    _NAV_ART[key] = f'<svg class="nav__art" viewBox="-1.4 -1.05 2.8 2.1" aria-hidden="true">{body}</svg>'
    return _NAV_ART[key]


# Companies followed in each market (UNIVERSE in tools/calendar_data.py) and in all three
# (owner, 5 Dec 2026: 3,000; 2,100 since 27 Nov 2026, 400 a market before).
MARKET_N = {"us": 1500, "europe": 600, "asia": 900}
CO_TOTAL = f"{sum(MARKET_N.values()):,}"
# What each market's companies are, said in a sentence: "against {CO_FOLLOWED[m]}".
CO_FOLLOWED = {"us": "the 1,500 companies of the S&amp;P 1500",
               "europe": "the 600 companies of the STOXX Europe 600",
               "asia": "the 900 largest companies in the six Asian markets"}

# In the order of the menu (owner, 28 Nov 2026): Markets, Research, Hedge Fund Data, Tools, Crypto, Careers.
NAV_GROUPS = (
    ("markets", "Markets", "Prices, rates and what is coming, with each figure's source and date.", (
        ("Live Markets", "live-markets/", "Live prices, a chart for any symbol and a heatmap."),
        ("Dashboards", "dashboards/", "Nine views across rates, equities, macro and cross-asset."),
        ("Fed &amp; Rates", "fed-rates/", "Policy rate, FOMC odds and countdown, the Treasury curve."),
        ("Calendar", "calendar/", "Releases, central banks and earnings, five weeks ahead."),
        ("World", "world/", "Fifty markets compared on the same scale."),
        ("Market Map", "market-map/", "Ports, mines, refineries, pipelines and sea routes, from space."),
        ("FX", "fx/", "The dollar and thirty-nine currencies against it."),
        ("Companies", "companies/", f"Earnings and figures for {CO_TOTAL} companies."))),
    ("research", "Research", "What happened and why, on the record.", (
        ("Daily note", "reports/", "One note every US trading day, after the close."),
        ("Research Library", "research/", "Every report, filing and close note, as the stars of a galaxy."),
        ("Chart of the day", "chart-of-the-day/", "One chart from each session's close note."),
        ("Central banks", "central-banks/", "The Fed, ECB, BoE and BoJ: rates, last moves, next meetings."),
        ("Recession watch", "recession-watch/", "The curve, the Sahm rule, claims, credit and conditions."),
        ("Market history", "market-history/", "The S&amp;P 500 since 1928, episode by episode."),
        ("Filing Analyzer", "analyzer/", "A team of drones reads a company's SEC filing and marks what matters."))),
    # A sixth group (owner, 28 Nov 2026), third in the menu: alternative data, each kind on its own full screen.
    ("hedge-fund-data", "Hedge Fund Data", "What ships, jets, satellites, filings, bets and readers show.", (
        ("Ships", "hedge-fund-data/ships/", "Vessels at sea, and the transits of the world's chokepoints."),
        ("From orbit", "hedge-fund-data/orbit/", "Fires, gas flares and night lights, seen by satellite."),
        ("Jets", "hedge-fund-data/jets/", "Business jets in the air, and the airfields they use."),
        ("Attention", "hedge-fund-data/attention/", "What people are reading on Wikipedia, against its normal."),
        ("Predictions", "hedge-fund-data/predictions/", "What Polymarket and Kalshi price, and how it moved."),
        ("Positioning", "hedge-fund-data/positioning/", "Speculators in futures, and short selling by share."),
        ("Insiders", "hedge-fund-data/insiders/", "Insiders' open-market trades and federal contracts."),
        ("Power", "hedge-fund-data/power/", "Electricity demand by grid, and air passengers by day."))),
    ("tools", "Tools", f"{TOOLS_N} tools and simulators that run in your browser.", (
        ("Options", "lab/options/", "The payoff at expiry and Black-Scholes with its Greeks."),
        ("Bonds", "lab/bonds/", "Price, duration and convexity; yield to maturity."),
        ("Risk &amp; portfolio", "lab/risk-and-portfolio/", "Your own portfolio, correlation, the efficient frontier, position size and VaR."),
        ("Valuation &amp; growth", "lab/valuation-and-growth/", "Discounted cash flow and compound growth."),
        ("Market replays", "simulators/market-replays/", "The Trading Simulator, Trade the History and the Panic Test, on real markets."),
        ("Strategy games", "simulators/strategy-games/", "Guess the Fed and the Portfolio Builder."))),
    # A fifth group (owner, 27 Nov 2026). One section so far: where the day's trading is registered, and the hundred largest coins.
    ("crypto", "Crypto", "Where the coins trade, and what they are worth.", (
        ("Where it trades", "crypto/exchanges/", "The real Earth with the day's trading by country."),
        ("Prices", "crypto/prices/", "The hundred largest coins: their shares, their moves and their last seven days."),
        ("Compare", "crypto/compare/", "Up to four of the hundred coins side by side, with the chart to export."),
        ("Bitcoin", "crypto/bitcoin/", "The price since 2010, its halvings and falls, and how it has done beside the markets."),
        ("Pulse", "crypto/pulse/", "Bitcoin's queue of transactions, live, and every block as it is found."),
        ("Liquidations", "crypto/liquidations/", "Leveraged traders closed out on Binance, live, as they happen."),
        ("Derivatives", "crypto/derivatives/", "The swing the market expects, funding, futures and options."),
        ("Network", "crypto/network/", "Lightning on the Earth, the hashrate, miners and fees."),
        ("Stablecoins &amp; DeFi", "crypto/stablecoins/", "The dollars on blockchains and the money at work there."),
        ("Fear &amp; Greed", "crypto/fear-greed/", "The market's mood from 0 to 100, day by day."),)),
    ("careers", "Careers", "For students breaking into markets.", (
        ("Interview prep", "interview-prep/", "This week's markets and the questions interviewers ask."),
        ("Interview simulator", "interview-simulator/", "A mock interview in six divisions, answered aloud or typed, with a report kept in your account."),
        ("Break into Wall Street", "break-into-wall-street/", "Roles, CV, networking, technicals, visas."),
        ("Recruiting calendar", "recruiting-calendar/", "When US firms open and close applications."),
        ("Firms", "firms/", "The banks, boutiques and funds that hire, and for what."),
        ("Application tracker", "application-tracker/", "Your applications, deadlines and contacts, kept in your browser."))),
)
if not CRYPTO_PUBLIC:
    NAV_GROUPS = tuple(g for g in NAV_GROUPS if g[0] != "crypto")


# A small chart drawn beside each section in the open menu (owner-approved, 1 Nov 2026): a
# line drawing in ink that says what the section is, with no figures, so it never reads as
# data. Paths have pathLength 1, so site.css draws each from 0 to 1; .dot and .soft show
# once the line is drawn; .base is the axis.
NAV_CHARTS = {
    "live-markets/": '<path class="base" d="M2 60H110"/><path class="draw bar" pathLength="1" d="M14 50V26M32 44V18M50 52V30M68 38V14M86 30V8"/><path class="soft" d="M14 56V20M32 50V12M50 58V24M68 44V8M86 36V4"/><circle class="dot" cx="104" cy="14" r="3"/>',
    "dashboards/": '<path class="base" d="M2 60H110"/><path class="draw" pathLength="1" d="M2 50L18 42L30 46L44 30L58 34L72 20L86 26L110 10"/><circle class="dot" cx="110" cy="10" r="3"/>',
    "fed-rates/": '<path class="base" d="M2 60H110"/><path class="draw" pathLength="1" d="M2 52H24V42H46V32H68V24H84"/><path class="soft" d="M84 24H96V30H110"/><circle class="dot" cx="84" cy="24" r="3"/>',
    "calendar/": '<path class="base" d="M2 44H110"/><path class="draw" pathLength="1" d="M14 44V26M34 44V32M54 44V14M74 44V30M94 44V20"/><circle class="dot" cx="54" cy="14" r="3"/>',
    "world/": '<path class="soft" d="M56 4L84 18L82 46L56 60L30 46L28 18Z"/><path class="draw" pathLength="1" d="M56 12L74 22L78 42L56 50L38 40L34 22Z"/><circle class="dot" cx="78" cy="42" r="3"/>',
    "market-map/": '<path class="base" d="M2 60H110"/><path class="soft" d="M4 18C22 6 36 20 30 34S48 56 60 44M78 8C96 10 108 22 100 38"/><path class="draw" pathLength="1" d="M10 40C34 60 58 12 98 26"/><circle class="dot" cx="98" cy="26" r="3"/>',
    "fx/": '<path class="draw" pathLength="1" d="M2 14C30 18 50 46 110 50"/><path class="draw" pathLength="1" d="M2 48C34 44 60 18 110 14"/><circle class="dot" cx="57" cy="32" r="3"/>',
    "companies/": '<path class="base" d="M2 60H110"/><path class="draw bar" pathLength="1" d="M12 60V42M28 60V32M44 60V38M60 60V22M76 60V28M92 60V12"/>',
    "lab/options/": '<path class="base" d="M2 60H110"/><path class="soft" d="M48 8V60"/><path class="draw" pathLength="1" d="M2 46H48L106 8"/><circle class="dot" cx="106" cy="8" r="3"/>',
    "lab/bonds/": '<path class="base" d="M2 60H110"/><path class="soft" d="M8 16L67 60"/><path class="draw" pathLength="1" d="M6 6C22 34 50 50 108 56"/><circle class="dot" cx="28" cy="31" r="3"/>',
    "lab/risk-and-portfolio/": '<path class="base" d="M4 4V60H110"/><path class="draw" pathLength="1" d="M34 58C14 48 14 32 30 24C50 14 76 10 104 6"/><circle class="dot" cx="30" cy="24" r="3"/>',
    "lab/valuation-and-growth/": '<path class="base" d="M2 60H110"/><path class="draw bar" pathLength="1" d="M14 60V40M30 60V43M46 60V46M62 60V49M78 60V52M98 60V14"/>',
    "simulators/market-replays/": '<path class="base" d="M2 60H110"/><path class="soft" d="M22 14H110"/><path class="draw" pathLength="1" d="M2 30L12 22L22 14L30 26L38 44L46 54L56 48L66 38L78 30L90 22L100 16L110 12"/><circle class="dot" cx="110" cy="12" r="3"/>',
    "simulators/strategy-games/": '<path class="soft" d="M44 32H96M44 32L96 52"/><path class="draw" pathLength="1" d="M8 32H44L96 12"/><circle class="dot" cx="96" cy="12" r="3"/>',
    "reports/": '<path class="base" d="M2 60H110"/><path class="draw" pathLength="1" d="M2 46L20 40L36 44L52 30L68 34L84 20L104 24"/><circle class="dot" cx="104" cy="24" r="3"/>',
    "research/": '<path class="draw" pathLength="1" d="M10 12H92M10 24H104M10 36H82M10 48H96"/><path class="soft" d="M10 60H70"/>',
    "interview-prep/": '<path class="draw" pathLength="1" d="M6 36L16 46L34 22"/><path class="draw" pathLength="1" d="M46 24H106M46 40H92"/>',
    "break-into-wall-street/": '<path class="base" d="M2 60H110"/><path class="draw" pathLength="1" d="M2 58H24V46H46V34H68V22H90V8"/><path class="soft" d="M84 14L90 8L96 14"/><circle class="dot" cx="90" cy="8" r="3"/>',
    "chart-of-the-day/": '<path class="soft" d="M4 4H108V60H4Z"/><path class="draw" pathLength="1" d="M14 48L30 40L44 44L60 28L76 32L98 16"/><circle class="dot" cx="98" cy="16" r="3"/>',
    "central-banks/": '<path class="base" d="M2 60H110"/><path class="soft" d="M2 56H28V50H54V40H80V44H110"/><path class="draw" pathLength="1" d="M2 52H20V42H40V30H66V38H88V46H110"/><circle class="dot" cx="110" cy="46" r="3"/>',
    "recession-watch/": '<path class="soft" d="M46 4V60M64 4V60"/><path class="base" d="M2 34H110"/><path class="draw" pathLength="1" d="M2 22C18 20 30 26 42 40C50 48 60 48 68 38C80 24 96 20 110 18"/><circle class="dot" cx="110" cy="18" r="3"/>',
    "market-history/": '<path class="base" d="M2 60H110"/><path class="draw" pathLength="1" d="M2 56L12 50L18 56L26 52L34 44L40 48L50 36L56 46L64 34L74 28L80 38L90 22L100 16L110 8"/><circle class="dot" cx="110" cy="8" r="3"/>',
    "interview-simulator/": '<path class="soft" d="M56 8A24 24 0 1 1 55.99 8"/><path class="draw" pathLength="1" d="M56 8A24 24 0 0 1 80 32M56 32V18"/><circle class="dot" cx="56" cy="32" r="3"/>',
    "recruiting-calendar/": '<path class="soft" d="M10 6H102V60H10ZM10 20H102"/><path class="draw" pathLength="1" d="M24 32H36M50 32H62M76 32H88M24 46H36M50 46H62"/><circle class="dot" cx="82" cy="46" r="3"/>',
    "firms/": '<path class="base" d="M2 60H110"/><path class="draw" pathLength="1" d="M10 60V30H30V60M38 60V10H62V60M70 60V24H90V60M96 60V40H106V60"/>',
    "application-tracker/": '<path class="soft" d="M6 6H36V58H6ZM41 6H71V58H41ZM76 6H106V58H76Z"/><path class="draw" pathLength="1" d="M11 16H31M11 26H31M11 36H31M46 16H66M46 26H66M81 16H101"/>',
}


# The menu's groups that are one map each: group key -> (the map's address, its link on the homepage).
CRYPTO_FOOT = ('<div class="foot__group"><p class="foot__gt">Crypto</p><a href="{base}crypto/">All crypto</a></div>')

GROUP_MAPS = {"markets": ("markets/", "All markets, on one map"),
              "tools": ("tools-map/", "All tools, on one map"),
              "research": ("research-map/", "All research, on one map"),
              "careers": ("careers/", "Everything for a career in markets, on one map"),
              "crypto": ("crypto/", "All of Crypto, around the Earth"),
              "hedge-fund-data": ("hedge-fund-data/", "Eight kinds of alternative data, on one map of the world")}


# The forum's own group in the menu (owner, 6 Dec 2026: "esta sección tendrá un grupo nuevo en el menú"), after
# Careers: a word that opens the chat room, like the groups that are one map. On the homepage it has a screen of its
# own after Careers (owner, 7 Dec 2026), written in page() itself, with the close's horizon behind it (data-shape 7).
NAV_LINKS = (("Forum", "forum/"),)


def nav_chart(href):
    paths = NAV_CHARTS.get(href)
    return f'<svg class="nav-chart" viewBox="0 0 112 64" aria-hidden="true">{paths}</svg>' if paths else ""


def nav_menu(base):
    groups = []
    for key, name, intro, links in NAV_GROUPS:
        if key in GROUP_MAPS:
            # These groups have no panel: their sections are all on their map (owner, 15 and 19 Nov 2026).
            # In the phone menu the name opens the group's sections where it stands (owner, 24 Dec 2026).
            secs = "".join(f'<a href="{base}{href}">{label}</a>' for label, href, _ in links)
            groups.append(f'<div class="nav__group"><a class="nav__btn" href="{base}{GROUP_MAPS[key][0]}">{name}</a>'
                          f'<button class="nav__fold" type="button" aria-expanded="false" aria-controls="nav-{key}">{name}{icon("caret-down")}</button>'
                          f'<div class="nav__sec" id="nav-{key}"><div>{secs}<a class="nav__all" href="{base}{GROUP_MAPS[key][0]}">All of {name}</a></div></div></div>')
            continue
        items = "".join(
            f'<li style="--k:{k}"><a href="{base}{href}">{nav_chart(href)}<span class="nav__name"><span class="nav__label">{label}</span>{icon("arrow-right")}</span>'
            f'<span class="nav__sub">{sub}</span></a></li>' for k, (label, href, sub) in enumerate(links))
        groups.append(f"""<div class="nav__group">
        <button class="nav__btn" type="button" aria-expanded="false" aria-controls="nav-{key}">{name}<svg class="icon nav__caret" aria-hidden="true"><use href="#i-caret-down"/></svg></button>
        <div class="nav__panel" id="nav-{key}">
          <div class="nav__inner">
            <div class="nav__intro">{nav_art(key)}<p class="nav__title">{name}</p><p class="nav__desc">{intro}</p></div>
            <ul class="nav__links{' nav__links--two' if len(links) > 2 else ''}">{items}</ul>
          </div>
        </div>
      </div>""")
    for name, href in NAV_LINKS:
        groups.append(f'<div class="nav__group"><a class="nav__btn" href="{base}{href}">{name}</a></div>')
    # phones only: the bar has no room for these two words
    groups.append(f'<div class="nav__acct"><a href="{base}account/">{ACCOUNT_WORDS}</a><a href="{base}contact/">Contact us</a></div>')
    groups.append(lang_row("langs nav__langs"))
    sep = "\n      "
    return f'<nav class="nav" id="site-nav" aria-label="Primary">{sep}{sep.join(groups)}\n    </nav>'


# Languages (owner-approved, 11 Dec 2026: docs/proposals/languages.html). The switcher's links
# carry the placeholder {{lang:xx}}, which tools/i18n.py turns into the address of this same
# page in that language once every page is written; each copy of a page in es/, pt/, fr/ and
# de/ is then made from the English page (tools/i18n.py), so the markup here is the only one.
# Beside the date of what stays in English in every language (a close note, an FX analysis, the
# week's block of Interview Prep): hidden in English, translated in the others (theme.css).
IN_ENGLISH = '<span class="in-en">In English</span>'
def lang_row(cls="langs"):
    """The five languages in a row, each named in its own language: the footer, the foot of the
    phone menu, the homepage's closing screen."""
    links = "".join(f'<a href="{{{{lang:{c}}}}}" hreflang="{c}" lang="{c}"{" aria-current=\"true\"" if c == "en" else ""}>{n}</a>'
                    for c, n, *_ in i18n.LANGS)
    return f'<nav class="{cls}" aria-label="Language" translate="no">{links}</nav>'


# The gear at the right end of every bar (owner-approved mock, 24 Dec 2026: docs/proposals/split-screen-gear.html):
# Settings, with no word. It holds the account, Contact, the five languages and Split screen (assets/gear.css, assets/lang.js).
GEAR = ('<svg class="gear__i" viewBox="0 0 256 256" aria-hidden="true"><path d="M128,80a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Zm109.94-52.79a8,8,0,0,0-3.89-5.4l-29.83-17-.12-33.62a8,8,0,0,0-2.83-6.08,111.91,111.91,0,0,0-36.72-20.67,8,8,0,0,0-6.46.59L128,41.85,97.88,25a8,8,0,0,0-6.47-.6A112.1,112.1,0,0,0,54.73,45.15a8,8,0,0,0-2.83,6.07l-.15,33.65-29.83,17a8,8,0,0,0-3.89,5.4,106.47,106.47,0,0,0,0,41.56,8,8,0,0,0,3.89,5.4l29.83,17,.12,33.62a8,8,0,0,0,2.83,6.08,111.91,111.91,0,0,0,36.72,20.67,8,8,0,0,0,6.46-.59L128,214.15,158.12,231a7.91,7.91,0,0,0,3.9,1,8.09,8.09,0,0,0,2.57-.42,112.1,112.1,0,0,0,36.68-20.73,8,8,0,0,0,2.83-6.07l.15-33.65,29.83-17a8,8,0,0,0,3.89-5.4A106.47,106.47,0,0,0,237.94,107.21Zm-15,34.91-28.57,16.25a8,8,0,0,0-3,3c-.58,1-1.19,2.06-1.81,3.06a7.94,7.94,0,0,0-1.22,4.21l-.15,32.25a95.89,95.89,0,0,1-25.37,14.3L134,199.13a8,8,0,0,0-3.91-1h-.19c-1.21,0-2.43,0-3.64,0a8.08,8.08,0,0,0-4.1,1l-28.84,16.1A96,96,0,0,1,67.88,201l-.11-32.2a8,8,0,0,0-1.22-4.22c-.62-1-1.23-2-1.8-3.06a8.09,8.09,0,0,0-3-3.06l-28.6-16.29a90.49,90.49,0,0,1,0-28.26L61.67,97.63a8,8,0,0,0,3-3c.58-1,1.19-2.06,1.81-3.06a7.94,7.94,0,0,0,1.22-4.21l.15-32.25a95.89,95.89,0,0,1,25.37-14.3L122,56.87a8,8,0,0,0,4.1,1c1.21,0,2.43,0,3.64,0a8.08,8.08,0,0,0,4.1-1l28.84-16.1A96,96,0,0,1,188.12,55l.11,32.2a8,8,0,0,0,1.22,4.22c.62,1,1.23,2,1.8,3.06a8.09,8.09,0,0,0,3,3.06l28.6,16.29A90.49,90.49,0,0,1,222.9,142.12Z"/></svg>')
SPLIT_ICONS = {1: '<path d="M.5.5h19v13H.5z"/>', 2: '<path d="M.5.5h19v13H.5zM10 .5v13"/>',
               3: '<path d="M.5.5h19v13H.5zM10 .5v13M10 7h9.5"/>', 4: '<path d="M.5.5h19v13H.5zM10 .5v13M.5 7h19"/>'}


def gear_menu(base, here=""):
    """here: the address of the page itself when it is one of the menu's own ("account/", "contact/")."""
    langs = "".join(f'<a href="{{{{lang:{c}}}}}" hreflang="{c}" lang="{c}"{" aria-current=\"true\"" if c == "en" else ""}>{n}</a>'
                    for c, n, *_ in i18n.LANGS)
    page = lambda path, words: f'<a href="{base}{path}"{" aria-current=\"page\"" if here == path else ""}>{words}</a>'
    split = "".join(f'<a href="{base}split-screen/?n={n}" data-split="{n}"{" aria-current=\"true\"" if n == 1 else ""}>'
                    f'<svg viewBox="0 0 20 14" aria-hidden="true">{SPLIT_ICONS[n]}</svg><span>{word}</span></a>'
                    for n, word in ((1, "Off"), (2, "Two"), (3, "Three"), (4, "Four")))
    # only in a pane of Split screen, which has no header (owner, 26 Dec 2026): the sections and the search are here
    go = "".join(f'<a href="{base}{href}">{name}</a>' for name, href in
                 (("Home", ""), *((name, GROUP_MAPS[key][0]) for key, name, _, _ in NAV_GROUPS if key in GROUP_MAPS), *NAV_LINKS))
    go = f'<div class="gear__part gear__part--go"><p>Go to</p><nav class="gear__langs" aria-label="Sections">{go}<button class="gear__find" type="button">Search</button></nav></div>'
    return (f'<div class="gear"><button class="gear__btn" type="button" aria-label="Settings" aria-expanded="false" aria-controls="gear-menu">{GEAR}</button>'
            f'<div class="gear__menu" id="gear-menu">{page("account/", ACCOUNT_WORDS)}{page("contact/", "Contact")}'
            f'<div class="gear__part"><p>Language</p><nav class="gear__langs" aria-label="Language" translate="no">{langs}</nav></div>'
            f'<div class="gear__part gear__part--split"><p>Split screen</p><nav class="gear__split" aria-label="Split screen">{split}</nav>'
            f'<button class="gear__full" type="button"><b>Enlarge</b><b>Back to panes</b></button></div>{go}</div></div>')


def site_header(home, base, nav=True):
    menu = nav_menu(base) if nav else ""
    menu_btn = """<button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav">
      <svg class="icon" aria-hidden="true"><use href="#i-list"/></svg><span>Menu</span>
    </button>""" if nav else ""
    # The homepage (nav=False): no search, and the legal line at the top right, as it has no footer.
    # Phones leave out the first span: the disclaimer then fits on two lines (site.css).
    search = """<button class="search-btn" type="button" aria-haspopup="dialog" aria-label="Search Andra Markets" hidden>
      <svg class="icon" aria-hidden="true"><use href="#i-magnifying-glass"/></svg><span>Search</span>
    </button>""" if nav else ""
    legal = "" if nav else (f'<p class="site-header__legal"><a href="{base}legal/"><span>For information only.</span> '
                            f'<span>Not investment advice.</span></a>'
                            f'<a href="{base}privacy/">Privacy and cookies</a></p>')
    # Contact us, the account and the languages are in the gear (owner, 24 Dec 2026). Phones (520px and below) have
    # no gear: there they sit at the foot, in the footer and the menu.
    # The forum is a group of the menu (NAV_LINKS), not a word here.
    # The mark beside the name; the name is the link home. (The mark was the theme switch
    # until the site became one dark theme, 11 Nov 2026.)
    return f"""<header class="site-header{'' if nav else ' site-header--home'}">
  <div class="wrap">
    <div class="brand">
      <span class="brand__mark"><img class="brand__mark--light" src="{base}assets/andra-mark-light.png" alt="" width="140" height="160" loading="lazy"><img class="brand__mark--dark" src="{base}assets/andra-mark-dark.png" alt="" width="140" height="160"></span>
      <a class="brand__name" href="{home or '#top'}" aria-label="Andra Markets, home">Andra Markets</a>
    </div>
    {menu}
    {search}
    {legal}
    {gear_menu(base)}
    {menu_btn}
  </div>
</header>"""


def site_footer(home, base):
    social_links = "\n".join(
        f'      <li><a href="{url}" rel="me">{icon(icon_name)}{label}</a></li>'
        for label, url, icon_name in SOCIALS if url
    )
    return f"""<footer class="site-footer">
  <div class="wrap grid">
    <div class="foot__brand">
      <a class="brand" href="{home or '#top'}" aria-label="Andra Markets, home">
        <span class="brand__mark"><img class="brand__mark--light" src="{base}assets/andra-mark-light.png" alt="" width="140" height="160" loading="lazy"><img class="brand__mark--dark" src="{base}assets/andra-mark-dark.png" alt="" width="140" height="160" loading="lazy"></span>
        <span class="brand__name">Andra Markets</span>
      </a>
      <p>Research on US and global markets.</p>
      <a class="btn btn--sm btn--ghost foot__contact" href="{base}forum/">Forum</a>
      <a class="btn btn--sm btn--ghost foot__contact" href="{base}contact/">Contact us</a>
      <a class="btn btn--sm btn--ghost foot__contact" href="{base}account/">{ACCOUNT_WORDS}</a>
    </div>
    <nav class="foot__nav foot__nav--groups" aria-label="Footer">
      <div class="foot__group"><p class="foot__gt">Markets</p><a href="{base}markets/">All markets</a></div>
      <div class="foot__group"><p class="foot__gt">Research</p><a href="{base}research-map/">All research</a></div>
      <div class="foot__group"><p class="foot__gt">Hedge Fund Data</p><a href="{base}hedge-fund-data/">All eight screens</a></div>
      <div class="foot__group"><p class="foot__gt">Tools</p><a href="{base}tools-map/">All tools</a></div>
      {CRYPTO_FOOT.format(base=base) if CRYPTO_PUBLIC else ""}
      <div class="foot__group"><p class="foot__gt">Careers</p><a href="{base}careers/">All of Careers</a></div>
      <div class="foot__group"><p class="foot__gt">Andra Markets</p><a href="{base}methodology/">Methodology</a><a href="{base}sources/">Data sources</a><a href="{base}legal/">Legal notice</a><a href="{base}privacy/">Privacy and cookies</a><a href="{base}privacy/#storage" data-ck-open>Cookie settings</a></div>
    </nav>
    <ul class="foot__social" aria-label="Andra Markets on social media">
{social_links}
    </ul>
    <div class="foot__legal">
      <span>&copy; {dt.datetime.now(dt.timezone.utc).year} Andra Markets</span>
      <span><a href="{base}legal/">For information only. Not investment advice.</a></span>
      {lang_row("langs foot__langs")}
    </div>
  </div>
</footer>"""


def ver(name):
    """A short hash of an asset, so browsers fetch it again whenever it changes."""
    import hashlib
    return hashlib.sha1((ROOT / "assets" / name).read_bytes()).hexdigest()[:10]


# Search engines and feed readers ----------------------------------------------
#
# Every page built through shell() with index=True is listed here (path -> its
# last-modified date, or None), and written to sitemap.xml at the end of the
# build. Redirects pass index=False: they carry noindex and stay out of it.
# The sitemap, robots.txt and feed.xml need absolute addresses, so they are
# written only when SITE_URL is set (a robots.txt also only counts at the root
# of a domain, which the site has once it has its own).
SITEMAP = {}
LOGO = "assets/andra-horse.png"  # the brand mark (CLAUDE.md rule 3), for structured data
OG_DEFAULT = "assets/og-image.png"  # the social share image of every page without its own


def abs_url(path=""):
    return f"{SITE_URL}/{path}" if SITE_URL else ""


def ld_json(data):
    """Structured data (schema.org JSON-LD) as a script tag that no text can break out of."""
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    raw = raw.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    return f'\n<script type="application/ld+json">{raw}</script>'


def ld_org():
    org = {"@type": "Organization", "name": "Andra Markets",
           "sameAs": [u for _, u, _ in SOCIALS if u]}
    if SITE_URL:
        org.update(url=abs_url(), logo=abs_url(LOGO))
    return org


def shell(title, desc, body, home, base, path="", scripts=(), nav=True, footer=True, head="", scene=None,
          index=True, ld=None, published=None, og=None, bare=None, daily=False):
    """One page. index=False (redirects) keeps it out of search engines and the sitemap;
    ld is the page's schema.org structured data; published (ISO) marks an article.
    og: (image path from the site root, alt text) for a page with a share image of its
    own (each close note's); every other page shares assets/og-image.png."""
    url = abs_url(path)
    og_path, og_alt = og or (OG_DEFAULT, "The Andra Markets engraved horse beside the line Markets, on the record.")
    og_image = abs_url(og_path) if SITE_URL else f"{base}{og_path}"
    canonical = f'<link rel="canonical" href="{url}">\n<meta property="og:url" content="{url}">\n' if url else ""
    if index:
        m = re.fullmatch(r"(?:reports|fx)/(\d{4}-\d{2}-\d{2})/", path)
        SITEMAP[path] = m.group(1) if m else None
    else:
        canonical = '<meta name="robots" content="noindex">\n' + canonical
    og_type = "article" if published else "website"
    if published:
        canonical += f'<meta property="article:published_time" content="{published}">\n'
    # after the page's own head (the homepage's preload and boot script must stay first)
    if SITE_URL:
        head += f'\n<link rel="alternate" type="application/rss+xml" title="Andra Markets" href="{abs_url("feed.xml")}">'
    if SITE_URL and index:
        # the same page in every language (tools/i18n.py writes the copies)
        head += "".join(f'\n<link rel="alternate" hreflang="{c}" href="{abs_url((c + "/" if c != "en" else "") + path)}">' for c, *_ in i18n.LANGS)
        head += f'\n<link rel="alternate" hreflang="x-default" href="{url}">'
    if ld:
        head += ld_json(ld)
    # "scene" marks the section pages: they carry the has-scene class and the scripts and
    # styles of the moves between pages. (It named the particle sphere behind them, removed
    # with the new look of 11 Nov 2026.) The homepage and redirects need none of it.
    scene = nav if scene is None else scene
    scene_html = ""
    # The sphere's horse texture is asked for with the page, not once its script has run, so it
    # is in before the first frame: put on the GPU then, not in the middle of the sphere opening.
    scene_head = (f'<script>{ARRIVE_BOOT}{MOVE_BOOT}</script>\n<style>{VIEW_TRANSITION}</style>\n'
                  f'<link rel="expect" href="#main" blocking="render">\n'
                  ) if scene else ""
    # The visit count (ANALYTICS_TOKEN), last so it never holds up the page. Redirects are not
    # counted: the page they send to is. "spa": false, because the filters rewrite the address
    # with history.replaceState, and each change would otherwise count as another page view.
    beacon = (f'\n<script defer src="{BEACON_SRC}" '
              f'data-cf-beacon=\'{{"token": "{ANALYTICS_TOKEN}", "spa": false}}\'></script>'
              if ANALYTICS_TOKEN and index else "")
    # The space behind the page in three depths (assets/space.js): its layers are in the markup and
    # the head marks them on before anything is drawn, so the still picture under them (space.webp,
    # 2400 by 2292) is never fetched or decoded where the layers show. Same conditions as space.js.
    spaced = not bare or "space.js" in scripts or "home.js" in scripts  # home.js moves the space itself, with its scenes
    space_boot = SPACE_BOOT if spaced else ""
    space_html = SPACE_HTML if spaced else ""
    page = f"""<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#000000">
<script>{THEME_BOOT}{space_boot}</script>
{scene_head}<link rel="icon" href="{base}assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="{base}assets/favicon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="{base}assets/apple-touch-icon.png">
{canonical}<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="Andra Markets">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{og_image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{og_alt}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="{base}assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
{"".join(f'<link rel="stylesheet" href="{base}assets/{c}?v={ver(c)}">' for c in (bare or ("site.css", "theme.css")) + ("gear.css",))}{head}
{SPECULATION}
</head>
<body data-base="{base}"{' data-daily' if daily else ""}{f' data-ga="{GA_ID}"' if GA_ID else ""}{' class="has-scene"' if scene else ""}>
{space_html}{scene_html}{"" if bare else sprite()}
<a class="skip" href="#main">Skip to content</a>

{"" if bare else site_header(home, base, nav)}

{body}

{site_footer(home, base) if footer else ""}

<script src="{base}assets/consent.js?v={ver("consent.js")}" defer></script><script src="{base}assets/lang.js?v={ver("lang.js")}" defer></script>{"" if bare else f'<script src="{base}assets/site.js?v={ver("site.js")}" defer></script><script src="{base}assets/space.js?v={ver("space.js")}" defer></script>'}{"".join(f'<script src="{base}assets/{js}?v={ver(js)}" defer></script>' for js in scripts)}{beacon}
</body>
</html>
"""
    # The six Tools sections are one map now: every link to a section goes to it, at that section.
    for _, theme, *_ in TOOL_THEMES:
        page = page.replace(f'href="{base}{theme}"', f'href="{base}tools-map/#{theme.rstrip("/").split("/")[-1]}"')
    return page


def watch_redirect():
    """/watch/ was removed (owner, 30 Oct 2026): send old links to the home page."""
    body = (f'<main id="main" class="page"><div class="wrap"><header class="page__head"><h1 class="page__title">Andra Markets</h1>'
            f'<p class="lede">Videos are no longer on this site. Go to the <a class="link" href="../">home page</a>.</p></header></div></main>'
            f'<script>location.replace("../");</script>')
    return shell(title="Andra Markets", desc="Videos are no longer on this site.",
                 body=body, home="../", base="../", path="watch/", scene=False, index=False)


# The page GitHub Pages serves for any address that does not exist (owner-approved
# sketch, 30 Nov 2026): the inner-page look, a way into search and six ways back
# in. Served at every depth, so every address in it starts from the root.
NOT_FOUND_LINKS = (("Home", "Markets, tools and research", ""),
                   ("Close notes", "The daily US market close", "reports/"),
                   ("Calendar", "Economic releases and earnings", "calendar/"),
                   ("Dashboards", "Rates, credit, volatility and more", "dashboards/"),
                   ("Companies", f"{CO_TOTAL} listed companies", "companies/"),
                   ("Lab", "Calculators that run in your browser", "lab/"))


def not_found_page():
    links = "".join(f'<li><a href="/{u}"><span class="note-list__title">{t}</span><span class="note-list__desc">{d}</span>'
                    f'{icon("arrow-right")}</a></li>' for t, d, u in NOT_FOUND_LINKS)
    body = (f'<main id="main" class="page"><div class="wrap"><header class="page__head">'
            f'<h1 class="page__title">This page does not exist</h1>'
            f'<p class="lede">The address may be mistyped, or the page has moved. Search the site, or start from one of these.</p>'
            f'</header><div class="page__body">'
            f'<p data-open-search hidden><button class="link" type="button">Search the site {icon("arrow-right")}</button></p>'
            f'<ol class="note-list">{links}</ol></div></div></main>')
    return shell(title="Page not found: Andra Markets", desc="This page does not exist.",
                 body=body, home="/", base="/", path="404.html", index=False)


# Notes re-dated after publication: old session date -> right one. The run of
# Saturday 3 Oct 2026 reported Friday 2 Oct's session (its closes and curve are
# Friday's), so it lives under 2 Oct; old links follow it there.
MOVED_NOTES = {"2026-10-03": "2026-10-02"}


def moved_note_redirect(section, new):
    """A note's old address in section (reports/ or chart-of-the-day/) sends readers to its new one."""
    body = (f'<main id="main" class="page"><div class="wrap"><header class="page__head"><h1 class="page__title">Andra Markets</h1>'
            f'<p class="lede">This page has moved. Go to <a class="link" href="../{new}/">the {new} edition</a>.</p></header></div></main>'
            f'<script>location.replace("../{new}/");</script>')
    return shell(title="Andra Markets", desc="This page has moved.",
                 body=body, home="../../", base="../../", path=f"{section}{new}/", scene=False, index=False)


# Lab tools: (slug, data-tool, title, description, how it works, assumptions).
# Calculated by assets/lab.js in the browser: nothing leaves it.
# The Lab and the Simulators in the six themes of the Tools menu (owner-approved,
# 1 Nov 2026): (id, page, name, lede, tools). Each theme is a group on the Lab or
# Simulators index (its id the group's anchor) and, since 4 Nov 2026, a page of its
# own that the menu opens (owner: the menu took you into the Lab page, not to the section).
TOOL_THEMES = (
    ("options", "lab/options/", "Options",
     "Two options calculators: a strategy's profit or loss at expiry and today, and the Black-Scholes value of a call "
     "or put with its Greeks.", ("options-payoff", "black-scholes")),
    ("bonds", "lab/bonds/", "Bonds",
     "Two bond calculators: a fixed-coupon bond's price, duration and convexity from its yield, and its yield to "
     "maturity from its price.", ("bond-calculator", "yield-to-maturity")),
    ("risk", "lab/risk-and-portfolio/", "Risk &amp; portfolio",
     "Your own portfolio in one place, how companies move together, how two assets mix into a frontier of risk and return, and how large a position "
     "can be for the loss you accept, and what a whole portfolio adds up to.",
     ("portfolio-monitor", "portfolio-analyser", "risk-correlation", "efficient-frontier", "position-sizing")),
    ("valuation", "lab/valuation-and-growth/", "Valuation &amp; growth",
     "A business valued from its cash flows, and a sum compounding at a steady return.", ("dcf", "compound-growth")),
    ("replays", "simulators/market-replays/", "Market replays",
     "Real markets, replayed: a hidden session to day-trade, hidden years of history to trade through, and one of the great crashes to sit through.",
     ("trading-simulator", "trade-the-history", "panic-test", "name-the-crash")),
    ("games", "simulators/strategy-games/", "Strategy games",
     "Run a paper long-short fund of your own, call the Fed's next move from the figures it had, and take a "
     "portfolio of stocks, bonds and cash through ten hidden years.", ("your-fund", "guess-the-fed", "portfolio-builder", "recession-call", "higher-or-lower", "lump-sum-or-drip")),
)
# Among the Lab's tools with a page of its own at portfolio-monitor/ (owner, 25 Dec 2026): (slug, name, description).
MONITOR = ("portfolio-monitor", "Portfolio monitor", "Your brokers and your crypto wallets as one portfolio, at today's prices: what moved it, "
           "what it pays you, how far it could fall and what is coming.")
LAB_GROUPS = tuple((key, name, slugs) for key, page, name, _, slugs in TOOL_THEMES if page.startswith("lab/"))
SIM_GROUPS = tuple((key, name, slugs) for key, page, name, _, slugs in TOOL_THEMES if page.startswith("simulators/"))
# Each tool's theme page, from its own folder (lab/<slug>/ or simulators/<slug>/): (link, name).
TOOL_THEME_OF = {slug: ("../../tools-map/#" + page.rstrip("/").split("/")[-1], name) for _, page, name, _, slugs in TOOL_THEMES for slug in slugs}


def tool_groups(groups, row):
    """A Lab or Simulators index in its themes: a heading per theme over its ruled list."""
    return '<div class="archive lab-groups">' + "".join(
        f'<section class="archive__month" id="{key}" aria-labelledby="{key}-h"><h2 id="{key}-h">{name}</h2>'
        f'<ol class="learn-list lab-index">{"".join(row(slug) for slug in slugs)}</ol></section>'
        for key, name, slugs in groups) + "</div>"


def front_planet(tex, **look):
    """The planet behind a group's front (assets/front-planet.js): its map and what differs from one to the next."""
    look["tex"] = f"../assets/{tex}?v={ver(tex)}"
    return f"<canvas class=\"front-planet\" data-planet='{json.dumps(look)}' aria-hidden=\"true\"></canvas>"


def tools_map_page():
    """The Tools front (owner-approved mock, 10 Dec 2026; until then two atoms, and before them one map of the six
    themes): Mars rising from the bottom left corner, the Lab at the left and Simulators at the right, level, each
    a list of its tools in its themes, and between them, on wide screens, the efficient frontier in light.
    assets/front-planet.js draws the planet and assets/tools-front.js the frontier; without it the page is the two lists. Each theme's
    list carries the name the old section addresses arrive at (tools-map/#options)."""
    def tool(slug):
        if slug == MONITOR[0]:
            return f'<li><a href="../{slug}/">{MONITOR[1]}</a></li>'
        if any(t[0] == slug for t in LAB_TOOLS):
            return f'<li><a href="../lab/{slug}/">{next(t for t in LAB_TOOLS if t[0] == slug)[2]}</a></li>'
        return f'<li><a href="../simulators/{slug}/">{next(x for x in SIMULATORS if x[0] == slug)[1]}</a></li>'

    page_of = {key: page.rstrip("/").split("/")[-1] for key, page, *_ in TOOL_THEMES}

    def col(side, key, name, sub, themes, extra=""):
        lists = "".join(f'<ul id="{page_of[k]}" aria-label="{label}">{"".join(tool(x) for x in slugs)}</ul>' for k, label, slugs in themes)
        return (f'<div class="ts__col ts__col--{side}"><a class="ts__name" href="../{key}/">{name}</a>'
                f'<p class="ts__sub">{sub}</p>{lists}{extra}</div>')
    n_lab = sum(len(slugs) for _, _, slugs in LAB_GROUPS)
    n_sim = sum(len(slugs) for _, _, slugs in SIM_GROUPS)
    # Leagues, with Simulators (owner, 3 Dec 2026): the daily session and the league's pages
    leagues = '<ul id="leagues" aria-label="Leagues">' + "".join(
        f'<li><a href="../{h}">{t}</a></li>' for t, h in (("Today's session", "simulators/trading-simulator/?league=1"), ("Divisions", "leagues/"),
                                                          ("Private leagues", "leagues/?tab=priv"))) + '</ul>'
    cols = (col("l", "lab", "Lab", f"{n_lab} tools", LAB_GROUPS)
            + col("r", "simulators", "Simulators", f"{n_sim} simulators and the leagues", SIM_GROUPS, leagues))

    total = sum(len(t[4]) for t in TOOL_THEMES)
    mars = front_planet("mars.jpg", light=[.8, -.1, -.52], tilt=.3, rim=[.95, .62, .42, .35], air=[.9, .6, .45],
                        wide=[.06, -.2, .74], tall=[.02, -.3, .88], turn=1.2, spin=.004)
    body = f"""<main id="main" class="page chp">
  {mars}
  <div class="wrap"><section class="ts">
    <h1 class="page__title">Tools</h1>
    <div class="ts__stage"><canvas class="ts__fr" aria-hidden="true"></canvas></div>
    <nav class="ts__nav" aria-label="Tools">{cols}</nav>
  </section></div>
</main>"""
    return shell(title="Tools: Andra Markets", desc=f"{total} interactive tools and simulators that run in your browser: options, bonds, "
                 "risk and portfolio, valuation and growth in the Lab; market replays and strategy games in Simulators.",
                 body=body, home="../", base="../", path="tools-map/", scripts=("front-planet.js", "front-point.js", "tools-front.js"))


# The Careers map (owner, 19 Nov 2026: "the same as Tools"): each section and the parts of it a
# reader goes to, as (name, address from the site root). A part with a # that names a filter
# arrives with that filter chosen (site.js).
CAREERS_MAP = (
    ("interview-prep", "Interview prep", "interview-prep/",
     (("This week", "interview-prep/#ip-week"), ("Question bank", "interview-prep/#ip-bank"))),
    ("interview-simulator", "Interview simulator", "interview-simulator/",
     (("Mock interview", "interview-simulator/#isim"), ("What each division covers", "interview-simulator/#isim-cov"), ("Your interviews", "account/interviews/"))),
    ("break-into-wall-street", "Break into Wall Street", "break-into-wall-street/",
     (("The roles", "break-into-wall-street/#pw-roles"), ("A one-page CV", "break-into-wall-street/#pw-cv"),
      ("Networking", "break-into-wall-street/#pw-net"), ("Technical preparation", "break-into-wall-street/#pw-tech"),
      ("Visas", "break-into-wall-street/#pw-visa"))),
    ("recruiting-calendar", "Recruiting calendar", "recruiting-calendar/",
     (("Summer internships", "recruiting-calendar/#summer-internship"), ("Early insight", "recruiting-calendar/#early-insight"),
      ("Full-time", "recruiting-calendar/#full-time"), ("Off-cycle", "recruiting-calendar/#off-cycle"))),
    ("firms", "Firms", "firms/",
     (("Banks", "firms/#banks"), ("Boutiques", "firms/#boutiques"), ("Asset managers", "firms/#asset-managers"),
      ("Hedge funds", "firms/#hedge-funds"), ("Trading and quant", "firms/#trading-and-quant"))),
    ("application-tracker", "Application tracker", "application-tracker/",
     (("To apply", "application-tracker/#at-h-toapply"), ("Applied", "application-tracker/#at-h-applied"),
      ("Interview", "application-tracker/#at-h-interview"), ("Offer", "application-tracker/#at-h-offer"))),
    # On the map and the account page, not in the menu (owner, 5 Dec 2026).
    ("division-test", "Division test", "division-test/",
     (("Twelve questions", "division-test/"), ("Six divisions", "division-test/#dv-title"))),
    ("cv-builder", "CV builder", "cv-builder/",
     (("Templates", "cv-builder/"), ("One-page meter", "cv-builder/#cvb-how"))),
)


def markets_map_page():
    """The Markets front (owner-approved mock, 10 Dec 2026; until then a map of every section and its parts, which
    read badly on phones): Jupiter rising from the bottom right corner, four sections at each side (Live Markets
    first at the left and Market Map at the right since 25 Dec 2026) and a price line in light between them, names only (owner: "quita los subtitulos"; the parts stay here for the record and
    are reached from each section). assets/front-planet.js draws the planet, assets/markets-front.js the line."""
    groups_ = (
        ("live-markets", "Live Markets", "live-markets/",
         (("Chart", "live-markets/#lm-chart"), ("Market overview", "live-markets/#lm-overview"),
          ("Quotes", "live-markets/#lm-quotes"), ("Movers", "live-markets/#lm-movers"),
          ("Heatmap", "live-markets/#lm-heat"), ("World economy", "live-markets/#lm-econ"),
          ("Currencies", "live-markets/#lm-fx"), ("Screener", "live-markets/#lm-screen"))),
        ("dashboards", "Dashboards", "dashboards/",
         (("Rates", "dashboards/#rates"), ("Macro", "dashboards/#macro"), ("Equities", "dashboards/#equities"),
          ("Cross-asset", "dashboards/#cross-asset"))),
        ("fed-rates", "Fed &amp; Rates", "fed-rates/",
         (("Policy rate", "fed-rates/#fr-policy"), ("What markets price", "fed-rates/#fr-odds"),
          ("Yield curve", "fed-rates/#fr-curve"), ("Real rates", "fed-rates/#fr-real"))),
        ("calendar", "Calendar", "calendar/",
         (("This week", "calendar/"), ("Macro", "calendar/#macro"), ("Earnings", "calendar/#earnings"))),
        ("world", "World", "world/",
         (("The Earth", "world/"), ("Every figure", "world/#wm-all"))),
        ("market-map", "Market Map", "market-map/",
         (("The map", "market-map/"),)),
        ("fx", "FX", "fx/",
         (("The Earth", "fx/"), ("Every pair", "fx/#fx-market-t"), ("Charts", "fx/#fx-ch-t"))),
        ("companies", "Companies", "companies/",
         (("The globe", "companies/#co-globe-h"), ("Technology", "companies/#technology"),
          ("Financials", "companies/#financials"), ("Health care", "companies/#health-care"), ("Energy", "companies/#energy"))),
    )
    name = {key: f'<a class="mf__name" href="../{href}">{name}</a>' for key, name, href, _ in groups_}
    jupiter = front_planet("jupiter.jpg", light=[-.8, .1, -.52], tilt=.75, rim=[.9, .8, .7, .2], air=[.85, .8, .75],
                           wide=[.92, -.42, .8], tall=[.98, -.42, .8], turn=1.2, spin=.012)
    body = f"""{jupiter}
<main id="main" class="page chp">
  <div class="wrap"><section class="mf">
    <h1 class="page__title">Markets</h1>
    <div class="mf__stage"><canvas class="mf__line" aria-hidden="true"></canvas></div>
    <nav class="mf__nav" aria-label="Markets"><div class="mf__col mf__col--l">{name["live-markets"]}{name["dashboards"]}{name["fed-rates"]}{name["calendar"]}</div><div class="mf__col mf__col--r">{name["world"]}{name["market-map"]}{name["fx"]}{name["companies"]}</div></nav>
  </section></div>
</main>"""
    return shell(title="Markets: Andra Markets", desc="Prices, rates and what is coming: dashboards, the Fed and rates, the calendar, "
                 f"fifty world markets, thirty-nine currencies and {CO_TOTAL} companies. By Andra Markets.",
                 body=body, home="../", base="../", path="markets/", scripts=("front-planet.js", "front-point.js", "markets-front.js"))


def research_map_page(notes):
    """The Research front (owner-approved mock, 10 Dec 2026; until then a gold map of every section and its parts):
    the Moon as a horizon along the foot, three sections at each side and the Filing Analyzer under a bell curve in
    light, names only (the parts stay here for the record). assets/front-planet.js draws the Moon,
    assets/research-front.js the curve."""
    latest = max((n["date"] for n in notes), default=None)
    month = f"reports/#m-{latest[:7]}" if latest else "reports/"
    groups_ = (
        ("reports", "Daily note", "reports/",
         ((("Latest note", f"reports/{latest}/"),) if latest else ()) + (("This month", month), ("Every note", "reports/"))),
        ("research", "Research Library", "research/",
         (("Equities", "research/#equities"), ("Rates", "research/#rates"), ("FX", "research/#fx"),
          ("Macro", "research/#macro"), ("Credit", "research/#credit"))),
        ("chart-of-the-day", "Chart of the day", "chart-of-the-day/",
         (("Today's chart", "chart-of-the-day/#cotd-title"), ("Every chart", "chart-of-the-day/#every"))),
        ("central-banks", "Central banks", "central-banks/",
         (("Policy rates now", "central-banks/#cb-now"), ("The four rates", "central-banks/#cb-rates"),
          ("Every central bank", "central-banks/#cb-world"))),
        ("recession-watch", "Recession watch", "recession-watch/",
         (("Treasury curve", "recession-watch/#rw-curve"), ("Sahm rule", "recession-watch/#rw-sahm"),
          ("Jobless claims", "recession-watch/#rw-claims"), ("Credit spread", "recession-watch/#rw-baa"),
          ("Financial conditions", "recession-watch/#rw-nfci"))),
        ("market-history", "Market history", "market-history/",
         (("Since 1928", "market-history/#mh-over-t"), ("Every episode", "market-history/#mh-tl-t"))),
        ("analyzer", "Filing Analyzer", "analyzer/", (("Read a filing", "analyzer/"),)),
    )
    name = {key: f'<a class="mf__name" href="../{href}">{name}</a>' for key, name, href, _ in groups_}
    moon = front_planet("moon.jpg", light=[-.75, .42, -.2], tilt=.2, rim=[0, 0, 0, 0], air=[0, 0, 0],
                        wide=[.5, -1.28, 1.5], tall=[.5, -.78, 1.6], turn=2.2, spin=.003)
    body = f"""{moon}
<main id="main" class="page chp">
  <div class="wrap"><section class="mf">
    <h1 class="page__title">Research</h1>
    <div class="mf__stage"><canvas class="mf__line rf__bell" aria-hidden="true"></canvas></div>
    <nav class="mf__nav" aria-label="Research"><div class="mf__col mf__col--l">{name["reports"]}{name["research"]}{name["chart-of-the-day"]}</div><div class="mf__col mf__col--r">{name["central-banks"]}{name["recession-watch"]}{name["market-history"]}</div><div class="mf__col mf__col--c">{name["analyzer"]}</div></nav>
  </section></div>
</main>"""
    return shell(title="Research: Andra Markets", desc="What happened and why, on the record: the daily note, the Research Library, the "
                 "chart of the day, central banks, recession watch and market history. By Andra Markets.",
                 body=body, home="../", base="../", path="research-map/", scripts=("front-planet.js", "front-point.js", "research-front.js"))


def careers_map_page():
    """The Careers front (owner-approved mock, 10 Dec 2026; until then a blue map of every section and its parts):
    Neptune as a horizon along the foot, lit from behind so only a blue edge shows, four sections at each side and a
    flight of steps in light between them, names only (the parts in CAREERS_MAP stay for the record and are reached
    from each section). assets/front-planet.js draws the planet, assets/careers-front.js the steps."""
    names = [(name, href) for _key, name, href, _parts in CAREERS_MAP]
    order = ["Interview prep", "Interview simulator", "Break into Wall Street", "Division test",
             "Recruiting calendar", "Firms", "Application tracker", "CV builder"]
    by = dict(names)
    assert sorted(order) == sorted(by), "the Careers front must name every section of CAREERS_MAP"

    def col(side, items):
        return (f'<div class="mf__col mf__col--{side}">'
                + "".join(f'<a class="mf__name" href="../{by[n]}">{n}</a>' for n in items) + "</div>")

    neptune = front_planet("neptune.jpg", light=[.12, .36, -.93], tilt=.45, rim=[.5, .68, 1, .7], air=[.4, .6, 1],
                           wide=[.5, -1.3, 1.5], tall=[.5, -.8, 1.6], turn=1.0, spin=.004)
    body = f"""{neptune}
<main id="main" class="page chp">
  <div class="wrap"><section class="mf">
    <h1 class="page__title">Careers</h1>
    <div class="mf__stage"><canvas class="mf__line cf__steps" aria-hidden="true"></canvas></div>
    <nav class="mf__nav" aria-label="Careers">{col("l", order[:4])}{col("r", order[4:])}</nav>
  </section></div>
</main>"""
    return shell(title="Careers: Andra Markets", desc="For students breaking into markets: interview prep, a mock interview, the guide "
                 "to breaking into Wall Street, the recruiting calendar, the firms that hire and an application tracker. By Andra Markets.",
                 body=body, home="../", base="../", path="careers/", scripts=("front-planet.js", "front-point.js", "careers-front.js"))


LAB_TOOLS = [
    ("options-payoff", "options", "Options payoff diagram",
     "Pick a strategy and see its profit or loss at expiry, and today, across prices of the underlying.",
     "Each option is priced with the Black-Scholes model from the spot price, strike, volatility, days to expiry and "
     "interest rate you set. The dashed line is the profit or loss per share at expiry: the payoff of every leg less the "
     "net premium. The solid line is the profit or loss if the underlying moved to that price today, valued with the same "
     "model. Where the dashed line sits above zero the strategy gains (green tint); below, it loses (red tint). Dots mark "
     "the break-even prices.",
     "European options on a stock that pays no dividend, one share per leg, no fees or taxes, constant volatility and "
     "interest rate. Real premiums differ: market prices carry each strike's own implied volatility. For learning, not "
     "for pricing trades."),
    ("bond-calculator", "bond", "Bond price and duration",
     "Price a fixed-coupon bond from its yield, and see how much the price moves when the yield does.",
     "The price is the value of every coupon and the final repayment, each discounted at the yield to maturity. Macaulay "
     "duration is the average time to those cash flows, weighted by their value; modified duration turns it into the "
     "percentage change in price for a one-point change in yield; convexity measures how that sensitivity itself changes. "
     "DV01 is the price change for one basis point. The solid line is the price at each yield, the dashed line what "
     "duration alone predicts: the gap between them is convexity.",
     "A plain bullet bond priced on a coupon date (no accrued interest), coupons paid annually or semi-annually, the same "
     "yield for every cash flow, no default. Maturity is rounded to whole coupon periods."),
    ("compound-growth", "growth", "Compound growth",
     "See how a starting sum and a monthly addition grow at a steady annual return.",
     "The annual return is converted to its monthly equivalent and applied every month, with the monthly addition made at "
     "the end of each month. The solid line is the value at the end of each year; the dashed line and the shaded area are "
     "what was paid in, so the gap between them is growth on growth. Doubling time is how long the starting sum alone "
     "takes to double at that return.",
     "A constant return every year, which no real investment delivers; no fees, taxes or inflation. Figures are in "
     "whatever currency you think in. An illustration of compounding, not a forecast."),
    ("risk-correlation", "risk", "Risk and correlation",
     "Pick companies from the calendar's earnings universe and see how they move together, how volatile each is, and how "
     "risky they are as one portfolio.",
     "Daily returns are the change in each company's dividend-adjusted close, as log returns, over the window you choose. "
     "Correlation measures how closely two companies' daily returns move together, from +1 (in step) to \u22121 (opposite "
     "ways); it is measured on the sessions every company you picked traded. Volatility is the standard deviation of a "
     "company's daily returns over its own sessions, annualised by the square root of 252 trading days. Beta is the "
     "company's return sensitivity to its benchmark (the S&amp;P 500 for the US, the STOXX Europe 600 for Europe, each Asian "
     "market's main index): a beta of 1.2 means it has moved 1.2% for each 1% of the index, on average. The portfolio's "
     "volatility combines each company's volatility, its weight and every correlation: it sits below the weighted average "
     "of the volatilities unless every pair moves in perfect step, and the gap is the diversification benefit.",
     "Past returns over the window, which say nothing certain about the next one. Correlations between markets in different "
     "time zones are understated, because their sessions close hours apart: Tokyo's close cannot react to New York's "
     "afternoon until the next day. Prices in each company's own currency, so currency moves are not included. Weights are "
     "held constant (rebalanced daily). Mainland Chinese companies are measured against the Shanghai Composite, because "
     "Yahoo Finance keeps no history for the CSI 300."),
    ("portfolio-analyser", "pf", "Portfolio analyser",
     "Enter what you hold and see what it adds up to: its return and risk, where the risk comes from, what it is "
     "exposed to and how it might have fared in past falls.",
     "Every holding is turned into US dollars: its dividend-adjusted close times that day's dollar rate of the currency "
     "it trades in. Returns are weekly, Friday to Friday, so that markets which close hours apart are compared over the "
     "same week. The portfolio's return each week is the weighted sum of its holdings' returns, with the weights you set "
     "held constant. The return a year is the compound rate over the period; volatility is the standard deviation of the "
     "weekly returns, annualised by the square root of 52; the deepest fall is the largest drop from a high to a later "
     "low, on weekly closes; beta is the portfolio's sensitivity to the S&amp;P 500, a beta of 1.2 meaning it has moved "
     "1.2% for each 1% of the index, on average. A holding's share of risk is its weight times how closely it has moved "
     "with the whole portfolio, as a part of the portfolio's variance: the shares add up to 100%, and a holding whose "
     "share is above its weight adds more risk than its size suggests. The estimate for a past fall is the S&amp;P 500's "
     "drop in that episode, from closing high to closing low, times the portfolio's beta.",
     "Past returns over the period, which say nothing certain about the next one. The period is the longest every "
     "holding has traded, up to three years, so a company listed recently shortens it for the whole portfolio. Weights "
     "are held constant (rebalanced every week), with no fees, taxes or dealing costs. Amounts are read as US dollars. "
     "The estimates for past falls assume the portfolio's beta would have held in those episodes: portfolios often fall "
     "by more or less than their beta implies, and a beta measured in calm years understates a crisis. The index is the "
     "S&amp;P 500 without dividends, the holdings with them. It measures a portfolio; it does not say what to buy or sell."),
    ("black-scholes", "bs", "Black-Scholes pricer",
     "Price a European call or put and read its Greeks: how its value moves with the price, time, volatility and rates.",
     "The Black-Scholes model values the option as the expected payoff at expiry under a lognormal price, discounted at the "
     "interest rate, with the dividend yield taken off the drift. Delta is the change in the option's value for a 1 move in "
     "the underlying; gamma the change in delta for that move; vega the change in value for 1 point of volatility; theta the "
     "change in value as one calendar day passes; rho the change for 1 point of interest rate. The chart shows the chosen "
     "measure across prices of the underlying, today (solid) and, for the value, at expiry (dashed).",
     "European exercise only, a constant volatility and interest rate, a continuous dividend yield, no fees or taxes, and "
     "prices that move without jumps. Listed options trade on each strike's own implied volatility, so market prices differ. "
     "For learning, not for pricing trades."),
    ("yield-to-maturity", "ytm", "Yield to maturity",
     "Solve for the yield a bond pays from its price, coupon and maturity.",
     "The yield to maturity is the single discount rate that makes the value of every remaining coupon and the final "
     "repayment equal to the price you enter. There is no formula for it, so the tool solves for it numerically (bisection to "
     "a millionth of a percent). Current yield is the annual coupon over the price, ignoring the pull to par. The effective "
     "annual yield compounds the per-period rate over a year. The chart shows the price at each yield, with your price "
     "marked on the curve.",
     "Priced on a coupon date (no accrued interest), coupons paid on schedule and the face value repaid in full, every cash "
     "flow discounted at the same rate. Maturity is rounded to whole coupon periods. A yield assumes coupons can be "
     "reinvested at that same yield, which rarely holds exactly."),
    ("efficient-frontier", "frontier", "Two-asset efficient frontier",
     "Mix two assets and see every combination of risk and return, the lowest-risk mix and the best mix for each unit of "
     "risk.",
     "Each point on the curve is one mix of the two assets, from all in the first to all in the second. The mix's expected "
     "return is the weighted average of the two returns; its volatility depends on both volatilities and the correlation "
     "between them, so with a correlation below 1 some mixes carry less risk than either asset alone. The minimum-variance "
     "mix is the lowest point of risk. The tangency mix has the highest Sharpe ratio: the most return above the risk-free "
     "rate for each point of volatility. The dashed line from the risk-free rate through it is the capital market line.",
     "Expected returns, volatilities and the correlation are your inputs and are held constant, which real markets do not "
     "do. No borrowing or short selling: weights run from 0% to 100%. Returns are treated as normally distributed. A "
     "teaching model of diversification, not an allocation."),
    ("dcf", "dcf", "Discounted cash flow",
     "Value a business from the cash it is expected to generate, and see how much of the value lies beyond ten years.",
     "Free cash flow grows at your first rate for years 1 to 5 and at your second rate for years 6 to 10. Each year's flow "
     "is discounted to today at the discount rate. After year 10 the flows are assumed to grow forever at the terminal "
     "rate, valued with the Gordon growth formula and discounted from year 10. The sum is the enterprise value; taking off "
     "net debt gives the equity value, and dividing by the shares gives a value per share. The solid line is each year's "
     "cash flow, the dashed line and the shaded area its value today.",
     "The terminal growth rate must be below the discount rate, and small changes in either move the value a lot: try "
     "them. Cash flows arrive at each year end. No dilution, tax changes or reinvestment needs beyond what the free cash flow "
     "already nets out. A sketch of the method, not a valuation of any company."),
    ("position-sizing", "var", "Position size and value at risk",
     "Size a position from the amount you are willing to lose, and see how much it could lose on a bad day.",
     "The position is sized so that a fall from the entry to the stop loses the share of the account you set: shares are "
     "the money at risk divided by the distance to the stop. Value at risk (VaR) is the loss the position should exceed only "
     "on the worst days at the confidence you choose (5% of days at 95%), from its annual volatility scaled to the holding "
     "period by the square root of time. Expected shortfall is the average loss on those worst days. The chart shows both "
     "across holding periods, with the loss at the stop as the reference line.",
     "Parametric VaR assumes normally distributed returns with no drift; real returns have fatter tails, so large losses "
     "are more frequent than the model says. A stop is not guaranteed: prices can gap through it. Whole shares only, no "
     "fees or slippage. For learning, not for managing a portfolio."),
]


def lab_field(fid, label, value, lo, hi, step, unit):
    return (f'<div class="lt-field"><label for="{fid}">{label}<span class="lt-unit">{unit}</span></label>'
            f'<input id="{fid}" type="number" inputmode="decimal" value="{value}" min="{lo}" max="{hi}" step="{step}"></div>')


def lab_chips(group, label, options, default):
    chips = "".join(f'<button type="button" class="chip" data-value="{v}" aria-pressed="{"true" if v == default else "false"}"'
                    f'{" data-default" if v == default else ""}>{t}</button>' for v, t in options)
    return (f'<div class="lt-group"><span class="cl__glabel" id="lt-g-{group}">{label}</span>'
            f'<div class="filters lt-chips" role="group" data-group="{group}" aria-labelledby="lt-g-{group}">{chips}</div></div>')


def lab_inputs(kind):
    if kind == "bond":
        return (lab_chips("freq", "Coupons", [("2", "Semi-annual"), ("1", "Annual")], "2")
                + '<div class="lt-fields">'
                + lab_field("b-face", "Face value", 100, 1, 1000000, 1, "")
                + lab_field("b-cpn", "Coupon rate", 4, 0, 20, 0.125, "% a year")
                + lab_field("b-yld", "Yield to maturity", 4.5, 0, 25, 0.05, "% a year")
                + lab_field("b-yrs", "Years to maturity", 10, 0.5, 50, 0.5, "years")
                + "</div>")
    if kind == "options":
        strategies = [("long-call", "Long call"), ("long-put", "Long put"), ("short-call", "Short call"),
                      ("short-put", "Short put"), ("bull-call", "Bull call spread"), ("bear-put", "Bear put spread"),
                      ("straddle", "Straddle"), ("strangle", "Strangle"), ("covered-call", "Covered call"),
                      ("protective-put", "Protective put")]
        return (lab_chips("strategy", "Strategy", strategies, "long-call")
                + '<div class="lt-fields">'
                + lab_field("o-spot", "Underlying price", 100, 1, 100000, 1, "")
                + lab_field("o-k1", "Strike", 100, 1, 100000, 1, "lower for spreads")
                + lab_field("o-k2", "Higher strike", 110, 1, 100000, 1, "")
                + lab_field("o-vol", "Volatility", 20, 1, 200, 1, "% a year")
                + lab_field("o-days", "Days to expiry", 30, 1, 1095, 1, "days")
                + lab_field("o-rate", "Interest rate", 4, 0, 20, 0.25, "% a year")
                + "</div>")
    if kind == "bs":
        return (lab_chips("type", "Option", [("call", "Call"), ("put", "Put")], "call")
                + lab_chips("view", "Chart", [("value", "Value"), ("delta", "Delta"), ("gamma", "Gamma"), ("vega", "Vega"),
                                              ("theta", "Theta")], "value")
                + '<div class="lt-fields">'
                + lab_field("p-spot", "Underlying price", 100, 0.01, 1000000, 1, "")
                + lab_field("p-k", "Strike", 100, 0.01, 1000000, 1, "")
                + lab_field("p-vol", "Volatility", 20, 1, 300, 1, "% a year")
                + lab_field("p-days", "Days to expiry", 90, 1, 3650, 1, "days")
                + lab_field("p-rate", "Interest rate", 4, -2, 25, 0.25, "% a year")
                + lab_field("p-div", "Dividend yield", 0, 0, 20, 0.25, "% a year")
                + "</div>")
    if kind == "ytm":
        return (lab_chips("freq", "Coupons", [("2", "Semi-annual"), ("1", "Annual")], "2")
                + '<div class="lt-fields">'
                + lab_field("y-price", "Price", 96, 1, 300, 0.01, "per 100 face")
                + lab_field("y-cpn", "Coupon rate", 4, 0, 20, 0.125, "% a year")
                + lab_field("y-yrs", "Years to maturity", 10, 0.5, 50, 0.5, "years")
                + "</div>")
    if kind == "frontier":
        return ('<div class="lt-fields">'
                + lab_field("f-ra", "Asset A return", 8, -20, 40, 0.1, "% a year")
                + lab_field("f-va", "Asset A volatility", 18, 0.1, 100, 0.1, "% a year")
                + lab_field("f-rb", "Asset B return", 4, -20, 40, 0.1, "% a year")
                + lab_field("f-vb", "Asset B volatility", 6, 0.1, 100, 0.1, "% a year")
                + lab_field("f-rho", "Correlation", -0.2, -1, 1, 0.05, "\u22121 to +1")
                + lab_field("f-rf", "Risk-free rate", 3, -2, 20, 0.1, "% a year")
                + "</div>")
    if kind == "dcf":
        return ('<div class="lt-fields">'
                + lab_field("d-fcf", "Free cash flow, last year", 100, 0.01, 1e9, 1, "millions")
                + lab_field("d-g1", "Growth, years 1 to 5", 8, -30, 60, 0.5, "% a year")
                + lab_field("d-g2", "Growth, years 6 to 10", 4, -30, 40, 0.5, "% a year")
                + lab_field("d-gt", "Growth after year 10", 2.5, -5, 6, 0.1, "% a year")
                + lab_field("d-r", "Discount rate", 9, 1, 30, 0.1, "% a year")
                + lab_field("d-debt", "Net debt", 200, -1e9, 1e9, 1, "millions, cash negative")
                + lab_field("d-sh", "Shares outstanding", 50, 0.001, 1e6, 0.1, "millions")
                + "</div>")
    if kind == "var":
        return (lab_chips("conf", "Confidence", [("95", "95%"), ("99", "99%")], "95")
                + '<div class="lt-fields">'
                + lab_field("v-acct", "Account size", 100000, 100, 1e10, 100, "")
                + lab_field("v-risk", "Risk per trade", 1, 0.05, 25, 0.05, "% of the account")
                + lab_field("v-entry", "Entry price", 50, 0.01, 1e6, 0.01, "")
                + lab_field("v-stop", "Stop price", 46, 0.01, 1e6, 0.01, "below the entry")
                + lab_field("v-vol", "Volatility", 30, 1, 300, 1, "% a year")
                + lab_field("v-days", "Holding period", 1, 1, 250, 1, "trading days")
                + "</div>")
    return ('<div class="lt-fields">'
            + lab_field("g-start", "Starting sum", 10000, 0, 100000000, 100, "")
            + lab_field("g-add", "Added each month", 200, 0, 1000000, 10, "")
            + lab_field("g-rate", "Annual return", 5, -20, 30, 0.1, "% a year")
            + lab_field("g-yrs", "Years", 30, 1, 60, 1, "years")
            + "</div>")


LAB_CLOSES = ROOT / ".cache" / "lab" / "closes.json"
RISK_MARKETS = [("us", "US"), ("europe", "Europe"), ("asia", "Asia")]


def coin_returns(risk):
    """The coins the Portfolio monitor prices (Crypto's hundred largest), and their daily returns in assets/lab-risk-coins.js,
    on the weekday axis and in the form of risk_data()'s files: a Monday's carries the weekend. Read from tools/crypto_data.py's files."""
    folder = ROOT / ".cache" / "crypto"

    def read(p):
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
    listed = read(folder / "crypto.json").get("coins") or []
    if not (CRYPTO_PUBLIC and risk and listed):
        return [], None
    match, out, series = live_page_data.load(sys.modules[__name__])[1].get("coins") or {}, [], {}
    for c in listed:
        if not c.get("price"):
            continue
        past = read(folder / ("btc.json" if c["id"] == "bitcoin" else f"coins/{c['id']}.json"))
        if past.get("p"):
            d0, p, prev, moves = dt.date.fromisoformat(past["start"]), past["p"], None, []
            for day in risk["_axis"]:
                i = (dt.date.fromisoformat(day) - d0).days
                v = p[i] if 0 <= i < len(p) else None
                moves.append("" if not v or not prev else str(round(math.log(v / prev) * 1e4)))
                prev = v or prev
            text = ",".join(moves).rstrip(",")
            if text:
                series[c["id"]] = text
        out.append({"s": c["symbol"].upper(), "n": c["name"], "id": c["id"], "p": c["price"], **({"y": match[c["id"]]} if match.get(c["id"]) else {}),
                    **({"h": 1} if c["id"] in series else {}), **({"st": 1} if c.get("stable") and c["symbol"].lower() not in ("xaut", "paxg", "eurc") else {})})
    if not series:
        return out, None
    name = "lab-risk-coins.js"
    payload = json.dumps({"start": risk["_axis"][0], "series": series}, separators=(",", ":"))
    (OUT / "assets" / name).write_text(f"// Generated by tools/build_site.py. Do not edit.\n(window.ANDRA_RISK=window.ANDRA_RISK||{{}})"
                                       f'["coins"]={payload};\n', encoding="utf-8")
    return out, f"{name}?v={ver(name)}"


def risk_data():
    """The risk tool's company list, and its daily returns written to one
    assets/lab-risk-<market>.js per market (loaded only when a company from that
    market is picked; a .js file because the deploy refuses JSON). Returns are
    log returns in basis points on a shared weekday axis, empty where a market
    did not trade. None until the calendar universe and the closes exist."""
    from lab_data import bench_of
    try:
        universe = json.loads(CAL_DATA.read_text(encoding="utf-8")).get("universe") or {}
        closes = json.loads(LAB_CLOSES.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    usable = {s for s, v in closes.items() if len(v.get("closes") or []) >= 60}
    last = max((v["closes"][-1][0] for s, v in closes.items() if s in usable), default=None)
    if not last:
        return None
    end = dt.date.fromisoformat(last)
    start = end - dt.timedelta(days=365 * 3 + 21)
    start -= dt.timedelta(days=start.weekday())
    axis, d = [], start
    while d <= end:
        if d.weekday() < 5:
            axis.append(d.isoformat())
        d += dt.timedelta(days=1)

    def encode(sym):
        by, prev, out = dict(closes[sym]["closes"]), None, []
        for day in axis:
            c = by.get(day)
            if c is None:
                out.append("")
                continue
            out.append("" if prev is None else str(round(math.log(c / prev) * 1e4)))
            prev = c
        return ",".join(out).rstrip(",")

    companies, files, curs, extra = [], {}, {}, []
    for market, label in RISK_MARKETS:
        series = {}
        for c in universe.get(market) or []:
            b, bname = bench_of(c)
            if c["symbol"] not in usable or b not in usable:
                continue
            for sym in (c["symbol"], b):
                if sym not in series:
                    series[sym] = encode(sym)
            companies.append({"s": c["symbol"], "n": c["name"], "c": c["country"], "m": market, "b": b, "bn": bname})
            if closes[c["symbol"]].get("cur"):
                curs[c["symbol"]] = closes[c["symbol"]]["cur"]
        if market == "us" and series:
            from lab_data import EXTRA
            for sym in EXTRA:
                if sym in usable:
                    series[sym] = encode(sym)
                    extra.append(sym)
        if series:
            name = f"lab-risk-{market}.js"
            payload = json.dumps({"start": axis[0], "series": series}, separators=(",", ":"))
            (OUT / "assets" / name).write_text(
                f"// Generated by tools/build_site.py. Do not edit.\n(window.ANDRA_RISK=window.ANDRA_RISK||{{}})"
                f"[{json.dumps(market)}]={payload};\n", encoding="utf-8")
            files[market] = f"{name}?v={ver(name)}"
    if len(companies) < 2:
        return None
    # The dollar rate of each currency a company trades in, for the portfolio analyser.
    from lab_data import fx_symbol
    fx = {cur: encode(fx_symbol(cur)) for cur in sorted(set(curs.values()) - {"USD"}) if fx_symbol(cur) in usable}
    if fx:
        payload = json.dumps({"start": axis[0], "series": fx}, separators=(",", ":"))
        (OUT / "assets" / "lab-risk-fx.js").write_text(
            f"// Generated by tools/build_site.py. Do not edit.\n(window.ANDRA_RISK=window.ANDRA_RISK||{{}})"
            f'["fx"]={payload};\n', encoding="utf-8")
    return {"companies": companies, "files": files, "asof": last, "_axis": axis,
            "_cur": {s: c for s, c in curs.items() if c == "USD" or c in fx}, "_extra": extra,
            # each company's latest close, from which the forum's chart maker rebuilds its prices from the returns
            "_last": {c["s"]: closes[c["s"]]["closes"][-1][1] for c in companies},
            "_yield": closes["^TNX"]["closes"][-1][1] if "^TNX" in extra else None,
            "_rates": {cur: closes[fx_symbol(cur)]["closes"][-1][1] for cur in fx}}   # units of each currency per dollar


# The portfolio the analyser opens with: (symbol, weight in %). Those not in the data are left out.
PF_START = (("AAPL", 18), ("MSFT", 16), ("NVDA", 14), ("JPM", 12), ("JNJ", 10), ("ASML.AS", 10), ("XOM", 8),
            ("NESN.SW", 6), ("7203.T", 6))
PF_BENCH = "^GSPC"
# The S&P 500's fall in each episode, closing high to closing low.
PF_FALLS = (("Global financial crisis", "9 Oct 2007 to 9 Mar 2009", 1565.15, 676.53),
            ("Covid crash", "19 Feb to 23 Mar 2020", 3386.15, 2237.40),
            ("2022 bear market", "3 Jan to 12 Oct 2022", 4796.56, 3577.03))


def pf_data(risk):
    """What the portfolio analyser needs on its page: every company with a
    currency and a dollar rate, its sector where the company pages know it, and
    the files holding the returns. None until the closes exist."""
    if not risk or "us" not in risk["files"]:
        return None
    try:
        co = json.loads(CO_DATA.read_text(encoding="utf-8")).get("companies") or {}
    except (OSError, ValueError):
        co = {}
    cur = risk["_cur"]
    companies = []
    for c in risk["companies"]:
        if c["s"] not in cur:
            continue
        sector = (co.get(c["s"]) or {}).get("sector") or ""
        companies.append({"s": c["s"], "n": c["n"], "c": c["c"], "m": c["m"], "u": cur[c["s"]],
                          "k": "" if sector == "Other" else SHORT_SECTOR.get(sector, sector)})
    have = {c["s"] for c in companies}
    start = [[s, w] for s, w in PF_START if s in have]
    if len(start) < 3:
        start = [[c["s"], 20] for c in companies if c["m"] == "us"][:5]
    if len(start) < 2:
        return None
    files = dict(risk["files"])
    if any(c["u"] != "USD" for c in companies):
        files["fx"] = f'lab-risk-fx.js?v={ver("lab-risk-fx.js")}'
    return {"companies": companies, "files": files, "asof": risk["asof"], "bench": PF_BENCH, "start": start,
            "falls": [[n, d, round(lo / hi - 1, 4)] for n, d, hi, lo in PF_FALLS]}


def pf_page(i, risk):
    slug, kind, title, desc, how, limits = LAB_TOOLS[i]
    data = pf_data(risk)
    others = "".join(f'<a class="link" href="../{t[0]}/">{t[2]} {icon("arrow-right")}</a>' for j, t in enumerate(LAB_TOOLS) if j != i)
    if data:
        payload = json.dumps(data, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
        asof = day_med(dt.date.fromisoformat(data["asof"]))
        tool = f"""<div class="pa__grid" hidden>
      <section class="pa__in" aria-labelledby="pa-h-in">
        <h2 class="pa__h" id="pa-h-in">Holdings<small>Up to fifteen, from the {len(data["companies"])} companies the site covers.</small></h2>
        {lab_chips("mode", "Enter", [("w", "Weights"), ("a", "Amounts in $")], "w")}
        {lab_chips("win", "Period", [("1Y", "1 year"), ("3Y", "3 years")], "3Y")}
        <div class="lt-pick"><label for="pa-find">Add a holding</label>
          <input id="pa-find" type="search" autocomplete="off" spellcheck="false" placeholder="Name or ticker" role="combobox" aria-expanded="false" aria-controls="pa-opts" aria-autocomplete="list">
          <ul class="lt-opts" id="pa-opts" role="listbox" aria-label="Matching companies" hidden></ul></div>
        <ul class="pa-holds" aria-label="Holdings"></ul>
        <p class="pa-total"><span>Total</span><b></b></p>
        <p class="lt-status pa-status" role="status" aria-live="polite"></p>
        <div class="pa-acts"><button class="co-reset" type="button" data-pa="equal">Equal weights</button><button class="co-reset" type="button" data-pa="reset">Reset</button></div>
      </section>
      <div class="pa__out">
        <section class="pa-sec" aria-labelledby="pa-h-read"><h2 class="pa__h" id="pa-h-read">The portfolio<small class="pa-period"></small></h2>
          <ul class="pa-kpis" aria-live="polite"></ul></section>
        <section class="pa-sec" aria-labelledby="pa-h-chart"><h2 class="pa__h" id="pa-h-chart">Growth of 100<small>In US dollars, against the S&amp;P 500.</small></h2>
          <figure class="pa-fig"><div class="pa-plot" role="img" tabindex="0" aria-label="Growth of 100. Use the arrow keys to read each week."></div>
            <figcaption><p class="key"><span><i class="k-solid"></i>Portfolio</span><span><i class="k-dash"></i>S&amp;P 500</span></p><p class="dd__read pa-read" aria-live="polite"></p></figcaption></figure></section>
        <section class="pa-sec" aria-labelledby="pa-h-risk"><h2 class="pa__h" id="pa-h-risk">Where the risk comes from<small>Each holding's weight beside its share of the portfolio's risk.</small></h2>
          <div class="pa-rows pa-risk"></div>
          <p class="key"><span><i class="pa-sw pa-sw--w"></i>Weight</span><span><i class="pa-sw"></i>Share of risk</span></p></section>
        <section class="pa-sec" aria-labelledby="pa-h-exp"><h2 class="pa__h" id="pa-h-exp">What it is exposed to</h2>
          <div class="pa-two"><div><h3>By sector</h3><div class="pa-rows pa-sector"></div></div><div><h3>By country</h3><div class="pa-rows pa-country"></div></div><div><h3>By currency</h3><div class="pa-rows pa-cur"></div></div></div></section>
        <section class="pa-sec" aria-labelledby="pa-h-cor"><div class="lens-h"><h2 class="pa__h" id="pa-h-cor">How the holdings move together<small>The thicker the band of strands between two holdings, the closer they move. Weekly returns in dollars.</small></h2><p class="lens-stats pa-ring-stats"></p></div>
          <canvas class="lens pa-ring" role="img" aria-label="A ring of the holdings joined by bands of strands as thick as each pair's correlation."></canvas>
          <p class="lens-read pa-ring-read" aria-live="polite"></p>
          <details class="lens-figs"><summary>The figures</summary><div class="pa-mx"></div></details></section>
        <section class="pa-sec" aria-labelledby="pa-h-str"><h2 class="pa__h" id="pa-h-str">In past falls<small>An estimate: the S&amp;P 500's fall in each episode times the portfolio's beta.</small></h2>
          <table class="pa-stress"><thead><tr><th scope="col">Episode</th><th scope="col">S&amp;P 500</th><th scope="col">This portfolio, estimated</th></tr></thead><tbody></tbody></table></section>
        <p class="report__src">Yahoo Finance daily closes and dollar rates to {asof}, calculated in your browser. An Andra Markets tool, not a recommendation.</p>
      </div>
      <script type="application/json" id="pa-data">{payload}</script>
    </div>
    <noscript><p class="dd__pending">This tool runs in your browser and needs JavaScript.</p></noscript>"""
        meta = (f"Closes from Yahoo Finance to {asof}, refreshed at each deploy. Runs in your browser: nothing you enter is "
                "sent or stored.")
    else:
        tool = '<div class="dd__plot dd__plot--pending"><p class="dd__pending">Data pending</p></div>'
        meta = "Closes from Yahoo Finance. Data pending."
    body = f"""<main id="main" class="page pa" data-tool="{kind}">
  <div class="wrap">
    <header class="page__head">
      <p class="dd__crumbs"><a href="{TOOL_THEME_OF[slug][0]}">{TOOL_THEME_OF[slug][1]}</a> <span aria-hidden="true">/</span> Calculator</p>
      <h1 class="page__title">{title}</h1>
      <p class="lede">{desc}</p>
      <p class="note__meta">{meta}</p>
    </header>
    {tool}
    <div class="page__body dd__text pa__text">
      <section aria-labelledby="lt-how"><h2 id="lt-how">How it works</h2><p>{how}</p></section>
      <section aria-labelledby="lt-lim"><h2 id="lt-lim">Assumptions</h2><p>{limits}</p><p>For information and education only. Not investment advice.</p></section>
      <nav class="report__pager" aria-label="More Lab tools">{others}<a class="link" href="../">All Lab tools {icon("arrow-right")}</a></nav>
    </div>
  </div>
</main>"""
    return shell(title=f"{title}: Andra Markets Lab", desc=desc, body=body, home="../../", base="../../",
                 path=f"lab/{slug}/", scripts=("lens.js", "portfolio.js") if data else ())


def risk_inputs(data):
    wins = [("3M", "3M"), ("6M", "6M"), ("1Y", "1Y"), ("3Y", "3Y")]
    return (lab_chips("win", "Window", wins, "1Y")
            + lab_chips("weights", "Weights", [("equal", "Equal"), ("custom", "Custom")], "equal")
            + '<div class="lt-pick"><label for="r-find">Add a company<span class="lt-unit">two to ten, from '
            f'{len(data["companies"])} in the earnings calendar</span></label>'
            '<input id="r-find" type="search" autocomplete="off" spellcheck="false" placeholder="Name or ticker" '
            'role="combobox" aria-expanded="false" aria-controls="r-opts" aria-autocomplete="list">'
            '<ul class="lt-opts" id="r-opts" role="listbox" aria-label="Matching companies" hidden></ul></div>'
            '<ul class="lt-picked" aria-label="Companies picked"></ul>')


LAB_KEYS = {"options": [("k-solid", "Profit or loss today"), ("k-dash", "At expiry"), ("sw-up", "Gain"), ("sw-down", "Loss")],
            "bond": [("k-solid", "Price"), ("k-dash", "Duration estimate")],
            "growth": [("k-solid", "Value"), ("k-dash", "Paid in")],
            "risk": [("sw-up", "Move together"), ("sw-down", "Move apart")],
            "bs": [("k-solid", "Today"), ("k-dash", "At expiry")],
            "ytm": [("k-solid", "Price at each yield")],
            "frontier": [("k-solid", "Mixes of A and B"), ("k-dash", "Capital market line")],
            "dcf": [("k-solid", "Free cash flow"), ("k-dash", "Value today")],
            "var": [("k-solid", "Value at risk"), ("k-dash", "Expected shortfall"), ("k-ref", "Loss at the stop")]}


def lab_page(i, risk=None):
    slug, kind, title, desc, how, limits = LAB_TOOLS[i]
    if kind == "pf":
        return pf_page(i, risk)
    key = "".join(f'<span><i class="{c}"></i>{t}</span>' for c, t in LAB_KEYS[kind])
    if kind == "risk":
        return risk_page(i, risk, key)
    others = "".join(f'<a class="link" href="../{t[0]}/">{t[2]} {icon("arrow-right")}</a>' for j, t in enumerate(LAB_TOOLS) if j != i)
    body = f"""<main id="main" class="page dd lt" data-tool="{kind}">
  <div class="wrap dd__grid">
    <header class="page__head dd__head">
      <p class="dd__crumbs"><a href="{TOOL_THEME_OF[slug][0]}">{TOOL_THEME_OF[slug][1]}</a> <span aria-hidden="true">/</span> Calculator</p>
      <h1 class="page__title">{title}</h1>
      <p class="lede">{desc}</p>
      <p class="note__meta">Runs in your browser. Nothing you enter is sent or stored.</p>
    </header>
    <section class="dd__main lt-tool" aria-label="Calculator" hidden>
      <div class="lt-inputs">{lab_inputs(kind)}<button class="co-reset lt-reset" type="button">Reset inputs</button>
        <p class="lt-status" role="status" aria-live="polite"></p></div>
      <figure class="dd__chart"><div class="dd__plot" role="img" tabindex="0" aria-label="{title} chart. Use the arrow keys to read values."></div>
        <figcaption><p class="key">{key}</p><p class="dd__read" aria-live="polite"></p></figcaption></figure>
    </section>
    <noscript><p class="dd__pending">This calculator runs in your browser and needs JavaScript.</p></noscript>
    <aside class="report__side dd__side" aria-labelledby="side-title">
      <h2 class="report__side-title" id="side-title">Result</h2>
      <ul class="kpi lt-result" aria-live="polite"></ul>
      <p class="report__src">Calculated in your browser from the inputs. An Andra Markets tool, not a recommendation.</p>
    </aside>
    <div class="page__body dd__text">
      <section aria-labelledby="lt-how"><h2 id="lt-how">How it works</h2><p>{how}</p></section>
      <section aria-labelledby="lt-lim"><h2 id="lt-lim">Assumptions</h2><p>{limits}</p><p>For information and education only. Not investment advice.</p></section>
      <nav class="report__pager" aria-label="More Lab tools">{others}<a class="link" href="../">All Lab tools {icon("arrow-right")}</a></nav>
    </div>
  </div>
</main>"""
    return shell(title=f"{title}: Andra Markets Lab", desc=desc, body=body, home="../../", base="../../",
                 path=f"lab/{slug}/", scripts=("lab.js",))


def risk_page(i, data, key):
    slug, kind, title, desc, how, limits = LAB_TOOLS[i]
    others = "".join(f'<a class="link" href="../{t[0]}/">{t[2]} {icon("arrow-right")}</a>' for j, t in enumerate(LAB_TOOLS) if j != i)
    if data:
        payload = json.dumps({k: v for k, v in data.items() if k[0] != "_"}, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
        tool = f"""<section class="dd__main lt-tool" aria-label="Calculator" hidden>
      <div class="lt-inputs">{risk_inputs(data)}<button class="co-reset lt-reset" type="button">Reset</button>
        <p class="lt-status" role="status" aria-live="polite"></p></div>
      <figure class="dd__chart"><div class="dd__plot dd__plot--matrix" role="img" tabindex="0" aria-label="Correlation matrix. Use the arrow keys to read each pair."></div>
        <figcaption><p class="key">{key}</p><p class="dd__read" aria-live="polite"></p></figcaption></figure>
      <div class="co-tab__wrap"><table class="co-tab lt-risk">
        <caption class="visually-hidden">Volatility and beta of each company picked</caption>
        <thead><tr><th scope="col">Company</th><th scope="col">Benchmark</th><th scope="col" class="num">Volatility</th>
        <th scope="col" class="num">Beta</th><th scope="col" class="num">Weight</th></tr></thead><tbody></tbody></table></div>
      <script type="application/json" id="lt-data">{payload}</script>
    </section>
    <noscript><p class="dd__pending">This tool runs in your browser and needs JavaScript.</p></noscript>"""
        meta = (f"Daily closes from Yahoo Finance to {day_med(dt.date.fromisoformat(data['asof']))}, refreshed at each deploy. "
                "Calculated in your browser: nothing you pick is sent or stored.")
        src = f"Yahoo Finance daily closes to {day_med(dt.date.fromisoformat(data['asof']))}, calculated in your browser."
    else:
        tool = '<section class="dd__main" aria-label="Calculator"><div class="dd__plot dd__plot--pending"><p class="dd__pending">Data pending</p></div></section>'
        meta = "Daily closes from Yahoo Finance. Data pending."
        src = "Yahoo Finance daily closes. Data pending."
    body = f"""<main id="main" class="page dd lt" data-tool="{kind}">
  <div class="wrap dd__grid">
    <header class="page__head dd__head">
      <p class="dd__crumbs"><a href="{TOOL_THEME_OF[slug][0]}">{TOOL_THEME_OF[slug][1]}</a> <span aria-hidden="true">/</span> Calculator</p>
      <h1 class="page__title">{title}</h1>
      <p class="lede">{desc}</p>
      <p class="note__meta">{meta}</p>
    </header>
    {tool}
    <aside class="report__side dd__side" aria-labelledby="side-title">
      <h2 class="report__side-title" id="side-title">Portfolio</h2>
      <ul class="kpi lt-result" aria-live="polite"></ul>
      <p class="report__src">{src} An Andra Markets tool, not a recommendation.</p>
    </aside>
    <div class="page__body dd__text">
      <section aria-labelledby="lt-how"><h2 id="lt-how">How it works</h2><p>{how}</p></section>
      <section aria-labelledby="lt-lim"><h2 id="lt-lim">Assumptions</h2><p>{limits}</p><p>For information and education only. Not investment advice.</p></section>
      <nav class="report__pager" aria-label="More Lab tools">{others}<a class="link" href="../">All Lab tools {icon("arrow-right")}</a></nav>
    </div>
  </div>
</main>"""
    return shell(title=f"{title}: Andra Markets Lab", desc=desc, body=body, home="../../", base="../../",
                 path=f"lab/{slug}/", scripts=("lab.js",) if data else ())


FUND_START = 1_000_000  # paper dollars a fund starts with
FUND_GROSS = 2.0        # long plus short, as a multiple of the fund's value, a trade may not take it past
FUND_HOW = (
    "The fund starts with $1,000,000 of paper money on the day you start it. A trade buys a company or sells it short, "
    "for an amount in dollars or a share of the fund. It is filled at the company's next close after you place it, not "
    "at the last one, so that a move you have already seen cannot be bought; until then it waits as a pending order "
    "you can cancel. Buying more of a company you hold adds to the position; a position is closed whole or by half, "
    "also at the next close.",
    "An order can also wait for a move: once the company has fallen, or risen, by a percentage you set since you "
    "placed it, it is filled at that close. A position can carry a stop loss and a take profit, each a percentage of "
    "what you paid: the first close that takes its gain or loss past one closes it. The fund works from daily returns, "
    "not prices, so all of these are percentages, checked once a day. Each position can carry a thesis, a line on why "
    "you hold it.",
    "Every position is marked each day at its dividend-adjusted close, turned into US dollars at that day's rate. A "
    "short gains what the shares lose and loses what they gain. The value of the fund is its cash plus its longs less "
    "its shorts. The return is the change in that value since the start, beside the S&amp;P 500 and the MSCI World "
    "over the same days. Volatility is the standard deviation of the fund's daily returns, annualised by the square "
    "root of 252; the Sharpe ratio is the average daily return over that deviation, annualised, with no risk-free "
    "rate taken off; the deepest fall is the largest drop from a high to a later low; beta is the fund's sensitivity "
    "to the S&amp;P 500. Those four need twenty sessions before they are shown. Long and short exposure are the "
    "positions' values as a share of the fund; net is one less the other, gross the two together.",
    "The heat map draws every position as a tile as large as its weight, lit green or red by its move in the fund's "
    "favour at the last close, over a month or since you bought it: a short is green when the share fell. In Fund "
    "set-up you name the fund and set four limits of your own, on the largest position, the largest sector, gross and "
    "net exposure. They do not block a trade: the Overview and the ticket say when one is passed. You also choose the "
    "fees its figures can be shown after, a share of assets each year and a share of gains above the fund's last "
    "high, as a real fund charges its investors; the fund itself is never charged. The tear sheet is the fund on one "
    "page, to print.",
)
FUND_LIMITS = (
    "No dealing costs, no cost of borrowing the shares you short, no interest on cash and no margin calls. Gross "
    "exposure may not pass 200% of the fund when a trade is placed; it can drift past it afterwards. Prices are daily "
    "closes, refreshed when the site is rebuilt, so a fund moves once a day and an order can wait a session or two. "
    "The S&amp;P 500 and the MSCI World are price indices without dividends, the positions carry theirs. The fund "
    "lives in this browser's storage and nowhere else: clear the browser's data and it is gone unless you exported a "
    "copy. A company that leaves the list keeps its last value until you close it. Andra Markets suggests no trades "
    "and sees none: every position is your own choice."
)


def fund_page(risk):
    """Your fund (simulators/your-fund/; owner-approved mock, 2 Dec 2026: docs/proposals/your-fund-terminal.html):
    a paper long-short fund the reader runs. assets/fund.js marks it from the same daily returns as the portfolio
    analyser and draws the page; assets/fund.css styles it (DESIGN.md, Your fund)."""
    slug, name, desc = next(x for x in SIMULATORS if x[0] == "your-fund")
    data = pf_data(risk)
    theme, theme_name = TOOL_THEME_OF[slug]
    others = "".join(f'<a class="link" href="../{x[0]}/">{x[1]} {icon("arrow-right")}</a>' for x in SIMULATORS if x[0] != slug)
    if data:
        from lab_data import WORLD
        companies = []
        for c in data["companies"]:
            logo = None if co_slug(c["s"]) == "live" else co_logo(c["s"])  # the logo its company page publishes
            companies.append(dict(c, g=logo.suffix[1:]) if logo else c)
        cfg = {"companies": companies, "files": data["files"], "asof": data["asof"], "bench": PF_BENCH,
               "world": WORLD if WORLD in risk["_extra"] else "", "start": FUND_START, "gross": FUND_GROSS}
        payload = json.dumps(cfg, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
        asof = day_med(dt.date.fromisoformat(data["asof"]))
        chips = lambda attr, items: "".join(f'<button type="button" {attr}="{v}" aria-pressed="{"true" if on else "false"}">{t}</button>' for v, t, on in items)
        tool = f"""<div class="yf" data-yf="root" hidden>
      <section class="yf-new" data-yf="new" aria-labelledby="yf-h-new" hidden>
        <h2 id="yf-h-new">Start your fund</h2>
        <p>It begins with $1,000,000 of paper money at the latest close. Give it a name.</p>
        <form data-yf="newform"><label class="visually-hidden" for="yf-newname">Name of the fund</label>
          <input id="yf-newname" data-yf="newname" type="text" maxlength="40" autocomplete="off" placeholder="Your fund">
          <button class="yf-btn" type="submit">Start the fund</button><button class="yf-lnk" type="button" data-act="import">Import a copy</button></form>
      </section>
      <div data-yf="run" hidden>
        <div class="yf-hd"><div><h2 data-yf="name"></h2><p class="yf-sub" data-yf="sub"></p></div>
          <div class="yf-acts"><button type="button" class="yf-lnk" data-act="setup">Fund set-up</button><button type="button" class="yf-lnk" data-act="sheet">Tear sheet</button><button type="button" class="yf-btn" data-act="trade">New trade</button></div></div>
        <dl class="yf-figs" data-yf="figs" aria-live="polite"></dl>
        <div class="yf-tabs" role="tablist" aria-label="Your fund">
          <button type="button" role="tab" data-tab="overview" aria-selected="true">Overview</button><button type="button" role="tab" data-tab="trade" aria-selected="false">Trade</button><button type="button" role="tab" data-tab="book" aria-selected="false">Portfolio<span class="yf-cnt" data-yf="nBook"></span></button><button type="button" role="tab" data-tab="analysis" aria-selected="false">Analysis</button></div>
        <p class="yf-status" role="status" aria-live="polite"></p>

        <div data-pg="overview">
          <section class="yf-sec" aria-labelledby="yf-h-map">
            <div class="yf-sh"><h3 id="yf-h-map">The portfolio</h3><p data-yf="heatSub"></p><span class="yf-grow"></span>
              <div class="yf-chips" role="group" aria-label="Colour by">{chips("data-hm", (("day", "Last close", True), ("month", "A month", False), ("pos", "Since you bought", False)))}</div></div>
            <div class="yf-heatwrap"><div class="yf-heat" data-yf="heat"></div></div>
            <p class="yf-key"><span data-yf="keyLo"></span><i></i><span data-yf="keyHi"></span><span>· A tile is as large as the position's weight. For a short, green means the share fell. Choose a tile to trade it.</span></p>
          </section>
          <section class="yf-sec yf-cols">
            <div>
              <div class="yf-sh"><h3>Value of the fund</h3><span class="yf-grow"></span>
                <div class="yf-chips" role="group" aria-label="Figures">{chips("data-fee", (("0", "Before fees", True), ("1", "After fees", False)))}</div>
                <div class="yf-chips" role="group" aria-label="Range">{chips("data-range", (("21", "1M", False), ("63", "3M", False), ("126", "6M", False), ("0", "Since the start", True)))}</div></div>
              <div class="yf-plot" data-yf="plot"><canvas data-yf="cv" role="img" aria-label="The fund's return against the S&amp;P 500 and the MSCI World"></canvas></div>
              <p class="yf-read" data-yf="read"></p>
            </div>
            <div><div class="yf-sh"><h3>Exposure</h3></div><div class="yf-ex" data-yf="expo"></div></div>
          </section>
        </div>

        <div data-pg="trade" hidden>
          <section class="yf-sec yf-trade">
            <div><div class="yf-sh"><h3>Companies</h3><p data-yf="uniN"></p></div>
              <label class="visually-hidden" for="yf-find">Find a company</label><input class="yf-find" id="yf-find" data-yf="find" type="text" autocomplete="off" spellcheck="false" placeholder="Find a company">
              <div class="yf-chips yf-mkts" role="group" aria-label="Market">{chips("data-mkt", (("all", "All", True),) + tuple((m, l, False) for m, l in RISK_MARKETS))}</div>
              <div class="yf-list" data-yf="uni"></div></div>
            <div>
              <p class="yf-empty" data-yf="tkNone">Choose a company at the left to see it and trade it.</p>
              <div class="yf-tk" data-yf="tk" hidden>
                <div>
                  <div class="yf-thead"><span data-yf="tkLogo"></span><div><h3 data-yf="tkName"></h3><p class="yf-mut" data-yf="tkMeta" style="font-size:.875rem;margin:0"></p></div></div>
                  <p class="yf-px" data-yf="tkPx"></p>
                  <div class="yf-mini"><canvas data-yf="cvD" role="img" aria-label="The company's return over the last six months, in US dollars"></canvas></div>
                  <p class="yf-have" data-yf="tkHave"></p>
                </div>
                <div>
                  <div class="yf-fld"><span>Trade</span><div class="yf-chips" role="group" aria-label="Side">{chips("data-side", (("buy", "Buy", True), ("short", "Short", False)))}</div></div>
                  <div class="yf-two"><div class="yf-fld"><label for="yf-size">Size, % of the fund</label><input id="yf-size" data-yf="size" type="text" inputmode="decimal" value="5"></div>
                    <div class="yf-fld"><label for="yf-trig">Filled</label><select id="yf-trig" data-yf="trig"><option value="">At its next close</option><option value="fall">Once it has fallen</option><option value="rise">Once it has risen</option></select></div></div>
                  <div class="yf-fld" data-yf="byRow" hidden><label for="yf-by">By how much, %</label><input id="yf-by" data-yf="by" type="text" inputmode="decimal" value="5"></div>
                  <div class="yf-two"><div class="yf-fld"><label for="yf-sl">Stop loss, % (optional)</label><input id="yf-sl" data-yf="sl" type="text" inputmode="decimal"></div>
                    <div class="yf-fld"><label for="yf-tp">Take profit, % (optional)</label><input id="yf-tp" data-yf="tp" type="text" inputmode="decimal"></div></div>
                  <div class="yf-fld"><label for="yf-th">Thesis: why this position?</label><textarea id="yf-th" data-yf="th" maxlength="160"></textarea></div>
                  <dl class="yf-sum" data-yf="sum"></dl>
                  <p class="yf-warn" data-yf="warn"></p>
                  <button type="button" class="yf-btn" data-yf="go" data-act="place">Buy</button>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div data-pg="book" hidden>
          <section class="yf-sec"><div class="yf-sh"><h3>Positions</h3><p>Choose a company to trade it. A thesis is saved as you type.</p></div>
            <div class="yf-scroll"><table><thead><tr><th scope="col">Position</th><th scope="col" class="yf-rt">Weight</th><th scope="col" class="yf-rt">Value</th><th scope="col" class="yf-rt">Last close</th><th scope="col" class="yf-rt">Gain or loss</th><th scope="col" class="yf-rt">Since bought</th><th scope="col" class="yf-rt">Stop, target</th><th scope="col" class="yf-thc">Thesis</th><th scope="col"></th></tr></thead><tbody data-yf="pos"></tbody></table></div></section>
          <section class="yf-sec"><div class="yf-sh"><h3>Orders waiting</h3><p data-yf="sOrd"></p></div><div class="yf-scroll" data-yf="ord"></div></section>
          <section class="yf-sec"><div class="yf-sh"><h3>Trade log</h3><p data-yf="sLog"></p></div><div class="yf-scroll" data-yf="log"></div>
            <div class="yf-tools"><button type="button" class="yf-lnk" data-act="export">Export a copy</button><button type="button" class="yf-lnk" data-act="import">Import</button><button type="button" class="yf-lnk" data-act="reset">Start a new fund</button></div></section>
        </div>

        <div data-pg="analysis" hidden>
          <section class="yf-sec"><div class="yf-sh"><h3>Where the result came from</h3><p>By company, open and closed, in points of the fund's return.</p></div><div class="yf-bars" data-yf="att"></div>
            <div class="yf-sh" style="margin-top:30px"><h3>By side</h3></div><div class="yf-bars" data-yf="sides"></div></section>
          <section class="yf-sec"><div class="yf-sh"><h3>Month by month</h3><p>Against the S&amp;P 500.</p></div><div class="yf-scroll" data-yf="mon"></div></section>
          <section class="yf-sec"><div class="yf-sh"><h3>Risk</h3></div><div data-yf="risk"></div><div class="yf-scroll" data-yf="corr" style="margin-top:22px"></div></section>
          <section class="yf-sec"><div class="yf-sh"><h3>Fees</h3></div><div data-yf="fees"></div></section>
        </div>
        <p class="report__src">Yahoo Finance daily closes and dollar rates to {asof}, marked in your browser. Paper money: an Andra Markets simulator, not a recommendation.</p>
      </div>
      <div class="yf-dlg" data-yf="dlg" hidden></div>
      <input class="yf-file" type="file" accept="application/json,.json" hidden>
      <script type="application/json" id="fd-data">{payload}</script>
    </div>
    <noscript><p class="dd__pending">This simulator runs in your browser and needs JavaScript.</p></noscript>"""
        meta = "No real money. Your fund is kept in this browser only and never sent. Andra Markets suggests no trades: every position is your own choice."
    else:
        tool = '<div class="dd__plot dd__plot--pending"><p class="dd__pending">Data pending</p></div>'
        meta = "Closes from Yahoo Finance. Data pending."
    body = f"""<main id="main" class="page pa fdp" data-tool="fund">
  <div class="wrap">
    <header class="page__head">
      <p class="dd__crumbs"><a href="{theme}">{theme_name}</a> <span aria-hidden="true">/</span> Simulator</p>
      <h1 class="page__title">{name}</h1>
      <p class="lede">{desc}</p>
      <p class="note__meta">{meta}</p>
    </header>
    {tool}
    <div class="page__body dd__text pa__text">
      <section aria-labelledby="fd-how"><h2 id="fd-how">How it works</h2>{"".join(f"<p>{x}</p>" for x in FUND_HOW)}</section>
      <section aria-labelledby="fd-lim"><h2 id="fd-lim">Assumptions</h2><p>{FUND_LIMITS}</p><p>For information and education only. Not investment advice.</p></section>
      <nav class="report__pager" aria-label="More simulators">{others}<a class="link" href="../">All simulators {icon("arrow-right")}</a></nav>
    </div>
  </div>
</main>"""
    return shell(title=f"{name}: Andra Markets", desc=desc, body=body, home="../../", base="../../",
                 path=f"simulators/{slug}/", scripts=("fund.js",) if data else (),
                 head=f'\n<link rel="stylesheet" href="../../assets/fund.css?v={ver("fund.css")}">' if data else "")


def lab_row(slug, to=""):
    """A Lab tool's row in a ruled list; to is the way from the page to lab/."""
    if slug == MONITOR[0]:
        return (f'<li><a href="{to}../{slug}/"><span class="learn-list__title">{MONITOR[1]}</span>'
                f'<span class="learn-list__desc">{MONITOR[2]}</span><span class="learn-list__time">Live prices, needs a free account</span></a></li>')
    _, kind, title, desc = next(t for t in LAB_TOOLS if t[0] == slug)[:4]
    meta = "Yahoo Finance closes, calculated in your browser" if kind in ("risk", "pf") else "Calculator, runs in your browser"
    return (f'<li><a href="{to}{slug}/"><span class="learn-list__title">{title}</span>'
            f'<span class="learn-list__desc">{desc}</span><span class="learn-list__time">{meta}</span></a></li>')


def lab_index():
    rows = tool_groups(LAB_GROUPS, lab_row)
    body = f"""<main id="main" class="page">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Lab</h1>
      <p class="lede">Interactive quant tools. Change the inputs, watch the result move. Nothing you enter is sent or stored, except in the Portfolio monitor, which keeps your holdings in your account.</p>
    </header>
    {rows}
    <p class="lab-index__next">A momentum regime backtest is in development. New tools are announced in the daily note.</p>
  </div>
</main>"""
    return shell(title="Lab: Andra Markets", desc="Eleven interactive quant tools: a portfolio monitor, a portfolio analyser, risk and correlation, options payoff and Black-Scholes Greeks, bond price, yield to maturity, efficient frontier, DCF, value at risk, compound growth.",
                 body=body, home="../", base="../", path="lab/", scripts=("tools-figure.js",))


SIM_CACHE = ROOT / ".cache" / "sim"
SIM_DAYS = 504  # two years of trading days
SIM_DESC = ("A paper trading terminal on real market data: one hidden session to day-trade, bar by bar, or hidden "
            "years of history to trade through. $100,000, long or short, against simply holding the S&amp;P 500.")
# (key, name, what the returns include)
SIM_MARKETS = [("sp500", "S&amp;P 500", "with dividends"), ("nasdaq", "Nasdaq Composite", "price only"),
               ("stoxx50", "Euro Stoxx 50", "price only"), ("nikkei", "Nikkei 225", "price only")]
SIMULATORS = [
    ("trading-simulator", "Trading Simulator", "Day-trade one real session of the US market, hidden, in five-minute bars from "
     "the opening bell to the close: $100,000 of paper money, indices, gold, oil, the euro and bitcoin, long or short with "
     "margin, limit, stop and trailing orders. A daily challenge, the same session for everyone, or any session on record."),
    ("trade-the-history", "Trade the History", "The same terminal on hidden years of real market history, a day at a time: "
     "$100,000, up to eight markets, long or short. A daily challenge of two years, or any stretch from six months to ten "
     "years; at the close the years are named and your trades set against rules and chance."),
    ("panic-test", "Panic Test", "The same terminal, fully invested at the last high before one of the great crashes, "
     "without knowing which. Sell when you can't take any more, buy back when you are ready, and see what panic costs."),
    ("guess-the-fed", "Guess the Fed", "Ten hidden months from the Fed's history since 1983. With the figures it had, "
     "will it cut, hold or hike?"),
    ("portfolio-builder", "Portfolio Builder", "Split $10,000 between US stocks, bonds and cash and run it through ten "
     "hidden years, against the classic 60/40."),
    ("your-fund", "Your fund", "Run a long-short fund with $1,000,000 of paper money. Buy and short any of the companies "
     "the site follows and see your record build, day by day, against the S&amp;P 500 and the MSCI World."),
    ("name-the-crash", "Name the crash", "One of the S&amp;P 500's great falls, drawn from its high without a date. "
     "Which was it? Ten rounds, four choices each."),
    ("recession-call", "Recession call", "Ten hidden months since 1982, each with its yield curve, its Sahm rule reading "
     "and its jobless claims. Did a recession begin within the next twelve months?"),
    ("higher-or-lower", "Higher or lower", "Two companies the site follows. Which share rose more over the last twelve "
     "months? Ten pairs."),
    ("lump-sum-or-drip", "Lump sum or drip", "$12,000 to invest in US stocks at a hidden moment since 1933. All at once, "
     "or a twelfth each month for a year? See which was worth more five years on."),
]
SIMDATA_HEAD = "// Generated by tools/build_site.py. Do not edit.\n(window.ANDRA_SIMDATA=window.ANDRA_SIMDATA||{})"


def sim_load(name):
    try:
        return json.loads((SIM_CACHE / f"{name}.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def sim_write(name, payload):
    """One assets/simdata-<name>.js per data set (a script: the deploy refuses
    JSON). Returns its versioned file name."""
    file = f"simdata-{name}.js"
    (OUT / "assets" / file).write_text(
        f"{SIMDATA_HEAD}[{json.dumps(name)}]=" + json.dumps(payload, separators=(",", ":")) + ";\n", encoding="utf-8")
    return f"{file}?v={ver(file)}"


def sim_market(key):
    """A market's daily history packed small: the first session, each next
    session's gap in days as one base-36 character, and each day's return in
    units of 0.001%. None until tools/sim_data.py has fetched it."""
    rec = sim_load(key)
    rows = (rec or {}).get("rows") or []
    if len(rows) < SIM_DAYS * 3:
        return None
    days = [dt.date.fromisoformat(d) for d, _ in rows]
    gaps = [(b - a).days for a, b in zip([dt.date.fromisoformat(rec["first"])] + days, days)]
    if max(gaps) > 35:
        return None
    file = sim_write(key, {"first": rec["first"], "gaps": "".join("0123456789abcdefghijklmnopqrstuvwxyz"[g] for g in gaps),
                           "r": ",".join(str(round(r * 1e5)) for _, r in rows)})
    return {"file": file, "first": days[0], "last": days[-1]}


def sim_bond_returns(yields):
    """Monthly total returns of a 10-year Treasury bought at par each month: the
    month's coupon plus the price change when the yield moves (semiannual
    coupons). {month: return}."""
    out = {}
    for (m0, y0), (m1, y1) in zip(yields, yields[1:]):
        c, y = y0 / 100, y1 / 100
        v = (1 + y / 2) ** -20
        price = c / y * (1 - v) + v if y > 0 else 1 + 10 * c
        out[m1] = price - 1 + c / 12
    return out


def sim_portfolio():
    """Monthly returns of US stocks (the S&P 500 with dividends, from the daily
    history) and of 10-year Treasuries, packed for the Portfolio Builder."""
    sp, bonds = sim_load("sp500"), sim_load("bonds")
    if not sp or not bonds:
        return None
    stock = {}
    for d, r in sp["rows"]:
        stock[d[:7]] = stock.get(d[:7], 1.0) * (1 + r)
    bond = sim_bond_returns(bonds["rows"])
    last = max(sp["rows"][-1][0][:7], "0")
    months = [m for m in sorted(stock) if m in bond and m < last]  # whole months only
    if len(months) < 240:
        return None
    s = [round((stock[m] - 1) * 1e5) for m in months]
    b = [round(bond[m] * 1e5) for m in months]
    return {"file": sim_write("portfolio", {"first": months[0], "s": ",".join(map(str, s)), "b": ",".join(map(str, b))}),
            "first": months[0], "last": months[-1]}


def sim_fed():
    rec = sim_load("fed")
    rows = (rec or {}).get("rows") or []
    if len(rows) < 300:
        return None
    return {"file": sim_write("fed", {"rows": rows}), "first": rows[0][0], "last": rows[-1][0]}


# The terminal behind the Trading Simulator and the Panic Test (assets/terminal.js; owner-approved
# mock, 1 Dec 2026). (key, ticker, name, group, the level its price is rebased to, decimals.)
# A hidden period must not show its era, so every market is rebased to the same level each game.
TERM_MARKETS = [("sp500", "SPX", "S&amp;P 500", "Indices", 1000, 2), ("nasdaq", "NDX", "Nasdaq Composite", "Indices", 2500, 2),
                ("stoxx50", "SX5E", "Euro Stoxx 50", "Indices", 3000, 2), ("nikkei", "N225", "Nikkei 225", "Indices", 20000, 2),
                ("gold", "XAU", "Gold", "Commodities", 1500, 2), ("oil", "WTI", "Crude oil", "Commodities", 60, 2),
                ("eurusd", "EURUSD", "Euro / US dollar", "Currencies", 1.1, 4), ("bitcoin", "BTC", "Bitcoin", "Crypto", 30000, 2)]
TERM_PANIC = ("sp500", "nasdaq", "stoxx50", "nikkei")  # the Panic Test's crashes come from these, as before
B36 = "0123456789abcdefghijklmnopqrstuvwxyz"


def term_market(key):
    """A market's daily open, high, low, close and volume packed small: the first session,
    each next session's gap in days as one base-36 character, the close as an integer in
    units of 1/scale, the open, high and low as their distance from the close in the same
    units, and the volume in units of vscale. None until tools/sim_data.py has fetched it."""
    rec = sim_load(f"ohlc-{key}")
    rows = (rec or {}).get("rows") or []
    if len(rows) < SIM_DAYS * 3:
        return None
    days = [dt.date.fromisoformat(r[0]) for r in rows]
    gaps = [(b - a).days for a, b in zip(days, days[1:])]
    if max(gaps) > 35:
        return None
    low = min(r[4] for r in rows)
    scale = 10 ** max(0, 3 - math.floor(math.log10(low)))  # the lowest close keeps four figures
    vols = sorted(r[5] for r in rows if r[5] > 0)
    vscale = 10 ** max(0, math.floor(math.log10(vols[len(vols) // 2])) - 3) if vols else 1
    c = [round(r[4] * scale) for r in rows]
    part = lambda j: ",".join(str(round(r[j] * scale) - ci) for r, ci in zip(rows, c))
    file = sim_write(f"ohlc-{key}", {"first": rows[0][0], "gaps": "".join(B36[g] for g in gaps), "scale": scale, "vscale": vscale,
                                     "c": ",".join(map(str, c)), "o": part(1), "h": part(2), "l": part(3),
                                     "v": ",".join(str(round(r[5] / vscale)) for r in rows)})
    return {"file": file, "first": days[0], "last": days[-1]}


# The Trading Simulator's markets: one real US session in five-minute bars (owner, 2 Dec 2026: trading is
# done within a day; the years of daily bars moved to Trade the History). Same fields as TERM_MARKETS.
INTRA_MARKETS = [("sp500", "SPX", "S&amp;P 500", "Indices", 1000, 2), ("nasdaq", "NDX", "Nasdaq Composite", "Indices", 2500, 2),
                 ("dow", "DJI", "Dow Jones Industrial Average", "Indices", 5000, 2), ("russell", "RUT", "Russell 2000", "Indices", 800, 2),
                 ("gold", "XAU", "Gold", "Commodities", 1500, 2), ("oil", "WTI", "Crude oil", "Commodities", 60, 2),
                 ("eurusd", "EURUSD", "Euro / US dollar", "Currencies", 1.1, 4), ("bitcoin", "BTC", "Bitcoin", "Crypto", 30000, 2)]
INTRA_MIN_BARS = 70   # a whole session has 78 five-minute bars; early closes are left out
INTRA_MIN_SESSIONS = 5


def intra_market(key):
    """A market's five-minute bars packed as term_market packs days, with each bar's start as the
    minutes since the bar before ("dt"). The S&P 500's count of whole sessions comes with it."""
    rec = sim_load(f"intra-{key}")
    rows = (rec or {}).get("rows") or []
    if len(rows) < 500:
        return None
    low = min(r[4] for r in rows)
    scale = 10 ** max(0, 4 - math.floor(math.log10(low)))  # five figures: a five-minute move is small
    vols = sorted(r[5] for r in rows if r[5] > 0)
    vscale = 10 ** max(0, math.floor(math.log10(vols[len(vols) // 2])) - 3) if vols else 1
    c = [round(r[4] * scale) for r in rows]
    part = lambda j: ",".join(str(round(r[j] * scale) - ci) for r, ci in zip(rows, c))
    file = sim_write(f"intra-{key}", {"first": rows[0][0], "dt": ",".join(str((b[0] - a[0]) // 60) for a, b in zip(rows, rows[1:])),
                                      "scale": scale, "vscale": vscale, "c": ",".join(map(str, c)), "o": part(1), "h": part(2),
                                      "l": part(3), "v": ",".join(str(round(r[5] / vscale)) for r in rows)})
    ny = ZoneInfo("America/New_York")
    per_day = {}
    for r in rows:
        d = dt.datetime.fromtimestamp(r[0], ny).date()
        per_day[d] = per_day.get(d, 0) + 1
    whole = sorted(d for d, n in per_day.items() if n >= INTRA_MIN_BARS)
    return {"file": file, "first": min(per_day), "last": max(per_day), "sessions": len(whole)}


def sim_data():
    markets = {k: sim_market(k) for k, _, _ in SIM_MARKETS}
    term = {k: term_market(k) for k, *_ in TERM_MARKETS}
    intra = {k: intra_market(k) for k, *_ in INTRA_MARKETS}
    return {"markets": {k: v for k, v in markets.items() if v}, "portfolio": sim_portfolio(), "fed": sim_fed(),
            "term": {k: v for k, v in term.items() if v}, "intra": {k: v for k, v in intra.items() if v}}


def sim_walk(seed=11, n=SIM_DAYS):
    """An illustrative path for the homepage block: an index and a player who
    sat out two stretches in cash. Not market data."""
    rnd = random.Random(seed)
    cash = ((120, 200), (300, 430))
    idx, you = [10000.0], [10000.0]
    for d in range(1, n):
        r = (0.0002 if d < 60 else (-0.0019 if d < 440 else 0.0026)) + rnd.gauss(0, 0.0105)
        idx.append(idx[-1] * (1 + r))
        out = any(a <= d < b for a, b in cash)
        you.append(you[-1] * (1.02 ** (1 / 252) if out else 1 + r))
    return idx, you, cash


def sim_chart_svg(idx, you, cash, label):
    """The homepage's illustrative chart (the look of the first chart games): your line heavy in
    the market and light in cash, cash stretches as labelled bands."""
    w, h, pad, n = 640, 300, 10, len(idx)
    lo, hi = min(idx + you) * 0.96, max(idx + you) * 1.03
    x = lambda i: i / (n - 1) * w
    y = lambda v: pad + (hi - v) / (hi - lo) * (h - 2 * pad)
    pts = lambda s, a, b: "M" + " L".join(f"{x(i):.1f},{y(s[i]):.1f}" for i in range(a, b))
    steps = [v for v in range(2000, 40000, 2000) if lo < v < hi]
    bands = "".join(f'<rect class="sim-cash" x="{x(a):.1f}" y="0" width="{x(b) - x(a):.1f}" height="{h}"/>' for a, b in cash)
    grid = "".join(f'<line class="sim-grid" x1="0" x2="{w}" y1="{y(v):.1f}" y2="{y(v):.1f}"/>' for v in steps)
    edges = sorted({0, n} | {e for a, b in cash for e in (a, b)})
    runs = "".join(f'<path class="{"sim-out" if any(a <= s < b for a, b in cash) else "sim-in"}" d="{pts(you, max(s - 1, 0), e)}"/>'
                   for s, e in zip(edges, edges[1:]))
    labs = "".join(f'<span style="top:{y(v) / h * 100:.1f}%">${v:,}</span>' for v in steps)
    tags = "".join(f'<span class="sim-bandlab" style="left:{x(a) / w * 100:.1f}%">Cash</span>' for a, b in cash)
    return (f'<svg class="sim-svg" viewBox="0 0 {w} {h}" preserveAspectRatio="none" role="img" aria-label="{label}">'
            f'{bands}{grid}<path class="sim-idx" d="{pts(idx, 0, n)}"/>{runs}</svg>'
            f'<div class="sim-ylabs" aria-hidden="true">{labs}</div>{tags}')


def sim_horse(base):
    return f'<div class="sim-horse" aria-hidden="true"><img src="{base}assets/andra-horse.png" alt="" width="1024" height="1024" loading="lazy" decoding="async"></div>'


SIM_KEY = ('<p class="key sim-key"><span><i class="sim-k-in"></i>You, in the market</span>'
           '<span><i class="sim-k-out"></i>You, in cash</span><span><i class="k-dash"></i>{rival}</span>{extra}</p>')


def sim_home():
    idx, you, cash = sim_walk()
    chart = sim_chart_svg(idx, you, cash, "A player against the Index over two years, illustrative, not market data")
    key = SIM_KEY.format(rival="The Index", extra='<span class="key__note">Illustrative</span>')
    return f"""  <section class="section sim-home" id="simulators" aria-labelledby="sim-title">
    <div class="wrap">
      <div class="sim-home__grid">
        <div class="reveal">
          <h2 class="section-title" id="sim-title">Simulators</h2>
          <p class="lede">{SIM_DESC}</p>
          <div class="sim-home__btns"><a class="btn" href="simulators/trading-simulator/">Play today's challenge {icon("arrow-right")}</a><a class="btn btn--ghost" href="simulators/">All simulators</a></div>
          <p class="sim-home__meta">Also: Trade the History, the Panic Test, Guess the Fed and the Portfolio Builder. Real markets, played in your browser. The chart here is an illustration.</p>
        </div>
        <a class="sim-home__art reveal" href="simulators/trading-simulator/" style="--i:1" aria-label="Open the Trading Simulator">
          <div class="sim-stage">{sim_horse("")}{chart}</div>
          {key}
        </a>
      </div>
    </div>
  </section>
"""


SIM_SOURCES = {"trading-simulator": "Five-minute bars of the US session in eight markets: four indices, gold, oil, the euro and bitcoin",
               "trade-the-history": "Daily prices and volume of eight markets: four indices, gold, oil, the euro and bitcoin",
               "panic-test": "Every fall of 25% or more on record in the S&amp;P 500, Nasdaq, Euro Stoxx 50 and Nikkei",
               "guess-the-fed": "FRED: CPI, unemployment, the Fed's target and the 2-year yield",
               "name-the-crash": "S&amp;P 500 daily closes since 1928, the falls of Market history",
               "recession-call": "FRED: the yield curve, the Sahm rule, jobless claims; NBER recession dates",
               "higher-or-lower": "Yahoo Finance daily closes of the companies the site follows",
               "lump-sum-or-drip": "S&amp;P 500 with dividends since 1928, month by month",
               "portfolio-builder": "S&amp;P 500 with dividends and 10-year Treasuries since 1928",
               "your-fund": "Yahoo Finance daily closes; kept in your browser"}


def sim_row(slug, to=""):
    """A simulator's row in a ruled list; to is the way from the page to simulators/."""
    _, name, desc = next(s for s in SIMULATORS if s[0] == slug)
    return (f'<li><a href="{to}{slug}/"><span class="learn-list__title">{name}</span>'
            f'<span class="learn-list__desc">{desc}</span><span class="learn-list__time">{SIM_SOURCES[slug]}</span></a></li>')


def sim_index(sim):
    rows = tool_groups(SIM_GROUPS, sim_row)
    body = f"""<main id="main" class="page">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Simulators</h1>
      <p class="lede">Play through real market history and test your decisions. Every simulator runs in your browser; your results stay on your device. The Trading Simulator's daily session is also played as <a href="../leagues/">a league</a>.</p>
    </header>
    {rows}
  </div>
</main>"""
    return shell(title="Simulators: Andra Markets", desc=f"{NUM_WORD[len(SIMULATORS)]} market simulators that run in your browser: " + ", ".join(n for _, n, _ in SIMULATORS) + ".",
                 body=body, home="../", base="../", path="simulators/", scripts=("tools-figure.js",))


def sim_head(name, tag_attr):
    theme, theme_name = TOOL_THEME_OF[next(s[0] for s in SIMULATORS if s[1] == name)]
    return (f'<div class="sim-head"><div><p class="dd__crumbs"><a href="{theme}">{theme_name}</a> <span aria-hidden="true">/</span> {name}</p>'
            f'<h1 class="sim-title">{name}</h1></div><p class="sim-tag" {tag_attr}></p></div>')


def sim_more(title, paras):
    return (f'<details class="sim-more"><summary>{title}</summary><div>'
            + "".join(f"<p>{p}</p>" for p in paras) + "</div></details>")


def sim_shell_page(slug, name, desc, body_inner, scripts, data_ok):
    if not data_ok:
        body_inner = (f'{sim_head(name, "")}<div class="dd__plot dd__plot--pending sim-pending"><p class="dd__pending">Data pending</p></div>')
        scripts = ()
    body = f"""<main id="main" class="sim-page" data-base="../../">
  <div class="wrap">
    {body_inner}
    <noscript><p class="dd__pending">This simulator runs in your browser and needs JavaScript.</p></noscript>
  </div>
</main>"""
    return shell(title=f"{name}: Andra Markets Simulators", desc=html.unescape(re.sub("<[^>]+>", "", desc)), body=body,
                 home="../../", base="../../", path=f"simulators/{slug}/", scripts=scripts)


TERM_TOOLS = (("cursor", "Cursor: drag to move the chart, wheel to zoom, drag an order line to change it", '<path d="M3 2l9 5-4 1.5L6.5 13z"/>'),
              ("trend", "Trend line: two clicks", '<path d="M2 13L14 3"/><circle cx="2.5" cy="12.5" r="1.3"/><circle cx="13.5" cy="3.5" r="1.3"/>'),
              ("hline", "Horizontal line: one click", '<path d="M1 8h14"/><circle cx="8" cy="8" r="1.3"/>'),
              ("chan", "Channel: two clicks for the line, a third for its width", '<path d="M1 11L11 2M5 14L15 5"/>'),
              ("fib", "Fibonacci retracement: two clicks", '<path d="M1 3h14M1 6.5h14M1 9h14M1 13h14"/>'),
              ("rect", "Rectangle: two clicks", '<rect x="2.5" y="4" width="11" height="8"/>'),
              ("ruler", "Ruler: two clicks, or M: the move in points, percent, bars and time", '<path d="M2 11L11 2l3 3-9 9z"/><path d="M5 8l1.5 1.5M7 6l1 1M9 4l1.5 1.5"/>'),
              ("text", "Text: click, type, Enter", '<path d="M3 4V3h10v1M8 3v10M6 13h4"/>'),
              None,
              ("alert", "Price alert: one click", '<path d="M4 11V7a4 4 0 018 0v4l1 1.5H3zM6.5 14h3"/>'))


def terminal_page(kind, sim):
    """The Trading Simulator (kind "intra": one session in five-minute bars), Trade the History ("trading":
    years of daily bars) and the Panic Test ("panic"): one paper trading terminal (assets/terminal.js,
    assets/terminal.css; DESIGN.md, The terminal)."""
    intra = kind == "intra"
    slug, name, desc = next(x for x in SIMULATORS if x[0] == {"intra": "trading-simulator", "trading": "trade-the-history", "panic": "panic-test"}[kind])
    term = sim.get("intra" if intra else "term") or {}
    from sim_content import MARKET_EPISODES
    markets = [{"key": k, "sym": sym, "name": html.unescape(n), "group": g, "base": base, "dp": dp, "file": term[k]["file"],
                "set": ("intra-" if intra else "ohlc-") + k, "first": term[k]["first"].isoformat(), "last": term[k]["last"].isoformat()}
               for k, sym, n, g, base, dp in (INTRA_MARKETS if intra else TERM_MARKETS) if k in term]
    ok = "sp500" in term and (not intra or term["sp500"]["sessions"] >= INTRA_MIN_SESSIONS)
    episodes = {} if intra else {k: [{"from": a, "to": b, "title": t, "text": x, "links": [[l, u] for l, u in links]}
                                     for a, b, t, x, links in MARKET_EPISODES[k]] for k in TERM_PANIC if k in term}
    if intra and ok:
        src_line = (f"Yahoo Finance five-minute bars of the US session, {term['sp500']['sessions']} whole sessions from "
                    f"{day_med(term['sp500']['first'])} to {day_med(term['sp500']['last'])}; a few more with every update")
        src = src_line
    else:
        src = "; ".join(f"{m['name']} from {m['first'][:4]}" for m in markets)
        src_line = f"Yahoo Finance daily open, high, low, close and volume: {src}"
    config = json.dumps({"game": kind, "markets": markets, "episodes": episodes, "panic": [] if intra else [k for k in TERM_PANIC if k in term],
                         "src": src_line},
                        separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
    unit = "bar" if intra else "session"
    theme, theme_name = TOOL_THEME_OF[slug]
    tools = "".join("<hr>" if t is None else
                    f'<button type="button" data-tool="{t[0]}" aria-pressed="{"true" if t[0] == "cursor" else "false"}" title="{t[1]}" aria-label="{t[1].split(":")[0]}">'
                    f'<svg viewBox="0 0 16 16" aria-hidden="true">{t[2]}</svg></button>' for t in TERM_TOOLS)
    if intra:
        intro = """<p class="eb">Paper trading terminal</p>
              <h2>$100,000. One real session. Five minutes a bar.</h2>
              <p>A hidden day of the US market, from the opening bell to the close. Indices, gold, oil, the euro and bitcoin, long or short with up to 2× margin. Everything is closed at the bell: can you end the day ahead of simply holding the S&amp;P 500?</p>
              <div class="seg" role="group" aria-label="Game" data-t="modes"><button type="button" data-mode="daily" aria-pressed="true">Today's challenge</button><button type="button" data-mode="random" aria-pressed="false">Random session</button><button type="button" data-mode="invented" aria-pressed="false" hidden>Invented session</button><button type="button" data-mode="league" aria-pressed="false" hidden>League session</button></div>"""
        how = [("You get $100,000 of paper money at the opening bell of one real session of the US market, 9:30 to 16:00 New York "
                "time, without being told which day it is. The chart moves in five-minute bars, 78 to the session. Every market "
                "with bars that day is on the watchlist: the S&amp;P 500, the Nasdaq, the Dow, the Russell 2000, gold, crude oil, "
                "the euro and bitcoin. Prices are rebased, each market to the same level every game, so the day does not give "
                "itself away. Today's challenge is the same session for everyone."),
               ("Buy or sell any market, long or short, up to twice your equity. Orders: market, limit, stop, stop-limit and "
                "trailing stop, with a stop loss and a take profit, and OCO. Lines for your orders, stops, targets and alerts "
                "sit on the chart and can be dragged. If your equity falls under 25% of your positions, a margin call closes "
                "everything. At the closing bell every position is closed at the last price."),
               ("Each bar runs from its open through its low and high to its close, in the order that fits the bar; orders fill "
                "when that path reaches them. The depth of market and the time and sales are made up around the price and say "
                "so. The sessions are the ones Yahoo Finance still serves in five-minute bars, the last sixty days when the "
                "simulator began, and every update of the site adds the new ones: older days have no free record at this detail. "
                "Days when the market closed early are left out."),
               ("Costs: a spread of 2 basis points, 0.02% commission with a $1 minimum, 0.03% slippage on stops. At the close "
                "you are asked which day it was; then a review sets your session against holding the S&amp;P 500 from the open, "
                "a 200-bar rule, every market in equal parts and 1,000 random traders who take your trades again at random "
                "times: beat 900 of them and it was skill."),
               ("Keys: press ? for the full list. Space pauses, the right arrow steps one bar, B buys and S sells at market, X closes everything, "
                "C cancels every order, E moves the stop to breakeven, T, H, F, M and G draw, Z gives the chart the screen, / opens the command line, 1 to 8 set the speed. "
                " With Auto-pause on, the clock stops whenever a working order, a stop or a target fills or an alert "
                "goes off. To trade years of history a day at a time, see Trade the History. For information and education "
                "only. Not investment advice.")]
    elif kind == "trading":
        intro = """<p class="eb">Paper trading terminal</p>
              <h2>$100,000. Up to eight markets. <span data-t="lenTitle">Two hidden years</span>.</h2>
              <p>Go long or short with up to 2× margin, work limit, stop and trailing orders, and try to beat simply holding the S&amp;P 500. Nobody tells you which years these are until the close.</p>
              <div class="seg" role="group" aria-label="Game" data-t="modes"><button type="button" data-mode="daily" aria-pressed="true">Today's challenge</button><button type="button" data-mode="random" aria-pressed="false">Random period</button></div>
              <div class="seg" role="group" aria-label="Length" data-t="lens"><button type="button" data-len="6">6 months</button><button type="button" data-len="24">2 years</button><button type="button" data-len="60">5 years</button><button type="button" data-len="120">10 years</button></div>"""
        how = [("You get $100,000 of paper money on the first day of a stretch picked from market history since 1962, without being "
                "told which. Every market that traded through those years is on the watchlist: up to four indices, gold, crude oil, "
                "the euro and bitcoin. Prices are rebased, each market to the same level every game, and dates are replaced by "
                "month and day numbers, so nothing gives the years away. Today's challenge is the same two years for everyone."),
               ("Buy or sell any market, long or short, up to twice your equity. Orders: market, limit, stop, stop-limit and "
                "trailing stop, with a stop loss and a take profit, good till cancelled or for the session, and OCO. Lines for "
                "your orders, stops, targets and alerts sit on the chart and can be dragged. If your equity falls under 25% of "
                "your positions, a margin call closes everything."),
               ("Each session runs from its open through its low and high to its close, in the order that fits the day; orders fill "
                "when that path reaches them. The depth of market and the time and sales are made up around the price and say so: "
                "the history is daily. Before 1962 the S&amp;P 500 has closes only, so a session opens at the close before; "
                "there is no volume before 1950."),
               ("Costs: a spread of 2 basis points, 0.02% commission with a $1 minimum, 0.03% slippage on stops, 2% a year earned "
                "on cash and paid on margin, 1% a year to borrow for shorts. Prices leave out dividends, for you and for the "
                "benchmark alike. At the close you are asked which years these were; then the chart shows its real dates and a review sets "
                "your session against holding the S&amp;P 500, a 200-day rule, every market in equal parts and 1,000 random traders "
                "who take your trades again on random days: beat 900 of them and it was skill."),
               ("Keys: press ? for the full list. Space pauses, the right arrow steps one session, B buys and S sells at market, X closes everything, "
                "C cancels every order, E moves the stop to breakeven, T, H, F, M and G draw, Z gives the chart the screen, / opens the command line, 1 to 7 set the speed. With Auto-pause on, the clock stops whenever a working order, a stop or a target fills or an alert goes off. For information and education "
                "only. Not investment advice.")]
    else:
        chips = "".join(f'<button type="button" data-market="{m["key"]}" aria-pressed="{"true" if i == 0 else "false"}">{html.escape(m["name"].replace(" Composite", ""))}</button>'
                        for i, m in enumerate(x for x in markets if x["key"] in TERM_PANIC))
        intro = f"""<p class="eb">Panic Test</p>
              <h2>A crash is coming.</h2>
              <p>You hold $100,000 in <span data-t="pName">the S&amp;P 500</span> at its last high before one of its great falls. You won't know which. Sell when you can't take any more, buy back when you are ready. Can you beat simply holding on?</p>
              <div class="seg" role="group" aria-label="Market" data-t="pmk">{chips}</div>"""
        how = [("You hold $100,000 in the market you pick, bought at its last record close before one of its great falls: every "
                "fall of 25% or more on record. You are not told which. The terminal runs forward for three years. Sell when "
                "you can't take any more and buy back when you are ready, as often as you like, with every order type of the "
                "Trading Simulator. The other markets that traded then are on the watchlist too."),
               ("Your rival is holding on: the same $100,000, never sold. At the close you are asked which crash it was; then you see "
                "what your decisions cost or earned, how deep the fall went, how long the market took to regain its high, and what "
                "a 200-day rule would have done."),
               ("Prices leave out dividends. Costs and rules are the Trading Simulator's: a 2 basis point spread, 0.02% commission, "
                "2% a year on cash and margin. Before 1962 the S&amp;P 500 has closes only, so the chart of the older crashes "
                "has candles without wicks."),
               "Keys: press ? for the full list. Space pauses, the right arrow steps one session, X sells everything, 1 to 7 set the speed. Auto-pause stops the clock when an order fills. For information and education only. Not investment advice."]
    tf_btns = "".join(f'<button type="button" data-tf="{n}" aria-pressed="false">{t}</button>'
                      for n, t in (((1, "5m"), (3, "15m"), (12, "1h")) if intra else ((1, "D"), (5, "W"), (21, "M"))))
    if intra:  # one-minute candles: only an invented session has one-minute bars (owner, 3 Dec 2026)
        tf_btns = '<button type="button" data-tf="0.2" data-inv hidden aria-pressed="false">1m</button>' + tf_btns
    rt_btn = ('<button type="button" data-sp="0.0033333" aria-pressed="false" title="A five-minute candle every five minutes, as in the market: the session lasts six and a half hours">Real time</button>' if intra else "")
    range_btns = "".join(f'<button type="button" data-range="{n}"{" aria-pressed=" + chr(34) + "true" + chr(34) if on else ""}>{t}</button>'
                         for n, t, on in (((12, "1H", False), (24, "2H", False), (39, "Half", False), (0, "Day", True)) if intra
                                          else ((42, "2M", False), (126, "6M", True), (252, "1Y", False), (0, "All", False))))
    inner = f"""<div class="term" id="term" data-game="{kind}">
  <header class="top">
    <div class="tbrand"><h1>{name}</h1><em data-t="tag"></em></div>
    <div class="ttape"><div class="ttape__in" data-t="tape"></div></div>
    <div class="clock" data-t="clock"><i class="tdot"></i><span data-t="clk">Pre-market</span></div>
    <div class="ctl">
      <div class="seg" role="group" aria-label="Speed">{rt_btn}<button type="button" data-sp="0.05" aria-pressed="false" title="A {unit} every 20 seconds">20s</button><button type="button" data-sp="0.2" aria-pressed="false" title="A {unit} every 5 seconds">5s</button><button type="button" data-sp="0.3333" aria-pressed="false" title="A {unit} every 3 seconds">3s</button><button type="button" data-sp="0.5" aria-pressed="false" title="A {unit} every 2 seconds">2s</button><button type="button" data-sp="2" aria-pressed="true" title="2 {unit}s a second">2/s</button><button type="button" data-sp="6" aria-pressed="false" title="6 {unit}s a second">6/s</button><button type="button" data-sp="25" aria-pressed="false" title="25 {unit}s a second">25/s</button></div>
      <button type="button" class="kbtn" data-t="step" title="Advance one {unit} (right arrow)">Step</button>
      <button type="button" class="kbtn" data-t="pause" title="Pause or resume (Space)">Pause</button>
      <button type="button" class="kbtn" data-t="ap" aria-pressed="false" title="Pause when a working order, a stop or a target fills, or an alert goes off">Auto-pause</button>
      <button type="button" class="kbtn" data-t="snd" aria-pressed="true" title="Sound on fills and alerts">Sound</button>
    </div>
  </header>
  <div class="cmd"><label for="term-cmd">AM&gt;</label><input id="term-cmd" data-t="cmd" autocomplete="off" spellcheck="false" placeholder="buy 20 · sell 10 lmt 1012.50 · short 5 ndx · stop 990 · trail 2 · alert 1005 · close · flat · xau    then Enter"><span data-t="cmdMsg">Press / to type a command, ? for every key</span></div>
  <aside class="left">
    <section class="pn"><div class="phd">Watchlist <span>one hidden {"session" if intra else "period"}</span></div><table class="wl"><tbody data-t="wl"></tbody></table></section>
    <section class="pn"><div class="phd">Quote <span data-t="qSym"></span></div><dl class="kv" data-t="quote"></dl><div class="rng" title="Where the price sits in the session's range"><i data-t="rng"></i></div></section>
    <section class="pn"><div class="phd">Account <span>paper · 2× margin</span></div><div class="big" data-t="eq"></div><dl class="kv" data-t="acct"></dl><div class="lev" data-t="levBar" title="Leverage used, of 2×"><i data-t="lev"></i></div></section>
  </aside>
  <div class="mid">
    <div class="tools">
      <span class="sy" data-t="chSym"></span>
      <div class="tb" role="group" aria-label="Chart type"><button type="button" data-type="candle" aria-pressed="true">Candles</button><button type="button" data-type="line" aria-pressed="false">Line</button></div>
      <span class="sep"></span>
      <div class="tb" role="group" aria-label="Candle length" data-t="tfSeg"><button type="button" data-tf="0" aria-pressed="true" title="Candle length follows the zoom">Auto</button>{tf_btns}</div>
      <span class="sep"></span>
      <div class="tb" role="group" aria-label="Range">{range_btns}<button type="button" data-t="live" aria-pressed="true" title="Follow the latest {unit} (double-click the chart)">Live</button></div>
      <span class="sep"></span>
      <div class="ind"><div class="tb"><button type="button" data-t="indBtn" aria-expanded="false">Indicators <span data-t="indN"></span></button></div>
        <div class="ind__pop" data-t="indPop" hidden><p class="ind__h">On the price</p><div data-t="indOvl"></div><p class="ind__h">Below the chart</p><div data-t="indOsc"></div>
          <div class="ind__foot"><button type="button" data-t="indNone">Hide all</button><button type="button" data-t="indDef">Volume only</button></div></div>
      </div>
      <select data-t="cmpSel" aria-label="Compare with another market"></select>
      <span class="grow"></span>
      <div class="tb lay" role="group" aria-label="Charts on screen"><button type="button" data-lay="1" aria-pressed="true" title="One chart">1</button><button type="button" data-lay="2" aria-pressed="false" title="Two charts">2</button><button type="button" data-lay="4" aria-pressed="false" title="Four charts">4</button></div>
      <div class="tb"><button type="button" data-t="lightBtn" aria-pressed="true" title="A light chart or a dark one">Light</button></div>
      <div class="tb"><button type="button" data-t="max" aria-pressed="false" title="Give the chart the whole terminal (X)">Big</button></div>
    </div>
    <div class="chartrow">
      <div class="dt" role="group" aria-label="Drawing tools">{tools}<hr><button type="button" data-t="hideDraw" aria-pressed="false" title="Hide the drawings, or show them again" aria-label="Hide drawings"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5z"/><circle cx="8" cy="8" r="2"/></svg></button><button type="button" data-t="delDraw" title="Delete the selected drawing (Delete), or all of this market's drawings" aria-label="Delete drawing"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h10M6 4V2.5h4V4M4.5 4l.7 9.5h5.6l.7-9.5"/></svg></button></div>
      <div class="charts" data-t="charts" data-n="1">
        <div class="cell">
          <div class="plot" data-t="plot">
            <canvas data-t="cv" role="img" aria-label="Price chart of the selected market"></canvas>
            <div class="vals" data-t="vals"></div>
            <input data-t="txtIn" hidden maxlength="40" placeholder="Text, then Enter" autocomplete="off" aria-label="Text for the chart">
            <div class="ov" data-t="start"><div>
              {intro}
              <p class="len" data-t="lenNote"></p>
              <button type="button" class="start" data-t="go">Open the market</button>
            </div></div>
            <div class="ov" data-t="end" hidden><div>
              <p class="eb">Closing bell</p>
              <div class="res" data-t="endRes" id="term-end" tabindex="-1"></div>
              <p data-t="endSum"></p>
              <div class="guess" data-t="guess"><p data-t="guessQ"></p><div class="seg" data-t="guessOpts"></div><button type="button" class="gskip" data-t="guessSkip">Just tell me</button></div>
              <div data-t="endMore" hidden><p data-t="endTxt"></p>
              <button type="button" class="start" data-t="again">New session</button><button type="button" class="start" data-t="toRev">Read the review</button></div>
            </div></div>
          </div>
          <div class="subs" data-t="subs" hidden><canvas data-t="cv2" aria-hidden="true"></canvas></div>
        </div>
        <div class="cell mini" data-mini="0"><div class="mhd"></div><div class="mc"><canvas aria-hidden="true"></canvas></div></div>
        <div class="cell mini" data-mini="1"><div class="mhd"></div><div class="mc"><canvas aria-hidden="true"></canvas></div></div>
        <div class="cell mini" data-mini="2"><div class="mhd"></div><div class="mc"><canvas aria-hidden="true"></canvas></div></div>
      </div>
    </div>
    <div class="blot">
      <div class="tabs" role="tablist">
        <button type="button" role="tab" aria-selected="true" data-tab="pos">Positions<span class="cnt" data-t="nPos"></span></button>
        <button type="button" role="tab" aria-selected="false" data-tab="ord">Orders<span class="cnt" data-t="nOrd"></span></button>
        <button type="button" role="tab" aria-selected="false" data-tab="fil">Fills<span class="cnt" data-t="nFil"></span></button>
        <button type="button" role="tab" aria-selected="false" data-tab="trd">Trades &amp; journal<span class="cnt" data-t="nTrd"></span></button>
        <button type="button" role="tab" aria-selected="false" data-tab="acc">Account</button>
        <button type="button" role="tab" aria-selected="false" data-tab="cal" data-t="calTab" hidden>Calendar</button>
        <button type="button" role="tab" aria-selected="false" data-tab="opt" data-t="optTab" hidden>Options</button>
        <button type="button" role="tab" aria-selected="false" data-tab="fut" data-t="futTab" hidden>Futures</button>
        <button type="button" role="tab" aria-selected="false" data-tab="rev" data-t="revTab" hidden>Review</button>
        <span class="grow"></span>
        <button type="button" class="act" data-t="csv" title="Download your trades and fills as a CSV file">Export CSV</button>
        <button type="button" class="act" data-t="flat" title="Close every position and cancel every order (X)">Flatten all</button>
      </div>
      <div class="tp" data-tp="pos"></div><div class="tp" data-tp="ord" hidden></div><div class="tp" data-tp="fil" hidden></div><div class="tp" data-tp="trd" hidden></div>
      <div class="tp" data-tp="acc" hidden><div class="acct"><div class="mc"><canvas data-t="cvA" role="img" aria-label="Your account against the benchmark"></canvas></div><dl class="kv" data-t="accKv"></dl></div></div>
      <div class="tp" data-tp="cal" hidden></div><div class="tp" data-tp="opt" hidden></div><div class="tp" data-tp="fut" hidden></div><div class="tp" data-tp="rev" hidden></div>
    </div>
  </div>
  <aside class="book">
    <section class="pn dom"><div class="phd">Depth <span>simulated</span></div><div data-t="dom"></div></section>
    <section class="pn pn--fill"><div class="phd">Time &amp; sales <span>simulated</span></div><div class="tsl" data-t="ts"></div></section>
  </aside>
  <aside class="tick">
    <section class="pn"><div class="phd">Order ticket <span data-t="tkSym"></span></div>
      <div class="ba"><button type="button" class="sell" data-t="bSell" aria-pressed="false"><small>SELL · BID</small><b data-t="bid"></b></button><button type="button" class="buy" data-t="bBuy" aria-pressed="true"><small>BUY · ASK</small><b data-t="ask"></b></button></div>
      <div class="form">
        <div class="types" role="group" aria-label="Order type"><button type="button" data-ot="MKT" aria-pressed="true" title="Market">MKT</button><button type="button" data-ot="LMT" aria-pressed="false" title="Limit">LMT</button><button type="button" data-ot="STP" aria-pressed="false" title="Stop">STP</button><button type="button" data-ot="STL" aria-pressed="false" title="Stop-limit">STP-L</button><button type="button" data-ot="TRL" aria-pressed="false" title="Trailing stop">TRAIL</button></div>
        <label class="fl"><span>Quantity</span><input data-t="qty" inputmode="decimal" value="20"></label>
        <div class="qk"><button type="button" data-q="25">25%</button><button type="button" data-q="50">50%</button><button type="button" data-q="100">100%</button><button type="button" data-q="200">200%</button></div>
        <label class="fl"><span data-t="pxLab">Price</span><input data-t="opx" inputmode="decimal" disabled placeholder="market"></label>
        <label class="fl" data-t="olmRow" hidden><span>Limit price</span><input data-t="olm" inputmode="decimal"></label>
        <label class="fl"><span>Stop loss</span><input data-t="osl" inputmode="decimal" placeholder="none"></label>
        <label class="fl"><span>First target</span><span class="fl2"><input data-t="otp1" inputmode="decimal" placeholder="none" aria-label="First target price"><select data-t="otp1p" aria-label="Part closed at the first target"><option value="25">25%</option><option value="50" selected>50%</option><option value="75">75%</option></select></span></label>
        <label class="fl"><span>Take profit</span><input data-t="otp" inputmode="decimal" placeholder="none"></label>
        <div class="opts">
          <div class="seg" role="group" aria-label="Time in force"><button type="button" data-tif="GTC" aria-pressed="true" title="Good till cancelled">GTC</button><button type="button" data-tif="DAY" aria-pressed="false" title="Cancelled at the session's close">DAY</button></div>
          <label title="When this order fills, cancel your other OCO orders in this market"><input type="checkbox" data-t="oco">OCO</label>
          <label title="Send orders without the confirmation window"><input type="checkbox" data-t="one">One-click</label>
        </div>
        <button type="button" class="kbtn be" data-t="beBtn" title="Move the stop of this market's position to its entry price (E)">Stop to breakeven <kbd>E</kbd></button>
        <dl class="sum" data-t="sum"></dl>
        <div class="err" data-t="err" role="status"></div>
        <button type="button" class="go buy" data-t="send">Buy</button>
      </div>
    </section>
    <p class="tnote">Paper money: a simulator, not a broker and not a recommendation. Depth and prints are made up around the day's real range. Costs: a 2 basis point spread, 0.02% commission ($1 minimum), 0.03% slippage on stops, 2% a year on cash and margin, 1% a year to borrow for shorts.</p>
  </aside>
  <footer class="stat"><span data-t="stAcc">Paper account AM-DEMO</span><span>Equity <b data-t="stEq"></b></span><span>Day <b data-t="stDay"></b></span><span>Open <b data-t="stOpen"></b></span><span><span data-t="stBmLab">vs S&amp;P 500 held</span> <b data-t="stBm"></b></span><span class="grow"></span><span class="keys"><kbd>Space</kbd>pause <kbd>→</kbd>step <kbd>B</kbd>buy <kbd>S</kbd>sell <kbd>X</kbd>close all <kbd>E</kbd>breakeven <kbd>Z</kbd>big <kbd>/</kbd>command <button type="button" class="kq" data-t="keysBtn"><kbd>?</kbd>all keys</button></span></footer>
  <div class="keysov" data-t="keysOv" hidden role="dialog" aria-modal="true" aria-label="Keyboard">
    <div class="kbox"><div class="ph">KEYBOARD <span class="mut">Esc or ? to close</span><span class="grow"></span><button type="button" class="kbtn" data-t="keysX">Close</button></div>
      <div class="kcols">
        <div><h3>TRADE</h3><p><span>Buy at market</span><kbd>B</kbd></p><p><span>Sell at market</span><kbd>S</kbd></p><p><span>Close everything</span><kbd>X</kbd></p><p><span>Cancel all orders</span><kbd>C</kbd></p><p><span>Stop to breakeven</span><kbd>E</kbd></p><p><span>Reverse the position</span><kbd>R</kbd></p><p><span>Quantity up, down</span><span><kbd>↑</kbd> <kbd>↓</kbd></span></p><p><span>Send the ticket</span><kbd>Enter</kbd></p></div>
        <div><h3>DRAW</h3><p><span>Trend line</span><kbd>T</kbd></p><p><span>Horizontal line</span><kbd>H</kbd></p><p><span>Fibonacci</span><kbd>F</kbd></p><p><span>Ruler</span><kbd>M</kbd></p><p><span>Rectangle</span><kbd>G</kbd></p><p><span>Undo the last drawing</span><kbd>Ctrl Z</kbd></p><p><span>Delete the drawing chosen</span><kbd>Del</kbd></p><p><span>Back to the cursor</span><kbd>Esc</kbd></p></div>
        <div><h3>SESSION</h3><p><span>Pause, play</span><kbd>Space</kbd></p><p><span>One candle forward</span><kbd>→</kbd></p><p><span>Speed, slow to fast</span><span><kbd>1</kbd> … <kbd>8</kbd></span></p><p><span>Light or dark chart</span><kbd>L</kbd></p><p><span>Next market</span><kbd>N</kbd></p><p><span>Full screen chart</span><kbd>Z</kbd></p><p><span>Command line</span><kbd>/</kbd></p><p><span>This list</span><kbd>?</kbd></p></div>
      </div></div></div>
  <div class="toast" data-t="toast" role="status"></div>
  <div class="dlg" data-t="dlg" hidden><div class="dlg__box" role="dialog" aria-modal="true" aria-labelledby="term-dlg-t">
    <div class="phd">Confirm order <span>paper</span></div>
    <div class="dlg__t" id="term-dlg-t" data-t="dlgT"></div>
    <dl class="sum" data-t="dlgSum"></dl>
    <label class="fl"><span>Journal: why this trade? (optional)</span><input data-t="dlgNote" maxlength="120" autocomplete="off"></label>
    <div class="dlg__b"><button type="button" data-t="dlgNo">Cancel</button><button type="button" class="ok" data-t="dlgOk">Confirm</button></div>
  </div></div>
</div>
<div class="wrap term-below">
  <p class="dd__crumbs"><a href="{theme}">{theme_name}</a> <span aria-hidden="true">/</span> {name}</p>
  {sim_more("How it works", how)}
  <p class="term-src">{html.escape(src_line)}. Calculated in your browser; your sessions stay on your device.</p>
  <noscript><p class="dd__pending">This simulator runs in your browser and needs JavaScript.</p></noscript>
</div>
<script type="application/json" id="term-config">{config}</script>"""
    if not ok:
        return sim_shell_page(slug, name, desc, "", (), False)
    # the Trading Simulator also plays the day's league session (leagues/): assets/league-api.js talks to the server
    league = f' data-league-api="{esc(SUPABASE_URL)}" data-league-key="{esc(SUPABASE_KEY)}"' if intra else ""
    body = f'<main id="main" class="term-page" data-base="../../"{league}>\n{inner}\n</main>'
    return shell(title=f"{name}: Andra Markets Simulators", desc=html.unescape(re.sub("<[^>]+>", "", desc)), body=body,
                 home="../../", base="../../", path=f"simulators/{slug}/", scripts=("league-api.js", "session-gen.js", "terminal.js") if intra else ("terminal.js",),
                 head=f'\n<link rel="stylesheet" href="../../assets/terminal.css?v={ver("terminal.css")}">')


LEAGUE_DIVISIONS = ("Andra", "Gallop", "Canter", "Trot", "Walk")  # 1 to 5, the top first: a horse's gaits


def leagues_page():
    """Leagues (leagues/; owner-approved mock, 2 Dec 2026: docs/proposals/leagues.html): divisions with
    promotion and relegation on the Trading Simulator's daily session, everyone's tables, leagues among
    friends and a card to share a place. assets/leagues.js draws it from the database's league functions
    (docs/leagues.sql) through assets/league-api.js; assets/leagues.css styles it (DESIGN.md, Leagues)."""
    chips = lambda attr, items: "".join(f'<button type="button" {attr}="{v}" aria-pressed="{"true" if on else "false"}">{t}</button>' for v, t, on in items)
    gaits = ", ".join(reversed(LEAGUE_DIVISIONS[1:]))
    body = f"""<main id="main" class="sim-page" data-base="../">
  <div class="wrap">
    <div class="lg" id="lg" data-league-api="{esc(SUPABASE_URL)}" data-league-key="{esc(SUPABASE_KEY)}" data-play="../simulators/trading-simulator/?league=1" data-account="../account/" data-horse="../andra-horse.png" data-space="../assets/space.webp" data-share-api="{esc(PROFILE_API)}">
      <p class="dd__crumbs"><a href="../tools-map/">Tools</a> <span aria-hidden="true">/</span> <a href="../simulators/trading-simulator/">Trading Simulator</a> <span aria-hidden="true">/</span> Leagues</p>
      <header class="lg-hero">
        <div>
          <h1 data-l="div">Leagues</h1>
          <p class="lg-sub" data-l="sub">One hidden session of the market a day, the same for everyone, one attempt each. Your score is how many points you beat that session's market by.</p>
        </div>
        <div class="lg-side">
          <div class="lg-clock" data-l="clock"></div>
          <p data-l="clockNote"></p>
          <a class="lg-btn" data-l="play" href="../account/">Sign in to play</a>
          <p class="lg-share"><button type="button" class="lg-lnk" data-act="share" hidden>Share your place</button></p>
        </div>
      </header>
      <p class="lg-status" data-l="status" role="status"></p>
      <section class="lg-name" id="lg-name" data-l="name" aria-labelledby="lg-h-name" hidden>
        <h2 id="lg-h-name">Choose your public name</h2>
        <p>It is the name the tables show. Your email address is never shown. 3 to 20 letters, figures, dots or underscores.</p>
        <form class="lg-row" data-form="name"><label class="lg-fld"><span>Public name</span><input type="text" name="handle" maxlength="20" autocomplete="off" spellcheck="false" required></label><button type="submit" class="lg-btn lg-btn--line">Take your seat</button></form>
      </section>
      <dl class="lg-figs" data-l="figs" hidden></dl>
      <div class="lg-tabs" role="tablist" aria-label="Leagues">
        <button type="button" role="tab" data-tab="div" aria-selected="true">Your division</button>
        <button type="button" role="tab" data-tab="all" aria-selected="false">Everyone</button>
        <button type="button" role="tab" data-tab="priv" aria-selected="false">Your leagues</button>
        <button type="button" role="tab" data-tab="rec" aria-selected="false">Your record</button>
        <button type="button" role="tab" data-tab="hon" aria-selected="false">Honours</button>
        <button type="button" role="tab" data-tab="rules" aria-selected="false">How it works</button>
      </div>

      <div data-pane="div">
        <p class="lg-gap" data-l="winner" hidden></p>
        <div class="lg-sh"><h2>The week so far</h2><p><span data-l="divH"></span> · <span data-l="divP"></span></p></div>
        <div class="lg-track" data-l="track" hidden></div>
        <div class="lg-axis" data-l="axis" hidden></div>
        <p class="lg-gap" data-l="gap" hidden></p>
        <div class="lg-cols">
          <div>
            <div class="lg-podium" data-l="podium" hidden></div>
            <div class="lg-sh"><h2>The table</h2><p>the bars are each player's sessions, Monday to Friday</p></div>
            <table>
              <thead><tr><th scope="col"><span class="visually-hidden">Place</span></th><th scope="col"><span class="visually-hidden">Places gained or lost</span></th><th scope="col">Player</th><th scope="col" class="lg-hide">Sessions</th><th scope="col" class="lg-rt">Today</th><th scope="col" class="lg-rt">Week</th></tr></thead>
              <tbody data-l="divT"></tbody>
            </table>
            <p class="lg-note" data-l="divNote"></p>
          </div>
          <div>
            <div class="lg-sh"><h2>The ladder</h2></div>
            <ol class="lg-ladder" data-l="ladder"></ol>
            <p class="lg-para">When a week closes, the first five of every group go up a division and the last five go down. Your week counts your best four sessions of five, so one missed day costs nothing.</p>
            <div data-l="histWrap" hidden>
              <div class="lg-sh"><h2>Your last weeks</h2></div>
              <table><thead><tr><th scope="col">Week</th><th scope="col">Division</th><th scope="col" class="lg-rt">Place</th><th scope="col" class="lg-rt">Points</th></tr></thead><tbody data-l="hist"></tbody></table>
            </div>
          </div>
        </div>
      </div>

      <div data-pane="all" hidden>
        <div class="lg-sh"><h2>Everyone</h2><p data-l="allN"></p><span class="lg-grow"></span>
          <div class="lg-chips" role="group" aria-label="Period">{chips("data-per", (("day", "Today", True), ("month", "This month", False), ("year", "This year", False)))}</div></div>
        <div class="lg-podium" data-l="podiumAll" hidden></div>
        <table>
          <thead><tr><th scope="col"><span class="visually-hidden">Place</span></th><th scope="col">Player</th><th scope="col" class="lg-hide">Division</th><th scope="col" class="lg-rt lg-hide">Sessions</th><th scope="col" class="lg-rt">Points</th></tr></thead>
          <tbody data-l="allT"></tbody>
        </table>
        <p class="lg-para">The month and the year add up every daily session played. Today's table opens to you once you have played, so nobody sees a score before trading the session.</p>
      </div>

      <div data-pane="priv" hidden>
        <p class="lg-para" data-l="privNeed" hidden></p>
        <div class="lg-priv" data-l="privBody" hidden>
          <div>
            <div class="lg-sh"><h2>Your leagues</h2></div>
            <div class="lg-list" data-l="list"></div>
            <form data-form="create"><label class="lg-fld"><span>Start a league</span><input type="text" name="name" placeholder="Its name" maxlength="40" required></label>
              <p style="margin-top:14px"><button type="submit" class="lg-btn lg-btn--line">Create it</button></p></form>
            <form data-form="join"><label class="lg-fld"><span>Join one</span><input type="text" name="code" placeholder="Invitation code" maxlength="12" autocomplete="off" spellcheck="false" required></label>
              <p style="margin-top:14px"><button type="submit" class="lg-btn lg-btn--line">Join</button></p></form>
          </div>
          <div data-l="view" hidden>
            <div class="lg-sh"><h2 data-l="viewH"></h2><p data-l="viewP"></p><span class="lg-grow"></span>
              <div class="lg-chips" role="group" aria-label="Period">{chips("data-lper", (("day", "Today", False), ("week", "Week", True), ("month", "Month", False), ("year", "Year", False)))}</div></div>
            <div class="lg-invite"><span>Invite with this link:</span><code data-l="invite"></code><button type="button" class="lg-lnk" data-act="copyInvite">Copy</button><button type="button" class="lg-lnk" data-act="recode" hidden>New code</button></div>
            <svg class="lg-race" data-l="race" viewBox="0 0 800 260" role="img" aria-label="The week in this league: each player's points day by day" hidden></svg>
            <p class="lg-gap" data-l="viewGap" hidden></p>
            <table>
              <thead><tr><th scope="col"><span class="visually-hidden">Place</span></th><th scope="col">Player</th><th scope="col" class="lg-hide">Division</th><th scope="col" class="lg-hide">Sessions</th><th scope="col" class="lg-rt">Points</th></tr></thead>
              <tbody data-l="viewT"></tbody>
            </table>
            <p style="margin-top:18px"><button type="button" class="lg-lnk" data-act="leave">Leave this league</button></p>
          </div>
        </div>
      </div>

      <div data-pane="rec" hidden><div data-l="prof"></div></div>

      <div data-pane="hon" hidden><div data-l="hon"></div></div>

      <div data-pane="rules" hidden>
        <div class="lg-sh"><h2>How it works</h2></div>
        <p class="lg-para"><b>The session.</b> Every weekday the server invents a day of the market: prices that never happened, for the S&amp;P 500, seven other markets and fifty large companies. The kind of day is the same for everyone (how nervous, whether it trends, whether news breaks); the path is yours alone. You trade it once in the <a class="lg-lnk" href="../simulators/trading-simulator/?league=1">Trading Simulator</a>, a paper $100,000 from the opening bell to the close.</p>
        <p class="lg-para"><b>Nobody sees it first.</b> The server hands the session out a minute at a time, at its own pace: a five-minute candle every six seconds, about eight minutes in all, with no pause. A minute that has not come exists nowhere but on the server, and a second account would be given a different path.</p>
        <p class="lg-para"><b>The score.</b> Your return on the session less the S&amp;P 500's own, in points. Holding the index from the open to the close scores 0. Borrowing more does not help by itself: it adds to losses as much as to gains.</p>
        <p class="lg-para"><b>The fills.</b> Every order goes to the server, which fills it at the open of the next minute, the first price nobody has seen yet, and works your score out from its own fills. A stop or a limit is sent when its price is touched and filled the same way. Close the tab and the session runs on: it is scored at its end with what you held.</p>
        <p class="lg-para"><b>Divisions.</b> Five, named after a horse's gaits: {gaits}, and {LEAGUE_DIVISIONS[0]} at the top. Each week you sit in a group of 30. A week runs Monday to Friday and counts your best four sessions; when it closes, the first five go up and the last five go down.</p>
        <p class="lg-para"><b>Bots.</b> A group always has 30 seats. The ones no player has taken are held by bots: they score a little above or below the market each day, and one leaves each time a player joins the group.</p>
        <p class="lg-para"><b>Your leagues.</b> Start one, send the link, and the same scores make a table among you: today, the week, the month, the year. Up to 50 players a league.</p>
        <p class="lg-para"><b>Records and honours.</b> Every player has a page with their sessions and weeks. Once a league day is over, anyone can watch any session of it, trade by trade; the best of the day is shown on the first tab. A month is a season: its champion and the year's are written in Honours.</p>
        <p class="lg-para"><b>Fair play.</b> The player who starts a league can expel a member from it. Andra Markets can shut a player out of the leagues; their scores are then deleted.</p>
        <p class="lg-para"><b>Your name.</b> You choose a public name the first time. Your email address is never shown, and deleting your account on the Account page removes your name and your scores.</p>
      </div>

      <div class="lg-dlg" data-l="rep" hidden>
        <div class="lg-box lg-box--wide" role="dialog" aria-modal="true" aria-labelledby="lg-h-rep">
          <div class="lg-sh"><h2 id="lg-h-rep" data-l="repH"></h2><p data-l="repP"></p><span class="lg-grow"></span><button type="button" class="lg-lnk" data-act="repClose">Close</button></div>
          <div class="lg-chips" role="group" aria-label="Instrument" data-l="repSyms"></div>
          <canvas class="lg-rep" data-l="repCv" role="img" aria-label="The session in five-minute candles, with each trade marked"></canvas>
          <p class="lg-note" style="margin-top:8px">A triangle under the candle is a buy, one over it a sale. The prices of a league session are invented.</p>
          <table><thead><tr><th scope="col">Time</th><th scope="col"><span class="visually-hidden">Side</span></th><th scope="col" class="lg-rt">Quantity</th><th scope="col">Market</th><th scope="col" class="lg-rt">Price</th></tr></thead><tbody data-l="repT"></tbody></table>
        </div>
      </div>
      <div class="lg-dlg" data-l="share" hidden>
        <div class="lg-box" role="dialog" aria-modal="true" aria-labelledby="lg-h-share">
          <div class="lg-sh"><h2 id="lg-h-share">Share your place</h2><span class="lg-grow"></span><button type="button" class="lg-lnk" data-act="share">Close</button></div>
          <canvas class="lg-card" data-l="card" width="1200" height="630" role="img"></canvas>
          <div class="lg-chips" role="group" aria-label="Card" style="margin-top:14px">{chips("data-share", (("week", "This week", True), ("year", "The year", False), ("league", "Your league", False)))}</div>
          <div class="lg-net"><a class="lg-btn lg-btn--line" data-l="netX" target="_blank" rel="noopener">X</a><a class="lg-btn lg-btn--line" data-l="netLi" target="_blank" rel="noopener">LinkedIn</a><a class="lg-btn lg-btn--line" data-l="netWa" target="_blank" rel="noopener">WhatsApp</a><a class="lg-btn lg-btn--line" data-l="netTg" target="_blank" rel="noopener">Telegram</a><button type="button" class="lg-btn lg-btn--line" data-act="copy">Copy text and link</button><button type="button" class="lg-btn lg-btn--line" data-act="save">Save image</button></div>
          <p class="lg-note">The card shows your public name, your place and your points. Nothing is posted for you: each button opens that network with the text and the link ready. For Instagram or TikTok, save the image and post it there.</p>
        </div>
      </div>
      <p class="lg-note">Paper money and a game: no prize, nothing to buy, and not advice.</p>
      <noscript><p class="dd__pending">The leagues need JavaScript.</p></noscript>
    </div>
  </div>
</main>"""
    return shell(title="Leagues: Andra Markets", desc="The Trading Simulator's daily session as a league: five divisions with promotion and relegation every week, "
                 "tables for the day, the month and the year, and leagues among friends.", body=body,
                 home="../", base="../", path="leagues/", scripts=("league-api.js", "leagues.js"),
                 head=f'\n<link rel="stylesheet" href="../assets/leagues.css?v={ver("leagues.css")}">')


FORUM_EMOJI = ("👍", "❤️", "😂", "😮", "🔥", "📈", "📉")  # the same seven in docs/forum.sql


def forum_charts(sim, risk):
    """What the forum's chart maker can draw (owner, 6 Dec 2026: docs/proposals/forum-chart-maker.html): the
    terminal's markets, from their daily open, high, low, close and volume (assets/simdata-ohlc-<market>.js), and
    the companies the site follows, from their daily returns (assets/lab-risk-<market>.js) and latest close."""
    term = (sim or {}).get("term") or {}
    markets = [{"k": k, "n": html.unescape(n), "g": g, "dp": dp, "file": term[k]["file"], "set": "ohlc-" + k}
               for k, sym, n, g, base, dp in TERM_MARKETS if k in term]
    companies, files = [], {}
    if risk:
        last = risk.get("_last") or {}
        for c in risk["companies"]:
            if c["s"] in last and c["m"] in risk["files"]:
                companies.append({"s": c["s"], "n": c["n"], "m": c["m"], "l": last[c["s"]]})
                files[c["m"]] = risk["files"][c["m"]]
    return {"markets": markets, "companies": companies, "files": files}


def forum_page(sim=None, risk=None, notes=()):
    """Forum (forum/; owner-approved mock, 6 Dec 2026: docs/proposals/forum.html, third pass): one chat room
    for everyone, like a group chat. Text and charts, no photos: replies quote a message, one emoji reaction a
    reader, links to the site's own pages as cards, $TICKER as a link with the day's move, and charts made in the
    chart maker (assets/forum-chart.js; owner, 6 Dec 2026: docs/proposals/forum-chart-maker.html). The messages are kept by the
    database's forum functions (docs/forum.sql), asked for every few seconds by assets/forum.js through
    assets/league-api.js; it signs in with the reader's account and writes under their Leagues public name.
    assets/forum.css styles it (DESIGN.md, Forum). The room fills the screen under the header: no footer."""
    coins = {}
    if CRYPTO_PUBLIC:
        d = page_crypto.load(sys.modules[__name__])
        for c in (d or {}).get("coins", []):
            sym = str(c.get("symbol") or "").upper()
            if re.fullmatch(r"[A-Z0-9]{2,6}", sym) and sym not in coins:
                coins[sym] = [page_crypto.coin_path(c), round(c["day"], 2) if isinstance(c.get("day"), (int, float)) else None]
    config = json.dumps({"emoji": FORUM_EMOJI, "coins": coins, "quote": PROFILE_API, "charts": forum_charts(sim, risk),
                         "notes": forum_notes(notes), "ct": {k: html.unescape(v[0]) for k, v in MARGIN.items()}},
                        ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    arrow = '<svg viewBox="0 0 64 10" aria-hidden="true"><path d="M0 5h62M57 1l5 4-5 4" fill="none" stroke="currentColor"/></svg>'
    body = f"""<main id="main" class="fm" data-base="../" data-league-api="{esc(SUPABASE_URL)}" data-league-key="{esc(SUPABASE_KEY)}">
  <div class="fm-room">
    <header class="fm-top">
      <div class="fm-title"><h1>Forum</h1><p><b data-f="hereN">Connecting…</b><span class="fm-xtra"> · <span data-f="members"></span>talk, not investment advice</span></p></div>
      <button type="button" class="fm-ppl" data-act="side" aria-controls="fm-side" aria-expanded="false">People</button>
    </header>
    <div class="fm-log" data-f="log" role="log" aria-label="Messages" tabindex="0">
      <p class="fm-sys" data-f="older" hidden><button type="button" data-act="older">Earlier messages</button></p>
      <div data-f="list"></div>
      <p class="fm-sys" data-f="empty" hidden>No messages yet. Say hello.</p>
    </div>
    <button type="button" class="fm-down" data-act="down" hidden>New messages ↓</button>
    <footer class="fm-foot">
      <div class="fm-replying" data-f="replying" hidden><div class="fm-q" data-f="rq"></div><button type="button" class="fm-x" data-act="unreply" aria-label="Cancel the reply">×</button></div>
      <div class="fm-linking" data-f="linking" hidden><span data-f="lk"></span><button type="button" class="fm-x" data-act="unlink" aria-label="Remove the link">×</button></div>
      <div class="fm-plus" data-f="plus" role="menu" aria-label="Add" hidden>
        <button type="button" role="menuitem" data-act="maker">Make a chart<span>draw, add indicators</span></button>
        <button type="button" role="menuitem" data-act="site">Send a chart of the site<span>from a close note</span></button>
        <button type="button" role="menuitem" data-act="pages">Link a page<span>andramarkets.com</span></button>
      </div>
      <div class="fm-sitec" data-f="sitec" hidden><select data-f="sd" aria-label="Close note"></select><div class="fm-sitec__grid" data-f="sg"></div></div>
      <div class="fm-pages" data-f="pages" hidden><input type="search" data-f="pq" placeholder="Find a page on Andra Markets" aria-label="Find a page on Andra Markets" autocomplete="off"><div data-f="pl"></div></div>
      <form class="fm-bar" data-f="say" hidden>
        <button type="button" class="fm-ib fm-plusb" data-act="plus" aria-label="Make a chart, send a chart of the site or link a page" aria-haspopup="menu" aria-expanded="false" title="Make a chart, send a chart of the site or link a page"><svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M224 128a8 8 0 0 1-8 8h-80v80a8 8 0 0 1-16 0v-80H40a8 8 0 0 1 0-16h80V40a8 8 0 0 1 16 0v80h80a8 8 0 0 1 8 8Z"/></svg></button>
        <textarea class="fm-in" data-f="in" rows="1" maxlength="1000" placeholder="Message" aria-label="Message"></textarea>
        <button type="submit" class="fm-ib fm-send" aria-label="Send"><svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M231.87 114l-168-95.89A16 16 0 0 0 40.92 37.34L71.55 128l-30.63 90.67A16 16 0 0 0 56 240a16.15 16.15 0 0 0 7.93-2.1l167.92-96.05a16 16 0 0 0 .05-27.89ZM56 224a.56.56 0 0 0 0-.12L85.74 136H144a8 8 0 0 0 0-16H85.74L56.06 32.16A.46.46 0 0 0 56 32l168 95.83Z"/></svg></button>
      </form>
      <p class="fm-hint" data-f="hint" role="status">No photos or videos. Make a chart, send one of the site's charts or link a page of Andra Markets with +, or type $NVDA for a company or coin.</p>
      <div class="fm-gate" data-f="signin" hidden>Anyone can read. To talk, <a class="fm-go" href="../account/">Sign in{arrow}</a></div>
      <form class="fm-gate fm-name" data-f="name" hidden><span>Choose the public name you will talk under (the same as in Leagues).</span><input data-f="nameIn" maxlength="20" placeholder="Public name" aria-label="Public name" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="fm-go" type="submit">Save{arrow}</button></form>
      <p class="fm-gate" data-f="shut" hidden>You were shut out of the forum. You can still read it.</p>
    </footer>
    <aside class="fm-side" id="fm-side" data-f="side">
      <button type="button" class="fm-x fm-side__x" data-act="side" aria-label="Close">×</button>
      <h2>Here now</h2>
      <ul data-f="here"></ul>
      <h2>Three rules</h2>
      <ol class="fm-rules"><li>Be kind.</li><li>No buy or sell calls.</li><li>No promotion.</li></ol>
      <p class="fm-small">Messages are public: anyone can read them. Talk, not investment advice. <a href="../legal/#forum">Forum rules</a></p>
      <div data-f="reportsBox" hidden><h2>Reported</h2><ul class="fm-reports" data-f="reports"></ul></div>
    </aside>
  </div>
  <dialog class="fm-person" data-f="person" aria-labelledby="fm-ph"><div class="fm-who"><span class="fm-av" data-f="pa" aria-hidden="true"></span><div><h2 id="fm-ph" data-f="ph"></h2><p data-f="pd"></p></div></div><p class="fm-hl" data-f="phl" hidden></p><p class="fm-at" data-f="pat" hidden></p><p class="fm-bio" data-f="pb" hidden></p><a class="fm-ln" data-f="pn" target="_blank" rel="noopener nofollow ugc" hidden>LinkedIn →</a><dl data-f="pf"></dl><div class="fm-person__links" data-f="pl2"></div></dialog>
  <noscript><p class="fm-sys">The forum needs JavaScript.</p></noscript>
  <script type="application/json" id="fm-config">{config}</script>
</main>"""
    return shell(title="Forum: Andra Markets", desc="One chat room for Andra Markets readers: talk about markets, careers and anything else, in any language.",
                 body=body, home="../", base="../", path="forum/", scripts=("league-api.js", "forum-chart.js", "forum.js"), footer=False,
                 head=f'\n<link rel="stylesheet" href="../assets/forum.css?v={ver("forum.css")}">')


def sim_fed_page(sim):
    slug, name, desc = SIMULATORS[3]
    fed = sim["fed"]
    from sim_content import EPISODES
    eps = [{"from": a, "to": b, "title": t} for a, b, t, _, _ in EPISODES]
    config = json.dumps({"file": fed["file"] if fed else "", "episodes": eps,
                         "src": f"FRED: CPI, unemployment, the Fed's target and the 2-year Treasury yield, to {fed['last']}" if fed else ""},
                        separators=(",", ":")).replace("<", "\\u003c")
    cards = "".join(f'<div><span>{t}</span><b data-fed="{k}"></b><em data-fed="{k}-note"></em><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path data-fed="{k}-spark"/></svg></div>'
                    for k, t in (("cpi", "Inflation, CPI over 12 months"), ("un", "Unemployment"),
                                 ("target", "Fed funds target"), ("gs2", "2-year Treasury yield")))
    how = [("Ten months are picked from the Fed's history since 1983, without their dates. For each one you see the "
            "latest figures before it: inflation, unemployment, the Fed's target and the 2-year Treasury yield, with "
            "their last two years. Will the Fed cut its target that month, hold it or raise it?"),
           ("A month counts as a cut or a hike when the Fed's target at its end differs from the month before, "
            "including moves between meetings. Each game mixes cuts, holds and hikes. The figures are each month's "
            "own, as revised since, so they can differ a little from what the Fed saw at the time."),
           "Data: FRED, the Federal Reserve Bank of St. Louis. For information and education only. Not investment advice."]
    inner = f"""<div class="fed-game">
    {sim_head(name, 'data-fed="tag"')}
    <div class="sim-panel fed-intro" data-fed="intro"><h2>Can you think like the Fed?</h2>
      <p>Ten hidden months from the Fed's history since 1983. You see what the Fed saw. Will it cut, hold or hike?</p>
      <div class="filters" role="group" aria-label="Game" data-fed="modes"><button type="button" class="chip" data-mode="daily" aria-pressed="true">Today's challenge</button><button type="button" class="chip" data-mode="random" aria-pressed="false">Random months</button></div>
      <button class="btn" type="button" data-fed="start">Start {icon("arrow-right")}</button></div>
    <div class="fed-round" data-fed="round" hidden>
      <div class="fed-grid">{cards}</div>
      <p class="fed-q">What does the Fed do this month?</p>
      <div class="fed-btns" role="group" aria-label="Your answer"><button class="btn btn--ghost" type="button" data-pick="cut">Cut</button><button class="btn btn--ghost" type="button" data-pick="hold">Hold</button><button class="btn btn--ghost" type="button" data-pick="hike">Hike</button></div>
      <div class="sim-panel fed-ans" data-fed="answer" aria-live="polite" hidden></div>
    </div>
    {sim_more("How it works", how)}
  </div>
  <section class="sim-final" aria-labelledby="sim-final-title" hidden></section>
  <script type="application/json" id="fed-config">{config}</script>"""
    return sim_shell_page(slug, name, desc, inner, ("fed-game.js",), bool(fed))


assert len(LAB_TOOLS) + 1 == LAB_N and len(SIMULATORS) == SIM_N, "update LAB_N and SIM_N: the pages say how many tools there are"


# The question games (assets/quiz-game.js): ten rounds, one question each, in Guess the Fed's layout.
# slug -> (kind, the panel's title, its text, the question, the share line, three verdicts, how it works).
QUIZ = {
    "name-the-crash": ("crash", "Do you know your crashes?",
                       "Ten falls of the S&amp;P 500 since 1928, each drawn from its high with no date on it. The shape is the only clue: how deep, how fast, how long. Which fall is it?",
                       "Which fall is this?", "I named {score} of {rounds} of the S&P 500's great falls from their shape alone. Do you know your crashes?",
                       ("You know your market history.", "Some of these falls look alike. Their depth and their length tell them apart.", "The falls are harder to tell apart than they sound. Market history has each one."),
                       ["Each round draws one fall of the S&amp;P 500 from the episodes of Market history: the daily closes from a few weeks before the high the fall is measured from, to some months past its low, with the high as the top of the scale and no dates. You choose among four episodes, listed in order of date.",
                        "A fall is measured from the highest close before it to the lowest close of the episode, without dividends. Only episodes that fell 20% or more are used, seventeen so far.",
                        "Data: Yahoo Finance, ^GSPC (the S&amp;P 90 before March 1957). For information and education only. Not investment advice."]),
    "recession-call": ("recession", "Can you see a recession coming?",
                       "Ten hidden months since 1982. For each you see three of the readings of Recession watch as they stood, with their last two years: the yield curve, the Sahm rule and jobless claims. Did a recession begin within the next twelve months?",
                       "Does a recession begin within twelve months?", "I called {score} of {rounds} months right: recession ahead, or not? Can you see a recession coming?",
                       ("You read the cycle well.", "The curve warns early and the Sahm rule late. Together they still miss.", "Recessions are hard to call a year ahead, even with the right readings on the table."),
                       ["Each round is a month end since 1982 that was not itself in a recession. You see the 10-year Treasury yield less the 3-month (negative when the curve is inverted), the Sahm rule indicator (half a point or more has marked the start of every recession since 1970) and the four-week average of new jobless claims, each with its last 24 months.",
                        "The answer is yes when the peak of the business cycle, as dated by the NBER, fell within the twelve months after that month. Each game has about as many months of one kind as of the other, so always answering no does not win. The NBER dates recessions months after they begin: nobody had the answer at the time.",
                        "The readings are each month's own, as published since; the Sahm rule is the real-time series. Data: FRED, the Federal Reserve Bank of St. Louis; recession dates, the NBER. For information and education only. Not investment advice."]),
    "higher-or-lower": ("higher", "Which share did better?",
                        "Ten pairs of companies the site follows. For each pair, pick the one whose share rose more, or fell less, over the last twelve months. Then see both.",
                        "Which rose more over the last twelve months?", "I picked the better share in {score} of {rounds} pairs. Do you know which companies had the better year?",
                        ("You know who had a good year.", "About what a coin would score, and a little more.", "A coin would have done as well. A year of returns is hard to remember."),
                        ["Each round takes two companies from those the site follows and compares the change in their share price over the last twelve months, from daily closes. Pairs whose changes are within five points of each other are left out, so there is always a clear answer.",
                         "Each change is in the share's own currency and leaves out dividends, so a company that pays a large dividend looks a little worse than it did for its shareholders. The twelve months end at the last close the site has, shown under each pair.",
                         "Data: Yahoo Finance daily closes. For information and education only. Not investment advice."]),
    "lump-sum-or-drip": ("lump", "All at once, or little by little?",
                         "Ten hidden moments in the US stock market since 1933. Each time you have $12,000 and see the five years before, undated. Invest it all at once, or $1,000 a month for a year? Then see which was worth more five years on.",
                         "How do you invest the $12,000?", "I chose the better way to invest in {score} of {rounds} hidden moments: all at once, or little by little? Which would you pick?",
                         ("You picked your moments well.", "Close to the long-run odds: all at once has won about two times in three.", "Putting it all in at once has won about two times in three since 1928, because markets rise more often than they fall. The drip wins when a fall comes first."),
                         ["Each round starts at the end of a month chosen at random, with the S&amp;P 500's five years before it on the chart (dividends included, on a ratio scale, with no dates). All at once puts $12,000 in that day. The drip puts in $1,000 at the start of each of the next twelve months; money waiting to go in earns nothing.",
                          "Both are valued five years after the start, dividends reinvested, before fees, taxes and inflation. The right answer is whichever was worth more. The drip is what a saver does out of each month's pay; the choice here is only for money already in hand.",
                          "Data: Yahoo Finance and Robert Shiller's dividends to 1987, the S&amp;P 500 Total Return index from 1988. For information and education only. Not investment advice."]),
}


def sim_lump(sim):
    """Lump sum or drip plays on the Portfolio Builder's monthly stock returns (assets/simdata-portfolio.js)."""
    pf = (sim or {}).get("portfolio")
    return dict(pf, src=f"S&P 500 with dividends, monthly, {pf['first']} to {pf['last']}: Yahoo Finance, Robert Shiller") if pf else None


def sim_higher():
    """Higher or lower: each followed company's price change over its last twelve months of daily closes (the Lab's
    cache), with that year as a thin line; written to assets/simdata-higher.js."""
    try:
        universe = json.loads(CAL_DATA.read_text(encoding="utf-8")).get("universe") or {}
        closes = json.loads(LAB_CLOSES.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    last = max((v["closes"][-1][0] for v in closes.values() if v.get("closes")), default="")
    items = []
    for market in universe.values():
        for c in market:
            rows = (closes.get(c.get("symbol")) or {}).get("closes") or []
            # a full year of sessions, ending within a week of the newest close on file
            if len(rows) < 260 or (dt.date.fromisoformat(last) - dt.date.fromisoformat(rows[-1][0])).days > 7:
                continue
            start = (dt.date.fromisoformat(rows[-1][0]) - dt.timedelta(days=365)).isoformat()
            year = [r for r in rows if r[0] >= start]
            if len(year) < 200 or year[0][1] <= 0:
                continue
            step = max(1, len(year) // 40)
            path = [round(r[1] / year[0][1] * 1000) for r in year[::step]] + [round(year[-1][1] / year[0][1] * 1000)]
            items.append({"n": c["name"], "s": c["symbol"], "c": c.get("country") or "", "r": round(year[-1][1] / year[0][1] - 1, 4), "p": path})
    if len(items) < 40:
        return None
    return {"file": sim_write("higher", {"items": items, "to": day_med(dt.date.fromisoformat(last))}), "n": len(items),
            "src": f"Yahoo Finance daily closes of {len(items)} companies, to {day_med(dt.date.fromisoformat(last))}"}


def sim_recession():
    """Recession call: the month-end yield curve, Sahm rule reading and four-week jobless claims since 1982, with the
    NBER's recessions, from Recession watch's cache; written to assets/simdata-recession.js."""
    d = page_recession_watch.load(sys.modules[__name__]) or {}
    try:
        cur = dict(zip(d["curve"]["dates"], d["curve"]["values"]))
        sah = dict(zip(d["sahm"]["dates"], d["sahm"]["values"]))
        clm = dict(zip(d["claims"]["dates"], d["claims"]["series"][1]["values"]))
        periods = d["recessions"]["periods"]
    except (KeyError, IndexError, TypeError):
        return None

    def last_of_month(series):
        out = {}
        for day in sorted(series):
            if series[day] is not None:
                out[day[:7]] = series[day]
        return out
    c, k, sm = last_of_month(cur), last_of_month(clm), last_of_month(sah)
    months = [m for m in sorted(c) if m in k and m in sm]
    if len(months) < 300 or not periods:
        return None
    rows = [[m, c[m], sm[m], k[m]] for m in months]   # month, curve in basis points, Sahm in points, claims in thousands
    return {"file": sim_write("recession", {"rows": rows, "rec": [[a[:7], b[:7]] for a, b in periods]}), "n": len(rows),
            "src": f"FRED (T10Y3M, SAHMREALTIME, IC4WSA) and the NBER via FRED (USREC), to {day_med(dt.date.fromisoformat(d['curve']['asof']))}"}


def sim_crash():
    """Name the crash: every finished episode of Market history that fell 20% or more, as a line from just before
    its high to some months past its low (the high is 1000), written to assets/simdata-crash.js."""
    site = sys.modules[__name__]
    rows = page_market_history.load(site)
    if not rows:
        return None
    days = [d for d, _ in rows]
    items = []
    for ep in page_market_history.episodes():
        m = None if ep["ongoing"] else page_market_history.measure(ep, rows, days)
        if not m or m["fall"] > -0.20:
            continue
        peak, low = m["peak"], m["low"]
        end = min(len(rows) - 1, low + max(90, int((low - peak) * 0.6)))
        a = max(0, peak - 30)
        idx = sorted({a + round(k * (end - a) / 159) for k in range(160)} | {peak, low})
        top = rows[peak][1]
        n = page_market_history.months_between(rows[low][0], rows[m["back"]][0]) if m["back"] else None
        back = "" if n is None else "under a month" if n < 1 else f"{n} month{'' if n == 1 else 's'}" if n < 24 else f"{round(n / 12)} years"
        items.append({"t": ep["title"], "y": ep["years"], "s": ep["slug"], "f": round(m["fall"], 4), "m": round((low - peak) / 21, 1),
                      "d": end - a, "b": back, "p": [min(1000, round(rows[i][1] / top * 1000)) for i in idx]})
    if len(items) < 10:
        return None
    return {"file": sim_write("crash", {"items": items}), "n": len(items), "last": rows[-1][0],
            "src": f"Yahoo Finance, ^GSPC daily closes to {day_med(rows[-1][0])}"}


def quiz_page(slug, data):
    _, name, desc = next(x for x in SIMULATORS if x[0] == slug)
    kind, title, text, question, share, verdicts, how = QUIZ[slug]
    key = (data or {}).get("file", "").split("?")[0].replace("simdata-", "").replace(".js", "")
    config = json.dumps({"key": key, "kind": kind, "name": name, "file": (data or {}).get("file", ""), "rounds": 10, "base": "../../",
                         "share": share, "verdicts": verdicts, "src": (data or {}).get("src", "")}, separators=(",", ":")).replace("<", "\\u003c")
    inner = f"""<div class="fed-game qz qz--{kind}">
    {sim_head(name, 'data-quiz="tag"')}
    <div class="sim-panel fed-intro" data-quiz="intro"><h2>{title}</h2>
      <p>{text}</p>
      <div class="filters" role="group" aria-label="Game" data-quiz="modes"><button type="button" class="chip" data-mode="daily" aria-pressed="true">Today's challenge</button><button type="button" class="chip" data-mode="random" aria-pressed="false">Random game</button></div>
      <button class="btn" type="button" data-quiz="start">Start {icon("arrow-right")}</button></div>
    <div class="fed-round" data-quiz="round" hidden>
      <div class="qz-stage" data-quiz="stage"></div>
      <p class="fed-q">{question}</p>
      <div class="fed-btns qz-btns" role="group" aria-label="Your answer" data-quiz="btns"></div>
      <div class="sim-panel fed-ans" data-quiz="answer" aria-live="polite" hidden></div>
    </div>
    {sim_more("How it works", how)}
  </div>
  <section class="sim-final" aria-labelledby="sim-final-title" hidden></section>
  <script type="application/json" id="quiz-config">{config}</script>"""
    return sim_shell_page(slug, name, desc, inner, ("quiz-game.js",), bool(data))


def sim_portfolio_page(sim):
    slug, name, desc = SIMULATORS[4]
    pf = sim["portfolio"]
    from sim_content import EPISODES
    eps = [{"from": a, "to": b, "title": t, "links": [[l, u] for l, u in links]} for a, b, t, _, links in EPISODES]
    config = json.dumps({"file": pf["file"] if pf else "", "episodes": eps,
                         "src": (f"S&P 500 with dividends (Yahoo Finance, Robert Shiller) and 10-year Treasuries (Robert Shiller, FRED), "
                                 f"{pf['first'][:4]} to {pf['last']}") if pf else ""},
                        separators=(",", ":")).replace("<", "\\u003c")
    sliders = "".join(f'<div class="pb-row"><label for="pb-{k}">{t}<b data-pb="{k}-v">{v}%</b></label>'
                      f'<input id="pb-{k}" type="range" min="0" max="100" step="5" value="{v}" data-pb="{k}"></div>'
                      for k, t, v in (("s", "Stocks", 60), ("b", "Bonds", 30)))
    how = [("Ten years are picked at random from US history since 1928, without their dates. Your $10,000 is split "
            "between stocks, bonds and cash as you choose; cash takes whatever stocks and bonds leave. Without "
            "rebalancing the mix drifts with the markets; rebalancing resets it every twelve months. The dashed line is "
            "the classic 60/40, 60% stocks and 40% bonds rebalanced every year."),
           ("Stocks are the S&amp;P 500 with dividends. Bonds are a 10-year US Treasury bought each month at par, its "
            "return the coupon plus the price change as yields move, from Robert Shiller's long rate and FRED. Cash "
            "earns a flat 2% a year. Monthly returns; no fees, no taxes."),
           "Press Run again to try another mix on the same years. For information and education only. Not investment advice."]
    inner = f"""<div class="pb-game">
    {sim_head(name, 'data-pb="tag"')}
    <div class="pb">
      <form class="pb-form" data-pb="form">
        {sliders}
        <div class="pb-row pb-row--cash"><span>Cash</span><b data-pb="c-v">10%</b></div>
        <p class="pb-lab" id="pb-reb">Rebalance</p>
        <div class="filters" role="group" aria-labelledby="pb-reb"><button type="button" class="chip" data-reb="0" aria-pressed="false">Never</button><button type="button" class="chip" data-reb="1" aria-pressed="true">Every year</button></div>
        <button class="btn pb-run" type="submit" data-pb="run">Run ten years {icon("arrow-right")}</button>
        <button class="btn btn--ghost pb-new" type="button" data-pb="new" hidden>New hidden years</button>
      </form>
      <div class="pb-out">
        <div class="pb-chart"><svg class="sim-svg" viewBox="0 0 640 300" preserveAspectRatio="none" role="img" aria-label="Your mix against the 60/40" data-pb="chart"></svg><div class="sim-ylabs" aria-hidden="true" data-pb="ylabs"></div><p class="pb-empty" data-pb="empty">Pick a mix and press Run.</p></div>
        <p class="key sim-key"><span><i class="k-solid"></i><span data-pb="mixname">Your mix</span></span><span><i class="k-dash"></i>The classic 60/40</span></p>
        <div class="pb-figs" data-pb="figs" hidden></div>
        <div class="sim-panel pb-reveal" data-pb="reveal" hidden></div>
      </div>
    </div>
    {sim_more("How it works", how)}
  </div>
  <script type="application/json" id="pb-config">{config}</script>"""
    return sim_shell_page(slug, name, desc, inner, ("portfolio-game.js",), bool(pf))

METHOD_QA = [
    ("Where do the figures come from?",
     "Every chart and table names its source and date under it. Prices come from Yahoo Finance; Treasury yields, "
     "credit spreads, inflation and payrolls from FRED, the Federal Reserve Bank of St. Louis database that carries "
     "the US Treasury, BLS and ICE BofA series; release dates from each publisher's own calendar."),
    ("When is the close note published?",
     "Every US trading day after the close. The site looks for a new note every half hour from 20:00 to 02:59 UTC "
     "and publishes it once it passes every check. A note dated on a day the NYSE did not trade is held back, "
     "never published."),
    ("What happens when a source fails?",
     "The dashboard, calendar or company page keeps its last good figures and shows their own date, so you can "
     "always see how old a number is. A dashboard with no figures yet says Data pending instead of showing a "
     "made-up chart."),
    ("Is any of this investment advice?",
     "No. Andra Markets publishes research for information only. It never publishes model portfolios or buy and "
     "sell lists."),
]


def questions():
    """Methodology questions: the first open; site.js keeps one open at a time."""
    out = []
    for i, (q, a) in enumerate(METHOD_QA):
        first = i == 0
        out.append(
            f'<div class="acc__item{" is-open" if first else ""}">'
            f'<h3><button type="button" class="acc__btn" id="qa-b{i}" aria-expanded="{"true" if first else "false"}" aria-controls="qa-p{i}">'
            f'<span>{q}</span><span class="acc__plus" aria-hidden="true"></span></button></h3>'
            f'<div class="acc__panel" id="qa-p{i}" role="region" aria-labelledby="qa-b{i}"><div><p>{a}</p></div></div></div>')
    return "".join(out)


def methodology():
    def sec(sid, title, inner):
        return f'<section aria-labelledby="m-{sid}"><h2 id="m-{sid}">{title}</h2>{inner}</section>'

    def ruled(items):
        return '<ul class="ruled">' + "".join(f"<li>{i}</li>" for i in items) + "</ul>"

    dash_src = [f"<b>{html.unescape(name).replace('&', '&amp;')}</b>: {DASH_PAGES[key][3]}"
                for key, _, name, _, _ in DASHBOARDS]
    body = f"""<main id="main" class="page">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Methodology</h1>
      <p class="lede">How the daily close note is produced and checked, where the dashboards and the calendar get their figures, and what they cannot tell you.</p>
    </header>
    <div class="page__body method">
      {sec("note", "The daily close note",
           "<p>One note for every US trading day, written after the 4:00 pm New York close (1:00 pm on early closes). "
           "An automated research pipeline collects the session's figures into a fact pack: the closing level and "
           "daily change of each instrument, the Treasury curve, a risk score and breadth across the Andra Markets "
           "watchlist of US large caps. A language model then drafts the note's text from that fact pack only. "
           "When the model fails, the pipeline publishes a quantitative edition with the figures and no commentary.</p>")}
      {sec("reports", "How reports are produced",
           "<p>Andra Markets publishes three kinds of report, on this site: the close notes in the <a href=\"../reports/\">archive</a>, the others in the <a href=\"../research/\">Research Library</a>:</p>"
           + ruled([
               "<b>Daily close note</b>: every US trading day, after the close, as described above.",
               "<b>Weekly market review</b>: once a week, after the last session of the trading week, on what moved "
               "across asset classes and what the week ahead holds.",
               "<b>Research</b>: deeper work on a theme, an asset class or a company, published when it is ready, "
               "with no fixed schedule.",
           ])
           + "<p>Each report goes through the same steps. An automated pipeline collects the figures from the "
             "sources below into a verified data set, dated and sourced. The text is drafted from that data set "
             "only, with the help of a language model, and every figure in it is checked against the data set "
             "before publication. A report whose figures do not all match is held, reviewed and corrected before "
             "it is published, and its sources section says so. Opinions are marked as such and are Andra "
             "Markets' reading on the day of publication. Some research reports say which investments Andra Markets "
             "prefers or is cautious about: see <a href=\"../legal/#recommendations\">Opinions on specific investments</a>.</p>")}
      {sec("data", "Data sources",
           ruled([
               "<b>Prices and closes</b>: Yahoo Finance, for US and international equity indices, sector ETFs, "
               "volatility indices, currencies, commodity futures, credit ETFs, digital assets and the watchlist stocks.",
               "<b>Treasury yields, breakevens and real yields</b>: FRED, which serves the US Treasury's daily "
               "par yield curve.",
               "<b>Risk score and breadth</b>: calculated by Andra Markets from the fact pack.",
           ])
           + "<p>Each instrument is taken at its own official close, so an Asian or European index is that market's "
             "close, not a New York price. Every source the site uses, with what it feeds and how often it is "
             "read, is on the <a href=\"../sources/\">data sources</a> page.</p>")}
      {sec("timing", "Timing",
           "<p>The pipeline runs after the US close. This site looks for a new note every half hour from 20:00 to "
           "02:59 UTC, every day, and publishes each note as soon as it passes the checks below. FRED usually posts "
           "a day's Treasury curve late in the evening, so the curve in a note is often the previous session's; the "
           "note's chart says which close it shows.</p>")}
      {sec("check", "Figure check",
           "<p>Before publication every figure in the text is compared with the session's fact pack. A figure the "
           "fact pack does not support fails the check. A note that fails is never published automatically: it is "
           "held for review, and if it is published after review its Sources section says that it did not fully "
           "pass the automated check.</p>")}
      {sec("held", "What is held and why",
           "<p>A note is published straight away only when nothing below applies. Otherwise it is held for review, "
           "and published only once it has been read and approved:</p>"
           + ruled([
               "The date was not an NYSE trading day, or lies in a year whose holidays are not yet in the calendar: "
               "the session cannot be confirmed.",
               "The note is dated in the future, or the run finished before that day's close: its figures cannot be "
               "that session's.",
               "The figure check failed.",
               "The run was a test run, so its figures are not market data.",
               "A figure is from another session, for example a market that was closed that day: the note would mix dates.",
               "A section is missing or stops mid-sentence: the text was cut off.",
               "The text had to be read back from the report rather than from the pipeline's own text file.",
           ])
           + "<p>A run whose files are missing or unreadable is rejected outright. There is one note per session: "
             "the newest run that passes is published and earlier runs that day are set aside. A published note "
             "that later fails a re-check is taken down.</p>")}
      {sec("dashboards", "Dashboards",
           "<p>The dashboards are refreshed at every deploy, before the US open and after the 8:30 and 10:00 am "
           "New York releases. Each shows the date of its own figures, never the date of the build.</p>"
           + ruled(dash_src))}
      {sec("calendar", "Calendar",
           "<p>Every date and time comes from the publisher's own schedule: the BLS, BEA, Census Bureau, Department "
           "of Labor, Federal Reserve, TreasuryDirect, ISM and S&amp;P Global, The Conference Board, the University "
           "of Michigan, the ECB, Eurostat, the Bank of England, the ONS, the Bank of Japan, China's National Bureau "
           "of Statistics and the People's Bank of China. Previous and Actual come from FRED, Eurostat, the ECB, the "
           "ONS, the Bank of England and TreasuryDirect; Actual is the figure as first printed, linked to its "
           "release. Earnings dates and EPS come from Yahoo Finance, with membership from State Street's SPY "
           "holdings and iShares' STOXX Europe 600 ETF holdings. The full list, with the date each was last read, "
           "is on the <a href=\"../calendar/#cl-src\">calendar page</a>.</p>")}
      {sec("limits", "Limits",
           ruled([
               "No consensus forecasts for economic releases: there is no reliable free source, so they show Previous and Actual only. "
               "Earnings show the analysts' average EPS estimate from Yahoo Finance against the reported EPS.",
               "Breadth covers the Andra Markets watchlist of US large caps, not the whole market.",
               "Price changes leave out dividends. Futures roll to the next contract near expiry, which can add a small jump.",
               "Economic figures are revised after release. Dashboards show the latest vintage; the calendar's Actual is the first print.",
               "FRED carries ICE credit spreads with a short delay, and the Treasury curve usually a day late.",
               "An earnings date marked Estimated may move, and a report time Yahoo Finance does not give is never guessed.",
               "When a source fails, its last good figures stay up with their own date until the next good read.",
               "The text of each note is machine-drafted. Its figures are checked against the fact pack; its reading of the session is commentary, not fact.",
           ]))}
      {sec("charts", "Charts and colour",
           "<p>Every chart states its source and date. Green marks a rise and red a fall, on charts and on every "
           "figure that shows a move, always with its + or &minus; sign so colour is never the only cue. Lab "
           "diagrams marked Illustrative are not market data.</p>")}
      {sec("corrections", "Corrections",
           "<p>A published note found to be wrong is taken down and the site rebuilds without it; it stays down, "
           "whatever later runs for that date bring, until it has been corrected and restored. Dashboards and the calendar correct themselves at the "
           "next good read of their source.</p>")}
      <section aria-labelledby="m-questions">
        <h2 id="m-questions">Questions</h2>
        <div class="acc">{questions()}</div>
      </section>
    </div>
  </div>
</main>"""
    return shell(
        title="Methodology: Andra Markets",
        desc="How the Andra Markets close note is produced and checked, the sources behind the dashboards and the calendar, and their limits.",
        body=body,
        home="../",
        base="../",
        path="methodology/",
    )


def ribbon_attrs(r):
    """The S&P 500 close and its change that day, for the ribbon over the archive (assets/notes-ribbon.js)."""
    c = (r.get("closes") or {}).get("spx") or {}
    if c.get("last") is None or c.get("chg") is None:
        return ""
    return f' data-spx="{c["last"]:.2f}" data-chg="{c["chg"]:.2f}"'


def archive(notes):
    months = {}
    for r in notes:
        months.setdefault((r["day"].year, r["day"].month), []).append(r)
    groups = "".join(
        f'<section class="archive__month" aria-labelledby="m-{y}-{m:02d}">'
        f'<h2 id="m-{y}-{m:02d}">{dt.date(y, m, 1):%B %Y}</h2><ol class="note-list">'
        + "".join(
            f'<li><a href="{r["date"]}/"{ribbon_attrs(r)}><time datetime="{r["date"]}">{r["day"].day} {r["day"]:%b}</time>'
            f'<span class="note-list__title" translate="no">{esc(r["note"]["headline"])}</span>{icon("arrow-right")}</a></li>'
            for r in rows
        )
        + "</ol></section>"
        for (y, m), rows in months.items()
    )
    count = f"{len(notes)} note{'' if len(notes) == 1 else 's'}." if notes else "The first note is on its way."
    body = f"""<main id="main" class="page">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Daily close notes</h1>
      <p class="lede">Every US trading day, after the close. {count} Weekly reviews and research are in the <a href="../research/">Research Library</a>.</p>
    </header>
    <div class="archive" id="all-notes">{groups}</div>
  </div>
</main>"""
    return shell(
        scripts=("notes-ribbon.js",),
        title="Daily close notes: Andra Markets",
        desc="The Andra Markets close note archive: one research note every US trading day, after the close.",
        body=body,
        home="../",
        base="../",
        path="reports/",
    )


# Research Library (/research/) ----------------------------------------------
#
# The reports that are not the daily note, published as their PDFs: weekly
# market reviews and research, from data/reports (index.json plus one PDF each
# in data/reports/pdf; see data/reports/README.md). The page shows them, with
# the filings of the Filing Analyzer and the close notes, as a universe of
# points (see universe_docs and library_page below).

LIB = ROOT / "data" / "reports"
LIB_PDF = LIB / "pdf"
LIB_TYPE_NAME = {"weekly": "Weekly market review", "research": "Research"}
LIB_TAGS = [("equities", "Equities"), ("rates", "Rates"), ("fx", "FX"), ("commodities", "Commodities"),
            ("macro", "Macro"), ("credit", "Credit")]
LIB_TAG_NAME = dict(LIB_TAGS)


def load_library():
    """Published weekly reviews and research reports with their PDF, newest first."""
    f = LIB / "index.json"
    if not f.exists():
        return []
    out = []
    for r in json.loads(f.read_text(encoding="utf-8")).get("reports", []):
        if r.get("published") is False:
            continue
        pdf = LIB_PDF / f"{r['slug']}.pdf"
        if not pdf.exists():
            print(f"skipped report {r['slug']}: data/reports/pdf/{r['slug']}.pdf is missing")
            continue
        out.append(dict(r, day=dt.date.fromisoformat(r["date"]), pdf=pdf, size=pdf.stat().st_size,
                        tags=[t for t in r.get("tags", []) if t in LIB_TAG_NAME]))
    return sorted(out, key=lib_order, reverse=True)


def lib_order(r):
    """Date, then report number as a number (2026-103 after 2026-99 on the same day), then slug."""
    m = re.match(r"\d{4}-(\d+)", r["slug"])
    return r["date"], int(m.group(1)) if m else -1, r["slug"]


def lib_chips(attr, options, counts=None):
    """Chips for one filter group, the first pressed; with counts, a value with
    nothing in it has no chip (a Research chip appears with the first report)."""
    if counts is not None:
        options = [(v, label) for v, label in options if v == "all" or counts.get(v)]
    return "".join(
        f'<button type="button" class="chip" data-{attr}="{v}" aria-pressed="{"true" if i == 0 else "false"}">'
        f'{label}{f" <span class=chip__n>{counts[v]}</span>" if counts is not None and v in counts else ""}</button>'
        for i, (v, label) in enumerate(options))


def lib_href(r):
    return f'pdf/{r["slug"]}.pdf'


# The universe (owner, 14 Dec 2026): the page is a spiral galaxy of points whose brighter stars are every document the
# site holds as a point of light: the library's reports, every filing the Filing Analyzer has read and every
# close note. assets/universe.js draws it from the data block in the page (#uni-data; no data file is published); the same documents sit
# in the page as a plain list, for readers without the picture and for search engines.
UNI_GROUPS = [("equities", "Equities", "reports"), ("macro", "Macro", "reports"), ("rates", "Rates", "reports"),
              ("credit", "Credit", "reports"), ("fx", "FX", "reports"), ("commodities", "Commodities", "reports"),
              ("filings", "Company filings", "filings"), ("funds", "Fund holdings", "filings"),
              ("notes", "Daily notes", "notes")]
FILINGS = ROOT / "data" / "filings"
# Where readers connect their own AI: the Andra Markets MCP server, an edge function of the site's Supabase project
# (supabase/functions/mcp/). It reads every document of the library, the calendar, rates, companies and more,
# read only. The repository variable MCP_URL overrides the address at deploy time.
MCP_URL = (os.environ.get("MCP_URL", "").strip() or f"{SUPABASE_URL}/functions/v1/mcp")


def universe_docs(library, notes):
    """Every document of the universe, newest first. k: w weekly review, r research, f company filing,
    h fund holdings, n close note. g: the regions it belongs to. u: its address from the site root."""
    docs = []
    for r in library:
        pages = r.get("pages")
        docs.append({"t": r["title"], "s": r["summary"], "d": r["date"], "g": r["tags"] or ["macro"],
                     "k": "w" if r["type"] == "weekly" else "r", "u": f"research/{lib_href(r)}",
                     "m": f"{pages} page{'' if pages == 1 else 's'} · PDF" if pages else "PDF"})
    index = FILINGS / "index.json"
    for e in (json.loads(index.read_text(encoding="utf-8")).get("entities", []) if index.exists() else []):
        for f in e.get("filings", []):
            src = FILINGS / f["file"]
            if not src.exists():
                continue
            d = json.loads(src.read_text(encoding="utf-8"))
            fund = e.get("kind") == "fund"
            n = len(d.get("findings") or [])
            period = day_med(dt.date.fromisoformat(f["period"])) if f.get("period") else ""
            docs.append({"t": f'{e["name"]}: {f["form"]}' + (f", period to {period}" if period else ""),
                         "s": (d.get("brief") or [""])[0], "d": f["filed"], "g": ["funds" if fund else "filings"],
                         "k": "h" if fund else "f", "f": f["form"], "x": e["ticker"],
                         "u": f'analyzer/?t={e["ticker"]}',
                         "m": " · ".join(([f"{n} finding{'' if n == 1 else 's'}"] if n else [])
                                         + ([f'{d["pages_total"]} pages read'] if d.get("pages_total") else []))})
    for rec in notes:
        docs.append({"t": rec["note"]["headline"], "s": rec["note"].get("standfirst", ""), "d": rec["date"],
                     "g": ["notes"], "k": "n", "u": f'reports/{rec["date"]}/', "m": f"{read_minutes(rec)} min read"})
    return sorted(docs, key=lambda x: x["d"], reverse=True)


# Before the page is painted: the galaxy's page from the first moment, not the plain list it replaces (owner, 28 Dec
# 2026). The plain list stays for a browser without WebGL or scripts, and comes back if universe.js never starts.
UNI_BOOT = ("(function(){var m=document.querySelector('.uni'),h=document.documentElement;if(!window.WebGLRenderingContext)return;"
            "m.classList.add('is-live');h.classList.add('uni-on');if(location.hash==='#list')m.classList.add('is-flat');"
            "setTimeout(function(){if(!m.hasAttribute('data-ready')){m.classList.remove('is-live','is-flat');h.classList.remove('uni-on')}},12000)})()")


def library_page(docs):
    count = {k: sum(k in x["g"] for x in docs) for k, *_ in UNI_GROUPS}
    kind = lambda x: {"w": "Weekly market review", "r": "Research", "n": "Close note"}.get(x["k"], x.get("f", ""))

    def row(x):
        file = ' target="_blank" rel="noopener" type="application/pdf"' if x["u"].endswith(".pdf") else ""
        return (f'<li><time datetime="{x["d"]}">{day_med(dt.date.fromisoformat(x["d"]))}</time>'
                f'<a href="../{x["u"]}"{file} translate="no">{esc(x["t"])}</a><span>{kind(x)}</span></li>')

    listing = "".join(
        f'<section aria-labelledby="uni-{k}"><h2 id="uni-{k}">{name} <span>{count[k]} {unit}</span></h2>'
        f'<ol>{"".join(row(x) for x in docs if k in x["g"])}</ol></section>'
        for k, name, unit in UNI_GROUPS if count[k])
    topics = '<button type="button" data-topic="" aria-pressed="true">All</button><button type="button" data-topic="reports" aria-pressed="false">Reports</button>' + "".join(
        f'<button type="button" data-topic="{k}" aria-pressed="false">{name}</button>' for k, name, _ in UNI_GROUPS if count[k])
    body = f"""<main id="main" class="page chp uni" data-api="{esc(SUPABASE_URL)}" data-key="{esc(SUPABASE_KEY)}" data-groups='{json.dumps([[k, name, unit] for k, name, unit in UNI_GROUPS])}'>
  <script>{UNI_BOOT}</script>
  <canvas class="uni__sky" role="img" aria-label="The Research Library: a spiral galaxy of points of light in which every document is a star. Every document is also in the list."></canvas>
  <div class="uni__names"></div>
  <div class="uni__ring" aria-hidden="true"></div>
  <div class="uni__tip" aria-hidden="true"><div><b translate="no"></b><em></em></div></div>
  <div class="wrap"><section class="mf uni__front">
    <h1 class="page__title">Research Library</h1>
  </section></div>
  <div class="uni__find" role="search"><label for="uni-q">Search the documents</label><input id="uni-q" type="search" placeholder="Search {len(docs)} documents" autocomplete="off" autocapitalize="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-controls="uni-found" aria-expanded="false"><ol id="uni-found" role="listbox" aria-label="Documents found" hidden></ol></div>
  <div class="uni__view" role="group" aria-label="View"><button type="button" data-view="galaxy" aria-pressed="true">Galaxy</button><button type="button" data-view="list" aria-pressed="false">List</button></div>
  <section class="uni__flat" aria-label="Documents">
    <div class="uni__topics" role="group" aria-label="Topic">{topics}</div>
    <div class="uni__meta"><span class="uni__n" role="status"></span><select aria-label="Date" data-i18n-run><option value="0">Any date</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 3 months</option></select></div>
    <div class="uni__rows"></div>
  </section>
  <p class="uni__hint">Drag to move · Scroll to zoom · Right-drag to turn</p>
  <p class="uni__conn"><span class="uni__cta">Connect your AI</span><span class="uni__url" translate="no">{esc(MCP_URL)}</span><button type="button" class="uni__copy">Copy</button></p>
  <p class="uni__foot"><span class="uni__soon" data-uni-soon>Your mind <em>Coming soon</em></span><button type="button" data-uni-note hidden>New note</button><button type="button" data-uni-mind aria-pressed="false" hidden>Your mind</button><button type="button" data-uni-home hidden>See the whole galaxy</button></p>
  <aside class="uni__panel" aria-live="polite"><p class="k"></p><h2 translate="no"></h2><p class="m"></p>
    <p class="a"><a class="btn" href="#"></a><button type="button" class="link" data-close>Back</button></p>
    <p class="m"><a href="../legal/#recommendations">Disclosures</a></p>
    <div class="uni__mine" hidden></div></aside>
  <script type="application/json" id="uni-data">{json.dumps([{k: v for k, v in d.items() if k != "s"} for d in docs], ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")}</script>
  <div class="wrap uni__list" id="uni-list">
    <p class="lede">Weekly market reviews and research as PDFs, every filing read by the <a href="../analyzer/">Filing Analyzer</a> and every <a href="../reports/">close note</a>. Some research reports give an opinion on specific investments: <a href="../legal/#recommendations">who writes them, conflicts of interest and what the words mean</a>.</p>
    <p class="uni__back" hidden><button type="button" class="link" data-uni-list>Back to the universe</button></p>
    {listing}
  </div>
</main>"""
    return shell(
        title="Research Library: Andra Markets",
        desc="Every report, filing and close note from Andra Markets as a star in a galaxy of points: "
             "weekly market reviews and research as PDFs, the filings read by the Filing Analyzer and the daily notes.",
        body=body,
        home="../",
        base="../",
        path="research/",
        scripts=("universe.js",),
    )


def share_row(what):
    """The report share row: Share (system sheet or copy link). The locked "Download PDF,
    Subscribers only" button is paused with every subscribe entry point (owner, 31 Oct
    2026); DESIGN.md keeps its spec for when the paid tier opens."""
    return f"""<div class="report__share" hidden>
          <button class="btn" type="button" data-share><span class="swap"><span class="swap__a">{icon("link")}Share this {what}</span><span class="swap__b" aria-hidden="true">{icon("check")}Link copied</span></span></button>
          <p class="report__share-status" role="status" aria-live="polite"></p>
        </div>"""


# Markets Interview Prep (/interview-prep/) -----------------------------------
#
# One data file, data/interview_prep.json: the weekly block ("week") is
# rewritten every week; the question bank changes when a question is added.
# Weekly figures come from the close notes the topic cites, never from memory.

IPREP = ROOT / "data" / "interview_prep.json"
IP_PARTS = [("what", "What happened"), ("why", "Why it matters"), ("say", "Say it in an interview")]


def ip_blocks(text):
    """Answer text: paragraphs split by a blank line; a block of "1. " lines is a numbered list."""
    out = ""
    for block in text.strip().split("\n\n"):
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if lines and all(re.match(r"\d+\. ", ln) for ln in lines):
            items = (esc(re.sub(r"^\d+\. ", "", ln)) for ln in lines)
            out += '<ol class="ruled">' + "".join(f"<li>{t}</li>" for t in items) + "</ol>"
        else:
            out += f"<p>{esc(' '.join(lines))}</p>"
    return out


def interview_page(notes):
    d = json.loads(IPREP.read_text(encoding="utf-8"))
    week = d["week"]
    published = {rec["date"] for rec in notes}
    monday = dt.date.fromisoformat(week["of"])

    def src(day):
        dd = dt.date.fromisoformat(day)
        label = f"{dd.day} {dd:%b}"
        return f'<a href="../reports/{day}/">{label}</a>' if day in published else label

    topics = "".join(
        f'<li class="ip-topic"><span class="ip-topic__n" aria-hidden="true">{i + 1:02d}</span><div>'
        f'<h3>{esc(t["title"])}</h3><dl class="ip-topic__parts">'
        + "".join(f"<dt>{label}</dt><dd>{esc(t[key])}</dd>" for key, label in IP_PARTS)
        + f'</dl><p class="ip-topic__src">From the close notes of {", ".join(src(x) for x in t["sources"])}.</p></div></li>'
        for i, t in enumerate(week["topics"]))
    cats = d["categories"]
    counts = {c["id"]: sum(q["cat"] == c["id"] for q in d["questions"]) for c in cats}
    chips = lib_chips("ipcat", [("all", "All")] + [(c["id"], c["name"]) for c in cats],
                      dict(counts, all=len(d["questions"])))
    cat_name = {c["id"]: c["name"] for c in cats}
    items = ""
    order = {c["id"]: i for i, c in enumerate(cats)}
    for i, q in enumerate(sorted(d["questions"], key=lambda q: order[q["cat"]])):
        follow = f'<p class="ip-follow"><b>Likely follow-up:</b> {esc(q["follow"])}</p>' if q.get("follow") else ""
        items += (f'<div class="acc__item" data-cat="{q["cat"]}">'
                  f'<h3><button type="button" class="acc__btn" id="ip-b{i}" aria-expanded="false" aria-controls="ip-p{i}">'
                  f'<span><span class="ip-q__cat">{cat_name[q["cat"]]}</span><span translate="no">{esc(q["q"])}</span></span>'
                  f'<span class="acc__plus" aria-hidden="true"></span></button></h3>'
                  f'<div class="acc__panel" id="ip-p{i}" role="region" aria-labelledby="ip-b{i}"><div translate="no">'
                  f'{ip_blocks(q["a"])}{follow}</div></div></div>')
    updated = dt.date.fromisoformat(week["updated"])
    body = f"""<main id="main" class="page ip">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Markets Interview Prep</h1>
      <p class="lede">For students preparing for investment banking, sales and trading and asset management interviews: what moved markets this week, and the questions interviewers ask, with model answers.</p>
    </header>
    <div class="page__body">
      <section aria-labelledby="ip-week">
        <h2 id="ip-week">What you need to know this week</h2>
        <p class="note__meta"><span>Week of {day_long(monday)}</span><span>Updated <time datetime="{week["updated"]}">{day_med(updated)}</time></span>{IN_ENGLISH}</p>
        <p translate="no">{esc(week["intro"])}</p>
        <ol class="ip-week" translate="no">{topics}</ol>
      </section>
      <section aria-labelledby="ip-bank">
        <h2 id="ip-bank">Question bank</h2>
        <p>Typical markets questions from IB, S&amp;T and asset management interviews, grouped by subject. Open a question for a model answer and the follow-up to expect.</p>
        <div class="ip-filters">
          <div class="filters" role="group" aria-label="Filter questions by subject">{chips}</div>
          <p class="filters__status ip__status" role="status" aria-live="polite">Showing all {len(d["questions"])} questions</p>
        </div>
        <div class="acc acc--multi">{items}</div>
      </section>
      <section aria-labelledby="ip-use">
        <h2 id="ip-use">How to use it</h2>
        <p>Model answers are a starting point: say them in your own words, and check the latest levels on the morning of your interview. Figures in the weekly block are from the Andra Markets <a href="../reports/">close notes</a>, each linked to its session.</p>
        <p>Educational material. Not investment advice, and no question here is a recommendation to buy or sell anything.</p>
      </section>
    </div>
  </div>
</main>"""
    return shell(
        title="Markets Interview Prep: Andra Markets",
        desc="What moved markets this week and the markets questions IB, S&T and asset management interviewers ask, with model answers.",
        body=body,
        home="../",
        base="../",
        path="interview-prep/",
        scripts=("interview-clock.js",),
    )


# Data sources (/sources/), legal notice (/legal/), privacy (/privacy/) ---------

# (provider, url, what it supplies, where it is used, how often it is read)
def ships_source():
    """Whoever gave the vessel positions the Ships screen shows (tools/ships_data.py)."""
    try:
        ais = json.loads((ROOT / ".cache" / "hf" / "ships.json").read_text(encoding="utf-8")).get("ais") or {}
    except (OSError, ValueError):
        ais = {}
    return ("Open Waters AIS", "https://openwaters.io/ais/") if ais.get("provider") == "openwaters" else ("aisstream.io", "https://aisstream.io/")


DATA_SOURCES = [
    ("Yahoo Finance, live", "https://finance.yahoo.com/",
     "Live prices, candles, the day's movers, the symbol search and headlines, asked for by Andra Markets' own data service and drawn "
     "by the site. Some markets are delayed, and a price can be late or wrong.",
     "Live Markets, the tape on the home page, the live charts of Crypto and the chart in Connections",
     "Every minute while the page is open"),
    ("Solar System Scope", "https://www.solarsystemscope.com/textures/",
     "The map of Saturn's cloud tops and the brightness of its rings, wrapped on the planet on the home page: a picture, not data. Made by Solar "
     "System Scope from NASA imagery, with gaps filled in by its authors, and used under the Creative Commons "
     "Attribution 4.0 licence; Andra Markets lights and turns it, and keeps of the rings only their brightness from the planet outwards.",
     "The home page, the figure of Hedge Fund Data",
     "A fixed picture"),
    ("Yahoo Finance", "https://finance.yahoo.com/",
     "Closing prices of equity indices, sector ETFs, volatility indices, currencies, commodity futures, credit ETFs, "
     "digital assets and the watchlist stocks; CBOT fed funds futures and the Cboe Treasury yield indices; earnings "
     "dates, reported EPS and analysts' EPS estimates, diluted EPS and market caps.",
     "Close notes, dashboards, Fed &amp; Rates, World, FX, calendar earnings, company pages, Simulators, "
     "Market history (S&amp;P 500 daily closes since 1927, ^GSPC)",
     "After each US close for the notes; at every deploy for the dashboards; every 15 minutes while the NYSE is "
     "open for the fed funds futures and intraday yields"),
    ("FRED, Federal Reserve Bank of St. Louis", "https://fred.stlouisfed.org/",
     "The US Treasury's daily par yield curve, breakevens and real yields, the 2s10s and 3m10y spreads, the Fed's "
     "target range, the effective and monthly federal funds rates, ICE BofA credit spreads, inflation, unemployment "
     "and payrolls; the 10-year Treasury yield since 1953 for the Portfolio Builder; the ECB deposit facility rate "
     "(backup), the Sahm rule, initial jobless claims and their 4-week average, the Baa credit spread, the Chicago "
     "Fed's NFCI and the NBER recession dates.",
     "Close notes, dashboards, Fed &amp; Rates, calendar actuals, Guess the Fed, Portfolio Builder, Central banks, "
     "Recession watch",
     "Daily; FRED posts the Treasury curve late in the evening and credit spreads with a short delay"),
    ("US Treasury and TreasuryDirect", "https://home.treasury.gov/resource-center/data-chart-center/interest-rates",
     "Note and bond auction schedules and results; the daily par yield curve and real yield curve.",
     "Fed &amp; Rates, calendar, close notes", "At every deploy, and each weekday evening after the curve is posted"),
    ("Cboe", "https://www.cboe.com/",
     "VIX and the volatility term structure; the options expiration calendar; the 13-week, 5-, 10- and 30-year "
     "Treasury yield indices.",
     "Dashboards, Fed &amp; Rates, close notes, calendar", "At every deploy; every 15 minutes while the NYSE is open for the yield indices"),
    ("Official statistics and central banks", "../calendar/#cl-src",
     "Release dates and times from the BLS, BEA, Census Bureau, Department of Labor, Federal Reserve, ISM, S&amp;P "
     "Global, The Conference Board, the University of Michigan, the ECB, Eurostat, the Bank of England, the ONS, "
     "the Bank of Japan, China's National Bureau of Statistics and the People's Bank of China; actual figures from "
     "Eurostat, the ECB, the ONS and the Bank of England.",
     "Calendar, Fed &amp; Rates (FOMC dates), Central banks (meeting dates)",
     "At every deploy; each source's last read is on the calendar page"),
    ("ECB Data Portal", "https://data.ecb.europa.eu/", "The ECB deposit facility rate.", "Central banks",
     "At every deploy, each weekday"),
    ("Bank of England database", "https://www.bankofengland.co.uk/boeapps/database/", "Bank Rate.", "Central banks",
     "At every deploy, each weekday"),
    ("BIS central bank policy rates", "https://data.bis.org/",
     "The Bank of Japan's policy rate; Bank Rate as a backup.", "Central banks", "At every deploy, each weekday"),
    ("State Street and iShares", "https://www.ssga.com/",
     "Index membership from the SPY holdings (S&amp;P 500) and the iShares STOXX Europe 600 ETF holdings.",
     "Calendar earnings, company pages", "At every deploy"),
    ("OECD, World Bank and IMF", "https://data.oecd.org/",
     "Ten-year government bond yields, inflation, unemployment and real GDP growth by country; OECD three-month "
     "interbank rates.",
     "World markets, FX", "At every deploy; each figure shows its own date"),
    ("Financial Modeling Prep", "https://site.financialmodelingprep.com/",
     "Company profiles, financial statements and ratios, the last five years.",
     "Company pages", "When a page is opened, cached for 24 hours"),
    ("Finnhub", "https://finnhub.io/",
     "Quotes, company news, peers, analyst recommendation trends and company metrics.",
     "Company pages", "When a page is opened: the price cached for 60 seconds, news for 15 minutes"),
    ("Robert Shiller, Yale University", "https://shillerdata.com/",
     "Monthly S&amp;P 500 dividends and the long-term US interest rate since 1871: dividends added to the S&amp;P 500's "
     "daily returns before 1988 (from 1988 the S&amp;P 500 Total Return index from Yahoo Finance), and 10-year "
     "Treasury returns before 1953.",
     "Simulators", "At most once a day, at deploy"),
    # The Crypto globe's pictures are CC BY 4.0, which asks for credit: given here since the Crypto
    # front no longer carries a source line (owner, 28 Nov 2026); Where it trades still credits them.
    ("ESO", "https://www.eso.org/public/images/eso9845d/",
     "The shape and colours of the galaxy of points in the Research Library: the spiral galaxy NGC 1232, photographed with the "
     "Very Large Telescope; a photograph and not data. Credit: ESO. Used under "
     '<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>; Andra Markets cropped it on the core, took out the '
     "background and placed and coloured every point from it; the photograph itself is not shown.",
     "Research Library",
     "A photograph"),
    ("Solar System Scope", "https://www.solarsystemscope.com/textures/",
     "The Earth's surface, clouds and city lights on the Crypto globe, Mars on the Tools front, Jupiter on the "
     'Markets front, the Moon on the Research front and Neptune on the Careers front, from NASA imagery, under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.',
     "Crypto, Tools, Markets, Research, Careers", "Fixed pictures"),
    # Crypto (tools/crypto_data.py) and Hedge Fund Data (tools/*_data.py, hedgefund-data.yml): each
    # screen credits its source where it is read; listed here as well so this page is complete.
    ("CoinGecko", "https://www.coingecko.com/",
     "Data provided by CoinGecko: prices, market values and their changes for the largest coins, the whole "
     "market's value and Bitcoin's share of it, the exchanges each coin trades on and their 24-hour volumes, "
     "and the last year of daily closes for coins Coin Metrics does not cover.",
     "Crypto", "At every deploy"),
    ("Coin Metrics", "https://coinmetrics.io/community-network-data/",
     "Bitcoin's daily closing price since July 2010, and other coins' daily closes, active addresses, "
     "transactions and supply, from Coin Metrics Community Data under "
     '<a href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC 4.0</a>.',
     "Crypto, Bitcoin", "At every deploy"),
    ("mempool.space", "https://mempool.space/",
     "Bitcoin's network: block height, hashrate, difficulty, mining pools, fees, the transaction queue and "
     "the Lightning network.",
     "Crypto: Bitcoin, Network", "At every deploy"),
    ("Deribit", "https://www.deribit.com/",
     "Bitcoin derivatives: the DVOL volatility index, the perpetual's funding rate, futures and options.",
     "Crypto: Derivatives", "At every deploy"),
    ("DefiLlama", "https://defillama.com/",
     "Stablecoin supply and decentralised finance figures.",
     "Crypto: Stablecoins &amp; DeFi", "At every deploy"),
    ("CoinMarketCap", "https://coinmarketcap.com/charts/fear-and-greed-index/",
     "The Fear and Greed Index for crypto, one reading a day.",
     "Crypto: Fear &amp; Greed", "At every deploy"),
    ("Polymarket", "https://polymarket.com/",
     "Public market data: the most traded open markets on economic and political questions, the probability "
     "each outcome is priced at, its daily change and volume. Shown as data only, not as an invitation to trade.",
     "Hedge Fund Data: Prediction markets", "Every 30 minutes"),
    ("Kalshi", "https://kalshi.com/",
     "Public market data: the most traded open markets on economic and political questions, the probability "
     "each outcome is priced at, its daily change and volume. Shown as data only, not as an invitation to trade.",
     "Hedge Fund Data: Prediction markets", "Every 30 minutes"),
    ("The OpenSky Network", "https://opensky-network.org/",
     "Aircraft heard by OpenSky's receivers: how many are airborne, and business jets by type at the airfields "
     "where business aviation gathers. Only types and counts are shown; no owner or operator.",
     "Hedge Fund Data: Jets", "Every 30 minutes"),
    (*ships_source(),
     "Vessel positions from the global AIS stream, each where it was last heard.",
     "Hedge Fund Data: Ships; Market Map", "Every 30 minutes"),
    ("Global Fishing Watch", "https://globalfishingwatch.org",
     "One day of ship traffic round the world, about four days late: how much of it passed through each "
     "cell of 0.2 degrees, from AIS heard by satellites and by receivers on land. It shows no vessel on its own.",
     "Hedge Fund Data: Ships", "Once a day"),
    ("IMF PortWatch", "https://portwatch.imf.org/",
     "Daily transit calls through the world's shipping chokepoints, by vessel type.",
     "Hedge Fund Data: Ships; Market Map", "Every 30 minutes"),
    ("NASA FIRMS", "https://firms.modaps.eosdis.nasa.gov/",
     "Heat anomalies detected by the VIIRS instruments on NASA and NOAA satellites in the last 24 hours: "
     "fires, gas flares and industrial heat.",
     "Hedge Fund Data: From orbit; Market Map", "Every three hours"),
    ("NASA Black Marble", "https://blackmarble.gsfc.nasa.gov/",
     "Monthly night-time lights (VNP46A3, snow-free composite) over factory belts, capitals and oil fields.",
     "Hedge Fund Data: From orbit", "Once a day"),
    ("NASA GIBS", "https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api",
     "The Blue Marble picture of the Earth under the maps when Esri imagery is not available.",
     "Hedge Fund Data: Ships, Jets, From orbit; Market Map", "Fixed pictures"),
    ("Esri", "https://www.esri.com/",
     "Satellite imagery and place names under the maps: imagery Esri, Maxar, Earthstar Geographics.",
     "Hedge Fund Data: Ships, Jets, From orbit; Market Map", "Live, in your browser"),
    ("Global Energy Monitor", "https://globalenergymonitor.org/",
     "Gas pipelines and LNG terminals (October 2026), coal mines (August 2026), steel and iron ore plants (September 2026), under the "
     "Creative Commons Attribution 4.0 licence; filtered by size and simplified by Andra Markets.", "Market Map", "A fixed copy"),
    ("OGIM, Environmental Defense Fund", "https://zenodo.org/records/24505991",
     "Refineries, oil pipelines, oil and gas fields, offshore platforms and storage from the Oil and Gas Infrastructure Mapping database, under the "
     "Creative Commons Attribution 4.0 licence. Seventeen refineries carry a newer capacity, from Wikipedia and the trade press.", "Market Map", "A fixed copy"),
    ("World Resources Institute", "https://datasets.wri.org/datasets/global-power-plant-database",
     "Power stations from the Global Power Plant Database, 2021, under the Creative Commons Attribution 4.0 licence.", "Market Map", "A fixed copy"),
    ("Jasansky and others", "https://zenodo.org/records/7369478",
     "An open database on global coal and metal mine production, Scientific Data: each mine's latest recorded output, under the Creative "
     "Commons Attribution 4.0 licence.", "Market Map", "A fixed copy"),
    ("World Bank and IMF", "https://datacatalog.worldbank.org/search/dataset/0037580",
     "Global shipping traffic density, the glow of ship traffic on the seas, under the Creative Commons Attribution 4.0 licence.", "Market Map", "A fixed picture"),
    ("Eurostat maritime network", "https://github.com/eurostat/searoute",
     "The network of sea lanes the routes and their distances are measured on, by the searoute package.", "Market Map", "A fixed copy"),
    ("OurAirports, Natural Earth and Wikidata", "https://ourairports.com/data/",
     "Airports; railways, rivers and borders; central banks: open data. Cargo by airport from Airports Council International, and the value "
     "listed on each exchange from Wikipedia, September 2026.", "Market Map", "A fixed copy"),
    ("U.S. Geological Survey", "https://earthquake.usgs.gov/",
     "Earthquakes of magnitude 5 or more in the last seven days.", "Market Map", "Every 30 minutes"),
    ("NASA EONET", "https://eonet.gsfc.nasa.gov/",
     "Storms and volcanoes under way, from the Earth Observatory Natural Event Tracker.", "Market Map", "Every 30 minutes"),
    ("CEPII, BACI", "https://www.cepii.fr/CEPII/en/bdd_modele/bdd_modele_item.asp?id=37",
     "What each country sells abroad and who buys it, 2024, reconciled by CEPII from UN Comtrade and published under the Etalab "
     "Open Licence 2.0; shares worked out by Andra Markets.", "Market Map", "A fixed copy"),
    ("Esri World Imagery Wayback", "https://livingatlas.arcgis.com/wayback/",
     "Earlier versions of the satellite imagery and the day each photograph was taken. Imagery Esri, Vantor, Earthstar Geographics.",
     "Market Map", "Live, in your browser"),
    ("U.S. Energy Information Administration", "https://www.eia.gov/electricity/gridmonitor/",
     "Electricity demand from the Hourly Electric Grid Monitor: the lower 48 states and the largest grids, "
     "daily for three years and hourly for the last 14 days.",
     "Hedge Fund Data: Power and passengers", "A few times a day"),
    ("Transportation Security Administration", "https://www.tsa.gov/travel/passenger-volumes",
     "People screened at US airport checkpoints each day.",
     "Hedge Fund Data: Power and passengers", "A few times a day"),
    ("CFTC", "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm",
     "The Commitments of Traders: speculators' long, short and net positions in the main futures markets, "
     "for three years.",
     "Hedge Fund Data: Positioning, Connections", "Every 30 minutes; the CFTC publishes each Friday for the Tuesday before"),
    ("FINRA", "https://www.finra.org/finra-data/browse-catalog/short-sale-volume-data",
     "Daily short sale volume in US listed shares from the Reg SHO files, for the last 30 trading days.",
     "Hedge Fund Data: Positioning, Connections", "Every 30 minutes"),
    ("SEC EDGAR", "https://www.sec.gov/edgar/search/",
     "Open-market purchases and sales reported on Form 4 in the last 45 days, by the insider's role; no "
     "insider is named.",
     "Hedge Fund Data: Insiders", "Every 30 minutes"),
    ("USAspending.gov", "https://www.usaspending.gov/",
     "US federal contract actions of $10 million or more in the last 45 days (FPDS).",
     "Hedge Fund Data: Insiders (Government contracts)", "Every 30 minutes"),
    ("Wikimedia pageviews", "https://wikimedia.org/api/rest_v1/",
     "Daily views of English Wikipedia articles on companies and market subjects, people only, for 400 days.",
     "Hedge Fund Data: Attention", "Once a day"),
    ("Andra Markets", "../methodology/",
     "The risk score, watchlist breadth and dispersion, and the FOMC meeting probabilities, calculated from the figures above.",
     "Close notes, dashboards", "With each close note"),
]


def sources_page():
    rows = "".join(
        f'<li><h3><a href="{url}">{name}</a></h3><p>{what}</p>'
        f'<dl class="src-meta"><dt>Used in</dt><dd>{used}</dd><dt>Updated</dt><dd>{when}</dd></dl></li>'
        for name, url, what, used, when in DATA_SOURCES)
    body = f"""<main id="main" class="page">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Data sources</h1>
      <p class="lede">Where every figure on Andra Markets comes from, where it is used and how often it is read. Every chart and table also names its source and date.</p>
    </header>
    <div class="page__body">
      <section aria-labelledby="src-list"><h2 id="src-list">Sources</h2><ul class="src-list">{rows}</ul></section>
      <section aria-labelledby="src-rules"><h2 id="src-rules">Rules we follow</h2>
        <ul class="ruled">
          <li>Every figure is dated and sourced, or it is a placeholder. Nothing is estimated to fill a gap.</li>
          <li>Each instrument is taken at its own official close.</li>
          <li>When a source fails, its last good figures stay up with their own date until the next good read.</li>
          <li>No consensus forecasts for economic releases: there is no reliable free source. Earnings carry the analysts' average EPS estimate from Yahoo Finance.</li>
        </ul>
        <p>How the figures become reports is in the <a href="../methodology/">methodology</a>. Data may be delayed or wrong: see the <a href="../legal/#data">legal notice</a>.</p>
      </section>
    </div>
  </div>
</main>"""
    return shell(title="Data sources: Andra Markets",
                 desc="Every data source behind Andra Markets: what it supplies, where it is used and how often it is read.",
                 body=body, home="../", base="../", path="sources/")


def legal_doc(slug, title, lede, sections, updated, desc):
    toc = "".join(f'<li><a href="#{sid}">{heading}</a></li>' for sid, heading, _ in sections)
    secs = "".join(f'<section aria-labelledby="{sid}"><h2 id="{sid}">{heading}</h2>{fill(text)}</section>'
                   for sid, heading, text in sections)
    up = dt.date.fromisoformat(updated)
    body = f"""<main id="main" class="page legal">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">{title}</h1>
      <p class="lede">{lede}</p>
    </header>
    <div class="page__body">
      <nav class="legal__toc" aria-labelledby="legal-toc-h"><h2 id="legal-toc-h">On this page</h2><ol>{toc}</ol></nav>
      {secs}
      <p class="legal__updated">Last updated <time datetime="{updated}">{day_long(up)}</time>.</p>
    </div>
  </div>
</main>"""
    return shell(title=f"{title}: Andra Markets", desc=desc, body=body, home="../", base="../", path=f"{slug}/")


def legal_page():
    return legal_doc("legal", "Legal notice",
                     "Andra Markets publishes research for information and education. It is not investment advice. "
                     "This notice applies to every visitor, including in the United States, the United Kingdom and the European Union.",
                     LEGAL, LEGAL_UPDATED,
                     "The Andra Markets legal notice: not investment advice, past performance, data accuracy, intellectual property, and users in the US, UK and EU.")


def privacy_sections():
    """The privacy policy as the site runs: Cloudflare's visit count is described only when
    the pages carry its beacon (ANALYTICS_TOKEN), and Google Analytics only when the cookie
    notice offers it (GA_ID)."""
    out = []
    for key, heading, text in PRIVACY:
        # each (old, new): old must be there once, so the policy cannot drift from these texts
        swaps = []
        if ANALYTICS_TOKEN and key in PRIVACY_ANALYTICS:
            anchor, add = PRIVACY_ANALYTICS[key]
            swaps.append((anchor, anchor + add))
        if GA_ID:
            swaps += PRIVACY_GA.get(key, [])
        for old, new in swaps:
            if text.count(old) != 1:
                sys.exit(f"legal_content: '{old}' is not once in the '{key}' section of the privacy policy")
            text = text.replace(old, new)
        out.append((key, heading, text))
    return out


def privacy_page():
    counted = ", and only a count of visits that does not identify you" if ANALYTICS_TOKEN else ""
    lede = (f"Andra Markets collects very little: an email address if you open an account, no advertising, and "
            f"cookies only for the measurement you allow{counted}." if GA_ID else
            f"Andra Markets collects almost nothing: an email address if you open an account, no advertising, no "
            f"cookies of its own{counted}." if ANALYTICS_TOKEN else
            "Andra Markets collects almost nothing: an email address if you open an account, no analytics, no advertising and no cookies of its own.")
    return legal_doc("privacy", "Privacy and cookies", lede,
                     privacy_sections(), PRIVACY_UPDATED,
                     "How Andra Markets handles personal data and cookies: what is stored, which providers serve the site, and your rights.")


def analyzer_page():
    """analyzer/: the Filing Analyzer. A drone reads a company's annual report, or a manager's
    13F, and marks what it finds; then the brief. It is open to every signed-in reader: assets/analyzer.js asks
    the Edge Function "filings" (supabase/functions/filings, docs/analyzer.sql) for the data, and
    the function answers only the accounts in analyzer_testers. Nothing links here and no data
    file is published. DESIGN.md, Filing Analyzer."""
    return shell("Filing Analyzer", "A team of drones reads a company's SEC filing and marks what matters, then hands you a brief. Analysis, not investment advice.", f"""<main id="main">
<section class="an-gate" id="gate" hidden><h1>Filing Analyzer</h1><p data-why></p><a href="../account/" hidden>Sign in<span aria-hidden="true"> →</span></a></section>
<div class="cr" id="cr" hidden data-league-api="{esc(SUPABASE_URL)}" data-league-key="{esc(SUPABASE_KEY)}">
  <!-- The film: one 1080-wide frame, scaled to the screen -->
  <div class="cr-frame" id="frame">
    <div class="cr-world" id="world"></div>
    <div class="cr-shade" aria-hidden="true"></div>
    <header class="cr-panel" id="panel">
      <div class="cr-ctl">
        <button class="cr-co" type="button" id="coBtn" aria-haspopup="dialog"><span class="cr-co__logo" id="coLogo" aria-hidden="true"></span><span id="coName">Intel</span><span class="cr-co__form" id="coForm">10-K</span><span class="cr-co__chev" aria-hidden="true">▾</span></button>
        <div class="cr-actions"><button type="button" id="btnReplay">Replay</button><button type="button" id="btnSkip">Skip to brief</button></div>
      </div>
      <p class="cr-advice">Analysis, not investment advice.</p>
      <p class="cr-brand">ANDRA MARKETS</p>
      <p class="cr-sub" id="sub">WORDS SCANNED 0  ·  PAGE COVER / 116  ·  INTC 10-K FY25</p>
      <div class="cr-count"><span>FOUND</span><b id="stFound">00</b></div>
      <div class="cr-tabs" role="group" aria-label="Subjects" id="tabs"></div>
      <ol class="cr-found" id="found" aria-live="polite"></ol>
      <div class="cr-progress" id="progress"></div>
    </header>
    <section class="cr-report" id="report" aria-live="polite">
      <p class="cr-report__k">The report, being built</p>
      <h2 id="reportTitle"></h2>
      <ol id="reportList"></ol>
    </section>
    <canvas class="cr-canvas" id="canvas" aria-hidden="true"></canvas>
    <div class="cr-term" aria-hidden="true">
      <div class="cr-term__bar"><i style="background:#74797c"></i><i style="background:#74797c"></i><i style="background:#74797c"></i><span>andra-analyzer · live</span></div>
      <pre id="log"></pre>
    </div>
  </div>

  <!-- The end card, then your brief -->
  <section class="cr-end" id="brief" hidden aria-labelledby="briefTitle">
    <div class="cr-card0">
      <p class="n" id="endN">0</p>
      <p class="k" id="endK"></p>
      <div class="cr-pills" id="endPills"></div>
      <p class="b">ANDRA MARKETS</p>
      <p class="s" translate="no">Markets, on the record</p>
      <p class="u">andramarkets.com</p>
      <p class="src"><span id="endSrc"></span><br>Analysis, not investment advice.</p>
      <div class="acts"><button type="button" id="btnRead">Read your brief<span class="arr" aria-hidden="true">↓</span></button><button type="button" id="btnReplay3">Replay<span class="arr" aria-hidden="true">→</span></button></div>
    </div>
    <div class="cr-brief" id="briefSec">
      <div class="cr-brief__in">
        <p class="cr-brief__kicker" id="briefKicker"></p>
        <h1 id="briefTitle">Your brief</h1>
        <p class="cr-brief__lede" id="briefLede"></p>
        <div id="briefBody"></div>
        <p class="cr-brief__foot">Analysis, not investment advice. Every quotation is the filing's own text, checked word for word against it. <span id="briefSource"></span></p>
        <div class="cr-brief__acts"><button type="button" id="btnPdf">Download summary<span class="arr" aria-hidden="true">↓</span></button><button type="button" id="btnReplay2">Replay<span class="arr" aria-hidden="true">→</span></button><button type="button" id="btnSetup2">Change what you read<span class="arr" aria-hidden="true">→</span></button></div>
      </div>
    </div>
  </section>

  <!-- Who and what to read -->
  <div class="cr-setup" id="setup" role="dialog" aria-modal="true" aria-labelledby="setupTitle" hidden>
    <div class="cr-setup__in">
      <p class="cr-setup__k" id="setupTitle">What should the analyzer read?</p>
      <label class="cr-field"><span class="vh">Company or manager</span>
        <input id="q" type="search" placeholder="Company, ticker or fund" autocomplete="off" spellcheck="false">
      </label>
      <ul class="cr-list" id="list" role="listbox" aria-label="Filings"></ul>
      <p class="cr-setup__k">Subjects</p>
      <div class="cr-chips" id="chips"></div>
      <p class="cr-setup__k">Depth</p>
      <div class="cr-chips cr-chips--depth" id="depth"></div>
      <p class="cr-setup__k">Who reads it</p>
      <div class="cr-chips cr-chips--depth" id="kind"></div>
      <button type="button" class="cr-go" id="go">Analyze the filing<span class="arr" aria-hidden="true">→</span></button>
      <p class="cr-setup__note">Your choice decides what the analyzer reads, never what to do. It is kept in this browser.</p>
    </div>
  </div>
</div>
</main>""",
                 home="../", base="../", path="analyzer/", scripts=("league-api.js", "analyzer-drone.js", "analyzer-saucer.js", "analyzer.js"),
                 footer=False, scene=False,
                 head=f'\n<link rel="stylesheet" href="../assets/analyzer.css?v={ver("analyzer.css")}">')


def analyzer_summary_page():
    """analyzer/summary/: the summary of one filing, laid out on A4 for the browser to print as a
    PDF (assets/analyzer-summary.js). Behind the same door as analyzer/."""
    return shell("Filing summary", "A closed preview.", f"""<main id="main" data-league-api="{esc(SUPABASE_URL)}" data-league-key="{esc(SUPABASE_KEY)}">
<div class="sm-bar" id="bar" hidden><span>Choose “Save as PDF” in the print window, with background graphics on and no margins.</span><button type="button" id="print">Save as PDF</button></div>
<p class="sm-msg" id="msg" hidden></p>
<div class="sm-pages" id="pages"></div>
</main>""",
                 home="../../", base="../../", path="analyzer/summary/", scripts=("league-api.js", "analyzer-summary.js"),
                 nav=False, footer=False, scene=False, index=False, bare=("analyzer-summary.css",))


MONITOR_DATA = ROOT / ".cache" / "monitor" / "monitor.json"
FACT_FILES = 60  # assets/monitor-facts/<n>.js: a portfolio loads only the files its companies are in


def fact_file(sym):
    """The file a company's facts are in; assets/monitor.js works it out the same way."""
    h = 0
    for ch in sym:
        h = (h * 31 + ord(ch)) % 9973
    return h % FACT_FILES


def monitor_facts(companies, cal):
    """What the Portfolio monitor says of a holding beyond its price: its valuation against its own past and its
    sector, its business, dividends, analysts, results and falls (tools/company_data.py, tools/monitor_data.py),
    written to assets/monitor-facts/, and the same figures for all the companies together, weighted by size.
    ({what the page needs of them}, None without company figures.)"""
    if not companies:
        return None
    from lab_data import WORLD
    from monitor_data import CRISES
    from statistics import median
    try:
        more = json.loads(MONITOR_DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        more = {}
    try:
        trades = json.loads((ROOT / ".cache" / "hf" / "insiders.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        trades = {}
    deals, seen = {}, (trades.get("fetched") or "")[:10]
    for t in trades.get("trades") or []:
        if t.get("value") and t.get("ticker") and t["date"] <= seen:
            d = deals.setdefault(t["ticker"], [0, 0, 0, 0])
            k = 0 if t["code"] == "P" else 2
            d[k] += 1
            d[k + 1] += round(t["value"])
    soon, today = {}, cal_today().isoformat()
    for e in sorted((cal.get("events") or {}).values(), key=lambda e: e["date"]):
        if e.get("kind") == "earnings" and e.get("ticker") and e["date"] >= today:
            soon.setdefault(e["ticker"], [e["date"], int(e.get("status") == "estimated")])
    co, met = companies["co"], {}
    for t in companies["order"]:
        m = met[t] = co_metrics(co[t])
        eps, fx, rec = co[t].get("ttm_eps"), m["fx"], co[t]
        # Yahoo leaves the earnings per share of many companies out: then the profit over the shares there are, the last
        # four quarters' where they follow each other, else the last year's.
        if eps is None and m["mcap_usd"] and rec.get("shares"):
            q = (rec.get("hist_q") or {}).get("NetIncomeCommonStockholders") or []
            whole_year = len(q) >= 4 and (dt.date.fromisoformat(q[-1][0]) - dt.date.fromisoformat(q[-4][0])).days <= 300
            ni = sum(v for _, v in q[-4:]) if whole_year else m["ni"]
            eps = ni / rec["shares"] if ni is not None else None
        # Earnings yield: earnings over price, which can be added up across holdings and is negative for a loss.
        y = eps * fx / m["price"] * 100 if eps is not None and fx and m["price"] else None
        m["ey"] = y if y is not None and -100 < y < 60 else None
    rivals = {}
    for t in companies["order"]:
        if (met[t]["ey"] or 0) > 0.5:
            rivals.setdefault((co[t]["market"], co[t]["sector"]), []).append(100 / met[t]["ey"])
    r1 = lambda v: None if v is None else round(v, 1)  # noqa: E731
    clock = lambda s: None if not s else dt.datetime.fromtimestamp(s, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M")  # noqa: E731
    files = {}
    for t in companies["order"]:
        rec, m, x = co[t], met[t], more.get(t) or {}
        h, q = x.get("h") or {}, x.get("q") or {}
        pes = [v for _, v in co_pe_hist(rec) or [] if 0 < v < 400]
        mates = rivals.get((rec["market"], rec["sector"])) or []
        f = {"ey": None if m["ey"] is None else round(m["ey"], 2), "rg": r1(m["revg"]), "om": r1(m["om"]), "dy": round(m["dy"], 2),
             "ng": r1((m["ni"] / m["ni0"] - 1) * 100) if m["ni"] and m["ni0"] and m["ni0"] > 0 else None,
             "de": None if m["de"] is None or not rec.get("dcf") else round(m["de"] / 100, 2),
             "fc": m["fcf"] if rec.get("dcf") else None, "nd": m["net_debt"] if rec.get("dcf") else None, "cu": rec.get("fin_currency"), "fy": rec["fy"],
             "ps": [round(sum(pes) / len(pes), 1), min(pes), max(pes)] if len(pes) >= 12 else None,
             "pm": round(median(mates), 1) if len(mates) >= 4 else None,
             "dv": [d for d in h.get("div") or [] if d[0] >= f"{int(today[:4]) - 7}"], "fl": h.get("falls"),
             "dt": rec.get("div_ttm") or 0,
             "ex": (clock(q.get("ex")) or "")[:10], "py": (clock(q.get("pay")) or "")[:10], "vo": q.get("votes"), "tg": q.get("target"),
             "rs": x.get("e"), "cl": clock(q.get("call")), "in": deals.get(t) if rec["market"] == "us" else None}
        nxt = soon.get(t) or ([clock(q["next"])[:10], int(q.get("est") or 0)] if q.get("next") and clock(q["next"])[:10] >= today else None)
        f["nx"] = nxt
        files.setdefault(fact_file(t), {})[t] = {k: v for k, v in f.items() if v not in (None, "", [])}
    out = OUT / "assets" / "monitor-facts"
    out.mkdir(exist_ok=True)
    for old in out.glob("*.js"):
        old.unlink()
    stamp = hashlib.sha256()
    for n in range(FACT_FILES):
        text = json.dumps(files.get(n) or {}, separators=(",", ":"), ensure_ascii=False)
        stamp.update(text.encode())
        (out / f"{n}.js").write_text(f"// Generated by tools/build_site.py. Do not edit.\n(window.ANDRA_FACTS=window.ANDRA_FACTS||{{}})[{n}]={text};\n", encoding="utf-8")
    # All of them together, weighted by size, in dollars.
    whole = [(m["mcap_usd"], m) for m in met.values() if m["mcap_usd"]]
    def mean(k):  # noqa: E306
        have = [(w, m[k]) for w, m in whole if m.get(k) is not None]
        return sum(w * v for w, v in have) / sum(w for w, _ in have) if have else None
    def grown(now, was):  # noqa: E306
        a = b = 0
        for t, m in met.items():
            r = m["fx"] and co[t].get("_usd") and m["fx"] * co[t]["_usd"]  # dollars for one of the currency it reports in
            n, p = co[t]["annual"][now]["fy"], co[t]["annual"][was]["prev"]
            if r and n is not None and p is not None:
                a, b = a + n * r, b + p * r
        return (a / b - 1) * 100 if b > 0 else None
    ey = mean("ey")
    # A lender has no operating margin: the companies that report one, their profits over their sales.
    sales = profit = 0
    for t, m in met.items():
        r = m["fx"] and co[t].get("_usd") and m["fx"] * co[t]["_usd"]
        op = co[t]["annual"]["OperatingIncome"]["fy"]
        if r and op is not None and m["rev"]:
            sales, profit = sales + m["rev"] * r, profit + op * r
    return {"v": stamp.hexdigest()[:8], "files": FACT_FILES, "n": len(met), "insiders": seen,
            "crises": [c[0] for c in CRISES], "worldFalls": ((more.get(WORLD) or {}).get("h") or {}).get("falls"),
            "world": {"pe": round(100 / ey, 1) if ey and ey > 0 else None, "dy": round(mean("dy") or 0, 2), "om": r1(profit / sales * 100) if sales else None,
                      "ng": r1(grown("NetIncomeCommonStockholders", "NetIncomeCommonStockholders")), "rg": r1(grown("TotalRevenue", "TotalRevenue"))}}


def monitor_page(risk, cal, docs, paged=(), facts=None):
    """portfolio-monitor/: the reader's own brokers, read only (owner-approved mocks, 22 and 24 Dec 2026:
    docs/proposals/portfolio-brokers.html and portfolio-monitor-site.html). assets/monitor.js asks the Edge Function
    "monitor" (supabase/functions/monitor, docs/monitor.sql) for the holdings, and assets/monitor-files.js reads a
    broker's file in the browser; the function answers any signed-in reader. Linked from "Your account"; search engines are told to leave it, as it is empty without an account. facts: monitor_facts()."""
    from lab_data import WORLD
    data = pf_data(risk) or {"companies": [], "files": {}}
    last, isins = (risk or {}).get("_last") or {}, json.loads((ROOT / "data" / "isin.json").read_text(encoding="utf-8"))
    companies = []
    for c in data["companies"]:
        logo = None if co_slug(c["s"]) == "live" else co_logo(c["s"])
        # The last close; London's are in pence.
        px = last.get(c["s"])
        if px and c["u"] == "GBP" and c["s"].endswith(".L"):
            px /= 100
        companies.append(dict(c, d=CO_NAMES.get(c["s"]) or re.split(r" - |, ", co_short(c["n"]))[0], **({"g": logo.suffix[1:]} if logo else {}),
                              **({"p": round(px, 4)} if px else {}), **({"i": isins[c["s"]]} if c["s"] in isins else {}),
                              **({"x": 1} if paged and (c["s"] not in paged or co_slug(c["s"]) == "live") else {})))  # no page of its own
    today = cal_today().isoformat()
    reports = {}
    for e in sorted((cal.get("events") or {}).values(), key=lambda e: e["date"]):
        if e.get("kind") == "earnings" and e.get("ticker") and e["date"] >= today:
            reports.setdefault(e["ticker"], [e["date"], int(e.get("status") == "estimated")])
    # The economy's and the central banks' dates that matter most; monitor.js keeps those of the currencies held.
    region = {"US": "US", "Euro area": "EA", "UK": "UK"}
    econ = [[e["date"], e["title"], region[e["country"]], int("rate decision" in e["title"])]
            for e in sorted((cal.get("events") or {}).values(), key=lambda e: (e["date"], e.get("utc") or ""))
            if e.get("kind") == "macro" and e.get("imp") == "High" and e["country"] in region and e["date"] >= today and "press conference" not in e["title"]]
    coins, coin_file = coin_returns(risk)
    if coin_file:
        data["files"] = dict(data["files"], coins=coin_file)
    cfg = {"coins": coins, "econ": econ, "facts": facts, "yield": (risk or {}).get("_yield"),
           "companies": companies, "files": data["files"], "bench": PF_BENCH, "world": WORLD if risk and WORLD in risk["_extra"] else "",
           "asof": data.get("asof") or "", "rates": dict((risk or {}).get("_rates") or {}, USD=1),
           "reports": reports, "docs": [{"t": d["t"], "s": d["s"], "d": d["d"], "u": d["u"], **({"x": d["x"]} if d.get("x") else {})} for d in docs[:250]]}
    payload = json.dumps(cfg, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
    tabs = "".join(f'<button type="button" role="tab" id="pm-t-{k}" aria-controls="pane" aria-selected="{str(k == "overview").lower()}" data-v="{k}">{k.capitalize()}</button>'
                   for k in ("overview", "dividends", "risk", "calendar"))
    return shell("Portfolio monitor", "Your own portfolio beside Andra Markets' data. For information only, not investment advice.", f"""<main id="main" class="page dd pgtabs pf pm" data-pm data-base="../" data-live-api="{esc(PROFILE_API)}" data-league-api="{esc(SUPABASE_URL)}" data-league-key="{esc(SUPABASE_KEY)}">
  <div class="wrap dd__grid">
    <header class="page__head dd__head">
      <h1 class="page__title">Portfolio monitor</h1>
      <p class="lede" id="lede" role="status">Loading your portfolio.</p>
      <p class="note__meta" id="meta"></p>
      <p class="acts" id="acts" hidden><button type="button" class="lnk" id="re" hidden>Connect again</button><button type="button" class="lnk" id="up">Update</button><button type="button" class="lnk" id="hide">Hide amounts</button><button type="button" class="lnk" id="cn">Brokers</button></p>
    </header>
    <div class="dd__main">
      <div class="gate" id="gate"></div>
      <div id="app" hidden>
        <nav class="pg-tabs" id="tabs" role="tablist" aria-label="Sections of your portfolio">{tabs}</nav>
        <div id="pane" role="tabpanel"></div>
        <p class="note" id="note"></p>
      </div>
    </div>
  </div>
  <dialog id="dg" aria-labelledby="dt"><div class="dg" id="db"></div></dialog>
<script type="application/json" id="pm-data">{payload}</script>
</main>""",
                 home="../", base="../", path="portfolio-monitor/", scripts=("league-api.js", "live-core.js", "monitor-files.js", "monitor.js"),
                 index=False,
                 head=f'\n<link rel="stylesheet" href="../assets/monitor.css?v={ver("monitor.css")}">')


def account_page():
    """Sign in and the reader's account (account/, owner-approved mock, 2 Dec 2026): one screen
    in the homepage's language, a headline over the horizon of light (assets/horizon.js) and,
    signed out, one field. assets/account.js shows one of four screens: sign in, check your
    email, the account, and the question before deleting it. Kept out of search engines."""
    # each group goes straight to its map, as in the site header, not back to its screen on the homepage (owner, 7 Dec 2026)
    menu = "".join(f'<a href="../{GROUP_MAPS[key][0] if key in GROUP_MAPS else "#" + key}">{name}</a>' for key, name, _, _ in NAV_GROUPS)
    # "Your account" (owner-approved mock, 24 Dec 2026: docs/proposals/your-account-ribbon.html): everything the site
    # keeps for a reader, in two columns around a ribbon of light (assets/account-ribbon.js).
    def side(key, items):
        return f'<ul class="ya__col ya__col--{key}">' + "".join(f'<li><a class="ya__name" href="../{href}">{name}</a></li>' for name, href in items)
    things = (side("l", (("Your fund", "simulators/your-fund/"), ("Trading account", "simulators/trading-simulator/"), ("Leagues", "leagues/")))
              + '<li class="ya__last"><button class="ya__name" type="button" data-go="settings">Settings</button></li></ul>'
              + side("r", (("Interviews", "account/interviews/"), ("Applications", "application-tracker/"), ("CV", "cv-builder/"), ("Division", "division-test/"))) + "</ul>")
    year = dt.datetime.now(dt.timezone.utc).year
    # "Settings." (owner-approved mock, 9 Dec 2026: docs/proposals/account-settings.html): Profile, Sign-in, Privacy
    # and Your data, reached from "Settings" under the address; a reader who signs in with no public name yet is
    # taken to its Profile first ("Set up your profile.")
    return shell(
        title="Sign in: Andra Markets",
        desc="Sign in to your Andra Markets account, or create one.",
        body=f"""<canvas id="scene" aria-hidden="true"></canvas>
<header class="bar"><a class="brand" href="../" aria-label="Andra Markets, home"><img src="../assets/andra-mark-dark.png" alt="" width="140" height="160"><span>Andra Markets</span></a>
<nav class="nav" aria-label="Sections">{menu}<a href="../forum/">Forum</a></nav>{gear_menu("../", "account/")}<button class="menu-btn" id="menu-btn" type="button" aria-expanded="false" aria-controls="sheet">Menu</button></header>
<nav class="sheet" id="sheet" aria-label="Menu">{menu}<a href="../forum/">Forum</a><a href="../contact/">Contact us</a><a href="./">{ACCOUNT_WORDS}</a>{lang_row("langs sheet__langs")}</nav>
<main id="main">
<section class="sec sec--hero"><div class="sec__in acct" id="acct" data-api="{esc(SUPABASE_URL)}" data-key="{esc(SUPABASE_KEY)}">
<h1 tabindex="-1">Sign in.</h1>
<div data-view="signin"><form class="acct-form" data-form="signin" novalidate>
<input class="acct-field" type="email" name="email" placeholder="Email" aria-label="Email" autocomplete="username" autocapitalize="none" spellcheck="false" required>
<input class="acct-field" type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="current-password" required>
<button class="go" type="submit">Sign in{HOME_ARROW}</button></form>
<p class="acct-note" role="status"></p>
<p class="acct-row"><button class="acct-quiet" type="button" data-go="create">Create an account</button><button class="acct-quiet" type="button" data-go="forgot">Forgot your password?</button></p>
<noscript><p class="acct-note">Signing in needs JavaScript.</p></noscript></div>
<div data-view="create" hidden><form class="acct-form" data-form="create" novalidate>
<input class="acct-field" type="email" name="email" placeholder="Email" aria-label="Email" autocomplete="username" autocapitalize="none" spellcheck="false" required>
<input class="acct-field" type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="new-password" minlength="8" required>
<button class="go" type="submit">Create account{HOME_ARROW}</button></form>
<p class="acct-note" role="status">At least 8 characters.</p>
<p class="acct-note acct-note--law">Your email is used only for your account. <a href="../privacy/#account">Privacy and cookies</a></p>
<p class="acct-row"><button class="acct-quiet" type="button" data-go="signin">I already have an account</button></p></div>
<div data-view="forgot" hidden><form class="acct-form" data-form="forgot" novalidate>
<input class="acct-field" type="email" name="email" placeholder="Email" aria-label="Email" autocomplete="username" autocapitalize="none" spellcheck="false" required>
<button class="go" type="submit">Send the link{HOME_ARROW}</button></form>
<p class="acct-note" role="status">We email you a link to choose a new one.</p>
<p class="acct-row"><button class="acct-quiet" type="button" data-go="signin">Back to sign in</button></p></div>
<div data-view="sent" hidden><p class="acct-copy">We sent a link to <span data-email></span>. <span data-why></span></p>
<button class="go" type="button" data-act="again">Send it again{HOME_ARROW}</button>
<p class="acct-note" role="status"></p>
<p class="acct-row"><button class="acct-quiet" type="button" data-go="signin">Back to sign in</button></p></div>
<div data-view="newpw" hidden><form class="acct-form" data-form="newpw" novalidate>
<input class="acct-field" type="password" name="password" placeholder="New password" aria-label="New password" autocomplete="new-password" minlength="8" required>
<button class="go" type="submit">Save it{HOME_ARROW}</button></form>
<p class="acct-note" role="status">At least 8 characters.</p></div>
<div data-view="account" hidden><p class="ya__who"><span data-email translate="no"></span><button type="button" data-act="out">Sign out</button></p>
<canvas class="ya__ribbon" id="ya-ribbon" aria-hidden="true"></canvas>
<nav class="ya" aria-label="Your account"><ul class="ya__col ya__col--c"><li><a class="ya__name" href="../portfolio-monitor/">Portfolio monitor</a></li></ul>{things}</nav></div>
<div data-view="settings" hidden>
<div class="acct-parts" role="group" aria-label="Settings" data-parts><button type="button" data-part="profile" aria-pressed="true">Profile</button><button type="button" data-part="signin" aria-pressed="false">Sign-in</button><button type="button" data-part="privacy" aria-pressed="false">Privacy</button><button type="button" data-part="data" aria-pressed="false">Your data</button></div>
<section class="acct-pc" data-part-view="profile"><form data-form="profile" novalidate>
<div class="acct-who"><button type="button" class="acct-pic" data-act="photo" aria-label="Change photo"><span class="acct-av" data-av></span></button>
<div><input class="acct-f acct-name" name="handle" maxlength="20" placeholder="Public name" aria-label="Public name" autocomplete="off" autocapitalize="none" spellcheck="false">
<p class="acct-small"><span data-meta></span><button type="button" data-act="nophoto" hidden>Remove photo</button></p></div></div>
<input type="file" accept="image/jpeg,image/png,image/webp" data-file hidden>
<div class="acct-set"><label class="acct-lab" for="acct-hl">Headline <b data-count="headline">0 / 80</b></label><input class="acct-f" id="acct-hl" name="headline" maxlength="80" autocomplete="off"></div>
<div class="acct-two"><div class="acct-set"><label class="acct-lab" for="acct-org">Studying or working at</label><input class="acct-f" id="acct-org" name="org" maxlength="60" autocomplete="organization"></div>
<div class="acct-set"><label class="acct-lab" for="acct-city">Based in</label><input class="acct-f" id="acct-city" name="city" maxlength="60" autocomplete="address-level2"></div></div>
<div class="acct-two"><div class="acct-set"><label class="acct-lab" for="acct-aim">Aiming for</label><select class="acct-f" id="acct-aim" name="aim"><option value="0">Not said</option><option value="1">Investment banking</option><option value="2">Sales and trading</option><option value="3">Asset management and research</option><option value="4">Quant</option><option value="5">Hedge funds</option></select></div>
<div class="acct-set"><label class="acct-lab" for="acct-stage">Where you are</label><select class="acct-f" id="acct-stage" name="stage"><option value="0">Not said</option><option value="1">Student</option><option value="2">Intern</option><option value="3">Analyst or associate</option><option value="4">Changing career</option><option value="5">Here for the markets</option></select></div></div>
<div class="acct-set"><label class="acct-lab" for="acct-bio">About you <b data-count="bio">0 / 500</b></label><textarea class="acct-f" id="acct-bio" name="bio" rows="3" maxlength="500"></textarea></div>
<div class="acct-set"><label class="acct-lab" for="acct-ln">LinkedIn</label><input class="acct-f" id="acct-ln" name="linkedin" inputmode="url" placeholder="linkedin.com/in/your-name" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
<div class="acct-acts"><button class="go" type="submit">Save{HOME_ARROW}</button><button class="acct-quiet" type="button" data-go="account" data-back>Back to your account</button></div>
<p class="acct-note" role="status" data-note="profile"></p></form>
<div class="acct-see" aria-label="How others see you"><h2>In the forum</h2>
<div class="acct-m"><span class="acct-av" data-see="av"></span><div class="acct-b"><p><b data-see="name"></b><span data-see="div"></span></p>Watch the two-year more than the ten-year.<span class="acct-time">16:20</span></div></div>
<h2>Your card</h2>
<div class="acct-crd"><div class="acct-who"><span class="acct-av" data-see="av2"></span><div><h3 data-see="name2"></h3><p data-see="meta"></p></div></div>
<p class="acct-crd__hl" data-see="hl"></p><p class="acct-crd__at" data-see="at"></p><p class="acct-crd__bio" data-see="bio"></p><p class="acct-crd__ln" data-see="ln">LinkedIn →</p>
<dl><div><dt>Messages</dt><dd data-see="msgs">0</dd></div><div><dt>Reactions</dt><dd data-see="rx">0</dd></div><div><dt>Division</dt><dd data-see="d">–</dd></div></dl></div></div></section>
<section class="acct-rows" data-part-view="signin" hidden><ul>
<li><div><b>Email</b><span data-email></span></div><button type="button" class="acct-act" data-open="email" aria-expanded="false">Change</button>
<form class="acct-open" data-form="email" novalidate hidden><div><label class="acct-lab" for="acct-ne">New email</label><input class="acct-f" id="acct-ne" type="email" name="email" autocomplete="email" autocapitalize="none" spellcheck="false" required></div>
<div><label class="acct-lab" for="acct-ep">Your password</label><input class="acct-f" id="acct-ep" type="password" name="password" autocomplete="current-password" required></div>
<button class="go" type="submit">Send the link{HOME_ARROW}</button><p class="acct-small">We send a link to the new address. It replaces the old one once you open it.</p></form></li>
<li><div><b>Password</b><span>Choose a new one. You stay signed in here.</span></div><button type="button" class="acct-act" data-open="password" aria-expanded="false">Change</button>
<form class="acct-open" data-form="password" novalidate hidden><div><label class="acct-lab" for="acct-op">Your password</label><input class="acct-f" id="acct-op" type="password" name="password" autocomplete="current-password" required></div>
<div><label class="acct-lab" for="acct-np">New password</label><input class="acct-f" id="acct-np" type="password" name="next" autocomplete="new-password" minlength="8" required></div>
<button class="go" type="submit">Save it{HOME_ARROW}</button><p class="acct-small">At least 8 characters.</p></form></li>
<li><div><b>Where you are signed in</b><span>This browser, and any other where you signed in.</span></div><button type="button" class="acct-act" data-act="outall">Sign out everywhere</button></li>
<li><div><b>Sign out</b><span>Of this browser only.</span></div><button type="button" class="acct-act" data-act="out">Sign out</button></li>
<li><div><b>Delete your account</b><span>The account, your profile and everything kept with it, for good.</span></div><button type="button" class="acct-act" data-go="delete">Delete</button></li>
</ul><p class="acct-note" role="status" data-note="signin"></p></section>
<section class="acct-rows" data-part-view="privacy" hidden><ul>
<li><div><b>Who can see your card</b><span>Your photo and name always show beside your messages.</span></div><span class="acct-sw" role="group" data-key="signed"><button type="button" data-val="1" aria-pressed="false">Everyone</button><button type="button" data-val="0" aria-pressed="false">Signed-in readers</button></span></li>
<li><div><b>Show me in Here now</b><span>Your name in the forum&rsquo;s list while you have it open.</span></div><span class="acct-sw" role="group" data-key="here"><button type="button" data-val="1" aria-pressed="false">On</button><button type="button" data-val="0" aria-pressed="false">Off</button></span></li>
<li><div><b>League record on my card</b><span>The link to your division, scores and sessions.</span></div><span class="acct-sw" role="group" data-key="league"><button type="button" data-val="1" aria-pressed="false">On</button><button type="button" data-val="0" aria-pressed="false">Off</button></span></li>
<li><div><b>Division test on my card</b><span data-dv>Take the test to have a result to show.</span></div><span class="acct-sw" role="group" data-key="division"><button type="button" data-val="1" aria-pressed="false">On</button><button type="button" data-val="0" aria-pressed="false">Off</button></span></li>
<li><div><b>Best interview on my card</b><span data-iv>Finish a mock interview to have a score to show.</span></div><span class="acct-sw" role="group" data-key="interview"><button type="button" data-val="1" aria-pressed="false">On</button><button type="button" data-val="0" aria-pressed="false">Off</button></span></li>
</ul><p class="acct-note" role="status" data-note="privacy"></p></section>
<section class="acct-rows" data-part-view="data" hidden><p class="acct-lede">Everything Andra Markets keeps with your account, in one file you can open or keep.</p><ul>
<li><div><b>Profile</b><span>Photo, name, headline, description and link.</span></div><span class="acct-num" data-n="profile">1</span></li>
<li><div><b>Forum</b><span>Your messages and reactions.</span></div><span class="acct-num" data-n="forum">0</span></li>
<li><div><b>Leagues</b><span>Your sessions and scores.</span></div><span class="acct-num" data-n="sessions">0</span></li>
<li><div><b>Interviews</b><span>Your mock interview reports.</span></div><span class="acct-num" data-n="interviews">0</span></li>
<li><div><b>Portfolio monitor</b><span>Your brokers, wallets and holdings. Never a broker&rsquo;s key.</span></div><span class="acct-num" data-n="monitor">0</span></li>
<li><div><b>Division test</b><span>Your result and answers.</span></div><span class="acct-num" data-n="division">0</span></li>
</ul><div class="acct-acts"><button class="go" type="button" data-act="export">Download your data{HOME_ARROW}</button><span class="acct-small">A JSON file, made in your browser. Nothing is emailed.</span></div>
<p class="acct-note" role="status" data-note="data"></p></section>
</div>
<div data-view="setup" hidden><div class="acct-up">
<div class="acct-bar" data-bar aria-hidden="true"><b></b><b></b><b></b><b></b><i></i></div>
<p class="acct-count" data-count-step></p>
<section data-step="1"><p class="acct-say">The name the forum will know you by, and a photo if you like.</p>
<div class="acct-face"><button type="button" class="acct-pic" data-up="photo" aria-label="Choose a photo"><span class="acct-av" data-up-av></span></button>
<input class="acct-f acct-name" data-up-f="handle" maxlength="20" placeholder="Public name" aria-label="Public name" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
<p class="acct-small">3 to 20 letters, numbers, dots or underscores</p></section>
<section data-step="2" hidden><p class="acct-say">So others know who they are talking to.</p>
<div class="acct-two"><div><label class="acct-lab" for="acct-up-org">Studying or working at</label><input class="acct-f" id="acct-up-org" data-up-f="org" maxlength="60" autocomplete="organization"></div>
<div><label class="acct-lab" for="acct-up-city">Based in</label><input class="acct-f" id="acct-up-city" data-up-f="city" maxlength="60" autocomplete="address-level2"></div></div>
<p class="acct-plab">Where you are</p><div class="acct-pick" role="group" aria-label="Where you are" data-pick="stage"><button type="button" data-val="1" aria-pressed="false">Student</button><button type="button" data-val="2" aria-pressed="false">Intern</button><button type="button" data-val="3" aria-pressed="false">Analyst or associate</button><button type="button" data-val="4" aria-pressed="false">Changing career</button><button type="button" data-val="5" aria-pressed="false">Here for the markets</button></div></section>
<section data-step="3" hidden><p class="acct-say">Choose one. You can change it whenever you like.</p><div class="acct-pick" role="group" aria-label="What you are aiming for" data-pick="aim"><button type="button" data-val="1" aria-pressed="false">Investment banking</button><button type="button" data-val="2" aria-pressed="false">Sales and trading</button><button type="button" data-val="3" aria-pressed="false">Asset management and research</button><button type="button" data-val="4" aria-pressed="false">Quant</button><button type="button" data-val="5" aria-pressed="false">Hedge funds</button></div></section>
<section data-step="4" hidden><p class="acct-say">A line for your card, and more if you want to.</p>
<div><label class="acct-lab" for="acct-up-hl">Headline <b data-up-n="headline">0 / 80</b></label><input class="acct-f" id="acct-up-hl" data-up-f="headline" maxlength="80" autocomplete="off"></div>
<div class="acct-set"><label class="acct-lab" for="acct-up-bio">About you <b data-up-n="bio">0 / 500</b></label><textarea class="acct-f" id="acct-up-bio" data-up-f="bio" rows="2" maxlength="500" placeholder="What you follow, what you are learning"></textarea></div>
<div class="acct-set"><label class="acct-lab" for="acct-up-ln">LinkedIn</label><input class="acct-f" id="acct-up-ln" data-up-f="linkedin" maxlength="200" placeholder="linkedin.com/in/your-name" autocomplete="off" autocapitalize="none" spellcheck="false" inputmode="url"></div></section>
<section data-step="5" hidden><p class="acct-say">This is how the forum will show you.</p>
<div class="acct-done"><div class="acct-done__who"><span class="acct-av" data-up-av></span><div><h2 data-up-see="name"></h2><p data-up-see="meta"></p></div></div>
<p class="acct-done__hl" data-up-see="hl"></p><p class="acct-done__at" data-up-see="at"></p><p class="acct-done__bio" data-up-see="bio"></p></div></section>
<div class="acct-steps"><button type="button" class="acct-quiet" data-up="back">Back</button><button type="button" class="go" data-up="go"><span data-up-go>Continue</span>{HOME_ARROW}</button><button type="button" class="acct-quiet" data-up="skip">Skip</button></div>
<p class="acct-note" data-note="setup" role="status"></p>
</div></div>
<div data-view="delete" hidden><p class="acct-copy">Your account and its email address are removed for good. What you keep in this browser stays here.</p>
<button class="go" type="button" data-act="delete">Delete it{HOME_ARROW}</button>
<p class="acct-note" role="status"></p>
<p class="acct-row"><button class="acct-quiet" type="button" data-go="account">Keep it</button></p></div>
</div>
<footer class="foot"><span>&copy; {year} Andra Markets</span><span><button type="button" id="acct-del" hidden>Delete my account &middot;&nbsp;</button><a href="../privacy/">Privacy and cookies</a> &middot; <a href="../privacy/#storage" data-ck-open>Cookie settings</a></span>{lang_row("langs foot__langs")}</footer></section>
</main>""",
        home="../", base="../", path="account/", scripts=("space.js", "horizon.js", "account-ribbon.js", "account.js"),
        nav=False, footer=False, scene=False, index=False, bare=("home.css", "account.css"),
        head=f'\n<script>{ACCOUNT_BOOT}</script>\n<style>{HOME_VT}</style>')


def contact_page():
    """Contact us (contact/, owner-approved mock, 8 Nov 2026): the email address and the
    social channels as a ruled list, one row each. The email row opens the visitor's mail app
    and has a Copy address button (site.js; hidden without JavaScript, since it needs it); the
    channels open in a new place, so they carry the arrow up and to the right."""
    def row(href, icon_name, name, addr, end, rel=""):
        return (f'<li><a class="contact__link" href="{href}"{rel}>'
                f'<svg class="icon contact__icon" aria-hidden="true"><use href="#i-{icon_name}"/></svg>'
                f'<span class="contact__name">{name}</span><span class="contact__addr">{addr}</span>{end}</a>')
    arrow = '<svg class="icon contact__arrow" aria-hidden="true"><use href="#i-arrow-up-right"/></svg>'
    copy = (f'<div class="contact__copy" hidden>'
            f'<button class="btn btn--sm btn--ghost" type="button" data-copy="{CONTACT_EMAIL}"><span class="swap">'
            f'<span class="swap__a">Copy<span class="contact__long">&nbsp;address</span></span>'
            f'<span class="swap__b" aria-hidden="true">{icon("check")}Copied</span></span></button>'
            f'<p class="visually-hidden" role="status" aria-live="polite"></p></div>')
    # how each channel's address reads under its name: the TikTok handle, else the address
    # without its scheme and www (linkedin.com/company/andramarkets)
    def handle(url):
        m = re.search(r"tiktok\.com/(@[^/?#]+)", url)
        return m.group(1) if m else re.sub(r"^https?://(www\.)?", "", url).rstrip("/")
    rows = [row(f"mailto:{CONTACT_EMAIL}", "envelope-simple", "Email", CONTACT_EMAIL, "") + copy + "</li>"]
    rows += [row(url, icon_name, label, handle(url), arrow, ' rel="me"') + "</li>"
             for label, url, icon_name in SOCIALS if url]
    channels = " and ".join(label for label, url, _ in SOCIALS if url)
    body = f"""<main id="main" class="page contact">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Contact us</h1>
      <p class="lede">Questions, corrections or ideas for Andra Markets: write to us, or follow the research on {channels}.</p>
    </header>
    <div class="page__body">
      <ul class="contact__list">{"".join(rows)}</ul>
      <p class="contact__note">Andra Markets does not give personal investment advice: see the <a href="../legal/">legal notice</a>.</p>
    </div>
  </div>
</main>"""
    return shell(title="Contact us: Andra Markets",
                 desc=f"Write to Andra Markets at {CONTACT_EMAIL}, or follow the research on {channels}.",
                 body=body, home="../", base="../", path="contact/")


# Report side panel: the session in numbers -----------------------------------

KPIS = [("S&amp;P 500", "spx", 2), ("Nasdaq 100", "ndx", 2), ("US 10Y yield", "ust10y", 2),
        ("VIX", "vix", 2)]
TENOR_YEARS = {"ust1m": 1 / 12, "ust3m": 0.25, "ust6m": 0.5, "ust1y": 1, "ust2y": 2, "ust3y": 3,
               "ust5y": 5, "ust7y": 7, "ust10y": 10, "ust20y": 20, "ust30y": 30}
TENOR_LABEL = {"ust3m": "3M", "ust1y": "1Y", "ust2y": "2Y", "ust5y": "5Y", "ust10y": "10Y", "ust30y": "30Y"}


def prev_session(day):
    d = day - dt.timedelta(days=1)
    for _ in range(10):
        if nyse.is_trading_day(d) is not False:
            return d
        d -= dt.timedelta(days=1)
    return d


def real_svg(w, h, body, label):
    return f'<svg class="chart" viewBox="0 0 {w} {h}" role="img" aria-label="{esc(label)}">{body}</svg>'


def bar_chart(rows, label):
    """Diverging horizontal bars for (name, change %, close) rows, largest gain first."""
    rows = sorted(rows, key=lambda r: r[1], reverse=True)
    W, row, top = 300, 19, 2
    H = top + row * len(rows) + 2
    x0, half = 186, 64
    span = max(abs(r[1]) for r in rows) or 1
    # The figures sit right-aligned at W and a rising bar runs towards its own. A figure is
    # about 7.65 units a character (12px tabular digits in Schibsted Grotesk; the fallback
    # fonts are narrower), so one with two whole digits (+21.76%, 54 units) is wider than the
    # 50 the track leaves and its bar ran under it. Where a figure needs the room, the track
    # shortens on both sides (every bar keeps the same scale) so each rising bar stops at
    # least 4 units short of its figure, the gap the narrower figures already had.
    for _, chg, _ in rows:
        if chg > 0:
            room = W - 4 - 7.65 * len(signed(chg, 2, "%")) - x0
            half = min(half, room * span / chg)
    body = f'<line class="ref" x1="{x0}" x2="{x0}" y1="0" y2="{H}"/>'
    for i, (name, chg, last) in enumerate(rows):
        y = top + i * row
        wbar = max(1.0, half * abs(chg) / span)
        x = x0 if chg >= 0 else x0 - wbar
        tip = f"{name}: {signed(chg, 2, '%')}" + (f", close {last:,.2f}" if last is not None else "")
        body += (f'<g><title>{esc(tip)}</title>'
                 f'<text class="chart__label" x="0" y="{y + 13}">{esc(name)}</text>'
                 f'<rect class="{"up" if chg >= 0 else "down"}" x="{x:.1f}" y="{y + 4.5}" width="{wbar:.1f}" height="10"/>'
                 f'<text class="chart__value {move_class(signed(chg, 2, "%"))}" x="{W}" y="{y + 13}" text-anchor="end">{signed(chg, 2, "%")}</text></g>')
    aria = f"{label}, change at the close: " + ", ".join(f"{n} {signed(c, 2, '%')}" for n, c, _ in rows)
    return real_svg(W, H, body, aria)


def moves_rows(rec):
    rows = []
    for label, key, _ in TAPE:
        c = (rec.get("closes") or {}).get(key) or {}
        if key in RATES or c.get("chg") is None or c.get("last") is None or c.get("stale"):
            continue
        rows.append((html.unescape(label), c["chg"], c["last"]))
    return rows


def curve_chart(rec, d):
    """Treasury curve at its latest close against the session before."""
    curve = [c for c in ((rec.get("charts") or {}).get("curve") or [])
             if c.get("key") in TENOR_YEARS and c.get("last") is not None and c.get("chg") is not None]
    if len(curve) < 4:
        return "", ""
    stale = any(c.get("stale") for c in curve)
    close = prev_session(d) if stale else d
    before = prev_session(close)
    now = [(TENOR_YEARS[c["key"]], c["last"], c["key"]) for c in curve]
    then = [(t, last - c["chg"] / 100) for (t, last, _), c in zip(now, curve)]
    W, H, left, right, top, bottom = 300, 128, 40, 8, 6, 18
    ys = [v for _, v, _ in now] + [v for _, v in then]
    lo, hi = min(ys), max(ys)
    pad = max((hi - lo) * 0.12, 0.05)
    lo, hi = lo - pad, hi + pad
    X = lambda t: left + (W - left - right) * math.sqrt(t) / math.sqrt(30)
    Y = lambda v: top + (H - top - bottom) * (1 - (v - lo) / (hi - lo))
    body = ""
    for k in range(3):
        v = lo + (hi - lo) * (k + 0.5) / 3
        body += (f'<line class="grid-line" x1="{left}" x2="{W - right}" y1="{Y(v):.1f}" y2="{Y(v):.1f}"/>'
                 f'<text class="chart__label" x="0" y="{Y(v) + 4:.1f}">{v:.2f}%</text>')
    for t, _, key in now:
        if key in TENOR_LABEL:
            body += f'<text class="chart__label" x="{X(t):.1f}" y="{H - 3}" text-anchor="middle">{TENOR_LABEL[key]}</text>'
    path = lambda pts: "M" + " L".join(f"{X(t):.1f} {Y(v):.1f}" for t, v in pts)
    body += f'<path class="dash" d="{path(then)}"/><path class="line" d="{path([(t, v) for t, v, _ in now])}"/>'
    body += "".join(f'<circle class="dot" cx="{X(t):.1f}" cy="{Y(v):.1f}" r="2.5"><title>{c["tenor"]}: {v:.2f}%, {signed(c["chg"], 0, "bp")}</title></circle>'
                    for (t, v, _), c in zip(now, curve))
    two, ten = next((c for c in curve if c["key"] == "ust2y"), None), next((c for c in curve if c["key"] == "ust10y"), None)
    label = f"US Treasury yield curve at the close of {day_med(close)}, against {day_med(before)}"
    if two and ten:
        label += f": 2-year {two['last']:.2f}% ({signed(two['chg'], 0, 'bp')}), 10-year {ten['last']:.2f}% ({signed(ten['chg'], 0, 'bp')})"
    key = (f'<p class="key"><span><i class="k-solid"></i>{close.day} {close:%b}</span>'
           f'<span><i class="k-dash"></i>{before.day} {before:%b}</span></p>')
    src = f"FRED, close of {day_med(close)}"
    if stale:
        src += ", the latest published curve"
    return real_svg(W, H, body, label) + key, src + "."


# Section -> margin chart: (title, rows key in charts.bars or a special, source).
MARGIN = {
    "takeaways": ("The day's moves", "moves", "Yahoo Finance, change at the close"),
    "desk_view": ("Biggest gainers and losers", "movers",
                  "Andra Markets watchlist of US large caps; Yahoo Finance, change at the close"),
    "equities": ("S&amp;P 500 sectors", "sectors", "Sector ETFs, Yahoo Finance, change at the close"),
    "rates": ("Treasury yield curve", "curve", ""),
    "credit": ("Credit proxies", "credit", "Listed ETFs as proxies for each segment; Yahoo Finance, change at the close"),
    "fx": ("Currencies", "fx", "Yahoo Finance, change at the New York close. A rise in USD/xxx is a stronger dollar"),
    "commodities": ("Commodities", "commodities", "Front-month futures, Yahoo Finance, change at the close"),
    "volatility": ("Volatility indices", "volatility", "Yahoo Finance, change at the close"),
    "digital": ("Digital assets", "digital", "Yahoo Finance, change to the New York close"),
    "international": ("Global equity indices", "international", "Yahoo Finance, change at each local close"),
}


def margin_chart(field, rec, send=None):
    """The chart beside a section, or "" when the note has no data for it. send: the path to forum/, for a quiet
    "Send to the forum" under the chart (owner, 6 Dec 2026: docs/proposals/forum-charts.html); data-fc names the
    chart, so the forum can draw it from this page."""
    if field not in MARGIN:
        return ""
    title, what, src = MARGIN[field]
    d, ch = rec["day"], rec.get("charts") or {}
    left_out = 0
    if what == "curve":
        svg, src = curve_chart(rec, d)
        if not svg:
            return ""
        return (f'<figure class="report__margin" data-fc="{field}"><h3>{title}</h3>{svg}<figcaption class="report__src">{src}</figcaption>'
                f'{forum_send(send, rec, field)}</figure>')
    if what == "moves":
        rows = moves_rows(rec)
    elif what == "movers":
        mv = ch.get("movers") or {}
        seen, rows = set(), []
        for name, chg in (mv.get("leaders") or []) + (mv.get("laggards") or []):
            if name not in seen and chg is not None:
                seen.add(name)
                rows.append((name, chg, None))
    else:
        block = (ch.get("bars") or {}).get(what) or {}
        rows = [(n, c, last) for n, last, c in block.get("rows") or []]
        left_out = block.get("left_out") or 0
    if len(rows) < 3:
        return ""
    note = f" {left_out} without a print that day left out." if left_out else ""
    return (f'<figure class="report__margin" data-fc="{field}"><h3>{title}</h3>{bar_chart(rows, html.unescape(title))}'
            f'<figcaption class="report__src">{src}, {day_med(d)}.{note}</figcaption>{forum_send(send, rec, field)}</figure>')


def forum_send(send, rec, field):
    return f'<a class="fc-send" href="{send}?chart={rec["date"]}.{field}">Send to the forum →</a>' if send else ""


def forum_notes(notes):
    """The close notes whose charts the forum can send, newest first: [date, [fields]]."""
    out = []
    for rec in sorted(notes, key=lambda r: r["date"], reverse=True):
        fields = [f for f in MARGIN if margin_chart(f, rec)]
        if fields:
            out.append([rec["date"], fields])
    return out


def side_panel(rec):
    d = rec["day"]
    closes, ch = rec.get("closes") or {}, rec.get("charts") or {}
    items = []
    for label, key, dec in KPIS:
        c = closes.get(key) or {}
        if c.get("last") is None:
            continue
        if key in RATES:
            level = f"{c['last']:.{dec}f}%"
            change = "Prior close" if c.get("stale") else (signed(c["chg"], 0, "bp") if c.get("chg") is not None else "n/a")
        else:
            level = f"{c['last']:,.{dec}f}"
            change = signed(c["chg"], 2, "%") if c.get("chg") is not None else "n/a"
        items.append((label, level, change))
    risk, br = ch.get("risk") or {}, ch.get("breadth") or {}
    if risk.get("score") is not None:
        items.append(("Risk score", f"{risk['score']:+.2f}".replace("-", MINUS), esc(risk.get("label") or "")))
    if br.get("advancers") is not None and br.get("decliners") is not None:
        items.append(("Breadth", f"{br['advancers']} / {br['decliners']}", "up / down"))
    if not items:
        return ""
    kpis = "".join(f'<li class="kpi__item"><span class="kpi__name">{n}</span>'
                   f'<span class="kpi__level">{lv}</span><span class="kpi__chg">{mv(chg)}</span></li>' for n, lv, chg in items)
    return (f'<aside class="report__side" aria-labelledby="side-title">'
            f'<h2 class="report__side-title" id="side-title">The session in numbers</h2>'
            f'<ul class="kpi">{kpis}</ul>'
            f'<p class="report__src">Close and daily change, {day_med(d)}. Yahoo Finance, FRED; '
            f'risk score and breadth by Andra Markets.</p></aside>')


AI_DRAFTED = ('The text was drafted with a language model from that fact pack; the '
              '<a href="../../methodology/">methodology</a> explains how.')


def report(rec, newer, older, cal):
    n = rec["note"]
    d = rec["day"]
    meta = f'<time datetime="{rec["date"]}">{day_long(d)}</time>'
    if rec.get("edition"):
        meta += f'<span>Edition {esc(rec["edition"])}</span>'
    meta += f"<span>{read_minutes(rec)} min read</span>" + IN_ENGLISH
    sections = ""
    for field, heading in SECTIONS:
        v = n.get(field)
        # the chart's description lists the session's own moves: daily content, kept in English
        chart = margin_chart(field, rec, "../../forum/").replace("<svg ", '<svg translate="no" ')
        if not v and not chart:
            continue
        sid = f"s-{field.replace('_', '-')}"
        if not v:
            # The chart has data but the note has no text here (quantitative mode).
            content = "<p>No commentary for this section in this edition.</p>"
        elif isinstance(v, list):
            content = '<ol class="ruled" translate="no">' + "".join(f"<li>{esc(t)}</li>" for t in v) + "</ol>"
        else:
            # the note's text stays in English in every language (owner, 11 Dec 2026)
            content = paragraphs(v).replace("<p>", '<p translate="no">')
        sections += f'\n      <section aria-labelledby="{sid}"><h2 id="{sid}">{heading}</h2>{content}</section>'
        sections += chart
    checked = "Every figure in this note was checked against the session's verified fact pack."
    if rec.get("figure_check") == "failed":
        checked = ("This edition did not fully pass the automated figure check against the "
                   "session's verified fact pack. It was reviewed before publication.")
    # Machine-drafted text published to inform the public says so where it is read
    # (EU AI Act, Article 50(4), applicable since 2 August 2026).
    sources = (f'<section aria-labelledby="s-sources"><h2 id="s-sources">Sources</h2>'
               f"<p>Levels at the official close from Yahoo Finance; the Treasury curve, breakevens and real "
               f"yields from FRED. {checked} {AI_DRAFTED}</p><p>For information only. Not investment advice.</p></section>")
    pager = ""
    if older:
        pager += f'<a class="link" href="../{older["date"]}/">Previous note, {day_med(older["day"])} {icon("arrow-right")}</a>'
    if newer:
        pager += f'<a class="link" href="../{newer["date"]}/">Next note, {day_med(newer["day"])} {icon("arrow-right")}</a>'
    session = calendar_link(cal, d)
    if session:
        pager += f'<a class="link" href="../../{session}">The calendar for this session {icon("arrow-right")}</a>'
    pager += f'<a class="link" href="../">All notes {icon("arrow-right")}</a>'
    pager += f'<a class="link" href="../../research/">Research Library {icon("arrow-right")}</a>'
    standfirst = " ".join(n.get("standfirst", "").split())
    body = f"""<main id="main" class="page report">
  <div class="wrap">
    <article class="report__grid">
      <header class="page__head">
        <h1 class="page__title report__title" translate="no">{esc(n["headline"])}</h1>
        {f'<p class="lede" translate="no">{esc(standfirst)}</p>' if standfirst else ""}
        <p class="note__meta">{meta}</p>
        {share_row("note")}
      </header>
      {side_panel(rec)}
      <div class="page__body">{sections}
      {sources}
      </div>
    </article>
    <nav class="report__pager" aria-label="More close notes">{pager}</nav>
  </div>
</main>"""
    og_path = f"reports/{rec['date']}/og.jpg" if rec.get("og") else None
    return shell(
        title=f"{esc(n['headline'])}: Andra Markets close note, {day_med(d)}",
        desc=esc(standfirst or f"The Andra Markets close note for {day_long(d)}."),
        body=body,
        home="../../",
        base="../../",
        path=f"reports/{rec['date']}/",
        daily=True,
        published=note_published(rec),
        ld=ld_article(n["headline"], standfirst or f"The Andra Markets close note for {day_long(d)}.",
                      note_published(rec), f"reports/{rec['date']}/", og_path),
        og=(og_path, f"The Andra Markets close note for {day_med(d)}: {esc(n['headline'])}") if rec.get("og") else None,
    )


def note_published(rec):
    """When a note went out: its agent run's time (UTC), else its session date."""
    t = (rec.get("source") or {}).get("created_at") or ""
    return t if re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", t) else rec["date"]


def ld_article(headline, desc, published, path, image=None):
    art = {"@context": "https://schema.org", "@type": "Article", "headline": headline,
           "description": desc, "datePublished": published, "dateModified": published,
           "inLanguage": "en", "author": ld_org(), "publisher": ld_org()}
    if SITE_URL:
        art.update(mainEntityOfPage=abs_url(path), url=abs_url(path), image=abs_url(image or OG_DEFAULT))
    return art


def note_share_image(rec):
    """Writes the note's share image (tools/og_note.py, owner-approved 31 Oct 2026) to
    reports/<date>/og.jpg. False without Pillow or on a failure: the page then shares
    assets/og-image.png."""
    try:
        import og_note
        og_note.render(rec, REPORTS / rec["date"] / "og.jpg")
        return True
    except Exception as e:  # noqa: BLE001  (a share image never stops the build)
        global OG_WARNED
        if not OG_WARNED:
            print(f"note share images skipped ({type(e).__name__}: {e}); the pages share assets/og-image.png")
            OG_WARNED = True
        return False


OG_WARNED = False


# FX -----------------------------------------------------------------------------
#
# Read from .cache/fx/fx.json, written at deploy time by tools/fx_data.py: the
# agent's daily FX analyses that pass every check, and the market table.

FX_DATA = ROOT / ".cache" / "fx" / "fx.json"
FX_GROUPS = [("dollar", "The dollar"), ("major", "G10 majors"), ("emea", "Europe, the Middle East and Africa"),
             ("asia", "Asia"), ("latam", "Latin America"), ("em", "Emerging markets")]


def load_fx():
    try:
        fx = json.loads(FX_DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    for a in (fx.get("analyses") or {}).values():
        a["day"] = dt.date.fromisoformat(a["date"])
    return fx


def fx_level(v, dec):
    return f"{v:,.{dec}f}" if v is not None else "n/a"


def fx_move(v):
    return mv(signed(v, 2, "%")) if v is not None else '<span class="wm-na">n/a</span>'


def fx_table(rows, caption, policy=False):
    """Pairs grouped as the dollar, the G10 majors and three regions: level and
    moves as each pair is quoted, signed and coloured as rises and falls."""
    body = ""
    for g, title in FX_GROUPS:
        part = [r for r in rows if r.get("group") == g]
        if not part:
            continue
        body += f'<tbody><tr class="fx-tab__group"><th scope="rowgroup" colspan="{7 if policy else 6}">{title}</th></tr>'
        for r in part:
            pol = r.get("policy")
            pol_cell = ""
            if policy:
                pol_cell = (f'<td class="num" data-label="Policy rate">{pol["rate"]:.2f}%'
                            f'<span>{esc(pol["short"])}, {signed(pol["vs_fed_bp"], 0, "bp")} vs Fed</span></td>'
                            if pol and pol.get("vs_fed_bp") is not None else '<td class="num" data-label="Policy rate"><span class="wm-na">n/a</span></td>')
            body += (f'<tr id="fx-row-{esc(r.get("key") or "")}"><th scope="row">{esc(r["name"])}<span>{esc(r.get("quote") or "")}</span></th>'
                     f'<td class="num" data-label="Last">{fx_level(r.get("last"), r.get("dec", 4))}</td>'
                     f'<td class="num" data-label="Day">{fx_move(r.get("d1"))}</td>'
                     f'<td class="num" data-label="Week">{fx_move(r.get("w1"))}</td>'
                     f'<td class="num" data-label="Month">{fx_move(r.get("m1"))}</td>'
                     f'<td class="num" data-label="Year to date">{fx_move(r.get("ytd"))}</td>{pol_cell}</tr>')
        body += "</tbody>"
    head = ('<thead><tr><th scope="col">Pair</th><th scope="col" class="num">Last</th><th scope="col" class="num">Day</th>'
            '<th scope="col" class="num">Week</th><th scope="col" class="num">Month</th><th scope="col" class="num">Year to date</th>'
            + ('<th scope="col" class="num">Policy rate</th>' if policy else "") + "</tr></thead>")
    return (f'<div class="fx-tab__wrap"><table class="fx-tab"><caption class="visually-hidden">{caption}</caption>'
            f"{head}{body}</table></div>")


# The Earth on the FX page (assets/earth.js): each pair's currency with the countries that use it,
# where its code is written [longitude, latitude], and whether the pair is quoted as dollars per
# unit (+1: a rise is a stronger currency) or units per dollar (-1).
EURO_ISO = ["DEU", "FRA", "ITA", "ESP", "NLD", "BEL", "AUT", "IRL", "PRT", "GRC", "FIN", "EST", "LVA", "LTU", "LUX", "SVK",
            "SVN", "HRV", "CYP", "MLT", "BGR"]
FX_EARTH = {
    "eurusd": ("EUR", "Euro", EURO_ISO, (10, 49), 1), "usdjpy": ("JPY", "Japanese yen", ["JPN"], (138, 36), -1),
    "gbpusd": ("GBP", "Pound sterling", ["GBR"], (-2, 53), 1), "usdchf": ("CHF", "Swiss franc", ["CHE"], (8.2, 46.8), -1),
    "usdcad": ("CAD", "Canadian dollar", ["CAN"], (-100, 56), -1), "audusd": ("AUD", "Australian dollar", ["AUS"], (134, -25), 1),
    "nzdusd": ("NZD", "New Zealand dollar", ["NZL"], (172, -42), 1), "usdcny": ("CNY", "Chinese yuan", ["CHN"], (104, 35), -1),
    "usdmxn": ("MXN", "Mexican peso", ["MEX"], (-102, 23), -1), "usdbrl": ("BRL", "Brazilian real", ["BRA"], (-52, -10), -1),
    "usdinr": ("INR", "Indian rupee", ["IND"], (79, 22), -1), "usdkrw": ("KRW", "South Korean won", ["KOR"], (127.8, 36.3), -1),
    "usdzar": ("ZAR", "South African rand", ["ZAF"], (24, -29), -1), "usdtry": ("TRY", "Turkish lira", ["TUR"], (35, 39), -1),
    "usdsek": ("SEK", "Swedish krona", ["SWE"], (16, 62), -1), "usdnok": ("NOK", "Norwegian krone", ["NOR"], (9, 61), -1),
    "usddkk": ("DKK", "Danish krone", ["DNK"], (9.5, 56), -1), "usdpln": ("PLN", "Polish zloty", ["POL"], (19.5, 52), -1),
    "usdczk": ("CZK", "Czech koruna", ["CZE"], (15.5, 49.8), -1), "usdhuf": ("HUF", "Hungarian forint", ["HUN"], (19.5, 47), -1),
    "usdron": ("RON", "Romanian leu", ["ROU"], (25, 46), -1), "usdils": ("ILS", "Israeli shekel", ["ISR"], (35, 31.3), -1),
    "usdegp": ("EGP", "Egyptian pound", ["EGY"], (30, 27), -1), "usdsar": ("SAR", "Saudi riyal", ["SAU"], (45, 24), -1),
    "usdaed": ("AED", "UAE dirham", ["ARE"], (54, 23.8), -1), "usdqar": ("QAR", "Qatari riyal", ["QAT"], (51.2, 25.3), -1),
    "usdkwd": ("KWD", "Kuwaiti dinar", ["KWT"], (47.6, 29.3), -1), "usdhkd": ("HKD", "Hong Kong dollar", ["HKG"], (114.2, 22.3), -1),
    "usdsgd": ("SGD", "Singapore dollar", ["SGP"], (103.8, 1.35), -1), "usdtwd": ("TWD", "New Taiwan dollar", ["TWN"], (121, 23.7), -1),
    "usdidr": ("IDR", "Indonesian rupiah", ["IDN"], (114, -1), -1), "usdmyr": ("MYR", "Malaysian ringgit", ["MYS"], (102, 4), -1),
    "usdthb": ("THB", "Thai baht", ["THA"], (101, 15.5), -1), "usdphp": ("PHP", "Philippine peso", ["PHL"], (122, 13), -1),
    "usdvnd": ("VND", "Vietnamese dong", ["VNM"], (106, 16), -1), "usdars": ("ARS", "Argentine peso", ["ARG"], (-65, -35), -1),
    "usdclp": ("CLP", "Chilean peso", ["CHL"], (-71, -33), -1), "usdcop": ("COP", "Colombian peso", ["COL"], (-73, 4), -1),
    "usdpen": ("PEN", "Peruvian sol", ["PER"], (-75, -10), -1),
}


def fx_globe(rows):
    """What the Earth on the FX page shows: each currency's move against the dollar (above zero,
    the currency gained), whichever way its pair is quoted; the United States as the reference,
    in ink, with the dollar index's moves."""
    def vs(v, sign):
        if v is None:
            return None
        return round(v if sign > 0 else (1 / (1 + v / 100) - 1) * 100, 2)
    by = {r.get("key"): r for r in rows}
    out = []
    for key, (code, name, geo, (lon, lat), sign) in FX_EARTH.items():
        r = by.get(key)
        if not r:
            continue
        out.append({"iso": key, "tag": code, "name": name, "geo": geo, "lon": lon, "lat": lat,
                    "index": f'{r["name"]} {fx_level(r.get("last"), r.get("dec", 4))}', "d1": vs(r.get("d1"), sign),
                    "rows": [["Day", vs(r.get("d1"), sign), 2], ["Week", vs(r.get("w1"), sign), 2],
                             ["Month", vs(r.get("m1"), sign), 1], ["Year", vs(r.get("ytd"), sign), 1]]})
    d = by.get("dxy")
    if d:
        out.append({"iso": "dxy", "tag": "USD", "name": "US dollar", "geo": ["USA"], "lon": -98, "lat": 39, "ref": True,
                    "index": f'Dollar index {fx_level(d.get("last"), d.get("dec", 2))}', "d1": d.get("d1"),
                    "rows": [["Day", d.get("d1"), 2], ["Week", d.get("w1"), 2], ["Month", d.get("m1"), 1], ["Year", d.get("ytd"), 1]]})
    dates = [r["date"] for r in rows if r.get("date")]
    return {"markets": out, "links": [], "asof": max(dates) if dates else "", "goto": "fx-row-{id}", "hint": "Point at a country; a click goes to its pair in the table below.",
            "tex": {k: f"{n}?v={ver(n)}" for k, n in (("day", "earth-day.jpg"), ("night", "earth-night.jpg"), ("topo", "earth-relief.jpg"))}}


def fx_minutes(a):
    words = a.get("word_count") or sum(len(p.split()) for s_ in a["sections"] for p in s_["paragraphs"])
    return max(1, math.ceil(words / 230))


def fx_meta(a):
    meta = f'<time datetime="{a["date"]}">{day_long(a["day"])}</time>'
    if isinstance(a.get("edition"), int):
        meta += f'<span>Edition {a["edition"]}</span>'
    return meta + f"<span>{fx_minutes(a)} min read</span>"


def fx_page(a, newer, older):
    sections = ""
    if a["takeaways"]:
        sections += ('<section aria-labelledby="fx-take"><h2 id="fx-take">Takeaways</h2><ol class="ruled" translate="no">'
                     + "".join(f"<li>{esc(t)}</li>" for t in a["takeaways"]) + "</ol></section>")
    for sec in a["sections"]:
        if not sec["paragraphs"]:
            continue
        sid = f'fx-{sec["id"]}'
        title = esc(sec["title"] or sec["id"].title())
        if sec["id"] == "levels":
            content = '<ul class="ruled" translate="no">' + "".join(f"<li>{esc(p)}</li>" for p in sec["paragraphs"]) + "</ul>"
        else:
            content = "".join(f'<p translate="no">{esc(p)}</p>' for p in sec["paragraphs"])
        sections += f'<section aria-labelledby="{sid}"><h2 id="{sid}">{title}</h2>{content}</section>'
    sections += (f'<section aria-labelledby="fx-pairs"><h2 id="fx-pairs">Every pair</h2>'
                 f'{fx_table(a["pairs"], "Every pair on " + day_med(a["day"]), policy=True)}'
                 f'<p class="fx-src">Moves as each pair is quoted: a rise in USD/JPY is a stronger dollar, a rise in EUR/USD a '
                 f'stronger euro. Policy rates as the analysis had them on file, against the top of the Fed\'s range.</p></section>')
    quant = (" This edition was published in quantitative mode: figures without commentary."
             if a["mode"] == "quantitative" else "")
    sections += (f'<section aria-labelledby="fx-src"><h2 id="fx-src">Sources</h2><p>Exchange rates and the dollar index '
                 f'at the session close from Yahoo Finance; the Fed and ECB rates and Treasury yields from FRED. Every '
                 f'figure in this analysis was checked against the session\'s verified fact pack.{quant}'
                 f'{"" if quant else " " + AI_DRAFTED}</p>'
                 f'<p>For information only. Not investment advice.</p></section>')
    dxy = next((p for p in a["pairs"] if p["key"] == "dxy"), None)
    side_rows = [p for p in a["pairs"] if p["key"] in ("dxy", "eurusd", "usdjpy", "gbpusd", "usdchf", "audusd",
                                                       "usdcny", "usdmxn", "usdbrl", "usdinr")]
    kpis = "".join(f'<li class="kpi__item"><span class="kpi__name">{esc(p["name"])}</span>'
                   f'<span class="kpi__level">{fx_level(p["last"], p["dec"])}</span>'
                   f'<span class="kpi__chg">{fx_move(p["d1"])}</span></li>' for p in side_rows)
    side = (f'<aside class="report__side" aria-labelledby="side-title"><h2 class="report__side-title" id="side-title">'
            f'The session in numbers</h2><ul class="kpi">{kpis}</ul><p class="report__src">Close and daily change, '
            f'{day_med(a["day"])}, as each pair is quoted. Yahoo Finance.</p></aside>') if side_rows else ""
    pager = ""
    if older:
        pager += f'<a class="link" href="../{older["date"]}/">Previous analysis, {day_med(older["day"])} {icon("arrow-right")}</a>'
    if newer:
        pager += f'<a class="link" href="../{newer["date"]}/">Next analysis, {day_med(newer["day"])} {icon("arrow-right")}</a>'
    pager += f'<a class="link" href="../">All FX analyses {icon("arrow-right")}</a>'
    pager += f'<a class="link" href="../../dashboards/fx-majors/">FX dashboard {icon("arrow-right")}</a>'
    pager += f'<a class="link" href="../../reports/{a["date"]}/">The close note for this session {icon("arrow-right")}</a>'
    body = f"""<main id="main" class="page report fx">
  <div class="wrap">
    <article class="report__grid">
      <header class="page__head">
        <p class="dd__crumbs"><a href="../">FX</a> <span aria-hidden="true">/</span> Daily analysis</p>
        <h1 class="page__title report__title" translate="no">{esc(a["headline"])}</h1>
        {f'<p class="lede" translate="no">{esc(a["standfirst"])}</p>' if a["standfirst"] else ""}
        <p class="note__meta">{fx_meta(a)}{IN_ENGLISH}</p>
        <div class="report__share" hidden>
          <button class="btn" type="button" data-share><span class="swap"><span class="swap__a">{icon("link")}Share this analysis</span><span class="swap__b" aria-hidden="true">{icon("check")}Link copied</span></span></button>
          <p class="report__share-status" role="status" aria-live="polite"></p>
        </div>
      </header>
      {side}
      <div class="page__body">{sections}</div>
    </article>
    <nav class="report__pager" aria-label="More FX analyses">{pager}</nav>
  </div>
</main>"""
    return shell(title=f"{esc(a['headline'])}: Andra Markets FX analysis, {day_med(a['day'])}",
                 desc=esc(a["standfirst"] or f"The Andra Markets FX analysis for {day_long(a['day'])}."),
                 body=body, home="../../", base="../../", path=f"fx/{a['date']}/", published=a["date"], daily=True,
                 ld=ld_article(a["headline"], a["standfirst"] or f"The Andra Markets FX analysis for {day_long(a['day'])}.",
                               a["date"], f"fx/{a['date']}/"))


FX_RANGES = ["1M", "3M", "6M", "1Y"]


def fx_chips(cls, label, options, default, toggles=False):
    """A labelled chip group: one pressed (a choice, with the glide) or several (toggles)."""
    chips = "".join(f'<button type="button" class="chip" data-v="{v}" aria-pressed="{"true" if (v in default if toggles else v == default) else "false"}">{t}</button>'
                    for v, t in options)
    gid = f"fx-{cls}-l"
    group = (f'<div class="dd__toggles {cls}" role="group" aria-labelledby="{gid}">{chips}</div>' if toggles else
             f'<div class="filters {cls}" role="group" aria-labelledby="{gid}">{chips}</div>')
    return f'<div class="dd__cgroup"><span class="cl__glabel" id="{gid}">{label}</span>{group}</div>'


def fx_charts(fx):
    """The charts under the pairs table: the dollar index, the pairs, the
    moves heatmap and the rate-differential scatter (assets/fx.js)."""
    hist, rows = fx.get("hist"), fx.get("market") or {}
    if not hist or not hist.get("dates"):
        return ""
    pairs = []
    for key, r in rows.items():
        if key not in hist["series"]:
            continue
        name = r["name"]
        ccy = None if key == "dxy" else (name[:3] if name.endswith("/USD") else name[4:7])
        pairs.append({"key": key, "name": name if key != "dxy" else "Dollar index", "quote": r["quote"], "dec": r["dec"],
                      "group": r["group"], "ccy": ccy, "inv": bool(ccy) and name.startswith("USD/")})
    moves = {k: {m: r.get(m) for m in ("d1", "w1", "m1", "ytd")} for k, r in rows.items()}
    payload = json.dumps({"pairs": pairs, "hist": hist, "moves": moves, "rates": fx.get("rates") or {}},
                         separators=(",", ":")).replace("<", "\\u003c")
    ranges = lambda d: fx_chips("dd__ranges", "Range", [(r, r) for r in FX_RANGES], d)  # noqa: E731
    others = [(p["key"], p["name"]) for p in pairs if p["key"] != "dxy"]
    rates = fx.get("rates") or {}
    on_file = [p["ccy"] for p in pairs if p["ccy"] and p["ccy"] in rates]
    missing = [p["ccy"] for p in pairs if p["ccy"] and p["ccy"] not in rates]
    us = rates.get("USD")
    scatter = ""
    if us and on_file:
        scatter = f"""<div class="fx-chart" data-chart="scatter">
        <h3 class="fx-chart__title">Moves and rate differentials</h3>
        <p class="fx-chart__lede">Each currency's move against the dollar (up is a stronger currency) against its 3-month interbank rate less the US's. A currency that pays more than the dollar sits to the right.</p>
        <div class="dd__ctl">{fx_chips("fx-per", "Move over", [("d1", "Day"), ("w1", "Week"), ("m1", "Month"), ("ytd", "Year to date")], "m1")}</div>
        <figure class="dd__chart"><div class="dd__plot" role="img" tabindex="0" aria-label="Scatter of each currency's move against its rate differential with the US"></div>
          <figcaption><p class="key dd__key"></p><p class="dd__read" aria-live="polite"></p></figcaption></figure>
        <p class="fx-src">Rates: OECD, 3-month interbank rates, monthly; the US at {us["rate"]:.2f}% ({dt.date.fromisoformat(us["month"] + "-01"):%b %Y}), each currency at its own latest month.{(" No OECD figure for " + ", ".join(missing) + ": left off.") if missing else ""} Moves: Yahoo Finance closes.</p>
      </div>"""
    return f"""<section class="fx-charts" data-fxcharts aria-labelledby="fx-ch-t" hidden>
      <h2 id="fx-ch-t">Charts</h2>
      <div class="fx-chart" data-chart="dxy">
        <h3 class="fx-chart__title">The dollar index</h3>
        <div class="dd__ctl">{ranges("6M")}</div>
        <figure class="dd__chart"><div class="dd__plot" role="img" tabindex="0" aria-label="The dollar index"></div>
          <figcaption><p class="key dd__key"></p><p class="dd__read" aria-live="polite"></p></figcaption></figure>
      </div>
      <div class="fx-chart" data-chart="pairs">
        <h3 class="fx-chart__title">Pairs</h3>
        <div class="dd__ctl">
          {fx_chips("fx-views", "View", [("one", "One pair"), ("cmp", "Compare, rebased to 100")], "one")}
          <div class="fx-one">{fx_chips("fx-pick", "Pair", others, "eurusd")}</div>
          <div class="fx-cmp" hidden>{fx_chips("fx-picks", "Show, up to six", others, ["eurusd", "usdjpy", "gbpusd"], toggles=True)}</div>
          {ranges("6M")}
          <p class="dd__status" role="status" aria-live="polite"></p>
        </div>
        <figure class="dd__chart"><div class="dd__plot" role="img" tabindex="0" aria-label="Pair chart"></div>
          <figcaption><p class="key dd__key"></p><p class="dd__read" aria-live="polite"></p></figcaption></figure>
      </div>
      <div class="fx-chart" data-chart="heat">
        <h3 class="fx-chart__title">Moves</h3>
        <div class="dd__ctl">{fx_chips("fx-mode", "Read as", [("quoted", "Each pair as quoted"), ("ccy", "Each currency against the dollar")], "quoted")}</div>
        <figure class="dd__chart"><div class="dd__plot dd__plot--auto" role="img" tabindex="0" aria-label="Heatmap of moves"></div>
          <figcaption><p class="key dd__key"></p><p class="dd__read" aria-live="polite"></p></figcaption></figure>
      </div>
      {scatter}
      <script type="application/json" id="fx-data">{payload}</script>
    </section>"""


def fx_index(fx):
    rows = [dict(v, key=k) for k, v in ((fx or {}).get("market") or {}).items()]
    items = sorted(((fx or {}).get("analyses") or {}).values(), key=lambda a: a["date"], reverse=True)
    latest = ""
    if items:
        a = items[0]
        latest = (f'<section class="fx-latest" aria-labelledby="fx-latest-t"><h2 class="visually-hidden" id="fx-latest-t">Latest analysis</h2>'
                  f'<article><h3 class="note__title fx-latest__title" translate="no"><a href="{a["date"]}/">{esc(a["headline"])}</a></h3>'
                  + (f'<p class="fx-latest__sum" translate="no">{esc(a["standfirst"])}</p>' if a["standfirst"] else "")
                  + f'<p class="note__meta">{fx_meta(a)}</p>'
                  f'<a class="btn" href="{a["date"]}/">Read the analysis {icon("arrow-right")}</a></article></section>')
    market = ""
    if rows:
        dates = sorted({r["date"] for r in rows})
        when = day_med(dt.date.fromisoformat(dates[-1]))
        market = (f'<section class="fx-market" aria-labelledby="fx-market-t"><h2 id="fx-market-t">Thirty-nine currencies against the dollar</h2>'
                  f'{fx_table(rows, "The dollar index, the G10 majors and thirty more pairs, by region")}'
                  f'<p class="fx-src">Last close and moves as each pair is quoted (a rise in USD/JPY is a stronger dollar, a rise '
                  f'in EUR/USD a stronger euro), latest close {when}; a pair whose market was shut shows its own last close. '
                  f'Yahoo Finance, refreshed at each deploy.</p>'
                  f'<a class="link" href="../dashboards/fx-majors/">The FX dashboard: ranges, comparisons and more currencies {icon("arrow-right")}</a></section>')
    archive_html = ""
    if items:
        months = {}
        for a in items:
            months.setdefault((a["day"].year, a["day"].month), []).append(a)
        archive_html = ('<section class="fx-archive" aria-labelledby="fx-arch-t"><h2 id="fx-arch-t">Every analysis</h2><div class="archive">'
                        + "".join(
                            f'<section class="archive__month" aria-labelledby="fx-m-{y}-{m:02d}"><h3 id="fx-m-{y}-{m:02d}">{dt.date(y, m, 1):%B %Y}</h3>'
                            f'<ol class="note-list">' + "".join(
                                f'<li><a href="{a["date"]}/"><time datetime="{a["date"]}">{a["day"].day} {a["day"]:%b}</time>'
                                f'<span class="note-list__title" translate="no">{esc(a["headline"])}</span>{icon("arrow-right")}</a></li>' for a in rs)
                            + "</ol></section>" for (y, m), rs in months.items())
                        + "</div></section>")
    earth = ""
    if rows:
        globe = json.dumps(fx_globe(rows), separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
        earth = f"""<div class="wm-globe" hidden>
        <canvas class="wm-globe__gl" aria-hidden="true"></canvas>
        <canvas class="wm-globe__top" role="img" aria-label="The Earth, turning, with each country coloured for its currency's last session against the dollar. Every figure is in the table below."></canvas>
        <p class="visually-hidden wm-globe__read" aria-live="polite"></p><p class="visually-hidden wm-globe__stats"></p>
        <script type="application/json">{globe}</script>
      </div>"""
    lede = ("The dollar, the G10 majors and thirty more currencies: a daily analysis after the US close, "
            "with every figure checked, and the latest moves." if items else
            "The dollar, the G10 majors and thirty more currencies, with their latest moves.")
    # The page in tabs, as a company's page is (owner, 3 Dec 2026: "para fx haces lo mismo que con companies")
    parts = ([("latest", "Latest analysis", latest)] if latest else []) + [("currencies", "Currencies", market or '<p class="dd__pending">Data pending</p>')] \
        + ([("charts", "Charts", fx_charts(fx))] if fx else []) + ([("archive", "Every analysis", archive_html)] if archive_html else [])
    fx_tabs = "".join(f'<button type="button" role="tab" id="pg-tab-{k}" aria-controls="pg-{k}" aria-selected="{"true" if n == 0 else "false"}" data-tab="{k}">{lab}</button>'
                      for n, (k, lab, _) in enumerate(parts))
    fx_panes = "".join(f'<div class="pg-pane" id="pg-{k}" role="tabpanel" data-tab="{k}"{"" if n == 0 else " hidden"}>{html_}</div>' for n, (k, _, html_) in enumerate(parts))
    body = f"""<main id="main" class="page fx-index pgtabs">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">FX</h1>
      <p class="lede">{lede}</p>
      {earth}
    </header>
    {'<nav class="pg-tabs" role="tablist" aria-label="Sections of FX">' + fx_tabs + '</nav>' if len(parts) > 1 else ""}
    {fx_panes}
  </div>
</main>"""
    return shell(title="FX: Andra Markets", desc=lede, body=body, home="../", base="../", path="fx/",
                 scripts=(("fx.js",) if fx and fx.get("hist") else ()) + (("earth-geo.js", "earth.js") if rows else ()) + ("page-tabs.js",))


# Calendar ---------------------------------------------------------------------
#
# Read from .cache/calendar/calendar.json, written at deploy time by
# tools/calendar_data.py. calendar/ holds this week and the next four behind
# week tabs; calendar/week/<monday>/ keeps every week since the calendar
# started, so each close note links to the events of its session.

CAL_DATA = ROOT / ".cache" / "calendar" / "calendar.json"
CAL_WEEKS = 5
NY = ZoneInfo("America/New_York")
MADRID = ZoneInfo("Europe/Madrid")
CAL_TYPES = [("macro", "Macro"), ("market", "Market structure"), ("earnings", "Earnings")]
CAL_REGIONS = ["US", "Euro area", "UK", "Japan", "China"]
TIMING = {"before": "Before open", "after": "After close", "none": "Time not given"}
CAL_MARKETS = [("us", "US"), ("europe", "Europe"), ("asia", "Asia")]
EURO_AREA = {"Germany", "France", "Netherlands", "Italy", "Spain", "Belgium", "Ireland", "Finland", "Austria",
             "Portugal", "Luxembourg", "Greece", "Slovakia", "Slovenia", "Croatia", "Bulgaria"}


def region_chip(country):
    """The Region chip an earnings row also answers to: its home economy."""
    return ("Euro area" if country in EURO_AREA else "China" if country in ("China", "Hong Kong") else country)
CAL_CITED = {"cboe": "market", "spdji": "market"}  # read by the market rules, not fetched


def load_calendar():
    try:
        return json.loads(CAL_DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def cal_today():
    return dt.datetime.now(NY).date()


def week_of(d):
    return d - dt.timedelta(days=d.weekday())


def clock(t):
    return f"{t.hour % 12 or 12}:{t.minute:02d} {'am' if t.hour < 12 else 'pm'}"


def cal_day_label(d):
    return f"{d:%A} {d.day} {d:%b}"


def week_label(monday):
    sunday = monday + dt.timedelta(days=6)
    if monday.month == sunday.month:
        return f"{monday.day} to {sunday.day} {sunday:%b}"
    return f"{monday.day} {monday:%b} to {sunday.day} {sunday:%b}"


def cal_sort(e):
    """All-day items first, then by time; before the open sits just before 9:30 am ET,
    after the close at 4:00 pm, and a time not given last."""
    if e.get("kind") == "earnings":
        return {"before": (1, 9 * 60 + 29), "after": (1, 16 * 60), "none": (2, 0)}[e.get("timing") or "none"], e["title"]
    if e.get("utc"):
        t = dt.datetime.fromisoformat(e["utc"]).astimezone(NY)
        return (1, t.hour * 60 + t.minute), e["title"]
    return ((2, 0) if e.get("no_time") else (0, 0)), e["title"]


def cal_reaction(e, now):
    """The stock's move on its first full session after the report, coloured as a
    rise or a fall, and its benchmark's move that session (DESIGN.md, Calendar)."""
    r = e.get("reaction")
    if r:
        bench = (f", <span translate='no'>{esc(r['bench'])}</span> {mv(signed(r['bench_move'], 2, '%'))}" if r.get("bench_move") is not None else "")
        return (f'<span class="cl__react"><span class="cl__rlabel">First session</span> '
                f'{mv(signed(r["move"], 2, "%"))}<span class="cl__bench">{bench}</span></span>')
    day = dt.date.fromisoformat(e.get("local_day") or e["date"])
    if 0 <= (now.date() - day).days <= 3 and now.date() >= day:
        return '<span class="cl__react"><span class="cl__rlabel">First session</span> <span class="cl__pending">not closed yet</span></span>'
    return ""


def cal_row(e, sources, now):
    """One table row, in the approved mock's shape (DESIGN.md, Calendar)."""
    kind = e.get("kind", "macro")
    market = e.get("market", "us")
    if kind == "earnings" and market != "us" and e.get("timing") in ("before", "after") and e.get("stamp"):
        # A known time outside New York: the clocks, and the session it falls in.
        t = dt.datetime.fromisoformat(e["stamp"])
        times = (f'<td class="cl__ny"><time datetime="{e["stamp"]}">{clock(t.astimezone(NY))}</time></td>'
                 f'<td class="cl__md">{clock(t.astimezone(MADRID))}</td>')
    elif kind == "earnings":
        times = f'<td class="cl__ny" colspan="2">{TIMING[e.get("timing") or "none"]}</td>'
    elif e.get("utc"):
        t = dt.datetime.fromisoformat(e["utc"])
        ny, md = t.astimezone(NY), t.astimezone(MADRID)
        times = (f'<td class="cl__ny"><time datetime="{e["utc"]}">{clock(ny)}</time></td>'
                 f'<td class="cl__md">{clock(md)}</td>')
    else:
        times = f'<td class="cl__ny" colspan="2">{"Time not given" if e.get("no_time") else "All day"}</td>'
    src = sources.get(e["src"], {}).get("name", "")
    if kind == "earnings":
        status = "Estimated date" if e.get("status") != "confirmed" else "Confirmed date"
        tags = f'<span class="tag">{status}</span>'
        if e.get("report_type"):
            tags += f'<span class="tag">{esc(e["report_type"])}</span>'
        local = ""
        if market != "us" and e.get("timing") in ("before", "after") and e.get("stamp"):
            local = f'. {"Before" if e["timing"] == "before" else "After"} the local {"open" if e["timing"] == "before" else "close"}'
        meta = (f'<span class="cl__meta"><span class="cl__mregion">{e["country"]}. </span>Yahoo Finance{local}</span>'
                f'<span class="cl__tags">{tags}</span>')
    else:
        meta = f'<span class="cl__meta"><span class="cl__mregion">{e["country"]}. </span>{esc(src)}</span>'
    figure = mv if e.get("ind") in CAL_MOVES else (lambda x: x)
    prev = figure(esc(e.get("previous") or ""))
    if prev and e.get("prev_period") and kind == "earnings":
        prev += f", {esc(e['prev_period'])}"
    released = now >= (dt.datetime.fromisoformat(e["utc"]) if e.get("utc")
                       else dt.datetime.combine(dt.date.fromisoformat(e["date"]), dt.time(23, 59), NY))
    if e.get("actual"):
        href = esc(e.get("actual_url") or e["url"])
        actual = f'<a class="cl__act" href="{href}">{figure(esc(e["actual"]))} {icon("arrow-up-right")}</a>'
    elif released and (e.get("ind") or kind == "earnings") and (e.get("previous") or kind == "earnings"):
        actual = '<span class="cl__pending">Figures pending</span>'
    else:
        actual = ""
    if kind == "earnings":
        actual += cal_reaction(e, now)
    label = "Estimate" if kind == "earnings" else "Previous"
    type_label = dict(CAL_TYPES)[kind]
    # a company's name and ticker stay as they are in every language
    title = f'<span translate="no">{esc(e["title"])}</span>' if kind == "earnings" else esc(e["title"])
    if e.get("url") and kind != "earnings":
        title = f'<a class="cl__src" href="{esc(e["url"])}">{title}</a>'
    er = f' data-er="{market}"' if kind == "earnings" else ""
    return (f'<tr class="cl__row" data-type="{kind}" data-region="{esc(region_chip(e["country"]))}"{er} data-imp="{e["imp"]}">{times}'
            f'<th scope="row"><span class="cl__ev">{title}</span>{meta}</th>'
            f'<td class="cl__region">{esc(e["country"])}</td><td class="cl__type"><span class="tag">{type_label}</span></td>'
            f'<td class="cl__imp" data-imp="{e["imp"]}">{e["imp"]}</td>'
            f'<td class="cl__prior" data-label="{label}">{prev}</td>'
            f'<td class="cl__actual" data-label="Actual">{actual}</td></tr>')


def cal_table(days, sources, now, today, label="Calendar"):
    """Day groups (NY date -> events) as the calendar table."""
    bodies = ""
    for d in sorted(days):
        rows = "".join(cal_row(e, sources, now) for e in sorted(days[d], key=cal_sort))
        today_cls = " is-today" if d == today else ""
        head = f"Today, {cal_day_label(d)}" if d == today else cal_day_label(d)
        bodies += (f'<tbody class="cl__day-group{today_cls}" id="d-{d}" data-day="{d}" data-week="{week_of(d)}">'
                   f'<tr class="cl__day"><th scope="rowgroup" colspan="8" data-label="{cal_day_label(d)}">{head}</th></tr>{rows}</tbody>')
    return (f'<div class="cl-wrap"><table class="cl__table" aria-label="{label}"><thead><tr><th scope="col">New York</th>'
            f'<th scope="col">Madrid</th><th scope="col">Event</th><th scope="col">Region</th><th scope="col">Type</th>'
            f'<th scope="col">Importance</th><th scope="col">Previous</th><th scope="col">Actual</th></tr></thead>'
            f'{bodies}</table><p class="cl__empty" hidden>Nothing matches these filters this week.</p></div>')


def cal_item(e, sources, now):
    """One event of the calendar page's day lists (owner-approved mock, 10 Dec 2026): the clock, the name, and the
    figures at the right. The same facts as cal_row, which the week pages and the homepage keep."""
    kind, market = e.get("kind", "macro"), e.get("market", "us")
    stamp = None
    if kind == "earnings" and market != "us" and e.get("timing") in ("before", "after") and e.get("stamp"):
        stamp = e["stamp"]
    elif kind != "earnings" and e.get("utc"):
        stamp = e["utc"]
    if stamp:
        t = dt.datetime.fromisoformat(stamp)
        when = f'<time datetime="{stamp}">{clock(t.astimezone(NY))}</time><small>{clock(t.astimezone(MADRID))} Madrid</small>'
    elif kind == "earnings":
        when = TIMING[e.get("timing") or "none"]
    else:
        when = "Time not given" if e.get("no_time") else "All day"
    sub = [esc(e["country"]), dict(CAL_TYPES)[kind]]
    if kind == "earnings":
        sub.append("Estimated date" if e.get("status") != "confirmed" else "Confirmed date")
        if e.get("report_type"):
            sub.append(esc(e["report_type"]))
        if stamp:
            sub.append(f'{"Before" if e["timing"] == "before" else "After"} the local {"open" if e["timing"] == "before" else "close"}')
    else:
        sub.append(esc(sources.get(e["src"], {}).get("name", "")))
    figure = mv if e.get("ind") in CAL_MOVES else (lambda x: x)
    prev = figure(esc(e.get("previous") or ""))
    if prev and e.get("prev_period") and kind == "earnings":
        prev += f", {esc(e['prev_period'])}"
    released = now >= (dt.datetime.fromisoformat(e["utc"]) if e.get("utc")
                       else dt.datetime.combine(dt.date.fromisoformat(e["date"]), dt.time(23, 59), NY))
    if e.get("actual"):
        actual = f'<a class="cw__act" href="{esc(e.get("actual_url") or e["url"])}">{figure(esc(e["actual"]))} {icon("arrow-up-right")}</a>'
    elif released and (e.get("ind") or kind == "earnings") and (e.get("previous") or kind == "earnings"):
        actual = '<span class="cw__pending">Figures pending</span>'
    else:
        actual = ""
    figs = ""
    if prev:
        figs += f'<div class="cw__fig"><span>{"Estimate" if kind == "earnings" else "Previous"}</span>{prev}</div>'
    if actual:
        figs += f'<div class="cw__fig"><span>Actual</span>{actual}</div>'
    react = cal_reaction(e, now) if kind == "earnings" else ""
    title = f'<span translate="no">{esc(e["title"])}</span>' if kind == "earnings" else esc(e["title"])
    if e.get("url") and kind != "earnings":
        title = f'<a href="{esc(e["url"])}">{title}</a>'
    er = f' data-er="{market}"' if kind == "earnings" else ""
    return (f'<li class="cw__row{" is-high" if e["imp"] == "High" else ""}" data-kind="{kind}" '
            f'data-region="{esc(region_chip(e["country"]))}"{er} data-imp="{e["imp"]}">'
            f'<div class="cw__time">{when}</div>'
            f'<div class="cw__what"><p class="cw__title">{title}</p><p class="cw__sub">{" · ".join(x for x in sub if x)}</p></div>'
            f'<div class="cw__figs">{figs}{react}</div></li>')


def cal_week_view(days, monday, i, sources, now, today):
    """One week of the calendar page: its days as a strip of large numbers and one list per day. Monday to Friday
    always, the weekend only when something falls on it."""
    span = [monday + dt.timedelta(days=k) for k in range(7)]
    span = [d for d in span if d.weekday() < 5 or days.get(d)]
    first = today if today in span else next((d for d in span if days.get(d)), span[0])
    strip = panels = ""
    for d in span:
        ev = sorted(days.get(d, []), key=cal_sort)
        high = sum(e["imp"] == "High" for e in ev)
        strip += (f'<button type="button" class="cw__day" data-day="{d}" aria-pressed="{"true" if d == first else "false"}">'
                  f'<span class="cw__dow">{"Today" if d == today else f"{d:%A}"}</span><span class="cw__num">{d.day}</span>'
                  f'<span class="cw__count">{len(ev)} event{"" if len(ev) == 1 else "s"}{f" · {high} high" if high else ""}</span></button>')
        head = f"Today, {cal_day_label(d)}" if d == today else cal_day_label(d)
        panels += (f'<section class="cw__panel" id="d-{d}" data-day="{d}" data-label="{cal_day_label(d)}"><h2 class="cw__h">{head}</h2>'
                   f'<ol class="cw__list">{"".join(cal_item(e, sources, now) for e in ev)}</ol>'
                   f'<p class="cw__none"{" hidden" if ev else ""}>Nothing scheduled.</p></section>')
    name = ("This week, " if i == 0 else "Next week, " if i == 1 else "") + week_label(monday)
    return (f'<div class="cw__wk" data-week="{monday}" data-name="{name}"><h2 class="cw__wkname">{name}</h2>'
            f'<div class="cw__strip" role="group" aria-label="Day" hidden>{strip}</div>{panels}</div>')


def cal_days(events, start, end):
    days = {}
    for e in events:
        d = dt.date.fromisoformat(e["date"])
        if start <= d <= end:
            days.setdefault(d, []).append(e)
    return days


def cal_sources_section(cal):
    """Each source with the day of its copy; a failing source shows its last good copy."""
    status = cal.get("sources", {})
    used = {e["src"] for e in cal.get("events", {}).values()} | set(status)
    rows = []
    for key, meta in CAL_SOURCES.items():
        if key not in used:
            continue
        st = status.get(CAL_CITED.get(key, key), {})
        ok = st.get("ok")
        when = day_med(dt.date.fromisoformat(ok[:10])) if ok else None
        if st.get("error"):
            note = f"Last good copy {when}" if when else "Not available yet"
        else:
            note = when or "Not available yet"
        rows.append(f'<li><a href="{esc(meta["url"])}">{esc(meta["name"])}</a><span>{note}</span></li>')
    for ind_src in sorted({v.get("source", "FRED") for v in cal.get("values", {}).values()}):
        vals = [v for v in cal["values"].values() if v.get("source", "FRED") == ind_src]
        oks = [v["ok"] for v in vals if v.get("ok")]
        failing = any(v.get("error") for v in vals)
        when = day_med(dt.date.fromisoformat(max(oks)[:10])) if oks else None
        note = (f"Last good figures {when}" if failing and when else "Not available yet" if not when else when)
        rows.append(f'<li><span class="cl__srcname">{esc(ind_src)}, figures</span><span>{note}</span></li>')
    for key in ("spy", "mdy", "sml", "stoxx600"):  # the membership lists
        lst = cal.get(key) or {}
        when = day_med(dt.date.fromisoformat(lst["ok"][:10])) if lst.get("ok") else None
        note = ("Last good copy " + when if lst.get("error") and when else when or "Not available yet")
        rows.append(f'<li><a href="{esc(CAL_SOURCES[key]["url"])}">{esc(CAL_SOURCES[key]["name"])}</a><span>{note}</span></li>')
    return (f'<section class="cl__sources" aria-labelledby="cl-src"><h2 id="cl-src">Sources</h2>'
            f"<p>Every date and time comes from the publisher's own schedule, and every actual figure links to its "
            f"release. Previous is the last published figure; Actual is the first print, taken within a week of the "
            f"release. No consensus forecasts for economic releases: no free source is reliable enough. When a source fails, its last good "
            f"copy stays, with its date.</p>"
            f"<p>Earnings are the next report of the companies of the S&amp;P 1500: the S&amp;P 500, the S&amp;P MidCap 400 "
            f"and the S&amp;P SmallCap 600 (members from State Street's SPY, MDY and SPSM holdings), of the STOXX Europe 600 (members from iShares' holdings of its STOXX Europe 600 "
            f"ETF) and of the {MARKET_N['asia']} largest listed in Japan, Taiwan, South Korea, Hong Kong, mainland China and India, one "
            f"listing each, ranked by market cap in dollars. Market caps, dates and EPS from Yahoo Finance: for earnings, "
            f"Previous is the analysts' average EPS estimate for the quarter and Actual the EPS the company reports, on "
            f"its own adjusted basis, there on the day of the release; both in the company's reporting currency, only "
            f"when Yahoo has them. An estimated date is always marked as "
            f"estimated, and a report time Yahoo does not give, or gives exactly on the market close, is never guessed. "
            f"The report type is read from the periods the company publishes EPS for, and left out when unclear. First "
            f"session is the stock's close-to-close move on the first full session after the report (the next session "
            f"when the time is not given), with its benchmark's move that session: S&amp;P 500, STOXX Europe 600, "
            f"Nikkei 225, TAIEX, KOSPI, Hang Seng, CSI 300 or Nifty 50.</p>"
            f'<ul class="cl__srclist">{"".join(rows)}</ul>'
            f"<p>For information only. Not investment advice.</p></section>")


def cal_chips(group, values):
    return "".join(
        f'<button type="button" class="chip" data-{group}="{v}" aria-pressed="{"true" if i == 0 else "false"}">{label}</button>'
        for i, (v, label) in enumerate(values))


def cal_filters():
    return (f'<div class="cl__groups">'
            f'<div class="cl__group"><span class="cl__glabel" id="cl-g-type">Type</span>'
            f'<div class="filters" role="group" aria-labelledby="cl-g-type">{cal_chips("type", [("all", "All")] + CAL_TYPES)}</div></div>'
            f'<div class="cl__group"><span class="cl__glabel" id="cl-g-region">Region</span>'
            f'<div class="filters" role="group" aria-labelledby="cl-g-region">{cal_chips("region", [("all", "All")] + [(r, r) for r in CAL_REGIONS])}</div></div>'
            f'<div class="cl__group"><span class="cl__glabel" id="cl-g-er">Earnings</span>'
            f'<div class="filters" role="group" aria-labelledby="cl-g-er">{cal_chips("er", [("all", "All")] + CAL_MARKETS)}</div></div>'
            f'<div class="cl__group"><span class="cl__glabel" id="cl-g-imp">Importance</span>'
            f'<div class="filters" role="group" aria-labelledby="cl-g-imp">{cal_chips("imp", [("all", "All"), ("High", "High")])}</div></div>'
            f'</div><p class="filters__status cl__status" role="status" aria-live="polite"></p>')


def cal_updated(cal):
    if not cal.get("updated"):
        return "Official schedules. Not fetched yet."
    t = dt.datetime.fromisoformat(cal["updated"]).astimezone(NY)
    return f"Official schedules. Updated {day_med(t.date())}, {clock(t)} ET."


def calendar_page(cal, now):
    """The calendar by day (owner-approved mock, 10 Dec 2026: "esto si me gusta, pero manten todo el fondo
    estrellado"): the next event with its countdown, the week as a strip of days, one line of filters and the
    chosen day as a list. assets/calendar-days.js picks the week, the day and the filter and runs the countdown;
    without it every week and day is listed in full. The week pages and the homepage keep the table."""
    today = cal_today()
    first = week_of(today)
    weeks = [first + dt.timedelta(weeks=i) for i in range(CAL_WEEKS)]
    events = list(cal.get("events", {}).values())
    days = cal_days(events, first, weeks[-1] + dt.timedelta(days=6))
    views = "".join(cal_week_view(days, w, i, CAL_SOURCES, now, today) for i, w in enumerate(weeks))
    kinds = "".join(f'<button type="button" class="cw__f" data-f="{k}" aria-pressed="{"true" if k == "all" else "false"}">{label}</button>'
                    for k, label in [("all", "Everything"), ("high", "High importance")] + CAL_TYPES)
    regions = "".join(f'<option value="{r}">{r}</option>' for r in CAL_REGIONS)
    body = f"""<main id="main" class="page cw">
  <div class="wrap">
    <header class="cw__head">
      <h1 class="page__title">Calendar</h1>
      <p class="note__meta">{cal_updated(cal)} Times in New York and Madrid.</p>
      <a class="cw__next" hidden><span class="cw__label">Next</span><span class="cw__clock" role="timer" aria-live="off"></span><b class="cw__nexttitle"></b><span class="cw__nextsub"></span></a>
    </header>
    <div class="cw__weekbar" hidden><button type="button" class="cw__arrow" data-step="-1" aria-label="Previous week">{icon("arrow-right")}</button><p class="cw__week" aria-live="polite"></p><button type="button" class="cw__arrow" data-step="1" aria-label="Next week">{icon("arrow-right")}</button></div>
    <div class="cw__filters" hidden><div class="cw__kinds" role="group" aria-label="Show">{kinds}</div><label class="cw__region"><span class="visually-hidden">Region</span><select><option value="all">Every region</option>{regions}</select></label></div>
    <p class="visually-hidden cw__status" role="status" aria-live="polite"></p>
    {views if days else '<p class="cw__none">The calendar fills at the next deploy.</p>'}
    {cal_sources_section(cal)}
  </div>
</main>"""
    return shell(
        title="Calendar: Andra Markets",
        desc="Market-moving releases, central bank meetings, market structure and the earnings of the largest companies in the US, Europe and Asia, five weeks ahead, in New York and Madrid time.",
        body=body, home="../", base="../", path="calendar/", scripts=("calendar-days.js",))


def calendar_week(cal, monday, now, weeks):
    today = cal_today()
    events = list(cal.get("events", {}).values())
    days = cal_days(events, monday, monday + dt.timedelta(days=6))
    i = weeks.index(monday)
    pager = ""
    if i > 0:
        pager += f'<a class="link" href="../{weeks[i - 1]}/">Week of {day_med(weeks[i - 1])} {icon("arrow-right")}</a>'
    if i + 1 < len(weeks):
        pager += f'<a class="link" href="../{weeks[i + 1]}/">Week of {day_med(weeks[i + 1])} {icon("arrow-right")}</a>'
    pager += f'<a class="link" href="../../">The calendar, five weeks ahead {icon("arrow-right")}</a>'
    body = f"""<main id="main" class="page cl">
  <div class="wrap">
    <header class="page__head cl__head">
      <p class="dd__crumbs"><a href="../../">Calendar</a> <span aria-hidden="true">/</span> Week of {day_med(monday)}</p>
      <h1 class="page__title">Week of {monday.day} {monday:%b}</h1>
      <p class="lede">Every release and event of the week, with the figures as first published. Times in New York and Madrid.</p>
      <p class="note__meta">{cal_updated(cal)}</p>
    </header>
    <div class="cl__controls" hidden>{cal_filters()}</div>
    {cal_table(days, CAL_SOURCES, now, today, f"Week of {day_med(monday)}") if days else '<p class="cl__none">Nothing was recorded this week.</p>'}
    <nav class="report__pager" aria-label="More weeks">{pager}</nav>
    {cal_sources_section(cal)}
  </div>
</main>"""
    return shell(
        title=f"Calendar, week of {day_med(monday)}: Andra Markets",
        desc=f"Economic releases, central banks, market structure and earnings for the week of {day_long(monday)}, with the figures as first published.",
        body=body, home="../../../", base="../../../", path=f"calendar/week/{monday}/", scripts=("calendar.js",))


def calendar_weeks(cal):
    """Mondays from the calendar's first week to the last week the tabs show."""
    if not cal.get("first_week"):
        return []
    first = dt.date.fromisoformat(cal["first_week"])
    last = week_of(cal_today()) + dt.timedelta(weeks=CAL_WEEKS - 1)
    return [first + dt.timedelta(weeks=i) for i in range((last - first).days // 7 + 1)]


def calendar_home(cal, now):
    """This week's high-importance rows, from today on, for the homepage."""
    today = cal_today()
    events = [e for e in cal.get("events", {}).values() if e.get("imp") == "High"]
    start, end = today, week_of(today) + dt.timedelta(days=6)
    days = cal_days(events, start, end)
    if sum(len(v) for v in days.values()) < 3:  # late in the week: carry on into the next
        days = cal_days(events, start, end + dt.timedelta(days=7))
    keep, n = {}, 0
    for d in sorted(days):
        for e in sorted(days[d], key=cal_sort):
            if n < 10:
                keep.setdefault(d, []).append(e)
                n += 1
    return cal_table(keep, CAL_SOURCES, now, today, "This week's high-importance events") if keep else ""


def calendar_link(cal, d):
    """The archive page anchor for a session, from the calendar's first week on."""
    if not cal.get("first_week") or d < dt.date.fromisoformat(cal["first_week"]):
        return None
    return f"calendar/week/{week_of(d)}/#d-{d}"


# Company pages ----------------------------------------------------------------
# One page per company in the calendar's earnings universe (the S&P 1500, the
# STOXX Europe 600 and the 900 largest in six Asian markets), from
# .cache/companies/companies.json (tools/company_data.py). Owner-approved
# design, 22 Oct 2026; 600 companies since 28 Oct 2026, 1,200 since 11 Nov 2026, 2,100 since 27 Nov 2026, 3,000 since 5 Dec 2026. assets/company.js draws the charts from the figures
# embedded in each page.

CO_DATA = ROOT / ".cache" / "companies" / "companies.json"
SHORT_SECTOR = {
    "Information Technology": "Technology", "Communication Services": "Communication",
    "Consumer Discretionary": "Consumer discretionary", "Consumer Staples": "Consumer staples",
    "Health Care": "Health care", "Real Estate": "Real estate",
}


# Each market: (chip label, the list it is drawn from, as a phrase).
CO_MARKETS = {"us": ("US", "the S&amp;P 500"), "europe": ("Europe", "the STOXX Europe 600"),
              "asia": ("Asia", "the six Asian markets")}
CUR_SYMBOL = {"USD": "$", "EUR": "€", "GBP": "£", "JPY": "¥", "CNY": "CN¥", "HKD": "HK$", "TWD": "NT$", "KRW": "₩",
              "INR": "₹", "CHF": "CHF ", "DKK": "DKK ", "SEK": "SEK ", "NOK": "NOK ", "PLN": "PLN "}
CUR_NAME = {"USD": "dollars", "EUR": "euros", "GBP": "pounds", "JPY": "yen", "CNY": "yuan", "HKD": "Hong Kong dollars",
            "TWD": "Taiwan dollars", "KRW": "won", "INR": "rupees", "CHF": "Swiss francs", "DKK": "Danish kroner",
            "SEK": "Swedish kronor", "NOK": "Norwegian kroner", "PLN": "zloty"}


def cur_sym(cur):
    return CUR_SYMBOL.get(cur or "USD", f"{cur} ")


def load_companies():
    try:
        data = json.loads(CO_DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    co = data.get("companies") or {}
    order = [t for t in data.get("order") or [] if t in co and len(co[t].get("closes") or []) >= 2]
    if not order:
        return None
    usd = data.get("usd") or {"USD": 1.0}
    bench = data.get("bench") or {}
    if "^GSPC" not in bench and data.get("spx"):
        bench["^GSPC"] = data["spx"]  # a cache written before the 600
    for t in order:
        rec = co[t]
        rec.setdefault("market", "us")
        rec.setdefault("bench", "^GSPC")
        rec.setdefault("bench_name", "S&P 500")
        px, fin = rec.get("currency") or "USD", rec.get("fin_currency") or rec.get("currency") or "USD"
        # Reporting currency to the price's: Shell reports in dollars and trades in pounds.
        rec["_fx"] = 1.0 if px == fin else (usd[fin] / usd[px] if usd.get(fin) and usd.get(px) else None)
        rec["_usd"] = usd.get(px)
    return {"order": order, "co": co, "bench": bench}


def co_logo(t):
    """The company's logo file: the official SVG where there is one, else the PNG."""
    from company_data import svg_is_safe
    for ext in (".svg", ".png"):
        f = CO_DATA.parent / "logos" / f"{t}{ext}"
        # A cached SVG fetched before the active-content check is checked again.
        if f.exists() and (ext == ".png" or svg_is_safe(f.read_bytes())):
            return f
    return None


# Folders under companies/ that are pages of their own (the heatmap's jump page and the live
# figures page): a company whose ticker reads the same gets "-us" after it, as Grocery Outlet's
# GO does (companies/go-us/), so its page and the jump page do not overwrite each other.
CO_RESERVED = {"go", "live"}


def co_slug(t):
    """URL folder: 'nvda', 'asml-as', '7203-t', 'm-m-ns' for M&M.NS, 'go-us' for GO."""
    s = t.lower().replace(".", "-").replace("&", "-")
    return f"{s}-us" if s in CO_RESERVED else s


# The names people use, for the companies in the list today; a company that
# joins later gets its Yahoo name with the legal suffix taken off.
CO_NAMES = {
    "NVDA": "Nvidia", "AAPL": "Apple", "MSFT": "Microsoft", "AMZN": "Amazon", "GOOGL": "Alphabet", "GOOG": "Alphabet",
    "AVGO": "Broadcom", "META": "Meta", "TSLA": "Tesla", "MU": "Micron", "LLY": "Eli Lilly", "BRK-B": "Berkshire Hathaway",
    "AMD": "AMD", "JPM": "JPMorgan Chase", "XOM": "Exxon Mobil", "V": "Visa", "JNJ": "Johnson & Johnson", "WMT": "Walmart",
    "MA": "Mastercard", "ABBV": "AbbVie", "PLTR": "Palantir", "INTC": "Intel", "CVX": "Chevron", "COST": "Costco",
    "CSCO": "Cisco", "UNH": "UnitedHealth", "MRK": "Merck", "PG": "Procter & Gamble", "KO": "Coca-Cola",
    "CAT": "Caterpillar", "BAC": "Bank of America", "LRCX": "Lam Research", "AMAT": "Applied Materials",
    "HD": "Home Depot", "PM": "Philip Morris", "GE": "GE Aerospace", "PANW": "Palo Alto Networks", "NFLX": "Netflix",
    "GS": "Goldman Sachs", "TXN": "Texas Instruments", "RTX": "RTX", "TMO": "Thermo Fisher", "WFC": "Wells Fargo",
    "GEV": "GE Vernova", "CRWD": "CrowdStrike", "AMGN": "Amgen", "IBM": "IBM", "LIN": "Linde", "MS": "Morgan Stanley",
    "ORCL": "Oracle", "MRVL": "Marvell", "KLAC": "KLA", "SNDK": "SanDisk", "CRM": "Salesforce", "ADI": "Analog Devices",
    "APH": "Amphenol", "DIS": "Disney", "ANET": "Arista Networks", "GILD": "Gilead", "QCOM": "Qualcomm", "PEP": "PepsiCo",
    "VZ": "Verizon", "COP": "ConocoPhillips", "MCD": "McDonald's", "ABT": "Abbott", "UNP": "Union Pacific",
    "AXP": "American Express", "PFE": "Pfizer", "WELL": "Welltower", "BLK": "BlackRock", "NEE": "NextEra Energy",
    "TJX": "TJX", "DE": "Deere", "NOW": "ServiceNow",
}


def co_name(rec):
    """Plain company name: 'Microsoft' for 'Microsoft Corporation'."""
    if rec.get("ticker") in CO_NAMES:
        return CO_NAMES[rec["ticker"]]
    n = html.unescape(rec["name"]).replace("&amp;", "&")
    n = re.sub(r"^The\s+", "", n)
    n = re.sub(r"\s*(&|and)\s*(Co\.?|Company)$", "", n)
    # Legal forms off the end, one at a time: 'Samsung Electronics Co., Ltd.', 'Novo Nordisk A/S'.
    form = (r",?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|Company|Co\.?|plc|PLC|N\.V\.|NV|S\.A\.?|SA|S\.p\.A\.|SpA|SE|AG|"
            r"A/S|ASA|AB|\(publ\)|Oyj|Ltd\.?|Limited|LIMITED|Holdings?|Platforms|Technologies|K\.K\.|Tbk)$")
    while True:
        m = re.sub(form, "", n).strip().rstrip(",")
        if m == n or not m:
            break
        n = m
    return {"Alphabet": "Alphabet", "Berkshire Hathaway": "Berkshire Hathaway"}.get(n, n).strip()


def money(v, cur="USD"):
    """$3.96tn, €331.8bn, ¥867m."""
    if v is None:
        return "n/a"
    a = abs(v)
    sign, c = MINUS if v < 0 else "", cur_sym(cur)
    if a >= 1e12:
        return f"{sign}{c}{a / 1e12:,.2f}tn"
    if a >= 1e9:
        return f"{sign}{c}{a / 1e9:,.1f}bn"
    return f"{sign}{c}{a / 1e6:,.0f}m"


def price_txt(v, cur="USD"):
    """$212.40, ₩55,300: won without decimals."""
    return f"{cur_sym(cur)}{v:,.{0 if cur == 'KRW' else 2}f}"


def pct1(v):
    """12.3%, -0.04 as 0.0%, negatives with a true minus."""
    r = round(v, 1)
    if r == 0:
        return "0.0%"
    return f"{MINUS if r < 0 else ''}{abs(r):.1f}%"


def cur_signed(v, cur="USD"):
    return f"{MINUS if v < 0 else ''}{price_txt(abs(v), cur)}"


def fy_label(iso):
    d = dt.date.fromisoformat(iso)
    return f"{d:%b} {d.year}"


def co_metrics(rec):
    a = rec["annual"]
    closes = rec["closes"]
    price, prev = closes[-1][1], closes[-2][1]
    rev, rev0 = a["TotalRevenue"]["fy"], a["TotalRevenue"]["prev"]
    op = a["OperatingIncome"]["fy"]
    shares = rec.get("shares")
    fx = rec.get("_fx")  # price currency per unit of the reporting currency
    mcap = price * shares if shares else None
    usd = mcap * rec["_usd"] if mcap and rec.get("_usd") else None
    if usd is not None and usd < 1e10:  # a share count in another class (Berkshire)
        mcap = usd = None
    eps = rec.get("ttm_eps")
    debt, cash, eq = rec.get("debt"), rec.get("cash"), rec.get("equity")
    return {
        "price": price, "prev": prev, "date": closes[-1][0],
        "chg": price - prev, "chg_pct": (price / prev - 1) * 100,
        "mcap": mcap, "mcap_usd": usd, "fx": fx,
        "pe": price / (eps * fx) if eps and eps > 0 and fx else None,
        "rev": rev, "revg": (rev / rev0 - 1) * 100 if rev and rev0 else None,
        "om": op / rev * 100 if op is not None and rev else None,
        "fcf": a["FreeCashFlow"]["fy"], "capex": a["CapitalExpenditure"]["fy"],
        "net_debt": (debt or 0) - (cash or 0) if debt is not None or cash is not None else None,
        "debt": debt, "cash": cash,
        "de": debt / eq * 100 if debt is not None and eq and eq > 0 else None,
        "dy": rec["div_ttm"] / price * 100 if rec.get("div_ttm") else 0.0,
        "ni": a["NetIncomeCommonStockholders"]["fy"], "ni0": a["NetIncomeCommonStockholders"]["prev"],
    }


def co_flow(rec):
    """Revenue down to net income for the last fiscal year, in billions of the
    reporting currency: steps that reconcile."""
    a = {k: v["fy"] for k, v in rec["annual"].items()}
    rev = a["TotalRevenue"]
    if not rev:
        return None
    bn = lambda v: round(v / 1e9, 2)  # noqa: E731
    small = abs(rev) * 0.005
    steps = [["Revenue", bn(rev), "total"]]
    base = rev
    cogs, gross = a["CostOfRevenue"], a["GrossProfit"]
    if cogs and gross:
        steps += [["Cost of revenue", -bn(cogs)], ["Gross profit", bn(gross), "total", "Gross margin"]]
        base = gross
    op = a["OperatingIncome"]
    pre, tax, ni = a["PretaxIncome"], a["TaxProvision"], a["NetIncomeCommonStockholders"]
    if op is not None:
        rd, sga = a["ResearchAndDevelopment"] or 0, a["SellingGeneralAndAdministration"] or 0
        if rd:
            steps.append(["Research", -bn(rd)])
        if sga:
            steps.append(["Sales and admin", -bn(sga)])
        other = base - rd - sga - op
        if abs(other) > small:
            steps.append(["Other operating costs" if other > 0 else "Other operating income", bn(-other)])
        steps.append(["Operating profit", bn(op), "total", "Operating margin"])
        base = op
    if pre is None:
        return steps if len(steps) > 1 else None
    if op is None:
        steps.append(["Costs and provisions" if base > pre else "Other income", bn(pre - base)])
    elif abs(pre - base) > small:
        steps.append(["Other income" if pre > base else "Other expense", bn(pre - base)])
    steps.append(["Pre-tax profit", bn(pre), "total"])
    if ni is None:
        return steps
    if tax:
        steps.append(["Tax", -bn(tax)])
    rest = pre - (tax or 0) - ni
    if abs(rest) > small:
        steps.append(["Minorities and other", bn(-rest)])
    steps.append(["Net income", bn(ni), "total", "Net margin"])
    return steps


def co_hist(rec):
    """The last fiscal years side by side, in billions of the reporting currency (EPS in units)."""
    ha = rec.get("hist_a") or {}
    years = sorted({d for v in ha.values() for d, _ in v})[-4:]
    if not years:
        return None
    def col(key, scale=1e9, sign=1, dec=2):
        vals = dict(ha.get(key) or [])
        return [None if vals.get(y) is None else round(sign * vals[y] / scale, dec) for y in years]
    return {
        "years": [fy_label(y) for y in years],
        "rev": col("TotalRevenue"), "ni": col("NetIncomeCommonStockholders"),
        "ocf": col("OperatingCashFlow"), "capex": col("CapitalExpenditure"), "fcf": col("FreeCashFlow"),
        "cash": col("CashCashEquivalentsAndShortTermInvestments"), "debt": col("TotalDebt"),
        "equity": col("StockholdersEquity"),
        "div": col("CashDividendsPaid", sign=-1), "buy": col("RepurchaseOfCapitalStock", sign=-1),
        "eps": col("DilutedEPS", scale=1),
    }


def co_quarters(rec):
    hq = rec.get("hist_q") or {}
    rev, eps = dict(hq.get("TotalRevenue") or []), dict(hq.get("DilutedEPS") or [])
    # The quarters with revenue; EPS that Yahoo has not posted yet shows as n/a.
    qs = sorted(rev)[-8:] if len(rev) >= 2 else sorted(eps)[-8:]
    if len(qs) < 2:
        return None
    return {"labels": [fy_label(q) for q in qs],
            "rev": [None if rev.get(q) is None else round(rev[q] / 1e9, 2) for q in qs],
            "eps": [eps.get(q) for q in qs]}


def co_pe_hist(rec):
    """Month-end P/E on the last fiscal year's diluted EPS known at the time."""
    eps = sorted((d, v) for d, v in (rec.get("hist_a") or {}).get("DilutedEPS") or [])
    out = []
    for d, close in rec.get("monthly") or []:
        known = [v for fy, v in eps if fy <= d]
        if known and known[-1] > 0:
            out.append([d, round(close / known[-1], 1)])
    return out if len(out) >= 6 else None


def period_returns(closes):
    """1M, 3M, year to date and 1Y returns (%) from [(date, close)]."""
    if len(closes) < 30:
        return [None] * 4
    last_d, last = closes[-1]
    def back(n):
        return (last / closes[-1 - n][1] - 1) * 100 if len(closes) > n else None
    year = last_d[:4]
    prior = [c for d, c in closes if d < f"{year}-01-01"]
    ytd = (last / prior[-1] - 1) * 100 if prior else None
    return [back(21), back(63), ytd, (last / closes[0][1] - 1) * 100]


def co_mates(t, data):
    """The company's sector in its own market (US, Europe or Asia)."""
    rec = data["co"][t]
    return [x for x in data["order"] if data["co"][x]["sector"] == rec["sector"] and data["co"][x]["market"] == rec["market"]]


def co_bench(rec, data):
    return [tuple(p) for p in data["bench"].get(rec["bench"]) or []]


def co_returns(t, data):
    rec = data["co"][t]
    sector = rec["sector"]
    mates = co_mates(t, data)
    rows = [(esc(co_name(rec)), period_returns(rec["closes"]))]
    if len(mates) >= 3:
        rs = [period_returns(data["co"][x]["closes"]) for x in mates]
        avg = [None if any(r[i] is None for r in rs) else sum(r[i] for r in rs) / len(rs) for i in range(4)]
        rows.append((f"{esc(SHORT_SECTOR.get(sector, sector))} average ({len(mates)})", avg))
    bench = co_bench(rec, data)
    if bench:
        rows.append((esc(rec["bench_name"]), period_returns(bench)))
    return rows


def co_risk(rec, spx):
    """Annualised volatility, beta to the benchmark, the year's deepest fall and its path."""
    closes = rec["closes"]
    if len(closes) < 60:
        return None
    sp = {d: c for d, c in spx}
    rows = [(d, c, sp.get(d)) for d, c in closes]
    r, m = [], []
    for (d0, c0, s0), (d1, c1, s1) in zip(rows, rows[1:]):
        r.append(c1 / c0 - 1)
        if s0 and s1:
            m.append((c1 / c0 - 1, s1 / s0 - 1))
    mean = sum(r) / len(r)
    vol = math.sqrt(sum((x - mean) ** 2 for x in r) / (len(r) - 1)) * math.sqrt(252) * 100
    beta = None
    if len(m) > 60:
        ma = sum(b for _, b in m) / len(m)
        sa = sum(a for a, _ in m) / len(m)
        cov = sum((a - sa) * (b - ma) for a, b in m) / (len(m) - 1)
        var = sum((b - ma) ** 2 for _, b in m) / (len(m) - 1)
        beta = cov / var if var else None
    peak, peak_d, mdd, mdd_peak, mdd_d, dd = closes[0][1], closes[0][0], 0.0, closes[0][0], closes[0][0], []
    for d, c in closes:
        if c > peak:
            peak, peak_d = c, d
        x = (c / peak - 1) * 100
        dd.append([d, round(x, 2)])
        if x < mdd:
            mdd, mdd_peak, mdd_d = x, peak_d, d
    spx_vol = None
    if len(spx) > 60:
        sr = [spx[i + 1][1] / spx[i][1] - 1 for i in range(len(spx) - 1)]
        sm = sum(sr) / len(sr)
        spx_vol = math.sqrt(sum((x - sm) ** 2 for x in sr) / (len(sr) - 1)) * math.sqrt(252) * 100
    return {"vol": vol, "spx_vol": spx_vol, "beta": beta, "mdd": mdd, "mdd_from": mdd_peak, "mdd_to": mdd_d,
            "now": dd[-1][1], "dd": dd}


def co_comp(flow):
    """Where revenue goes: costs, tax and other deductions, and what is left as net income."""
    if not flow or flow[-1][0] != "Net income":
        return None
    rev = flow[0][1]
    parts, extra = [], 0.0
    for f in flow[1:-1]:
        if len(f) > 2 and f[2] == "total":
            continue
        if f[1] < 0:
            parts.append([f[0], round(-f[1], 2)])
        else:
            extra += f[1]
    return {"rev": rev, "parts": parts, "extra": round(extra, 2), "ni": flow[-1][1]}


def returns_table(rows):
    head = "".join(f'<th scope="col" class="num">{h}</th>' for h in ("1 month", "3 months", "Year to date", "1 year"))
    body = []
    for i, (label, vals) in enumerate(rows):
        cells = "".join(f'<td class="num">{mv(signed(v, 1, "%")) if v is not None else "n/a"}</td>' for v in vals)
        cls = ' class="co-ret__self"' if i == 0 else ""
        body.append(f'<tr{cls}><th scope="row">{label}</th>{cells}</tr>')
    return (f'<div class="co-tab__wrap"><table class="co-ret"><thead><tr><th scope="col"><span class="visually-hidden">Series</span></th>'
            f'{head}</tr></thead><tbody>{"".join(body)}</tbody></table></div>')


def co_peer_row(t, rec):
    m = co_metrics(rec)
    r = lambda v, d=2: None if v is None else round(v, d)  # noqa: E731
    return {"t": t, "n": co_name(rec), "pe": r(m["pe"], 1), "g": r(m["revg"], 1), "om": r(m["om"], 1),
            "de": r(m["de"], 0), "dy": r(m["dy"], 2)}


def co_cagr(rec):
    """Free cash flow growth a year over the last three fiscal years, when all are positive."""
    h = [v for _, v in rec.get("fcf_hist") or []]
    if len(h) >= 4 and h[-4] > 0 and h[-1] > 0:
        return ((h[-1] / h[-4]) ** (1 / 3) - 1) * 100, len(h)
    return None, None


def co_earnings(cal, t):
    out = []
    for e in (cal.get("events") or {}).values():
        if e.get("kind") == "earnings" and e.get("ticker") == t and e["date"] >= cal_today().isoformat():
            out.append(e)
    return sorted(out, key=lambda e: e["date"])[:1]


def co_ahead(cal, t, base):
    rows = []
    for e in co_earnings(cal, t):
        d = dt.date.fromisoformat(e["date"])
        when = {"before": "before the open", "after": "after the close"}.get(e.get("timing"), "")
        bits = []
        if e.get("status") == "estimated":
            bits.append("Date estimated, not yet confirmed by the company")
        elif when:
            bits.append(f"Reports {when}")
        if e.get("previous"):
            bits.append(f"analysts' estimate: {esc(e['previous'].replace('Est. ', ''))}" + (f", {esc(e['prev_period'])}" if e.get("prev_period") else ""))
        link = calendar_link(cal, d)
        title = "Quarterly results"
        if link:
            title = f'<a class="link" href="{base}{link}">Quarterly results</a>'
        rows.append(f'<li><time datetime="{d}">{day_med(d)}</time><div><b>{title}</b>'
                    f'<span>{"; ".join(bits).capitalize() if bits else ""}</span></div></li>')
    if not rows:
        return '<p>No results date in the calendar yet. It appears here once the company or Yahoo Finance posts one.</p>'
    return f'<ul class="co-cal">{"".join(rows)}</ul><p class="co-src">From the Andra Markets calendar, Yahoo Finance.</p>'


def kpi(name, level, note):
    return (f'<li class="kpi__item"><span class="kpi__name">{name}</span><span class="kpi__level">{level}</span>'
            f'<span class="kpi__chg">{note}</span></li>')


# Legal suffixes left out of a company's name in its search title, so the result reads
# "Drax Group (DRX.L) Stock" and not "Hengli Petrochemical Co.,Ltd. (600346.SS)".
CO_SUFFIX = re.compile(r"[\s,]+(co\.?,?\s*ltd\.?|company limited|co\.?|inc\.?|incorporated|corp\.?|corporation|"
                       r"plc|p\.l\.c\.|ltd\.?|limited|ag|s\.?a\.?|n\.?v\.?|se|spa|s\.p\.a\.|asa|ab|oyj|a/s)$", re.I)


def co_short(name):
    """A company's name without its legal suffixes, for titles; the full name if nothing is left."""
    short = name.strip()
    while True:
        cut = CO_SUFFIX.sub("", short).rstrip(" ,.")
        if cut == short or not cut:
            return short
        short = cut


def co_title(name, t):
    """The company page's search title: what the page holds, in the words people search with,
    as short as fits about 65 characters (Google cuts longer ones)."""
    short = co_short(name)
    for tail in (" Stock: Valuation, Revenue & Peers", " Stock: Valuation & Peers", " Stock"):
        title = f"{short} ({t}){tail}"
        if len(title) <= 65:
            return title
    return title


def company_page(t, data, cal):
    rec = data["co"][t]
    m = co_metrics(rec)
    name = co_name(rec)
    sector = rec["sector"]
    d = dt.date.fromisoformat(m["date"])
    fy = fy_label(rec["fy"])
    base = "../../"
    market = rec["market"]
    where = CO_MARKETS.get(market, CO_MARKETS["us"])[1]
    cur, fcur, fx = rec.get("currency") or "USD", rec.get("fin_currency") or rec.get("currency") or "USD", m["fx"]
    fmoney = lambda v: money(v, fcur)  # noqa: E731  a figure from the reports
    in_bn = f"in billions of {CUR_NAME.get(fcur, fcur)}"
    bench_name = esc(rec["bench_name"])
    peers_all = co_mates(t, data)
    if len(peers_all) >= 4:
        peers = peers_all
        peers_lede = (f"<span translate='no'>{esc(name)}</span> (filled) against the other {len(peers) - 1} {esc(SHORT_SECTOR.get(sector, sector).lower())} "
                      f"companies among {CO_FOLLOWED.get(market, CO_FOLLOWED['us'])}. Tap or hover a dot to read it.")
    else:
        peers = [x for x in data["order"] if data["co"][x]["market"] == market]
        peers_lede = (f"<span translate='no'>{esc(name)}</span> (filled) against {CO_FOLLOWED.get(market, CO_FOLLOWED['us'])}; too few in its sector "
                      f"to compare on their own. Tap or hover a dot to read it.")
    flow = co_flow(rec)
    cagr, _ = co_cagr(rec)
    bench = co_bench(rec, data)
    risk = co_risk(rec, bench)
    can_dcf = rec.get("dcf") and m["fcf"] and m["fcf"] > 0 and rec.get("shares") and m["mcap"] and fx
    payload = {
        "t": t, "name": name, "price": m["price"], "date": m["date"],
        "cur": cur_sym(cur), "pd": 0 if cur == "KRW" else 2, "fcur": cur_sym(fcur), "bn": rec["bench_name"],
        "peers": [co_peer_row(x, data["co"][x]) for x in peers],
        "comp": co_comp(flow), "fy": fy,
        "years": co_hist(rec), "quarters": co_quarters(rec), "pe": co_pe_hist(rec),
        "risk": None,
        # The model runs in the price's currency, so its value per share sits beside the close.
        "dcf": {"fcf": round(m["fcf"] * fx / 1e9, 3), "net_debt": round((m["net_debt"] or 0) * fx / 1e9, 3),
                "shares": round(rec["shares"] / 1e9, 4), "cagr": None if cagr is None else round(cagr, 1)} if can_dcf else None,
        "hist": [[dd, c] for dd, c in rec["closes"]],
        "bench": [[dd, c] for dd, c in bench],
    }
    if risk:
        payload["risk"] = {"dd": risk["dd"]}
    json_payload = json.dumps(payload, separators=(",", ":")).replace("<", "\\u003c")

    chg = f'{mv(("+" if m["chg"] >= 0 else MINUS) + price_txt(abs(m["chg"]), cur))} ({mv(signed(m["chg_pct"], 2, "%"))})'
    # the sector and industry are translated on their own (data-i18n-run), apart from the figures
    lede = f"<span data-i18n-run>{esc(SHORT_SECTOR.get(sector, sector))}{(', ' + esc(rec['industry'])) if rec.get('industry') else ''}.</span> Revenue of {fmoney(m['rev'])} in the year to {fy}"
    if m["revg"] is not None:
        lede += f", {'up' if m['revg'] >= 0 else 'down'} {abs(m['revg']):.1f}%"
    if m["om"] is not None:
        lede += f", with an operating margin of {pct1(m['om'])}"
    lede += "."

    kp = [
        kpi("Market value", money(m["mcap"], cur), (f'{rec["shares"] / 1e9:.2f}bn shares' + (f', {money(m["mcap_usd"])}' if cur != "USD" else ""))
            if m["mcap"] else "Not shown: share classes"),
        kpi("P/E, last 12 months", f'{m["pe"]:.1f}x' if m["pe"] else "n/a",
            f'EPS {cur_signed(rec["ttm_eps"], fcur)}' if rec.get("ttm_eps") is not None else "No EPS yet"),
        kpi("Revenue growth", mv(signed(m["revg"], 1, "%")) if m["revg"] is not None else "n/a", f"Year to {fy}"),
        kpi("Operating margin", pct1(m["om"]) if m["om"] is not None else "n/a", f"Year to {fy}" if m["om"] is not None else "Not reported for banks"),
    ]
    if rec.get("dcf"):
        kp += [
            kpi("Free cash flow", fmoney(m["fcf"]), f"After {fmoney(abs(m['capex']))} capex" if m["capex"] else f"Year to {fy}"),
            kpi("Net debt" if (m["net_debt"] or 0) >= 0 else "Net cash", fmoney(abs(m["net_debt"])) if m["net_debt"] is not None else "n/a",
                f"{fmoney(m['debt'])} debt, {fmoney(m['cash'])} cash" if m["debt"] is not None else ""),
        ]
    else:
        # A lender's cash flow and debt are its customers' money: show earnings and book value instead.
        eq = rec.get("equity")
        kp += [
            kpi("Net income", fmoney(m["ni"]), f"Year to {fy}"),
            kpi("Shareholders' equity", fmoney(eq), f"Price to book {m['mcap'] / (eq * fx):.1f}x" if m["mcap"] and eq and eq > 0 and fx else "Book value"),
        ]
    kp += [
        kpi("Dividend yield", f'{m["dy"]:.2f}%' if m["dy"] else "None", f'{price_txt(rec["div_ttm"], cur)} a share, last 12 months' if m["dy"] else "No dividend in the last year"),
        kpi("52-week range", f'{cur_sym(cur)}{rec["low52"]:,.0f}&ndash;{rec["high52"]:,.0f}' if rec.get("low52") else "n/a", f"Close {price_txt(m['price'], cur)}"),
    ]

    if can_dcf:
        val = f"""<p>A ten-year discounted cash flow model on the last reported free cash flow. Every assumption is on the page: move it and the value follows.</p>
        <div class="co-model">
          <div class="co-ctls">
            <div class="co-ctl"><label for="co-g">Cash flow growth, years 1 to 5 <output id="co-g-o"></output></label><input id="co-g" type="range" min="-5" max="35" step="0.5" value="10"></div>
            <div class="co-ctl"><label for="co-r">Discount rate <output id="co-r-o"></output></label><input id="co-r" type="range" min="6" max="13" step="0.25" value="9"></div>
            <div class="co-ctl"><label for="co-tg">Growth after year 10 <output id="co-tg-o"></output></label><input id="co-tg" type="range" min="0" max="4.5" step="0.25" value="3"></div>
            <button class="co-reset" type="button" id="co-reset">Reset assumptions</button>
          </div>
          <div class="co-verdict">
            <div class="co-v"><span class="co-v__n">Value per share on these assumptions</span><span class="co-v__v" id="co-fv"></span><span class="co-v__c" id="co-fv-c"></span></div>
            <div class="co-v"><span class="co-v__n">Growth the price implies</span><span class="co-v__v" id="co-ig"></span><span class="co-v__c" id="co-ig-c"></span></div>
          </div>
        </div>
        <div class="co-chart" id="co-val"></div>
        <p class="co-src">Base: free cash flow of {fmoney(m["fcf"])} in the year to {fy}, {"net debt" if (m["net_debt"] or 0) >= 0 else "net cash"} of {fmoney(abs(m["net_debt"] or 0))}, {rec["shares"] / 1e9:.2f}bn shares.{f" Converted to {CUR_NAME.get(cur, cur)} at today&rsquo;s rate, the currency the shares trade in." if fcur != cur else ""} Growth fades in a straight line from year 6 to year 10. An Andra Markets model, not a recommendation.</p>"""
    elif not rec.get("dcf"):
        val = ("<p>Not modelled on cash flow. A bank's, insurer's or asset manager's cash flows are mostly its customers' "
               "money, so a free cash flow model says little about its value. Its P/E and dividend sit in the peer "
               "comparison above.</p>")
    else:
        val = (f"<p>Not modelled yet: free cash flow was {fmoney(m['fcf'])} in the year to {fy}, and a cash flow model "
               "needs a positive starting point to mean anything.</p>")

    comp = co_comp(flow)
    if comp and comp["rev"] > 0:
        keep = comp["ni"] / comp["rev"] * 100
        c = cur_sym(fcur)
        if comp["ni"] >= 0:
            comp_line = f"Of every {c}100 of revenue in the year to {fy}, <span translate='no'>{esc(name)}</span> kept {c}{keep:.0f} as net income."
        else:
            comp_line = f"In the year to {fy} costs exceeded revenue: <span translate='no'>{esc(name)}</span> lost {c}{-keep:.0f} for every {c}100 of revenue."
        if comp["extra"] > 0:
            comp_line += f" That includes {fmoney(comp['extra'] * 1e9)} of income on top of revenue, such as interest and investment gains."
        flow_sec = (f'<p class="co-lead">{comp_line}</p><div class="co-chart" id="co-flow"></div>'
                    f'<p class="co-src">Annual report for the year to {fy}, via Yahoo Finance. Items under 0.5% of revenue are folded into the next line.</p>')
    else:
        flow_sec = "<p>Data pending.</p>"
    logo_html = ""
    logo_file = co_logo(t)
    if logo_file:
        logo_html = f'<span class="co-logo"><img src="logo{logo_file.suffix}" alt="" width="200" height="200"></span>'
    hist = co_hist(rec)
    quarters = co_quarters(rec)
    pe_hist = co_pe_hist(rec)
    rets = co_returns(t, data)
    nyears = len(hist["years"]) if hist else 0

    def sec(key, title, inner):
        return f'<section aria-labelledby="co-{key}-t"><h2 id="co-{key}-t">{title}</h2>{inner}</section>'

    src_ar = "Annual reports, via Yahoo Finance."
    s_years = sec("years", f"Revenue and profit, {nyears} years",
                  f'<p>Revenue and net income each fiscal year, {in_bn}. Tap or hover a year to read it.</p>'
                  f'<div class="co-chart" id="co-years"></div>'
                  f'<p class="key"><span><i class="sw-fill"></i>Revenue</span><span><i class="sw-ink"></i>Net income</span></p>'
                  f'<p class="co-read" id="co-years-read" aria-live="polite"></p><p class="co-src">{src_ar}</p>') if hist else ""
    s_q = ""
    if quarters:
        s_q = sec("q", f"Last {len(quarters['labels'])} quarters",
                  f'<p>Revenue {in_bn} and diluted earnings per share, quarter by quarter.</p>'
                  '<div class="co-pair"><div><h3 class="co-h3">Revenue</h3><div class="co-chart" id="co-qrev"></div></div>'
                  '<div><h3 class="co-h3">Earnings per share</h3><div class="co-chart" id="co-qeps"></div></div></div>'
                  '<p class="co-read" id="co-q-read" aria-live="polite"></p>'
                  '<p class="co-src">Quarterly reports, via Yahoo Finance. Quarters are named by the month they end.</p>')
    s_cash = sec("cash", "Cash flow and investment",
                 f'<p>Cash from operations, what went into capital spending, and the free cash flow left, {in_bn}.</p>'
                 '<div class="co-chart" id="co-cash"></div>'
                 '<p class="key"><span><i class="sw-fill"></i>Cash from operations</span><span><i class="sw-down"></i>Capital spending</span><span><i class="sw-ink"></i>Free cash flow</span></p>'
                 f'<p class="co-read" id="co-cash-read" aria-live="polite"></p><p class="co-src">{src_ar}</p>') if hist else ""
    s_bs = sec("bs", "Balance sheet",
               f'<p>Cash and short-term investments, debt and shareholders&rsquo; equity at each fiscal year end, {in_bn}.</p>'
               '<div class="co-chart" id="co-bs"></div>'
               '<p class="key"><span><i class="sw-fill"></i>Cash and investments</span><span><i class="sw-ink"></i>Debt</span><span><i class="sw-hollow"></i>Equity</span></p>'
               f'<p class="co-read" id="co-bs-read" aria-live="polite"></p><p class="co-src">{src_ar} Debt excludes leases.</p>') if hist else ""
    s_sh = sec("sh", "Returns to shareholders",
               f'<p>Dividends paid and shares bought back each fiscal year, against net income, {in_bn}.</p>'
               '<div class="co-chart" id="co-sh"></div>'
               '<p class="key"><span><i class="sw-ink"></i>Dividends</span><span><i class="sw-fill"></i>Buybacks</span><span><i class="k-solid"></i>Net income</span></p>'
               f'<p class="co-read" id="co-sh-read" aria-live="polite"></p><p class="co-src">{src_ar}</p>') if hist else ""
    s_pe = sec("pe", "Valuation over time",
               '<p>The price to earnings ratio at each month end, on the last fiscal year&rsquo;s diluted earnings per share known at the time, against its average over the period.</p>'
               '<div class="co-chart" id="co-pe"></div>'
               '<p class="key"><span><i class="k-solid"></i>P/E</span><span><i class="k-dash"></i>Average</span></p>'
               '<p class="co-read" id="co-pe-read" aria-live="polite"></p>'
               '<p class="co-src">Month-end closes and annual reports, via Yahoo Finance.</p>') if pe_hist else ""
    s_ret = sec("ret", "Share price returns",
                f'<p>Price change over each period to the close of {day_med(d)}, without dividends.</p>{returns_table(rets)}'
                f'<p class="co-src">Yahoo Finance daily closes, in {CUR_NAME.get(cur, cur)}. The sector average is the simple average of its companies among {CO_FOLLOWED.get(market, CO_FOLLOWED['us'])}.</p>')
    s_risk = ""
    if risk:
        beta = f'{risk["beta"]:.2f}' if risk["beta"] is not None else "n/a"
        spx_vol = f'; the {bench_name} moved {risk["spx_vol"]:.0f}%' if risk.get("spx_vol") else ""
        vol_txt = f'{risk["vol"]:.0f}%'
        fall_dates = f'{day_med(dt.date.fromisoformat(risk["mdd_from"]))} to {day_med(dt.date.fromisoformat(risk["mdd_to"]))}'
        below = mv(signed(risk["now"], 1, "%")) if risk["now"] < -0.05 else "At its high"
        figs = ('<ul class="kpi co-risk">'
                + kpi("Volatility, 1 year", vol_txt, "Annualised daily moves" + spx_vol)
                + kpi(f"Beta to the {bench_name}", beta, "1.0 moves with the market")
                + kpi("Deepest fall, 1 year", mv(signed(risk["mdd"], 1, "%")), fall_dates)
                + kpi("Below its high", below, "Against the year&rsquo;s highest close")
                + '</ul>')
        s_risk = sec("risk", "Risk",
                     f'<p>How much the shares move, and how far they have fallen from their high over the past year.</p>{figs}'
                     '<div class="co-chart" id="co-dd"></div><p class="co-read" id="co-dd-read" aria-live="polite"></p>'
                     f'<p class="co-src">Yahoo Finance daily closes. Beta from daily returns against the {bench_name}.</p>')

    spx_note = "" if bench else f" The {bench_name} series is pending."
    # US companies: the live price, news and analysts from the profile API.
    live = market == "us" and bool(PROFILE_API)
    live_attrs = (f' data-mode="company" data-api="{esc(PROFILE_API)}" data-t="{fin_ticker(t)}" data-name="{esc(name)}"'
                  f' data-exchange="{esc(rec.get("exchange") or "")}"') if live else ""
    ids = (lambda k: f' id="pf-{k}"') if live else (lambda k: "")
    s_live = pf_news_analysts(f'<span translate="no">{esc(name)}</span>') if live else ""
    tab_list = [("overview", "Overview"), ("valuation", "Valuation"), ("income", "Income"), ("balance", "Balance and cash"),
                ("price", "Price and risk")] + ([("news", "News and analysts")] if live else []) + [("ahead", "Ahead"), ("memo", "Memo")]
    tabs_html = "".join(f'<button type="button" role="tab" id="co-tab-{k}" aria-controls="co-pane-{k}" aria-selected="{"true" if k == "overview" else "false"}" data-tab="{k}">{lab}</button>'
                        for k, lab in tab_list)
    news_pane = (f'<div class="co-pane" id="co-pane-news" role="tabpanel" data-tab="news" hidden><div class="co-split">{s_live}</div></div>' if live else "")
    body = f"""<main id="main" class="page dd co" data-co{live_attrs}>
  <div class="wrap dd__grid">
    <header class="page__head dd__head{" co-head--logo" if logo_html else ""}">
      <p class="dd__crumbs"><a href="../">Companies</a> <span aria-hidden="true">/</span> {esc(SHORT_SECTOR.get(sector, sector))}</p>
      <h1 class="page__title"><span translate="no">{esc(name)}</span></h1>
      {logo_html}
      <p class="co-quote"><span class="co-px"{ids("px")}>{price_txt(m["price"], cur)}</span><span class="co-chg"{ids("chg")}>{chg} <span data-i18n-run>on the day</span></span><span class="note__meta" data-i18n-run{ids("qmeta")}><span translate="no">{esc(t)}, {esc(rec.get("exchange") or "")}</span>. Close {day_med(d)}.</span></p>
      <p class="lede">{lede}</p>
      <div class="co-acts">
        <button class="btn" type="button" data-soon="The portfolio monitor is coming soon: you will be able to follow {esc(name)} and your other holdings here.">Add to portfolio monitor</button>
        <button class="btn btn--ghost" type="button" data-soon="Alerts are coming soon: you will get an email before and after {esc(name)}'s results.">Alert me on results</button>
        <p class="co-acts__status" role="status" aria-live="polite"></p>
      </div>
    </header>
    <nav class="co-tabs" role="tablist" aria-label="Sections of this company's page">{tabs_html}</nav>
    <div class="page__body co__body co-panes">
      <div class="co-pane" id="co-pane-overview" role="tabpanel" data-tab="overview">
        <div class="co-split">
          <section aria-labelledby="co-peers-t">
            <h2 id="co-peers-t">Against its peers</h2>
            <p>{peers_lede}</p>
            <div class="co-chart" id="co-peers"></div>
            <p class="co-read" id="co-peers-read" aria-live="polite"></p>
            <p class="co-src">Yahoo Finance, {day_med(d)}. P/E on the last four quarters' diluted EPS; revenue growth and operating margin for each company's last fiscal year; debt to equity at the last balance sheet; dividend yield on the last 12 months' dividends.</p>
          </section>
          <aside class="report__side" aria-labelledby="side-title">
            <h2 class="report__side-title" id="side-title">Key figures</h2>
            <ul class="kpi">{"".join(kp)}</ul>
            <p class="report__src">Yahoo Finance: annual report for the year to {fy}, balance sheet at {fy_label(rec["bs_date"]) if rec.get("bs_date") else fy}, close of {day_med(d)}.</p>
          </aside>
        </div>
      </div>
      <div class="co-pane" id="co-pane-valuation" role="tabpanel" data-tab="valuation" hidden>
        <div class="co-split">
          {s_pe}
          <section aria-labelledby="co-val-t">
            <h2 id="co-val-t">Valuation</h2>
            {val}
          </section>
        </div>
      </div>
      <div class="co-pane" id="co-pane-income" role="tabpanel" data-tab="income" hidden>
        <div class="co-two">
          {s_years}
          {s_q}
          <section class="co-wide" aria-labelledby="co-flow-t">
            <h2 id="co-flow-t">Where revenue goes</h2>
            {flow_sec}
          </section>
        </div>
      </div>
      <div class="co-pane" id="co-pane-balance" role="tabpanel" data-tab="balance" hidden>
        <div class="co-two">
          {s_cash}
          {s_bs}
          {s_sh}
        </div>
      </div>
      <div class="co-pane" id="co-pane-price" role="tabpanel" data-tab="price" hidden>
        <div class="co-two">
          <section aria-labelledby="co-ctx-t">
            <h2 id="co-ctx-t">Against the market</h2>
            <p><span translate="no">{esc(name)}</span> and the {bench_name} over the past year, both rebased to 100, each in its own currency.{spx_note}</p>
            <div class="co-chart" id="co-ctx"></div>
            <p class="key"><span><i class="k-solid"></i><span translate="no">{esc(name)}</span></span><span><i class="k-dash"></i>{bench_name}</span></p>
            <p class="co-read" id="co-ctx-read" aria-live="polite"></p>
            <p class="co-src">Yahoo Finance, daily closes to {day_med(d)}.</p>
          </section>
          {s_ret}
          {s_risk}
        </div>
      </div>
      {news_pane}
      <div class="co-pane" id="co-pane-ahead" role="tabpanel" data-tab="ahead" hidden>
        <section aria-labelledby="co-ahead-t">
          <h2 id="co-ahead-t">Ahead</h2>
          {co_ahead(cal, t, base)}
        </section>
      </div>
      <div class="co-pane" id="co-pane-memo" role="tabpanel" data-tab="memo" hidden>
        <section aria-labelledby="co-memo-t">
          <h2 id="co-memo-t">Investment memo</h2>
          <div class="co-gate">
            <p>Coming with the Andra Markets subscription: a full memo on <span translate="no">{esc(name)}</span>, written for professionals.</p>
            <ul>
              <li>The thesis and what would change it</li>
              <li>Segment by segment, with the model's full workings</li>
              <li>Three scenarios with their assumptions</li>
              <li>What to watch at the next results</li>
            </ul>
          </div>
        </section>
      </div>
      <p class="co-legal">For information only. Not investment advice.</p>
    </div>
  </div>
  <script type="application/json" id="co-data">{json_payload}</script>
</main>"""
    return shell(
        title=esc(co_title(name, t)),
        desc=esc(f"{co_short(name)} ({t}) stock: valuation, peers, revenue to profit and the share price against the market. {html.unescape(lede)}"),
        body=body, home=base, base=base, path=f"companies/{co_slug(t)}/", scripts=("company.js", "profile.js") if live else ("company.js",),
        daily=True,  # its title and description are made of the company's name and figures: kept in English
    )


GLOBE_WEEKS = 104     # weekly returns the globe's ties are measured on
GLOBE_TIE = 0.5       # the least correlation that counts as a tie
GLOBE_PER = 3         # ties drawn from each company: its closest
GLOBE_FAR = 0.4       # and its closest in another sector, if they are at least this close: the long arcs
GLOBE_MOST = 3000     # and no more than this many in all, the strongest first


def globe_data(data, ranked, ms):
    """The Companies index's globe (assets/globe.js): each company in rank order as
    [folder, name, ticker, sector, market, last move in basis points], and the ties
    between companies whose weekly returns move together, [a, b, correlation x 100].
    Weekly, Friday to Friday, so markets that close hours apart are compared over the
    same week; measured here, not in the browser, from the Lab's closes. With no closes
    the globe has its companies and no ties."""
    from operator import mul
    sectors = []
    for t in ranked:
        sec = data["co"][t]["sector"]
        if sec not in sectors:
            sectors.append(sec)
    co = [[co_slug(t), html.unescape(co_name(data["co"][t])), t, sectors.index(data["co"][t]["sector"]), data["co"][t]["market"],
           round((ms[t]["chg_pct"] or 0) * 100)] for t in ranked]
    try:
        closes = json.loads(LAB_CLOSES.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        closes = {}
    last = max((v["closes"][-1][0] for v in closes.values() if v.get("closes")), default=None)
    z = {}
    if last:
        end = dt.date.fromisoformat(last)
        end -= dt.timedelta(days=(end.weekday() - 4) % 7)  # the last Friday
        fridays = [(end - dt.timedelta(weeks=k)).isoformat() for k in range(GLOBE_WEEKS, -1, -1)]
        for i, t in enumerate(ranked):
            rows = (closes.get(t) or {}).get("closes") or []
            if len(rows) < 60 or rows[0][0] > fridays[0]:
                continue
            levels, k = [], 0
            for f in fridays:  # the last close on or before each Friday
                while k + 1 < len(rows) and rows[k + 1][0] <= f:
                    k += 1
                levels.append(rows[k][1])
            r = [math.log(b / a) for a, b in zip(levels, levels[1:])]
            mean = sum(r) / len(r)
            sd = math.sqrt(sum((x - mean) ** 2 for x in r))
            if sd > 0:
                z[i] = [(x - mean) / sd for x in r]
    idx = sorted(z)
    best = {i: [] for i in idx}
    for a, i in enumerate(idx):
        zi = z[i]
        for j in idx[a + 1:]:
            c = sum(map(mul, zi, z[j]))
            if c >= GLOBE_FAR:
                best[i].append((c, j))
                best[j].append((c, i))
    links = {}
    for i, near in best.items():
        near.sort(reverse=True)
        for c, j in [x for x in near if x[0] >= GLOBE_TIE][:GLOBE_PER]:
            links[(min(i, j), max(i, j))] = round(c * 100)
        # one tie out of its own sector, so the globe shows what crosses sectors too
        for c, j in near:
            if co[j][3] != co[i][3]:
                links[(min(i, j), max(i, j))] = round(c * 100)
                break
    return {"co": co, "sectors": [SHORT_SECTOR.get(x, x) for x in sectors], "slugs": [slug_s(x) for x in sectors],
            "links": sorted([a, b, c] for (a, b), c in sorted(links.items(), key=lambda x: -x[1])[:GLOBE_MOST]),
            "weeks": GLOBE_WEEKS, "asof": str(max(ms[t]["date"] for t in ranked))[:10]}


def companies_index(data):
    sectors, markets = {}, {}
    for t in data["order"]:
        sectors.setdefault(data["co"][t]["sector"], []).append(t)
        markets.setdefault(data["co"][t]["market"], []).append(t)
    order = sorted(sectors, key=lambda s: (-len(sectors[s]), s))
    n = len(data["order"])
    chips = (f'<button type="button" class="chip" data-cofilter="all" aria-pressed="true">All sectors <span class="chip__n">{n}</span></button>'
             + "".join(f'<button type="button" class="chip" data-cofilter="{slug_s(s)}" aria-pressed="false">{esc(SHORT_SECTOR.get(s, s))} '
                       f'<span class="chip__n">{len(sectors[s])}</span></button>' for s in order))
    mchips = (f'<button type="button" class="chip" data-comarket="all" aria-pressed="true">All markets <span class="chip__n">{n}</span></button>'
              + "".join(f'<button type="button" class="chip" data-comarket="{k}" aria-pressed="false">{label} '
                        f'<span class="chip__n">{len(markets[k])}</span></button>' for k, (label, _) in CO_MARKETS.items() if k in markets))
    # One ranking across the three markets: market value in dollars.
    ms = {t: co_metrics(data["co"][t]) for t in data["order"]}
    ranked = sorted(data["order"], key=lambda t: -(ms[t]["mcap_usd"] or data["co"][t].get("cap") or 0))
    rows = []
    last = None
    for i, t in enumerate(ranked, 1):
        rec, m = data["co"][t], ms[t]
        last = max(last or m["date"], m["date"])
        pe_txt = f'{m["pe"]:.1f}x' if m["pe"] else "n/a"
        usd = m["mcap_usd"] or rec.get("cap")
        rows.append(
            f'<tr data-sector="{slug_s(rec["sector"])}" data-market="{rec["market"]}" data-t="{fin_ticker(t) if rec["market"] == "us" else t}" '
            f'data-q="{esc(" ".join(sorted({t.lower(), fin_ticker(t).lower()})) + " " + html.unescape(co_name(rec)).lower())}"><td class="co-tab__rank">{i}</td>'
            f'<td class="co-tab__name"><a href="{co_slug(t)}/">{esc(co_name(rec))}</a><span>{esc(t)}</span></td>'
            f'<td class="co-tab__sec" data-label="Sector">{esc(SHORT_SECTOR.get(rec["sector"], rec["sector"]))}</td>'
            f'<td class="num" data-label="Close">{price_txt(m["price"], rec.get("currency") or "USD")}</td>'
            f'<td class="num" data-label="Day">{mv(signed(m["chg_pct"], 2, "%"))}</td>'
            f'<td class="num" data-label="Value">{money(usd)}</td>'
            f'<td class="num" data-label="P/E">{pe_txt}</td></tr>')
    globe = json.dumps(globe_data(data, ranked, ms), separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
    body = f"""<main id="main" class="page co-index" data-mode="index" data-api="{esc(PROFILE_API)}">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Companies</h1>
    </header>
    <noscript><style>.co-globe{{display:none}}</style></noscript>
    <section class="co-globe" aria-labelledby="co-globe-h">
      <div class="lens-h"><h2 class="visually-hidden" id="co-globe-h">The companies as a globe</h2><p class="lens-read" aria-live="polite"></p></div>
      <canvas class="lens" role="img" aria-label="A turning globe of the companies below, grouped by sector."></canvas>
      <script type="application/json" id="globe-data">{globe}</script>
    </section>
    <form class="pf-field co-index__search" role="search" id="pf-form" hidden>
      {icon("magnifying-glass")}
      <input type="search" id="pf-q" name="q" aria-label="Search companies by ticker or name" placeholder="Search by ticker or name, any US-listed company" role="combobox" aria-expanded="false" aria-controls="pf-res" aria-autocomplete="list" autocomplete="off" spellcheck="false">
      <kbd>Enter</kbd>
    </form>
    <p class="pf-status" id="pf-status" role="status" aria-live="polite"></p>
    <div class="pf-more" id="pf-more" hidden>
      <h2 class="pf-more__h" id="pf-more-h">Other US-listed companies</h2>
      <ul class="pf-list" id="pf-res" role="listbox" aria-labelledby="pf-more-h"></ul>
    </div>
    <div class="filters" role="group" aria-label="Filter companies by market">{mchips}</div>
    <div class="filters" role="group" aria-label="Filter companies by sector">{chips}</div>
    <p class="filters__status co-index__status" role="status" aria-live="polite">Showing all {n} companies</p>
    <div class="co-tab__wrap">
      <table class="co-tab">
        <thead><tr><th scope="col"><span class="visually-hidden">Rank</span></th><th scope="col">Company</th><th scope="col">Sector</th><th scope="col" class="num">Close</th><th scope="col" class="num">Day</th><th scope="col" class="num">Market value</th><th scope="col" class="num">P/E</th></tr></thead>
        <tbody>{"".join(rows)}</tbody>
      </table>
    </div>
    <p class="co-src">Members: State Street SPY holdings (US), iShares STOXX Europe 600 holdings (Europe) and Yahoo Finance's screener for Japan, Taiwan, South Korea, Hong Kong, mainland China and India (Asia). Prices and figures: Yahoo Finance, latest close to {day_med(dt.date.fromisoformat(last))}. Closes in each company's own currency; market value in dollars at today's rates. P/E on the last four quarters' diluted EPS, or the last fiscal year's where a company reports half-yearly.</p>
  </div>
</main>"""
    return shell(title="Companies: Andra Markets",
                 desc=f"{CO_TOTAL} companies in the US, Europe and Asia, each with valuation, peers and results.",
                 body=body, home="../", base="../", path="companies/", scripts=("profile.js", "globe.js"))


# World markets ------------------------------------------------------------------

WORLD_DATA = ROOT / ".cache" / "world" / "world.json"
# Axis key -> (label, short label for the radar, unit, is a move (red/green), note).
WORLD_AXIS = {
    "ret1m": ("Index return, 1 month", "1M return", "%", True, "The main index's price change over the last month, in local currency. Where the index has no free history a fund that tracks the market stands in, named in its place: at home in local currency for Poland, Romania, Colombia, Thailand and Vietnam; in New York in US dollars, so including the currency's move, for Saudi Arabia, the UAE, Qatar, Kuwait, the Philippines, Chile and Peru."),
    "ytd": ("Index return, year to date", "YTD return", "%", True, "The main index's price change since the last close of last year, in local currency, with the same stand-ins."),
    "vol3m": ("Volatility, 3 months", "Volatility", "%", False, "Annualised standard deviation of the index's daily returns over three months."),
    "fx": ("Currency against the dollar", "Currency", "%", True, "Change in the dollar value of the local currency since the end of last year: above zero, the currency gained."),
    "y10": ("10-year government bond yield", "10Y yield", "%", False, "Long-term government bond yield, monthly average."),
    "gdp": ("GDP growth", "GDP growth", "%", False, "Real GDP growth in the latest year the source has published."),
    "cpi": ("Inflation", "Inflation", "%", False, "Consumer prices, year on year: the latest month where it is recent, else the latest year."),
    "unemp": ("Unemployment", "Unemployment", "%", False, "Unemployment rate: the latest month where it is recent, else the latest year."),
}
WORLD_DEFAULT = ["USA", "DEU", "JPN"]


def load_world():
    try:
        w = json.loads(WORLD_DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return w if w.get("figures") else None


def world_when(rec):
    """A figure's date as printed: a day, a month or a year."""
    d = rec["date"]
    if len(d) == 10:
        return day_med(dt.date.fromisoformat(d))
    if len(d) == 7:
        return f"{dt.date.fromisoformat(d + '-01'):%b %Y}"
    return d


def world_fig(axis, rec):
    """A figure in its table cell: moves signed and coloured, levels in ink."""
    if not rec:
        return '<span class="wm-na">No figure</span>'
    label, _, unit, move, _ = WORLD_AXIS[axis]
    txt = signed(rec["v"], 2, unit) if move else f'{rec["v"]:.2f}{unit}'.replace("-", MINUS)
    return mv(txt) if move else txt


# Where each market's exchange is, [longitude, latitude]: its ring and its arcs start there.
WORLD_CITY = {"USA": (-74.0, 40.7), "CAN": (-79.4, 43.7), "MEX": (-99.1, 19.4), "BRA": (-46.6, -23.6), "ARG": (-58.4, -34.6),
              "GBR": (-0.1, 51.5), "DEU": (8.7, 50.1), "FRA": (2.35, 48.86), "ITA": (9.19, 45.46), "ESP": (-3.7, 40.4),
              "NLD": (4.9, 52.4), "CHE": (8.54, 47.37), "SWE": (18.07, 59.33), "TUR": (28.98, 41.01), "ISR": (34.78, 32.08),
              "ZAF": (28.05, -26.2), "IND": (72.88, 19.08), "CHN": (121.47, 31.23), "HKG": (114.17, 22.32),
              "JPN": (139.69, 35.69), "KOR": (126.98, 37.57), "TWN": (121.56, 25.03), "IDN": (106.85, -6.21),
              "SGP": (103.82, 1.35), "AUS": (151.21, -33.87),
              "NOR": (10.75, 59.91), "DNK": (12.57, 55.68), "FIN": (24.94, 60.17), "BEL": (4.35, 50.85), "AUT": (16.37, 48.21),
              "IRL": (-6.26, 53.35), "PRT": (-9.14, 38.72), "GRC": (23.73, 37.98), "EST": (24.75, 59.44), "LVA": (24.11, 56.95),
              "LTU": (25.28, 54.69), "MYS": (101.69, 3.14), "NZL": (174.78, -41.29), "POL": (21.01, 52.23), "ROU": (26.1, 44.43),
              "COL": (-74.07, 4.71), "THA": (100.5, 13.75), "VNM": (106.63, 10.82), "SAU": (46.68, 24.71), "ARE": (55.27, 25.2),
              "QAT": (51.53, 25.29), "KWT": (47.98, 29.38), "PHL": (120.98, 14.6), "CHL": (-70.65, -33.45), "PER": (-77.04, -12.05)}
WORLD_TIE = 0.45  # the least correlation of weekly returns that draws an arc between two markets


def world_globe(figs):
    """The Earth on the World page (assets/earth.js): each market with its exchange's place,
    its last session and its month and year, and the arcs between the markets whose weekly
    returns over a year move together (each market's three closest at WORLD_TIE or more)."""
    markets, z = [], {}
    for iso, name, _, index, *_ in WORLD_MARKETS:
        f = figs.get(iso, {})
        lon, lat = WORLD_CITY[iso]
        markets.append({"iso": iso, "name": name, "index": index, "lon": lon, "lat": lat,
                        "d1": (f.get("d1") or {}).get("v"), "m1": (f.get("ret1m") or {}).get("v"),
                        "ytd": (f.get("ytd") or {}).get("v")})
        r = (f.get("wk") or {}).get("r")
        if r and len(r) == 52:
            mean = sum(r) / len(r)
            sd = math.sqrt(sum((x - mean) ** 2 for x in r))
            if sd:
                z[iso] = [(x - mean) / sd for x in r]
    order = [m["iso"] for m in markets]
    links = {}
    for a in z:
        near = sorted(((sum(x * y for x, y in zip(z[a], z[b])), b) for b in z if b != a), reverse=True)
        for c, b in near[:3]:
            if c >= WORLD_TIE:
                links[tuple(sorted((order.index(a), order.index(b))))] = round(c * 100)
    dates = [f["d1"]["date"] for f in figs.values() if "d1" in f]
    return {"markets": markets, "links": sorted([a, b, c] for (a, b), c in links.items()), "asof": max(dates) if dates else "",
            "hours": True, "pick": '.wm-pick [data-m="{id}"]', "hint": "Point at a country; a click adds it to the comparison below.",
            "tex": {k: f"{n}?v={ver(n)}" for k, n in (("day", "earth-day.jpg"), ("night", "earth-night.jpg"), ("topo", "earth-relief.jpg"))}}


def world_scale(figs):
    """Each axis's lowest and highest figure across the markets: the radar's shared scale."""
    out = {}
    for a in WORLD_AXES:
        vals = [(f[a]["v"], iso) for iso, f in figs.items() if a in f]
        if vals:
            out[a] = {"lo": min(vals)[0], "hi": max(vals)[0], "lo_m": min(vals)[1], "hi_m": max(vals)[1]}
    return out


def world_page(w):
    names = {m[0]: m[1] for m in WORLD_MARKETS}
    index = {m[0]: m[3] for m in WORLD_MARKETS}
    figs = w["figures"] if w else {}
    if not w:
        body = """<main id="main" class="page dd">
  <div class="wrap dd__grid">
    <header class="page__head dd__head"><h1 class="page__title">World markets</h1>
      <p class="lede">Fifty markets compared on the same scale.</p><p class="note__meta">Data pending.</p></header>
    <section class="dd__main"><div class="dd__plot dd__plot--pending"><p class="dd__pending">Data pending</p></div></section>
  </div>
</main>"""
        return shell(title="World markets: Andra Markets", desc="Fifty markets compared on the same scale.",
                     body=body, home="../", base="../", path="world/")
    scale = world_scale(figs)
    updated = dt.datetime.fromisoformat(w["updated"]).astimezone(NY)
    chips = "".join(
        f'<button type="button" class="chip" data-m="{iso}" aria-pressed="{"true" if iso in WORLD_DEFAULT else "false"}">{esc(nm)}</button>'
        for iso, nm, *_ in WORLD_MARKETS)
    payload = json.dumps({
        "axes": [{"k": a, "label": WORLD_AXIS[a][0], "short": WORLD_AXIS[a][1], "unit": WORLD_AXIS[a][2], "move": WORLD_AXIS[a][3]}
                 for a in WORLD_AXES],
        "markets": [{"iso": iso, "name": nm, "index": idx} for iso, nm, _, idx, *_ in WORLD_MARKETS],
        "figures": {iso: {a: {"v": r["v"], "when": world_when(r), "src": r["src"]} for a, r in f.items() if a in WORLD_AXIS}
                    for iso, f in figs.items()},
        "scale": scale, "start": WORLD_DEFAULT}, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
    ranges = "".join(
        f'<li class="kpi__item"><span class="kpi__name">{WORLD_AXIS[a][1]}</span>'
        f'<span class="kpi__level">{world_fig(a, {"v": sc["lo"]})} to {world_fig(a, {"v": sc["hi"]})}</span>'
        f'<span class="kpi__chg">{esc(names[sc["lo_m"]])} to {esc(names[sc["hi_m"]])}</span></li>'
        for a, sc in scale.items())
    head = "".join(f'<th scope="col" class="num">{WORLD_AXIS[a][1]}</th>' for a in WORLD_AXES)
    rows = "".join(
        f'<tr><th scope="row">{esc(names[iso])}<span>{esc(index[iso])}</span></th>'
        + "".join(f'<td class="num">{world_fig(a, figs.get(iso, {}).get(a))}</td>' for a in WORLD_AXES) + "</tr>"
        for iso in names)
    # Each axis's sources, with the dates its figures carry.
    src_rows = []
    for a in WORLD_AXES:
        by = {}
        for iso, f in figs.items():
            if a in f:
                by.setdefault(f[a]["src"], []).append(world_when(f[a]))
        missing = [names[iso] for iso in names if a not in figs.get(iso, {})]
        parts = "; ".join(f"{esc(src)}, {', '.join(sorted(set(ds), key=ds.index)[:3])}{' and others' if len(set(ds)) > 3 else ''}"
                          for src, ds in by.items())
        # Each sentence is its own translation run, and so is each country: the dated sources
        # and the list of countries change from one build to the next.
        if a == "fx" and "United States" in missing:
            missing = [m for m in missing if m != "United States"]
            fx_note = ' <span data-i18n-run>The United States has no figure: its currency is the dollar.</span>'
        else:
            fx_note = ""
        gap = (' <span data-i18n-run>No free official source publishes a figure for:</span> '
               + ", ".join(f"<span data-i18n-run>{esc(m)}</span>" for m in missing) + "." if missing else "") + fx_note
        src_rows.append(f'<li><span><span data-i18n-run>{WORLD_AXIS[a][0]}. {WORLD_AXIS[a][4]}</span> <span data-i18n-run>{parts}.</span>{gap}</span></li>')
    globe = json.dumps(world_globe(figs), separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
    body = f"""<main id="main" class="page dd wm" data-world>
  <div class="wrap dd__grid">
    <header class="page__head dd__head">
      <h1 class="page__title">World markets</h1>
      <p class="lede">Fifty markets on the same eight measures: how their stock markets and currencies have done, how volatile they are, what their governments pay to borrow, and how their economies are growing, pricing and hiring.</p>
      <p class="note__meta">Yahoo Finance, OECD, World Bank, IMF. Updated {updated.day} {updated:%b %Y}, {updated:%-I:%M} {updated.strftime('%p').lower()} ET.</p>
      <div class="wm-globe" hidden>
        <canvas class="wm-globe__gl" aria-hidden="true"></canvas>
        <canvas class="wm-globe__top" role="img" aria-label="The Earth, turning, with the fifty markets' countries coloured for their last session. Every figure is in the tables below."></canvas>
        <p class="visually-hidden wm-globe__read" aria-live="polite"></p><p class="visually-hidden wm-globe__stats"></p>
        <script type="application/json" id="wg-data">{globe}</script>
      </div>
    </header>
    <section class="dd__main wm-main" aria-label="Compare markets">
      <div class="dd__cgroup"><span class="cl__glabel" id="wm-pick-l">Compare up to three</span>
        <div class="dd__toggles wm-pick" role="group" aria-labelledby="wm-pick-l">{chips}</div></div>
      <p class="dd__status" role="status" aria-live="polite"></p>
      <figure class="dd__chart"><div class="dd__plot wm-plot" role="img" tabindex="0" aria-label="Radar chart of the markets compared"></div>
        <figcaption><p class="key dd__key"></p><p class="dd__read" aria-live="polite"></p></figcaption></figure>
      <noscript><p class="dd__pending">The radar needs JavaScript. Every figure is in the table below.</p></noscript>
      <div class="wm-cmp__wrap"><table class="wm-cmp" hidden><caption class="visually-hidden">The markets compared, each figure with its date and source</caption>
        <thead></thead><tbody></tbody></table></div>
      <script type="application/json" id="wm-data">{payload}</script>
    </section>
    <aside class="report__side dd__side" aria-labelledby="side-title">
      <h2 class="report__side-title" id="side-title">The scale</h2>
      <ul class="kpi wm-scale">{ranges}</ul>
      <p class="report__src">Each axis runs from the lowest figure among the 50 markets, near the centre, to the highest, at the edge.</p>
    </aside>
    <div class="page__body dd__text wm-text">
      <section aria-labelledby="wm-all"><h2 id="wm-all">Every figure</h2>
        <div class="wm-tab__wrap" tabindex="0"><table class="wm-tab"><caption class="visually-hidden">Eight measures for 50 markets</caption>
          <thead><tr><th scope="col">Market</th>{head}</tr></thead><tbody>{rows}</tbody></table></div></section>
      <section aria-labelledby="wm-how"><h2 id="wm-how">How to read it</h2>
        <p>Each spoke is one measure, scaled from the lowest figure among the 50 markets (near the centre) to the highest (at the edge), so every market is placed against the same range. Outward means a higher figure, not a better one: higher volatility, inflation or unemployment points outward too. A gap in a market's outline is a measure with no figure: none is estimated.</p>
        <p>Stock market and currency figures are daily. The economic figures come out monthly or yearly and are published with a lag, so each one carries its own date in the comparison table, and markets can be compared on different months or years.</p></section>
      <section aria-labelledby="wm-src"><h2 id="wm-src">Sources</h2><ul class="ruled wm-src">{"".join(src_rows)}<li><span>The globe. The Earth's surface and night lights are NASA's Blue Marble and Black Marble imagery (NASA Earth Observatory, Visible Earth), shown in grey; country outlines are from Natural Earth. Each country is coloured for its index's last session, and an arc joins two markets whose weekly returns over the past year have a correlation of {WORLD_TIE:.2f} or more. Rings mark exchanges inside their regular trading hours; public holidays are not taken into account.</span></li></ul>
        <p>For information only. Not investment advice.</p></section>
    </div>
  </div>
</main>"""
    return shell(title="World markets: Andra Markets",
                 desc="Fifty markets compared on one radar: index returns, volatility, bond yields, currency, growth, inflation and unemployment, each with its official source and date.",
                 body=body, home="../", base="../", path="world/", scripts=("world.js", "earth-geo.js", "earth.js"))


# Fed & Rates (fed-rates/) ---------------------------------------------------------
# Figures from tools/fedrates_data.py (.cache/fedrates/fedrates.json), one block
# per panel, each with its own source and date. A block not fetched yet keeps
# its panel with "Data pending".

FEDRATES_DATA = ROOT / ".cache" / "fedrates" / "fedrates.json"
DOWNLOAD_ICON = ('<svg class="icon" aria-hidden="true" viewBox="0 0 256 256"><path fill="currentColor" d="M224,144v64a8,8,0,0,1-8,8H40a8,'
                 '8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0Zm-101.66,5.66a8,8,0,0,0,11.32,0l40-40a8,8,0,0,0-11.32-11.32L136,'
                 '124.69V32a8,8,0,0,0-16,0v92.69L93.66,98.34a8,8,0,0,0-11.32,11.32Z"/></svg>')


def load_fedrates():
    try:
        return json.loads(FEDRATES_DATA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def et_stamp(iso_time):
    """"30 Oct 2026, 2:45 pm ET" from an ISO time."""
    t = dt.datetime.fromisoformat(iso_time).astimezone(NY)
    return f"{day_med(t.date())}, {clock(t)} ET"


def meeting_short(iso_day):
    d = dt.date.fromisoformat(iso_day)
    return f"{d:%b} '{d:%y}"  # "Dec '26": "Dec 26" read as a day


def meeting_days(m):
    a, b = dt.date.fromisoformat(m["first"]), dt.date.fromisoformat(m["last"])
    if a == b:
        return day_med(b)
    if a.month == b.month:
        return f"{a.day} and {b.day} {b:%b %Y}"
    return f"{a.day} {a:%b} and {b.day} {b:%b %Y}"


def bp_name(bp):
    return "Hold" if bp == 0 else f"Cut {abs(bp)} bp" if bp < 0 else f"Hike {bp} bp"


def fr_decision(m, policy):
    """The change in the target range at a past meeting, from the upper bound's history."""
    hist = (policy or {}).get("upper_hist") or {}
    days = sorted(hist)
    before = [d for d in days if d <= m["first"]]
    after = [d for d in days if d > m["last"]]
    if not before or not after:
        return None
    return round((hist[after[0]] - hist[before[-1]]) * 100)


def fr_panel(pid, title, intro, inner, source, save=True):
    btn = (f'<button type="button" class="btn btn--sm btn--ghost fr__save" data-save="{pid}">{DOWNLOAD_ICON}'
           f'<span>Save image</span></button>' if save else "")
    return (f'<section class="fr__panel" id="{pid}" aria-labelledby="{pid}-h">'
            f'<div class="fr__ph"><h2 id="{pid}-h">{title}</h2>{btn}</div>'
            f'<p class="fr__intro">{intro}</p>{inner}<p class="fr__src">{source}</p></section>')


def fr_figure(pid, label):
    return (f'<figure class="dd__chart fr__fig"><div class="dd__plot fr__plot" id="{pid}-plot" role="img" tabindex="0" '
            f'aria-label="{label}"></div><figcaption><p class="key fr__key" id="{pid}-key"></p>'
            f'<p class="dd__read" id="{pid}-read" aria-live="polite"></p></figcaption></figure>')


FR_PENDING = '<div class="dd__plot dd__plot--pending"><p class="dd__pending">Data pending</p></div>'


def fr_payload(d):
    """What assets/fedrates.js draws: the panels' series, dates already formatted."""
    out = {}
    c = d.get("curve")
    if c:
        out["curve"] = {"tenors": c["tenors"], "years": c["years"], "curves": {k: c["curves"][k] for k in ("now", "1W", "1M", "1Y") if k in c["curves"]},
                        "dates": {k: day_med(dt.date.fromisoformat(v)) for k, v in c["dates"].items()}}
        it = d.get("intraday")
        if it and dt.datetime.fromisoformat(it["time"]).astimezone(NY).date() > dt.date.fromisoformat(c["asof"]) \
                and dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(it["time"]) < dt.timedelta(hours=20):
            t = dt.datetime.fromisoformat(it["time"]).astimezone(NY)
            out["curve"]["intra"] = {"label": f"Intraday, {clock(t)} ET", "points": it["points"]}
    o = d.get("odds")
    if o:
        out["path"] = {"meetings": [meeting_short(p["meeting"]) for p in o["path"]], "now": [p["rate"] for p in o["path"]],
                       "ago": (o.get("ago") or {}).get("path"),
                       "ago_label": f'Priced {day_med(dt.date.fromisoformat(o["ago"]["date"]))}' if o.get("ago") else None,
                       "ref": (d.get("policy") or {}).get("effr")}
    for k in ("spreads", "macro", "real"):
        if d.get(k):
            out[k] = {"dates": d[k]["dates"], "series": d[k]["series"]}
    return out


def fr_latest(d):
    """The Latest panel: (name, level, note) rows; levels in ink, moves in red or green."""
    rows = []
    p, c, o, re_, mac = (d.get(k) for k in ("policy", "curve", "odds", "real", "macro"))
    if p:
        lc = p.get("last_change")
        rows.append(("Target range", f'{p["lower"]:.2f} to {p["upper"]:.2f}%',
                     mv(f'{signed(lc["bp"], 0, "bp")} on {short_day(lc["date"])}') if lc else ""))
        rows.append(("Effective rate", pct(p["effr"]), mv(f'{signed((p["effr"] - p["effr_prev"]) * 100, 0, "bp")} on {short_day(p["effr_date"])}')))
    if o:
        top = max(o["probs"], key=lambda x: x["p"])
        rows.append(("Next FOMC", short_day(o["meeting"]), f'{bp_name(top["bp"])} {round(top["p"] * 100)}%'))
    if c:
        i = {lb: n for n, lb in enumerate(c["tenors"])}
        now, prev = c["curves"]["now"], c["curves"]["1D"]
        on = f'on {short_day(c["dates"]["now"])}'
        for lb in ("2Y", "10Y"):
            rows.append((f"{lb} yield", pct(now[i[lb]]), mv(f"{signed((now[i[lb]] - prev[i[lb]]) * 100, 0, 'bp')} {on}")))
        for name, a, b in (("2s10s", "10Y", "2Y"), ("3m10y", "10Y", "3M")):
            v, w = (now[i[a]] - now[i[b]]) * 100, (prev[i[a]] - prev[i[b]]) * 100
            # The spread is a level (ink); its change on the day is a move.
            rows.append((name, signed(v, 0, "bp"), mv(f"{signed(v - w, 0, 'bp')} {on}")))
    if re_:
        for name in ("10Y real", "10Y breakeven"):
            x = re_["latest"][name]
            rows.append((name, pct(x["value"]), mv(f'{signed((x["value"] - x["prev"]) * 100, 0, "bp")} on {short_day(x["date"])}')))
    if mac:
        x = mac["latest"]["Core PCE"]
        rows.append(("Core PCE", pct(x["value"], 1), f'y/y, {month_name(x["month"])}'))
    return rows


def fedrates_page(d):
    p, fomc, o, c = d.get("policy"), d.get("fomc"), d.get("odds"), d.get("curve")
    now = dt.datetime.now(dt.timezone.utc)
    meetings = (fomc or {}).get("meetings") or []
    past = [m for m in meetings if dt.datetime.fromisoformat(m["decision"]) <= now]
    upcoming = [m for m in meetings if dt.datetime.fromisoformat(m["decision"]) > now]
    # Policy and the FOMC
    if p:
        lc = p.get("last_change")
        rate = (f'<div class="fr__rate"><span class="fr__label">Target range</span>'
                f'<span class="fr__big">{p["lower"]:.2f} to {p["upper"]:.2f}%</span>'
                f'<span class="fr__sub">Effective rate {pct(p["effr"])}, {short_day(p["effr_date"])}.'
                + (f' Last change {mv(signed(lc["bp"], 0, "bp"))} on {day_med(dt.date.fromisoformat(lc["date"]))}.' if lc else "")
                + '</span></div>')
    else:
        rate = '<div class="fr__rate"><span class="fr__label">Target range</span><span class="fr__big fr__pending">Data pending</span></div>'
    if upcoming:
        nxt = upcoming[0]
        t = dt.datetime.fromisoformat(nxt["decision"]).astimezone(NY)
        units = "".join(f'<span><b data-cd="{u}">00</b><i>{n}</i></span>' for u, n in (("d", "days"), ("h", "hours"), ("m", "min"), ("s", "sec")))
        nxt_html = (f'<div class="fr__next"><span class="fr__label">Next FOMC decision</span>'
                    f'<span class="fr__big">{day_med(t.date())}, {clock(t)} ET</span>'
                    f'<div class="fr__cd" id="fr-cd" data-target="{nxt["decision"]}" role="timer" aria-label="Time to the decision">{units}</div></div>')
    else:
        nxt_html = '<div class="fr__next"><span class="fr__label">Next FOMC decision</span><span class="fr__big fr__pending">Data pending</span></div>'
    rows = ""
    if past:
        m = past[-1]
        bp = fr_decision(m, p)
        what = "Decided" if bp is None else "Held" if bp == 0 else f"Decided {mv(signed(bp, 0, 'bp'))}"
        rows += f'<li class="is-past"><span>{meeting_days(m)}</span><span>{what}</span></li>'
    for i, m in enumerate(upcoming[:6]):
        note = ("Next" + (", with projections" if m["sep"] else "")) if i == 0 else ("With projections" if m["sep"] else "")
        rows += f'<li{" class=is-next" if i == 0 else ""}><span>{meeting_days(m)}</span><span>{note}</span></li>'
    meet = f'<ol class="fr__meet" aria-label="FOMC meetings">{rows}</ol>' if rows else ""
    pol_src = "; ".join(x for x in ((p or {}).get("source"), (fomc or {}).get("source")) if x) or "Federal Reserve, FRED"
    upd = f' Updated {et_stamp(p["fetched"])}.' if p else ""
    policy = fr_panel("fr-policy", "Policy rate and the FOMC",
                      "The Fed's target range, the rate banks actually lend at overnight, and the next decision.",
                      f'<div class="fr__now">{rate}{nxt_html}</div>{meet}', f"{esc(pol_src)}.{upd}", save=False)
    # What markets price
    if o:
        probs = "".join(f'<li><span class="fr-p__n">{bp_name(x["bp"])}</span><span class="fr-p__bar"><i style="width:{round(x["p"] * 100)}%"></i></span>'
                        f'<span class="fr-p__v">{round(x["p"] * 100)}%</span></li>' for x in o["probs"])
        odds_inner = (f'<div class="fr__probs"><p class="fr__label">Next meeting, {day_med(dt.date.fromisoformat(o["meeting"]))}. '
                      f'Implied change {mv(signed(o["change_bp"], 0, "bp"))}</p><ul>{probs}</ul></div>'
                      + fr_figure("fr-path", "Expected effective rate after each FOMC meeting, implied by fed funds futures"))
        odds_src = f'{o["source"]}, priced {et_stamp(o["time"])} (Yahoo Finance, delayed about 10 minutes); the effective rate from FRED.'
    else:
        odds_inner, odds_src = FR_PENDING, "Andra Markets calculation from CBOT 30-day fed funds futures (Yahoo Finance)."
    odds_p = fr_panel("fr-odds", "What markets price",
                      "Probabilities for the next meeting and the expected rate after each meeting, from fed funds futures.",
                      odds_inner, odds_src, save=bool(o))
    # Curve
    if c:
        toggles = "".join(f'<button type="button" class="chip" data-cmp="{k}" aria-pressed="{"true" if k == "1M" else "false"}">{lb}</button>'
                          for k, lb in (("1W", "1 week ago"), ("1M", "1 month ago"), ("1Y", "1 year ago")) if k in c["curves"])
        curve_inner = (f'<div class="dd__ctl"><div class="dd__cgroup"><span class="cl__glabel" id="cmp-l">Compare with</span>'
                       f'<div class="dd__toggles" role="group" aria-labelledby="cmp-l">{toggles}</div></div></div>'
                       + fr_figure("fr-curve", "US Treasury par yield curve, 1 month to 30 years") + '<div class="fr__chg" id="fr-chg"></div>')
        curve_src = f'{esc(c["source"])}. As of {day_med(dt.date.fromisoformat(c["asof"]))}.'
        if d.get("intraday"):
            curve_src += " Intraday points: Cboe yield indices (13-week bill for 3M) on Yahoo Finance, delayed about 15 minutes."
    else:
        curve_inner, curve_src = FR_PENDING, "US Treasury, daily par yield curve; FRED."
    curve_p = fr_panel("fr-curve", "Treasury yield curve",
                       "Yields from 1 month to 30 years. Compare today's curve with a week, a month and a year ago.",
                       curve_inner, curve_src, save=bool(c))

    def series_panel(key, pid, fig, title, intro, label, extra=""):
        b = d.get(key)
        inner = (extra + fr_figure(fig, label)) if b else FR_PENDING
        asof = dt.date.fromisoformat(b["asof"]) if b else None
        when = (f"Latest month {asof:%b %Y}." if key == "macro" else f"As of {day_med(asof)}.") if b else ""
        return fr_panel(pid, title, intro, inner, f'{esc(b["source"]) if b else "FRED"}. {when}'.strip(), save=bool(b))
    sp_ctl = ('<div class="dd__ctl"><div class="dd__cgroup"><span class="cl__glabel" id="sp-l">Spread</span>'
              '<div class="filters" role="group" aria-labelledby="sp-l">'
              '<button type="button" class="chip" data-sp="0" aria-pressed="true">2s10s</button>'
              '<button type="button" class="chip" data-sp="1" aria-pressed="false">3m10y</button>'
              '<button type="button" class="chip" data-sp="2" aria-pressed="false">Both</button></div></div></div>')
    spreads = series_panel("spreads", "fr-spreads", "fr-sp", "Curve spreads",
                           "10-year less 2-year (2s10s) and 10-year less 3-month (3m10y). Shaded periods: the curve was inverted.",
                           "2s10s and 3m10y Treasury spreads in basis points", sp_ctl)
    macro = series_panel("macro", "fr-macro", "fr-mac", "The Fed against inflation and jobs",
                         "The fed funds rate beside CPI and core PCE inflation (year on year) and the unemployment rate.",
                         "Fed funds rate, CPI and core PCE inflation, and unemployment, monthly")
    real = series_panel("real", "fr-real", "fr-re", "Real rates and breakevens",
                        "The 10-year TIPS yield (the real rate) and the inflation investors price over 5 and 10 years, and 5 years starting 5 years ahead.",
                        "10-year real yield and inflation breakevens")
    ranges = "".join(f'<button type="button" class="chip" data-range="{r}" aria-pressed="{"true" if r == "5Y" else "false"}">{r}</button>'
                     for r in ("1M", "3M", "6M", "1Y", "2Y", "5Y", "10Y", "Max"))
    latest = fr_latest(d)
    kpis = "".join(f'<li class="kpi__item"><span class="kpi__name">{n}</span><span class="kpi__level">{lv}</span>'
                   f'<span class="kpi__chg">{note}</span></li>' for n, lv, note in latest)
    side = (f'<aside class="report__side dd__side fr__side" aria-labelledby="side-title">'
            f'<h2 class="report__side-title" id="side-title">Latest</h2><ul class="kpi">{kpis}</ul>'
            f'<p class="report__src">Each figure with its own date. Sources in each panel.</p></aside>') if latest else ""
    updated = f'Updated {et_stamp(d["updated"])}' if d.get("updated") else "Data pending"
    payload = json.dumps(fr_payload(d), separators=(",", ":")).replace("<", "\\u003c")
    night = json.dumps({"night": f'../assets/us-night.jpg?v={ver("us-night.jpg")}', "day": f'../assets/earth-day.jpg?v={ver("earth-day.jpg")}',
                        "box": [-172, -28, -2, 80], "next": upcoming[0]["decision"] if upcoming else None, "goto": "fr-policy"},
                       separators=(",", ":")).replace("<", "\\u003c")
    fr_tabs = "".join(f'<button type="button" role="tab" id="pg-tab-{k}" aria-controls="pg-{k}" aria-selected="{"true" if k == "policy" else "false"}" data-tab="{k}">{lab}</button>'
                      for k, lab in (("policy", "Policy rate"), ("odds", "Next meetings"), ("curve", "Treasury curve"), ("macro", "Inflation and jobs"),
                                     ("real", "Real yields"), ("about", "How it works")))
    body = f"""<main id="main" class="page dd fr pgtabs">
  <div class="wrap dd__grid">
    <header class="page__head dd__head">
      <h1 class="page__title">Fed &amp; Rates</h1>
      <p class="lede">The policy rate, the Treasury curve and what markets price for the next meetings.</p>
      <p class="note__meta"><span>Federal Reserve, US Treasury, FRED, CBOT futures</span><span>{updated}</span><span>Refreshed every 15 minutes while the NYSE is open</span></p>
      <div class="fr-night" hidden>
        <canvas class="fr-night__gl" aria-hidden="true"></canvas>
        <canvas class="fr-night__top" role="img" aria-label="The United States at night from orbit, with the Board in Washington and the twelve Federal Reserve Banks lit and joined by arcs of light. Banks that vote on the FOMC this year are brighter."></canvas>
        <p class="visually-hidden fr-night__read" aria-live="polite"></p>
        <script type="application/json">{night}</script>
      </div>
    </header>
    <nav class="pg-tabs" role="tablist" aria-label="Sections of Fed &amp; Rates">{fr_tabs}</nav>
    <div class="dd__main fr__main">
      <div class="fr__range dd__ctl pg-range"><div class="dd__cgroup"><span class="cl__glabel" id="fr-range-l">Range, for the charts over time</span>
        <div class="filters dd__ranges" role="group" aria-labelledby="fr-range-l">{ranges}</div></div></div>
      <div class="pg-pane" id="pg-policy" role="tabpanel" data-tab="policy">{policy}</div>
      <div class="pg-pane" id="pg-odds" role="tabpanel" data-tab="odds" hidden>{odds_p}</div>
      <div class="pg-pane" id="pg-curve" role="tabpanel" data-tab="curve" data-ranged hidden>{curve_p}{spreads}</div>
      <div class="pg-pane" id="pg-macro" role="tabpanel" data-tab="macro" data-ranged hidden>{macro}</div>
      <div class="pg-pane" id="pg-real" role="tabpanel" data-tab="real" data-ranged hidden>{real}</div>
      <div class="pg-pane" id="pg-about" role="tabpanel" data-tab="about" hidden><div class="page__body dd__text">
      <section aria-labelledby="fr-how"><h2 id="fr-how">How to read it</h2><p>The FOMC sets a target range for the overnight rate eight times a year. Fed funds futures settle on the average effective rate in their month, so the change from one month to the next shows what the market expects each meeting to do. A curve whose short end sits above its long end is inverted: both spreads above turned negative before most US recessions since the 1970s, with long and variable lags. The real yield is what a Treasury pays after inflation; the breakeven is the inflation rate at which inflation-protected and ordinary Treasuries pay the same.</p></section>
      <section aria-labelledby="fr-src"><h2 id="fr-src">Sources and method</h2><p>Treasury par yields and real yields from the US Treasury, with FRED as backup; FRED posts the curve a day later, so the Treasury's figures come first. Spreads, the fed funds rate, inflation, unemployment and breakevens from FRED. The target range from the Federal Reserve via FRED and the FOMC calendar from the Federal Reserve. Meeting probabilities are an Andra Markets calculation from CBOT 30-day fed funds futures, following the method CME Group publishes: each contract settles on its month's average effective rate, so the rate after a meeting is the month's implied rate with the days before the decision taken out. Futures carry a risk premium, so they are a guide to expectations, not a forecast. The futures and the intraday yield points refresh every 15 minutes while the NYSE is open; the rest once a day. Series older than two years are shown one point a week.</p><p>The night view at the top: night lights from Solar System Scope (CC BY 4.0), made from NASA imagery; the ground from NASA's Blue Marble. FOMC votes follow the committee's yearly rotation among the Reserve Banks.</p><p>For information only. Not investment advice.</p></section>
    </div></div>
    </div>
    {side}
  </div>
</main>
<script type="application/json" id="fr-data">{payload}</script>"""
    return shell(title="Fed &amp; Rates: Andra Markets",
                 desc="The Fed's policy rate and FOMC dates, meeting probabilities from fed funds futures, the Treasury curve, "
                      "2s10s and 3m10y spreads, inflation, unemployment and real rates. By Andra Markets.",
                 body=body, home="../", base="../", path="fed-rates/", scripts=("fedrates.js", "fed-night.js", "page-tabs.js"))


def moved_redirect(path, to, title, text):
    """An old address that moved: say where, and go there."""
    up = "../" * path.count("/")
    body = (f'<main id="main" class="page"><div class="wrap"><header class="page__head"><h1 class="page__title">{title[0].upper() + title[1:]}</h1>'
            f'<p class="lede">{text} <a class="link" href="{up}{to}">{title}</a>.</p></header></div></main>'
            f'<script>location.replace("{up}{to}");</script>')
    name = title[0].upper() + title[1:]
    return shell(title=f"{name}: Andra Markets" if name != "Andra Markets" else name, desc=f"{text} {title}.",
                 body=body, home=up, base=up, path=path, scene=False, index=False)


# Old addresses: path -> (where it went, its title, what the page says).
# Learn was removed (owner, 30 Oct 2026): each explainer sends readers to the
# section that shows its subject live. The careers guide was renamed.
_LEARNT = "Learn was removed. This subject is now covered in"
MOVED = {
    "lab/real-return/": ("lab/compound-growth/", "Compound growth", "Real return after inflation was removed. The closest tool is"),
    "learn/": ("", "Andra Markets", "Learn was removed. Go to the home page of"),
    "learn/yield-curve/": ("fed-rates/", "Fed &amp; Rates", _LEARNT),
    "learn/fed-rates/": ("fed-rates/", "Fed &amp; Rates", _LEARNT),
    "learn/vix/": ("dashboards/volatility-term-structure/", "Volatility term structure", _LEARNT),
    "learn/earnings-season/": ("calendar/", "the economic calendar", _LEARNT),
    "learn/cpi-vs-pce/": ("dashboards/inflation-and-labour/", "Inflation and labour", _LEARNT),
    "learn/credit-spreads/": ("dashboards/credit-spreads/", "Credit spreads", _LEARNT),
    "break-into-wall-street/recruiting-calendar/": ("recruiting-calendar/", "the recruiting calendar", "This page moved to"),
}


# Technical preparation (break-into-wall-street/technicals/<topic>/) ---------------
# One data file per topic in data/technicals/, in TECH_ORDER. Practice progress
# and the drill's best scores stay in the viewer's browser (assets/technicals.js).

TECH_DIR = ROOT / "data" / "technicals"
TECH_ORDER = ["accounting", "valuation", "lbo", "mergers-and-acquisitions", "markets", "rates-and-the-fed",
              "stock-pitch", "brainteasers-and-mental-maths", "behavioural-and-fit", "private-equity",
              "probability-and-statistics"]


def load_technicals():
    out = []
    for slug in TECH_ORDER:
        f = TECH_DIR / f"{slug}.json"
        if f.exists():
            out.append(json.loads(f.read_text(encoding="utf-8")))
    return out


def tq_paras(a):
    return "".join(f"<p>{esc(x)}</p>" for x in a)


MD_DRILL = """<section id="tq-drill" class="tq-drill" aria-labelledby="tq-drill-h">
      <h2 id="tq-drill-h">Mental maths drill</h2>
      <p class="tq-sub">As many as you can before the clock runs out. Type the answer and press Enter; a wrong answer moves on. Percentages and fractions to two decimals.</p>
      <div class="dd__ctl tq-drill__ctl tq-js">
        <div class="dd__cgroup"><span class="cl__glabel" id="md-t-l">Time</span><div class="filters" role="group" aria-labelledby="md-t-l"><button type="button" class="chip" data-mdtime="60" aria-pressed="true">60 seconds</button><button type="button" class="chip" data-mdtime="120" aria-pressed="false">2 minutes</button></div></div>
        <div class="dd__cgroup"><span class="cl__glabel" id="md-k-l">Questions</span><div class="filters" role="group" aria-labelledby="md-k-l"><button type="button" class="chip" data-mdkind="all" aria-pressed="true">Mixed</button><button type="button" class="chip" data-mdkind="mul" aria-pressed="false">Multiplication</button><button type="button" class="chip" data-mdkind="pct" aria-pressed="false">Percentages</button><button type="button" class="chip" data-mdkind="frac" aria-pressed="false">Fractions</button></div></div>
      </div>
      <div class="tq-md tq-js" id="tq-md">
        <div class="tq-md__bar"><span class="tq-md__time" id="md-time" role="timer">1:00</span><span class="tq-md__score">Score <b id="md-score">0</b></span><span class="tq-md__best">Best <b id="md-best">0</b></span></div>
        <p class="tq-md__q" id="md-q" aria-live="polite">Press Start</p>
        <form class="tq-md__form" id="md-form" autocomplete="off"><label class="visually-hidden" for="md-in">Your answer</label><input id="md-in" inputmode="decimal" disabled><button type="submit" class="btn" id="md-go">Start</button></form>
        <p class="tq-md__log" id="md-log" aria-live="polite"></p>
      </div>
      <p class="tq-nojs">The drill needs JavaScript.</p>
    </section>"""


def technical_page(t, topics):
    slug = t["slug"]
    i = [x["slug"] for x in topics].index(slug)
    up = "../../"
    nav = "".join(f'<li><a href="../{x["slug"]}/"{" aria-current=page" if x["slug"] == slug else ""}>{esc(x["name"])}</a></li>' for x in topics)
    know = "".join(f'<li><b>{esc(e["title"])}</b><p>{esc(e["text"])}</p></li>' for e in t["essentials"])
    ex = ""
    if t.get("example"):
        e = t["example"]
        head = "".join(f'<th scope="col">{esc(c)}</th>' for c in e["columns"])
        rows, last = "", None
        grouped = len({r[0] for r in e["rows"]}) < len(e["rows"])  # a first column that groups rows
        for r in e["rows"]:
            first = grouped and r[0] != last
            last = r[0]
            cells = "".join(f'<td{" class=tq-ex__n" if k == len(r) - 1 else ""}>{esc(v)}</td>' for k, v in enumerate(r[1:], 1))
            rows += f'<tr{" class=tq-ex__first" if first else ""}><th scope="row">{esc(r[0]) if first or not grouped else ""}</th>{cells}</tr>'
        ex = (f'<section id="tq-example" aria-labelledby="tq-ex-h"><h2 id="tq-ex-h">Worked example</h2>'
              f'<p class="tq-ex__title">{esc(e["title"])}</p><p>{esc(e["intro"])}</p>'
              f'<div class="tq-ex__wrap"><table class="tq-ex"><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>'
              f'<p class="tq-ex__note">{esc(e["note"])}</p></section>')
    q = t["questions"]
    core = sum(x["level"] == "core" for x in q)
    payload = json.dumps(q, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")
    noscript = "".join(f'<li><p class="tq-nq">{esc(x["q"])}</p>{tq_paras(x["a"])}'
                       + (f'<p class="ip-follow"><b>Likely follow-up:</b> {esc(x["follow"])}</p>' if x.get("follow") else "") + "</li>"
                       for x in q)
    nxt = topics[(i + 1) % len(topics)]
    mistakes = "".join(f"<li>{esc(m)}</li>" for m in t["mistakes"])
    body = f"""<main id="main" class="page tq" data-topic="{slug}">
  <div class="wrap">
    <header class="page__head">
      <p class="dd__crumbs"><a href="{up}">Break into Wall Street</a> <span aria-hidden="true">/</span> Technical preparation</p>
      <h1 class="page__title">{esc(t["name"])}</h1>
      <p class="lede">{esc(t["lede"])}</p>
      <p class="note__meta"><span>{len(q)} questions, {core} core and {len(q) - core} advanced</span><span>Your progress stays in this browser</span></p>
    </header>
    <nav class="tq-topics" aria-label="Technical preparation topics"><ol>{nav}</ol></nav>
    <div class="page__body">
      <section id="tq-know" aria-labelledby="tq-know-h"><h2 id="tq-know-h">What you must know</h2><ol class="tq-know">{know}</ol></section>
      {ex}
    </div>
    {MD_DRILL if t.get("drill") else ""}
    <section id="tq-practice" class="tq-practice" aria-labelledby="tq-pr-h">
      <h2 id="tq-pr-h">Practice</h2>
      <p class="tq-sub">Answer out loud first, then check. Mark each card; the ones to review come back first next time.</p>
      <div class="tq-js">
        <div class="dd__ctl">
          <div class="dd__cgroup"><span class="cl__glabel" id="tq-lv-l">Level</span><div class="filters" role="group" aria-labelledby="tq-lv-l"><button type="button" class="chip" data-lv="all" aria-pressed="true">All</button><button type="button" class="chip" data-lv="core" aria-pressed="false">Core</button><button type="button" class="chip" data-lv="advanced" aria-pressed="false">Advanced</button></div></div>
          <div class="dd__cgroup"><span class="cl__glabel" id="tq-or-l">Order</span><div class="filters" role="group" aria-labelledby="tq-or-l"><button type="button" class="chip" data-or="review" aria-pressed="true">To review first</button><button type="button" class="chip" data-or="shuffle" aria-pressed="false">Shuffle</button></div></div>
        </div>
        <div class="tq-prog"><p class="tq-prog__txt" id="tq-prog" aria-live="polite"></p><span class="tq-prog__bar"><i id="tq-prog-bar"></i></span><button type="button" class="tq-reset" id="tq-reset">Reset progress</button></div>
        <article class="tq-card" id="tq-card" aria-live="polite"></article>
      </div>
      <ol class="tq-nojs tq-list">{noscript}</ol>
      <script type="application/json" id="tq-data">{payload}</script>
    </section>
    <div class="page__body">
      <section id="tq-mistakes" aria-labelledby="tq-mi-h"><h2 id="tq-mi-h">Common mistakes</h2><ul class="ruled">{mistakes}</ul></section>
      <nav class="report__pager tq-pager" aria-label="More topics"><a class="link" href="../{nxt["slug"]}/">Next: {esc(nxt["name"])} {icon("arrow-right")}</a><a class="link" href="{up}#pw-tech">All topics {icon("arrow-right")}</a><a class="link" href="{up}../interview-prep/">This week's markets in Interview Prep {icon("arrow-right")}</a></nav>
    </div>
  </div>
</main>"""
    return shell(title=f"{esc(t['name'])}: interview preparation, Andra Markets", desc=esc(t["lede"]), body=body,
                 home="../../../", base="../../../", path=f"break-into-wall-street/technicals/{slug}/", scripts=("technicals.js",))


# Recruiting calendar (recruiting-calendar/) -------------------------------------
# Its own section of the Careers menu (owner, 1 Nov 2026); it was part of the guide,
# at break-into-wall-street/recruiting-calendar/, which now redirects here.
# data/recruiting_calendar.json, kept by hand: one row per programme, each
# date taken from the firm's own site. A row not yet re-checked by hand on
# that site (verified false) says so on the page. Never an invented date.

RC_DATA = ROOT / "data" / "recruiting_calendar.json"
RC_KINDS = [("summer", "Summer internship"), ("insight", "Early insight"), ("fulltime", "Full-time"), ("offcycle", "Off-cycle")]
RC_GROUPS = [("bank", "Banks"), ("boutique", "Boutiques"), ("am", "Asset managers"), ("hf", "Hedge funds"), ("quant", "Trading and quant")]
RC_GROUP_OF = {"bulge": "bank", "bank": "bank", "boutique": "boutique", "am": "am", "hf": "hf", "quant": "quant"}
RC_DIVS = ["IB", "S&T", "AM", "Quant"]
RC_STATUS = {"confirmed": "Confirmed date", "expected": "Expected window", "rolling": "Rolling", "unknown": "Not announced"}
MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def load_recruiting():
    try:
        rows = json.loads(RC_DATA.read_text(encoding="utf-8"))["rows"]
    except (OSError, ValueError, KeyError):
        return []
    return [dict(r) for r in rows]


def rc_month(window):
    """'Jan 2027 to Mar 2027' -> date(2027, 1, 1)."""
    m, y = window.split(" to ")[0].split()[:2]
    return dt.date(int(y), MON3.index(m[:3]) + 1, 1)


def rc_events(rows):
    """(date or None, what, row): dated opens and closes, expected windows by
    their first month, and rolling programmes (None: open now)."""
    out = []
    for r in rows:
        for what in ("opens", "closes"):
            if r.get(what):
                out.append((dt.date.fromisoformat(r[what]), what, r))
            elif r["status"] == "expected" and r.get(f"{what}_window"):
                try:
                    out.append((rc_month(r[f"{what}_window"]), f"{what}_ex", r))
                except (ValueError, IndexError):
                    pass
        if r["status"] == "rolling" and not r.get("closes"):
            out.append((None, "rolling", r))
    return out


def rc_span(window):
    """'Dec 2026 to Feb 2027' -> (date(2026, 12, 1), date(2027, 2, 28)); '15 Nov 2026 (encouraged)' -> that day twice;
    'end of 2026' -> its December. None when no month and year can be read."""
    found = re.findall(r"(?:(\d{1,2}) )?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* (\d{4})", window or "")
    if not found:
        m = re.search(r"end of (\d{4})", window or "")
        return (dt.date(int(m.group(1)), 12, 1), dt.date(int(m.group(1)), 12, 31)) if m else None

    def day(x, last):
        d, m, y = x[0], MON3.index(x[1]) + 1, int(x[2])
        if d:
            return dt.date(y, m, int(d))
        return dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1) if last else dt.date(y, m, 1)
    return day(found[0], False), day(found[-1], True)


def rc_ahead(rows):
    """The timeline over the calendar (assets/recruiting-ahead.js): each firm with its programmes' dates, in the
    order of the firm types. A programme is 'd' (dates the firm gave: o opens, c closes), 'w' (a window, from a to b,
    said as t; x marks an expected one) or 'r' (rolling). Programmes with nothing announced are left out; the script
    drops what is already past on the day it is read."""
    firms = {}
    for r in rows:
        it = None
        if r["status"] == "rolling":
            it = {"k": "r", "o": r.get("opens")}
        elif r.get("opens") or r.get("closes"):
            it = {"k": "d", "o": r.get("opens"), "c": r.get("closes")}
        elif r["status"] in ("expected", "confirmed"):
            spans = [x for x in (rc_span(r.get("opens_window")), rc_span(r.get("closes_window"))) if x]
            if spans:
                it = {"k": "w", "a": min(x[0] for x in spans).isoformat(), "b": max(x[1] for x in spans).isoformat(),
                      "t": " to ".join(w for w in (r.get("opens_window"), r.get("closes_window")) if w) if not (r.get("opens_window") and r.get("closes_window"))
                      else f'opens {r["opens_window"]}, closes {r["closes_window"]}', "x": r["status"] == "expected"}
        if it:
            it["p"] = r["programme"]
            g = RC_GROUP_OF.get(r["group"], r["group"])
            firms.setdefault(r["firm"], {"f": r["firm"], "g": g, "items": []})["items"].append(it)
    order = {g: i for i, (g, _) in enumerate(RC_GROUPS)}
    out = {"groups": dict(RC_GROUPS), "firms": sorted(firms.values(), key=lambda f: order.get(f["g"], 9)), "all": len({r["firm"] for r in rows})}
    return json.dumps(out, separators=(",", ":")).replace("<", "\\u003c")


def rc_attrs(r):
    divs = " ".join(d for d in r.get("divisions", []) if d in RC_DIVS) or "Other"
    return (f'data-kind="{r["kind"]}" data-group="{RC_GROUP_OF.get(r["group"], r["group"])}" data-div="{esc(divs)}" '
            f'data-status="{r["status"]}"')


def rc_firm(r, basis=False):
    tags = f'<span class="tag">{RC_STATUS[r["status"]]}</span>'
    if r["status"] == "expected" and r.get("confidence") == "low":
        tags += '<span class="tag">Low confidence</span>'
    if r["status"] != "unknown" and not r.get("verified"):
        tags += '<span class="tag">Not yet re-checked</span>'
    locs = ", ".join(r.get("locations") or [])
    why = (f'<span class="rc-basis">{esc(r["basis"])}</span>' if basis and r["status"] == "expected" and r.get("basis") else "")
    return (f'<th scope="row"><span class="cl__ev">{esc(r["firm"])}</span>'
            f'<span class="rc-sub">{esc(r["programme"])}{". " + esc(locs) if locs else ""}</span>'
            f'<span class="rc-tags">{tags}</span>{why}</th>')


def rc_apply(r, base=""):
    return f'<a class="rc-apply" href="{esc(r["url"])}" rel="noopener">Apply {icon("arrow-up-right")}<span class="visually-hidden"> at {esc(r["firm"])}</span></a>'


def rc_when(d, what, r, today):
    if what in ("opens", "closes"):
        out = f'<span class="rc-when">{d:%a} {d.day} {MON3[d.month - 1]}</span>'
        if what == "closes":
            out += f'<span class="rc-soon" data-close="{d.isoformat()}"></span>'
        return out
    if what == "rolling":
        return '<span class="rc-when rc-when--ex">Open, rolling</span>'
    w = r["opens_window" if what == "opens_ex" else "closes_window"]
    return f'<span class="rc-when rc-when--ex">Expected {esc(w)}</span>'


def recruiting_page(rows):
    today = dt.datetime.now(NY).date()
    ev = rc_events(rows)
    months = {}
    for d, what, r in ev:
        if d is None:
            months.setdefault("now", []).append((d, what, r))
        elif d >= today.replace(day=1):
            months.setdefault((d.year, d.month), []).append((d, what, r))
    keys = (["now"] if "now" in months else []) + sorted(k for k in months if k != "now")
    mkey = lambda k: k if k == "now" else f"{k[0]}-{k[1]:02d}"  # noqa: E731
    tabs = "".join(f'<button type="button" class="chip" data-month="{mkey(k)}" aria-pressed="{"true" if i == 0 else "false"}">'
                   f'{"Open now" if k == "now" else f"{MON3[k[1] - 1]} {k[0]}"}</button>' for i, k in enumerate(keys))
    bodies = ""
    for k in keys:
        items = months[k]
        exact = sorted([x for x in items if x[1] in ("opens", "closes")], key=lambda x: (x[0], x[2]["firm"]))
        loose = sorted([x for x in items if x[1] not in ("opens", "closes")], key=lambda x: x[2]["firm"])
        trs = ""
        for d, what, r in exact + loose:
            act = {"opens": "Opens", "closes": "Closes", "opens_ex": "Opens", "closes_ex": "Closes", "rolling": "Rolling"}[what]
            divs = "".join(f'<span class="tag">{esc(x)}</span>' for x in r.get("divisions", []))
            trs += (f'<tr class="cl__row rc-row" {rc_attrs(r)}><td class="rc-date">{rc_when(d, what, r, today)}</td>{rc_firm(r)}'
                    f'<td class="rc-act"><span class="rc-what">{act}</span></td><td class="rc-divs"><span class="rc-tags">{divs}</span></td>'
                    f'<td class="rc-cycle">{esc(r.get("cycle", ""))}</td><td class="rc-go">{rc_apply(r)}</td></tr>')
        head = "Open now, rolling review" if k == "now" else f"{dt.date(k[0], k[1], 1):%B %Y}"
        bodies += f'<tbody class="cl__day-group" data-month="{mkey(k)}"><tr class="cl__day"><th scope="rowgroup" colspan="6">{head}</th></tr>{trs}</tbody>'
    bydate = (f'<div class="cl-wrap rc-bydate"><table class="cl__table rc-table" aria-label="Recruiting calendar by date"><thead><tr>'
              f'<th scope="col">Date</th><th scope="col">Firm and programme</th><th scope="col">Window</th><th scope="col">Division</th>'
              f'<th scope="col">Cycle</th><th scope="col"><span class="visually-hidden">Apply</span></th></tr></thead>{bodies}</table>'
              f'<p class="cl__empty" hidden>Nothing matches these filters this month.</p></div>') if keys else \
        '<p class="cl__none">No dated windows yet.</p>'
    order = {g: i for i, (g, _) in enumerate(RC_GROUPS)}

    def when(r, what):
        if r.get(what):
            d = dt.date.fromisoformat(r[what])
            closed = what == "closes" and d < today
            return f"{d.day} {MON3[d.month - 1]} {d.year}" + (" (closed)" if closed else "")
        w = r.get(f"{what}_window")
        return f"Expected {esc(w)}" if w else ("Rolling" if r["status"] == "rolling" else "Not announced")
    seen = set()

    def fid(r):
        """The first row of each firm carries its anchor, f-<slug>, the target of the Firms page's links."""
        key = page_firms.slug(r["firm"])
        if key in seen:
            return ""
        seen.add(key)
        return f' id="f-{key}"'
    firm_rows = "".join(
        f'<tr class="rc-row"{fid(r)} {rc_attrs(r)}>{rc_firm(r, basis=True)}<td data-label="Cycle">{esc(r.get("cycle", ""))}</td>'
        f'<td data-label="Opens">{when(r, "opens")}</td><td data-label="Closes">{when(r, "closes")}</td><td>{rc_apply(r)}</td></tr>'
        for r in sorted(rows, key=lambda r: (order.get(RC_GROUP_OF.get(r["group"], r["group"]), 9), r["firm"], r["programme"])))
    byfirm = (f'<div class="rc-byfirm"><table class="rc-firmtab" aria-label="Recruiting calendar by firm"><thead><tr>'
              f'<th scope="col">Firm and programme</th><th scope="col">Cycle</th><th scope="col">Opens</th><th scope="col">Closes</th>'
              f'<th scope="col"><span class="visually-hidden">Apply</span></th></tr></thead><tbody>{firm_rows}</tbody></table></div>')

    def chips(name, opts):
        return "".join(f'<button type="button" class="chip" data-{name}="{v}" aria-pressed="{"true" if i == 0 else "false"}">{lb}</button>'
                       for i, (v, lb) in enumerate([("all", "All")] + opts))
    counts = {s: sum(r["status"] == s for r in rows) for s in RC_STATUS}
    dated = [r for r in rows if r["status"] != "unknown"]
    rechecked = sum(bool(r.get("verified")) for r in dated)
    checked = max((r.get("checked") or "" for r in rows), default="")
    checked_txt = (f"Dates from each firm's own site, {day_med(dt.date.fromisoformat(checked))}; "
                   f"{rechecked} of {len(dated)} re-checked by hand" if checked else "Dates from each firm's own site")
    body = f"""<main id="main" class="page cl rc">
  <div class="wrap">
    <header class="page__head cl__head">
      <h1 class="page__title">Recruiting calendar</h1>
      <p class="lede">When US banks, boutiques, asset managers, hedge funds and trading firms open and close applications for internships and analyst programmes.</p>
      <p class="note__meta"><span>{len({r["firm"] for r in rows})} firms, {len(rows)} programmes</span><span>{counts["confirmed"]} confirmed, {counts["expected"]} expected, {counts["rolling"]} rolling</span><span>{checked_txt}</span></p>
    </header>
    <script type="application/json" id="rc-ahead">{rc_ahead(rows)}</script>
    <div class="cl__controls rc-ctl" hidden>
      <div class="cl__groups">
        <div class="cl__group"><span class="cl__glabel" id="rc-v-l">View</span><div class="filters" role="group" aria-labelledby="rc-v-l"><button type="button" class="chip" data-view="date" aria-pressed="true">By date</button><button type="button" class="chip" data-view="firm" aria-pressed="false">By firm</button></div></div>
      </div>
      <div class="filters cl__weeks rc-months" role="group" aria-label="Month">{tabs}</div>
      <div class="cl__groups">
        <div class="cl__group"><span class="cl__glabel" id="rc-k-l">Programme</span><div class="filters" role="group" aria-labelledby="rc-k-l">{chips("kind", RC_KINDS)}</div></div>
        <div class="cl__group"><span class="cl__glabel" id="rc-g-l">Firms</span><div class="filters" role="group" aria-labelledby="rc-g-l">{chips("group", RC_GROUPS)}</div></div>
        <div class="cl__group"><span class="cl__glabel" id="rc-d-l">Division</span><div class="filters" role="group" aria-labelledby="rc-d-l">{chips("div", [(x, x) for x in RC_DIVS])}</div></div>
        <div class="cl__group"><span class="cl__glabel" id="rc-s-l">Dates</span><div class="filters" role="group" aria-labelledby="rc-s-l">{chips("status", [("confirmed", "Confirmed only")])}</div></div>
      </div>
      <p class="filters__status cl__status rc-status" role="status" aria-live="polite"></p>
    </div>
    {bydate}{byfirm}
    <div class="page__body">
      <section aria-labelledby="rc-how"><h2 id="rc-how">How the dates are read</h2><p>Every date comes from the firm's own careers site or the posting itself, read on the day shown. A row tagged "Not yet re-checked" has not yet been opened again by hand to confirm it, so check it on the firm's site before you rely on it. A confirmed date is one the firm states. Where a firm has not published this cycle's dates, the expected window comes from when the same programme opened last cycle, and the row says what that rests on; it becomes a confirmed date once the firm posts it. Rolling means the firm reviews applications as they arrive and states no deadline. Many programmes fill before their deadline, so apply in the first weeks a programme opens. Each row links to where you apply.</p><p>For information only: always confirm the dates on the firm's site.</p></section>
    </div>
  </div>
</main>"""
    return shell(title="Recruiting calendar: Andra Markets",
                 desc="When US banks, boutiques, asset managers, hedge funds and trading firms open and close applications for internships and analyst programmes, checked against each firm's careers site.",
                 body=body, home="../", base="../", path="recruiting-calendar/", scripts=("recruiting.js", "recruiting-ahead.js"))


# Break into Wall Street (break-into-wall-street/) ---------------------------------------------------
# One data file, data/path_to_wall_street.json, edited by hand.

CAREERS_DATA = ROOT / "data" / "path_to_wall_street.json"


def careers_page():
    c = json.loads(CAREERS_DATA.read_text(encoding="utf-8"))
    base = "../"
    toc = [("pw-roles", "The roles"), ("pw-cv", "A one-page CV"),
           ("pw-net", "Networking and cold emails"), ("pw-tech", "Technical preparation"),
           ("pw-visa", "Visas for international students"), ("pw-cert", "Certifications"), ("pw-res", "Resources")]
    toc_html = "".join(f'<li><a class="link" href="#{i}">{t}</a></li>' for i, t in toc)
    roles = ""
    for i, r in enumerate(c["roles"]):
        day = "".join(f"<li>{esc(x)}</li>" for x in r["day"])
        roles += (f'<div class="acc__item"><h3><button type="button" class="acc__btn" id="pw-b{i}" aria-expanded="false" aria-controls="pw-p{i}">'
                  f'<span><span class="ip-q__cat">{esc(r["short"])}</span>{esc(r["name"])}</span><span class="acc__plus" aria-hidden="true"></span></button></h3>'
                  f'<div class="acc__panel" id="pw-p{i}" role="region" aria-labelledby="pw-b{i}"><div>'
                  f'<p>{esc(r["what"])}</p><p class="pw-lab">A typical day</p><ol class="ruled pw-day">{day}</ol>'
                  f'<p class="pw-lab">Suits you if</p><p>{esc(r["fit"])}</p>'
                  f'<p class="pw-lab">Where it leads</p><p>{esc(r["exits"])}</p></div></div></div>')
    cv = c["cv"]

    def cv_sheet(s):
        rows_html = ""
        for sec in s["sections"]:
            rows = ""
            for r in sec["rows"]:
                right = f'<span>{esc(r["right"])}</span>' if r.get("right") else ""
                sub = (f'<div class="cv__row cv__sub"><span>{esc(r["sub"])}</span><span>{esc(r.get("subright", ""))}</span></div>'
                       if r.get("sub") else "")
                bl = "".join(f"<li>{esc(b)}</li>" for b in r.get("bullets", []))
                rows += f'<div class="cv__row"><b>{esc(r["left"])}</b>{right}</div>{sub}<ul>{bl}</ul>'
            rows_html += f'<div class="cv__sec"><h4 aria-level="3">{esc(sec["title"])}</h4>{rows}</div>'
        return f'<p class="cv__name">{esc(s["name"])}</p><p class="cv__contact">{esc(s["contact"])}</p>{rows_html}'

    cv_first = cv["templates"][0]["id"]
    cv_chips = "".join(
        f'<div class="dd__cgroup"><span class="cl__glabel" id="pw-cv-{g["id"]}-l">{esc(g["name"])}</span>'
        f'<div class="filters" role="group" aria-labelledby="pw-cv-{g["id"]}-l">'
        + "".join(f'<button type="button" class="chip" data-cv="{t["id"]}" aria-pressed="{"true" if t["id"] == cv_first else "false"}">{esc(t.get("chip", t["name"]))}</button>'
                  for t in cv["templates"] if t["group"] == g["id"])
        + "</div></div>" for g in cv["groups"])
    cv_sheets = "".join(
        f'<figure class="pw-cv" data-cv-body="{t["id"]}" aria-labelledby="pw-cv-c-{t["id"]}">'
        f'<p class="pw-cv__name" id="pw-cv-c-{t["id"]}">{esc(t["name"])}</p>'
        f'<ul class="pw-cv__notes">{"".join(f"<li>{esc(n)}</li>" for n in t["notes"])}</ul>'
        f'<div class="cv" role="img" aria-label="Sample one-page CV: {esc(t["name"])}">{cv_sheet(t["sample"])}</div>'
        f'<p class="pw-cv__edit"><a class="btn btn--ghost btn--sm" href="../cv-builder/?t={t["id"]}">Edit this template</a></p>'
        f'<figcaption class="fr__src">Sample CV, {esc(t["name"].lower() if t["group"] != "country" else t["name"])}. Every name, firm and figure is an example.</figcaption></figure>'
        for t in cv["templates"])
    cv_rules = "".join(f"<li>{esc(x)}</li>" for x in cv["rules"])
    n = c["networking"]
    steps = "".join(f"<li>{esc(x)}</li>" for x in n["steps"])
    tpl_chips = "".join(f'<button type="button" class="chip" data-tpl="{x["id"]}" aria-pressed="{"true" if i == 0 else "false"}">{esc(x["name"])}</button>'
                        for i, x in enumerate(n["templates"]))
    tpls = "".join(f'<div class="pw-tpl" data-tpl-body="{x["id"]}">'
                   f'<p class="pw-tpl__subj"><span>Subject</span> {esc(x["subject"])}</p><pre>{esc(x["body"])}</pre></div>'
                   for x in n["templates"])
    tech = c["technicals"]
    tech_rows = "".join(f'<li><a href="technicals/{x["slug"]}/"><span class="pw-row__t">{esc(x["name"])}</span>'
                        f'<span class="pw-row__d">{esc(x["short"])}</span>{icon("arrow-right")}</a></li>' for x in load_technicals())
    v = c["visas"]
    visa = "".join(f'<div class="pw-visa__col"><h3>{esc(reg["name"])}</h3><ul>' + "".join(
        f'<li><a class="pw-ext" href="{x["src"]}" rel="noopener">{esc(x["name"])}</a><p>{esc(x["what"])}</p></li>' for x in reg["routes"])
        + "</ul></div>" for reg in v["regions"])
    certs = "".join(f'<li><a class="pw-ext" href="{x["src"]}" rel="noopener">{esc(x["name"])}</a><span class="pw-cert__by">{esc(x["by"])}</span>'
                    f'<dl><dt>When</dt><dd>{esc(x["when"])}</dd><dt>Worth it</dt><dd>{esc(x["worth"])}</dd></dl></li>'
                    for x in c["certifications"])
    res = ""
    for g in c["resources"]:
        items = ""
        for x in g["items"]:
            href = x.get("href")
            if href and not href.startswith("http"):
                href = base + href
            name = (f'<a class="pw-ext" href="{href}"{" rel=noopener" if href.startswith("http") else ""}>{esc(x["name"])}</a>'
                    if href else f'<b>{esc(x["name"])}</b>')
            items += f"<li>{name}<p>{esc(x['what'])}</p></li>"
        res += f'<div class="pw-res__g"><h3>{esc(g["group"])}</h3><ul>{items}</ul></div>'
    reviewed = dt.date.fromisoformat(c["reviewed"])
    body = f"""<main id="main" class="page pw">
  <div class="wrap">
    <header class="page__head">
      <h1 class="page__title">Break into Wall Street</h1>
      <p class="lede">{esc(c["lede"])}</p>
      <p class="note__meta"><span>Investment banking, sales and trading, asset management, equity research, hedge funds</span><span>Last reviewed <time datetime="{c["reviewed"]}">{day_med(reviewed)}</time></span></p>
    </header>
    <nav class="pw-toc" aria-labelledby="pw-toc-h"><h2 id="pw-toc-h">On this page</h2><ol>{toc_html}</ol></nav>
    <div class="page__body pw__body">
      <section id="pw-roles" aria-labelledby="pw-roles-h">
        <h2 id="pw-roles-h">The roles</h2>
        <p>Five ways into markets: what the job is and what a day looks like for a first-year analyst.</p>
        <div class="acc acc--multi">{roles}</div>
      </section>
    </div>
    <div class="page__body pw__body">
      <section id="pw-cv" aria-labelledby="pw-cv-h">
        <h2 id="pw-cv-h">A one-page CV</h2>
        <ol class="ruled">{cv_rules}</ol>
      </section>
    </div>
    <div class="pw-cvs">
      <div class="dd__ctl pw-cv__ctl pw-js">{cv_chips}</div>
      {cv_sheets}
    </div>
    <div class="page__body pw__body">
      <section id="pw-net" aria-labelledby="pw-net-h">
        <h2 id="pw-net-h">Networking and cold emails</h2>
        <ol class="ruled">{steps}</ol>
        <div class="dd__ctl pw-tpl__ctl pw-js"><div class="dd__cgroup"><span class="cl__glabel" id="pw-tpl-l">Template</span>
          <div class="filters" role="group" aria-labelledby="pw-tpl-l">{tpl_chips}</div></div></div>
        <div class="pw-tpls">{tpls}<div class="pw-js"><button type="button" class="btn btn--sm btn--ghost pw-copy">Copy template</button><span class="pw-copy__st" role="status" aria-live="polite"></span></div></div>
      </section>
      <section id="pw-tech" aria-labelledby="pw-tech-h">
        <h2 id="pw-tech-h">Technical preparation</h2>
        <p>{esc(tech["intro"])} Practise with <a class="link" href="{base}interview-prep/">Markets Interview Prep</a>.</p>
        <ul class="pw-rows">{tech_rows}</ul>
      </section>
    </div>
    <section id="pw-visa" class="pw-visa" aria-labelledby="pw-visa-h">
      <h2 id="pw-visa-h">Visas for international students</h2>
      <p class="pw-time__lede">{esc(v["note"])}</p>
      <div class="pw-visa__grid">{visa}</div>
    </section>
    <div class="page__body pw__body">
      <section id="pw-cert" aria-labelledby="pw-cert-h">
        <h2 id="pw-cert-h">Certifications</h2>
        <p>Useful, never a replacement for experience: recruiters value a finished internship over any certificate.</p>
        <ul class="pw-cert">{certs}</ul>
      </section>
      <section id="pw-res" aria-labelledby="pw-res-h">
        <h2 id="pw-res-h">Resources</h2>
        <div class="pw-res">{res}</div>
      </section>
      <section aria-labelledby="pw-about"><h2 id="pw-about">About this guide</h2><p>General guidance for students, reviewed on the date above. Recruiting dates, visa rules and certification requirements change: always check with the firm or the official source. Not career, legal or immigration advice.</p></section>
    </div>
  </div>
</main>"""
    return shell(title="Break into Wall Street: Andra Markets",
                 desc="A guide for students breaking into investment banking, sales and trading, asset management, equity research "
                      "and hedge funds, from non-target universities and from outside the US: roles, recruiting timelines, CV, "
                      "networking, visas and certifications.",
                 body=body, home="../", base="../", path="break-into-wall-street/", scripts=("careers.js", "wall-street-path.js"))


def slug_s(s):
    return re.sub(r"[^a-z]+", "-", s.lower()).strip("-")


# Search index for the header palette (site.js loads it on first open). A .js
# file, not .json: the deploy refuses JSON files on the published site.
SEARCH_TERMS = {
    "sector_heatmap": "S&P 500 sectors ETFs",
    "vol_term": "VIX implied volatility",
    "global_indices": "Europe Asia Euro Stoxx DAX Nikkei",
    "fx_majors": "dollar DXY EUR/USD USD/JPY currencies",
    "commodities": "oil gold WTI Brent",
    "credit_spreads": "high yield investment grade",
    "inflation_labour": "CPI payrolls jobs inflation",
    "breadth": "advancers decliners",
    "correlation": "stocks bonds dollar",
}

# Words a page is found by beyond its title.
SEARCH_PAGE_TERMS = {
    "live-markets/": "live markets real time quotes prices chart ticker tape heatmap screener movers gainers "
                     "losers most active news headlines crypto ETF cross rates quotes table indicators "
                     "moving average RSI MACD Bollinger compare world economy map GDP unemployment inflation debt IBEX 35 Euro Stoxx 50 "
                     "S&P 500 Nasdaq 100 EUR/USD Brent gold bitcoin indices currencies commodities bonds",
    "market-map/": "map satellite ports mines refineries pipelines LNG terminals airports oil gas fields shipping routes trade routes straits "
                   "Hormuz Suez Panama Malacca chokepoints earthquakes storms volcanoes countries exports satellite photographs then and now exchanges central banks chip plants steel coal power stations ships",
    "contact/": f"contact email {CONTACT_EMAIL} write to us LinkedIn TikTok social media follow",
    "forum/": "forum chat group talk community discuss readers members messages",
    "fed-rates/": "Fed FOMC policy rate fed funds futures meeting probabilities yield curve Treasury 2s10s 3m10y "
                  "inversion spreads TIPS real yield breakeven inflation CPI PCE unemployment",
    "recruiting-calendar/": "application deadlines internship summer analyst opens closes banks "
                            "hedge funds asset managers recruiting dates",
    "central-banks/": "central banks policy rates interest rates Fed ECB Bank of England BoE Bank of Japan BoJ target "
                      "range deposit facility rate Bank Rate rate decision meeting dates last move",
    "recession-watch/": "recession indicators yield curve inversion 10Y-3M T10Y3M Sahm rule unemployment initial jobless "
                        "claims Baa credit spread Moody's corporate bonds Chicago Fed NFCI financial conditions NBER recessions",
    "firms/": "banks boutiques asset managers hedge funds trading quant firms bulge bracket elite boutique divisions "
              "IB S&T offices internship programmes apply careers",
    "application-tracker/": "applications tracker deadlines status applied interview superday offer contacts notes "
                            "networking export",
    "cv-builder/": "cv builder resume template one page pdf investment banking sales trading quant asset management "
                   "hedge funds first year stem international career changer masters mba us uk europe export",
    "division-test/": "division test quiz which division suits me career fit investment banking sales trading quant "
                      "asset management equity research hedge funds recommendation",
    "chart-of-the-day/": "chart sectors volatility VIX currencies dollar commodities oil gold digital assets bitcoin "
                         "crypto global indices close note daily share",
    "market-history/": "S&P 500 history 1928 crash bear market drawdown recovery Great Depression 1929 Black Monday "
                       "1987 dot-com 2000 financial crisis 2008 Lehman Covid 2020 inflation 2022 tariffs episodes",
    "interview-simulator/": "mock interview practice timed questions model answers key points investment banking "
                            "sales trading asset management equity research IB S&T technicals behavioural",
    "break-into-wall-street/": "careers jobs internships spring week summer analyst off-cycle graduate programme recruiting CV resume "
                "networking cold email visa OPT H-1B CFA investment banking sales trading asset management hedge funds",
    "lab/options/": "options calls puts payoff strategy strike expiry break-even Black-Scholes Greeks delta gamma vega theta rho",
    "lab/bonds/": "bonds price yield duration modified Macaulay convexity DV01 coupon yield to maturity",
    "lab/risk-and-portfolio/": "risk correlation volatility beta efficient frontier diversification Sharpe position size "
                               "stop loss value at risk VaR expected shortfall",
    "lab/valuation-and-growth/": "valuation DCF discounted cash flow terminal value compound growth interest",
    "simulators/market-replays/": "trading simulator panic test crash bear market replay market history game",
    "simulators/strategy-games/": "guess the Fed rate decision cut hold hike portfolio builder 60/40 stocks bonds cash game",
}

# Live company data (the profile API) -------------------------------------------

def pf_sk(*shapes):
    """A loading skeleton: blocks with the shape of what comes."""
    return '<div class="pf-sk" aria-hidden="true">' + "".join(f'<span class="sk sk--{x}"></span>' for x in shapes) + "</div>"


def pf_sec(key, title, inner, skel):
    """A section assets/profile.js fills: content, skeleton and error slot."""
    return (f'<section id="pf-{key}" aria-labelledby="pf-{key}-t" data-part>'
            f'<h2 id="pf-{key}-t">{title}</h2><div class="pf-ok">{inner}</div>{skel}'
            f'<div class="pf-err"></div></section>')


def pf_news_analysts(name_html):
    """News and analyst recommendations, live from Finnhub."""
    return (pf_sec("news", "News",
                   f'<p>The latest headlines on {name_html} from the past week. Each opens on its publisher&rsquo;s site.</p>'
                   '<ul class="pf-news" id="pf-news-list"></ul>'
                   '<p class="co-src">Finnhub company news, refreshed every 15 minutes. Andra Markets does not write or check these headlines.</p>',
                   pf_sk("line", "line-long", "line", "line-long"))
            + pf_sec("analysts", "What analysts say",
                     '<p id="pf-an-lede"></p><div class="pf-bar" id="pf-an-bar" role="img"></div><p class="pf-legend" id="pf-an-key"></p>'
                     '<p class="co-src">Finnhub recommendation trends, monthly. Not a recommendation from Andra Markets.</p>',
                     pf_sk("bar", "line-short")))


def live_page(companies):
    """/companies/live/?t=TICK: the profile of a US company outside the 3,000.

    One static page. assets/profile.js reads ?t= and fills it from the profile
    API (PROFILE_API, the Cloudflare Worker in worker/), section by section:
    each starts as a skeleton of its final shape and ends as content, or as an
    error that says what failed and offers to try again. A ticker among the 3,000
    goes to its own page (data-known); one that does not trade goes to the
    search on the Companies index."""
    sk, sec = pf_sk, pf_sec

    mag = icon("magnifying-glass")
    sections = "".join([
        sec("about", "Overview",
            '<p id="pf-desc"></p><dl class="pf-facts" id="pf-facts"></dl>',
            sk("line", "line", "line-short", "block")),
        sec("years", '<span id="pf-years-h">Revenue and profit</span>',
            '<p>Revenue and net income each fiscal year, <span class="pf-unit">in billions of US dollars</span>. Tap or hover a year to read it.</p>'
            '<div class="co-chart" id="pf-c-years"></div>'
            '<p class="key"><span><i class="sw-fill"></i>Revenue</span><span><i class="sw-ink"></i>Net income</span></p>'
            '<p class="co-read" id="pf-r-years" aria-live="polite"></p>'
            '<p class="co-src">Annual reports, via Financial Modeling Prep.</p>',
            sk("line-long", "chart")),
        sec("margins", "Margins",
            '<p>Gross, operating and net margin each fiscal year, as a share of revenue.</p>'
            '<div class="co-chart" id="pf-c-margins"></div>'
            '<p class="key"><span><i class="k-solid"></i>Gross</span><span><i class="k-dash"></i>Operating</span><span><i class="k-dot"></i>Net</span></p>'
            '<p class="co-read" id="pf-r-margins" aria-live="polite"></p>'
            '<p class="co-src">Annual reports, via Financial Modeling Prep.</p>',
            sk("line-long", "chart")),
        sec("st", "Financial statements",
            '<div class="pf-tabs" role="tablist" aria-label="Statement">'
            '<button type="button" class="chip" role="tab" id="pf-tab-is" aria-controls="pf-stmt" data-stmt="is" aria-selected="true" aria-pressed="true">Income statement</button>'
            '<button type="button" class="chip" role="tab" id="pf-tab-bs" aria-controls="pf-stmt" data-stmt="bs" aria-selected="false" aria-pressed="false" tabindex="-1">Balance sheet</button>'
            '<button type="button" class="chip" role="tab" id="pf-tab-cf" aria-controls="pf-stmt" data-stmt="cf" aria-selected="false" aria-pressed="false" tabindex="-1">Cash flow</button></div>'
            '<div class="pf-scroll pf-scroll--sticky" id="pf-stmt" role="tabpanel" aria-labelledby="pf-tab-is" tabindex="0"></div>'
            '<p class="co-src"><span class="pf-unit-cap">In billions of US dollars</span>, except per share. Annual reports, via Financial Modeling Prep. On a phone, swipe the table sideways.</p>',
            sk("row", "row", "row", "row", "row")),
        sec("mult", "Multiples",
            '<p>The price to earnings ratio at each fiscal year end, against its median over the period, then today&rsquo;s multiples against the company&rsquo;s own history and its peers.</p>'
            '<div class="pf-pe"><div class="co-chart" id="pf-c-pe"></div>'
            '<p class="key"><span><i class="k-solid"></i>P/E</span><span><i class="k-dash"></i>Median</span></p>'
            '<p class="co-read" id="pf-r-pe" aria-live="polite"></p></div>'
            '<div class="pf-scroll"><table class="pf-tab"><thead><tr><th scope="col">Multiple</th><th scope="col">Now</th>'
            '<th scope="col">5-year average</th><th scope="col">Peer median</th></tr></thead><tbody id="pf-mult-rows"></tbody></table></div>'
            '<p class="co-src">Now: Finnhub, last twelve months. Average: Financial Modeling Prep, fiscal year ends. Peers as in the table below.</p>',
            sk("chart", "row", "row", "row")),
        sec("peers", "Peers",
            '<p><span class="pf-name"></span> against the companies Finnhub lists as its peers, on the last twelve months.</p>'
            '<div class="pf-scroll pf-scroll--sticky"><table class="pf-tab"><thead><tr><th scope="col">Company</th><th scope="col">Market value</th>'
            '<th scope="col">Day</th><th scope="col">Revenue growth</th><th scope="col">Operating margin</th><th scope="col">P/E</th>'
            '<th scope="col">EV / EBITDA</th></tr></thead><tbody id="pf-peer-rows"></tbody></table></div>'
            '<p class="co-src">Peers and figures from Finnhub; the day&rsquo;s change from live prices. Each name opens its own profile.</p>',
            sk("row", "row", "row", "row")),
    ]) + pf_news_analysts('<span class="pf-name"></span>')
    memo = ('<section id="pf-memo" aria-labelledby="pf-memo-t"><h2 id="pf-memo-t">Investment memo</h2><div class="co-gate">'
            '<p>For subscribers: a full memo on <span class="pf-name">each company</span>, written for professionals.</p>'
            '<ul class="pf-outline"><li><span>The thesis and what would change it</span></li>'
            '<li><span>Segment by segment, with the model&rsquo;s workings</span></li>'
            '<li><span>Three scenarios and their assumptions</span></li>'
            '<li><span>What to watch at the next results</span></li></ul>'
            '</div></section>')
    kpis = "".join(f'<li class="kpi__item"><span class="kpi__name">{n}</span><span class="kpi__level" id="pf-k-{k}">&nbsp;</span>'
                   f'<span class="kpi__chg" id="pf-k-{k}-n">&nbsp;</span></li>'
                   for k, n in (("mcap", "Market value"), ("pe", "P/E, last 12 months"), ("ev", "EV / EBITDA"), ("ps", "Price to sales"),
                                ("fcf", "Free cash flow yield"), ("nd", "Net debt"), ("dy", "Dividend yield"), ("range", "52-week range")))
    known = {}
    for t in (companies or {}).get("order", []):
        if companies["co"][t]["market"] == "us":
            known[fin_ticker(t)] = co_slug(t)
    known_attr = esc(json.dumps(known, separators=(",", ":")))
    body = f"""<main id="main" class="page dd co pf" data-mode="live" data-api="{esc(PROFILE_API)}" data-known="{known_attr}">
  <div class="wrap dd__grid">
      <header class="page__head dd__head">
        <div class="pf-headrow">
          <p class="dd__crumbs"><a href="../">Companies</a> <span aria-hidden="true">/</span> <span id="pf-crumb">&nbsp;</span></p>
          <form class="pf-field pf-field--sm" role="search" id="pf-form2">
            {mag}
            <input type="search" id="pf-q2" name="t" aria-label="Another ticker" placeholder="Another ticker" autocomplete="off" autocapitalize="characters" spellcheck="false">
          </form>
        </div>
        <h1 class="page__title" id="pf-title">&nbsp;</h1>
        <div class="co-quote" id="pf-quote" data-part>
          <p class="pf-ok"><span class="co-px" id="pf-px"></span><span class="co-chg" id="pf-chg"></span><span class="note__meta" id="pf-qmeta"></span></p>
          <div class="pf-sk" aria-hidden="true"><span class="sk sk--price"></span><span class="sk sk--line-short"></span></div>
          <div class="pf-err"></div>
        </div>
        <p class="lede" id="pf-lede"></p>
        <div class="co-acts">
          <button class="btn" type="button" data-soon="The portfolio monitor is coming soon: you will be able to follow this company and your other holdings here.">Add to portfolio monitor</button>
          <button class="btn btn--ghost" type="button" data-soon="Alerts are coming soon: you will get an email before and after this company's results.">Alert me on results</button>
          <p class="co-acts__status" role="status" aria-live="polite"></p>
        </div>
        <nav class="pf-subnav" aria-label="On this page">
          <ul>
            <li><a href="#pf-about">Overview</a></li>
            <li><a href="#pf-years">Revenue and profit</a></li>
            <li><a href="#pf-margins">Margins</a></li>
            <li><a href="#pf-st">Statements</a></li>
            <li><a href="#pf-mult">Multiples</a></li>
            <li><a href="#pf-peers">Peers</a></li>
            <li><a href="#pf-news">News</a></li>
            <li><a href="#pf-memo">Investment memo</a></li>
          </ul>
        </nav>
      </header>
      <aside class="report__side dd__side" aria-labelledby="side-title" id="pf-side" data-part>
        <h2 class="report__side-title" id="side-title">Key figures</h2>
        <div class="pf-ok"><ul class="kpi">{kpis}</ul></div>
        <div class="pf-sk" aria-hidden="true"><span class="sk sk--row"></span><span class="sk sk--row"></span><span class="sk sk--row"></span><span class="sk sk--row"></span></div>
        <div class="pf-err"></div>
        <p class="report__src" id="pf-side-src">Price: Finnhub. Figures: Financial Modeling Prep and Finnhub.</p>
      </aside>
      <div class="page__body co__body dd__main">
        {sections}
        {memo}
        <p class="co-legal">For information only. Not investment advice.</p>
      </div>
  </div>
</main>"""
    return shell(
        title="Companies: Andra Markets",
        desc="Any US-listed company: the live price, five years of results, margins, multiples, peers and news.",
        body=body, home="../../", base="../../", path="companies/live/", scripts=("profile.js",), index=False)


def profile_redirect():
    """/profile/ moved into Companies: send old links on."""
    js = PROFILE_REDIRECT_JS
    body = (f'<main id="main" class="page"><div class="wrap"><header class="page__head"><h1 class="page__title">Companies</h1>'
            f'<p class="lede">The company profile is now part of <a class="link" href="../companies/">Companies</a>.</p></header></div></main>'
            f'<script>{js}</script>')
    return shell(title="Companies: Andra Markets", desc="The company profile is now part of Companies.",
                 body=body, home="../", base="../", path="profile/", scene=False, index=False)


def fin_ticker(t):
    """Finnhub's form of a US ticker of the 3,000: BRK-B is BRK.B."""
    return t.replace("-", ".")


SEARCH_PAGES = [
    ("Live Markets", "live-markets/", "Page"),
    ("Dashboards", "dashboards/", "Page"),
    ("Fed & Rates", "fed-rates/", "Page"),
    ("Break into Wall Street", "break-into-wall-street/", "Page"),
    ("Recruiting calendar", "recruiting-calendar/", "Page"),
    ("Chart of the day", "chart-of-the-day/", "Page"),
    ("Central banks", "central-banks/", "Page"),
    ("Recession watch", "recession-watch/", "Page"),
    ("Market history", "market-history/", "Page"),
    ("Interview simulator", "interview-simulator/", "Page"),
    ("Firms", "firms/", "Page"),
    ("Application tracker", "application-tracker/", "Page"),
    ("Division test", "division-test/", "Page"),
    ("CV builder", "cv-builder/", "Page"),
    ("The Lab", "lab/", "Page"),
    ("Simulators", "simulators/", "Page"),
    ("Options", "lab/options/", "Tools"),
    ("Bonds", "lab/bonds/", "Tools"),
    ("Risk & portfolio", "lab/risk-and-portfolio/", "Tools"),
    ("Valuation & growth", "lab/valuation-and-growth/", "Tools"),
    ("Market replays", "simulators/market-replays/", "Tools"),
    ("Strategy games", "simulators/strategy-games/", "Tools"),
    ("Trading Simulator", "simulators/trading-simulator/", "Simulators"),
    ("Trade the History", "simulators/trade-the-history/", "Simulators"),
    ("Panic Test", "simulators/panic-test/", "Simulators"),
    ("Guess the Fed", "simulators/guess-the-fed/", "Simulators"),
    ("Portfolio Builder", "simulators/portfolio-builder/", "Simulators"),
    ("Your fund", "simulators/your-fund/", "Simulators"),
    ("Name the crash", "simulators/name-the-crash/", "Simulators"),
    ("Recession call", "simulators/recession-call/", "Simulators"),
    ("Higher or lower", "simulators/higher-or-lower/", "Simulators"),
    ("Lump sum or drip", "simulators/lump-sum-or-drip/", "Simulators"),
    ("Crypto", "crypto/", "Page"),
    ("Where crypto trades", "crypto/exchanges/", "Page"),
    ("Crypto prices", "crypto/prices/", "Page"),
    ("Compare crypto", "crypto/compare/", "Page"),
    ("Bitcoin", "crypto/bitcoin/", "Page"),
    ("Bitcoin, live pulse", "crypto/pulse/", "Page"),
    ("Crypto liquidations", "crypto/liquidations/", "Page"),
    ("Crypto derivatives", "crypto/derivatives/", "Page"),
    ("Bitcoin network", "crypto/network/", "Page"),
    ("Stablecoins and DeFi", "crypto/stablecoins/", "Page"),
    ("Crypto Fear and Greed Index", "crypto/fear-greed/", "Page"),
    ("Companies", "companies/", "Page"),
    ("Economic calendar", "calendar/", "Page"),
    ("World markets", "world/", "Page"),
    ("Market Map", "market-map/", "Page"),
    ("FX", "fx/", "Page"),
    ("Research Library", "research/", "Page"),
    ("Daily close notes", "reports/", "Archive"),
    ("Markets Interview Prep", "interview-prep/", "Page"),
    ("Methodology", "methodology/", "Page"),
    ("Data sources", "sources/", "Page"),
    ("Legal notice", "legal/", "Page"),
    ("Privacy and cookies", "privacy/", "Page"),
    ("Contact us", "contact/", "Page"),
    ("Forum", "forum/", "Page"),
]


def search_index(notes, companies=None, library=()):
    items = []
    for t in (companies or {}).get("order", []):
        rec = companies["co"][t]
        items.append({"g": "Companies", "t": co_name(rec), "m": t, "u": f"companies/{co_slug(t)}/",
                      "k": f"{t} {html.unescape(rec['name'])} {rec['sector']} {rec.get('industry') or ''}"})
    for key, cat, name, desc, source in DASHBOARDS:
        items.append({"g": "Dashboards", "t": html.unescape(name), "m": "Dashboard",
                      "u": f"dashboards/{DASH_PAGES[key][0]}/",
                      "k": " ".join([html.unescape(desc), source, SEARCH_TERMS.get(key, "")])})
    for rec in notes:
        d = rec["day"]
        items.append({"g": "Close notes", "t": rec["note"]["headline"], "m": day_med(d),
                      "u": f"reports/{rec['date']}/", "k": f"{day_long(d)} {day_med(d)} {d.day} {d:%b}"})
    for r in library:
        items.append({"g": "Reports", "t": r["title"], "m": f"{LIB_TYPE_NAME[r['type']]}, {day_med(r['day'])}",
                      "u": f"research/pdf/{r['slug']}.pdf", "k": r["summary"] + " " + " ".join(r["tags"])})
    items.append({"g": "Pages", "t": MONITOR[1], "m": "Lab", "u": f"{MONITOR[0]}/",
                  "k": MONITOR[2] + " my portfolio holdings brokers Interactive Brokers DEGIRO Trade Republic Trading 212 XTB Revolut Scalable Ledger Trezor wallet crypto dividends"})
    for slug, _, title, desc, _, _ in LAB_TOOLS:
        # the slug carries the short names readers type ("dcf"); a few more by hand
        extra = {"yield-to-maturity": "ytm", "position-sizing": "var", "black-scholes": "greeks"}.get(slug, "")
        items.append({"g": "Pages", "t": title, "m": "Lab", "u": f"lab/{slug}/",
                      "k": f'{desc} calculator {slug.replace("-", " ")} {extra}'.strip()})
    for t in load_technicals():
        items.append({"g": "Pages", "t": html.unescape(t["name"]), "m": "Technical preparation",
                      "u": f"break-into-wall-street/technicals/{t['slug']}/",
                      "k": t["short"] + " interview questions " + " ".join(e["title"] for e in t["essentials"])})
    for title, url, meta in SEARCH_PAGES:
        if url.startswith("crypto/") and not CRYPTO_PUBLIC:
            continue
        items.append({"g": "Pages", "t": title, "m": meta, "u": url, "k": SEARCH_PAGE_TERMS.get(url, "")})
    if CRYPTO_PUBLIC:
        items += [x for x in page_crypto.search_items(sys.modules[__name__]) if x["u"] != "crypto/bitcoin/"]
    for e in page_market_history.episodes():
        items.append({"g": "Pages", "t": e["title"], "m": f"Market history, {e['years']}",
                      "u": f"market-history/{e['slug']}/", "k": e["text"]})
    payload = json.dumps(items, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    return "// Generated by tools/build_site.py. Do not edit.\nwindow.ANDRA_SEARCH=" + payload + ";\n"


FEED_ITEMS = 40  # newest close notes and research reports in feed.xml
DISCOVERY = ("sitemap.xml", "robots.txt", "feed.xml")


def xesc(text):
    return html.escape(str(text), quote=False)


def rfc822(iso):
    """An ISO date or UTC time as RSS wants it. A date alone is taken at noon UTC."""
    t = (dt.datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ") if "T" in iso
         else dt.datetime.combine(dt.date.fromisoformat(iso), dt.time(12)))
    return t.replace(tzinfo=dt.timezone.utc).strftime("%a, %d %b %Y %H:%M:%S +0000")


def sitemap_xml():
    paths = sorted(SITEMAP, key=lambda p: (p != "", p))  # the homepage first
    # each page again in every other language (es/..., pt/...; tools/i18n.py), with the same date
    paths = [(p, p) for p in paths] + [(f"{lang}/{p}", p) for lang in i18n.OTHER for p in paths]
    rows = "".join(
        f"<url><loc>{xesc(abs_url(p))}</loc>" + (f"<lastmod>{SITEMAP[k]}</lastmod>" if SITEMAP[k] else "") + "</url>\n"
        for p, k in paths)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{rows}</urlset>\n')


def feed_xml(notes, library):
    """RSS 2.0: the close notes (link to the note page) and the Research Library's
    reports (link to the PDF, as the library does), newest first."""
    items = []
    for r in notes:
        n = r["note"]
        link = abs_url(f"reports/{r['date']}/")
        items.append((note_published(r), f"<item><title>{xesc(n['headline'])}</title><link>{xesc(link)}</link>"
                      f'<guid isPermaLink="true">{xesc(link)}</guid><pubDate>{rfc822(note_published(r))}</pubDate>'
                      f"<category>Close note</category><description>{xesc(n.get('standfirst') or '')}</description></item>"))
    for r in library:
        link = abs_url(f"research/pdf/{r['slug']}.pdf")
        cats = "".join(f"<category>{xesc(t.title())}</category>" for t in r.get("tags") or [])
        items.append((r["date"], f"<item><title>{xesc(r['title'])}</title><link>{xesc(link)}</link>"
                      f'<guid isPermaLink="true">{xesc(link)}</guid><pubDate>{rfc822(r["date"])}</pubDate>'
                      f"<category>Research</category>{cats}<description>{xesc(r.get('summary') or '')}</description></item>"))
    # newest first; a bare date counts as noon UTC, as in pubDate
    items.sort(key=lambda i: i[0] if "T" in i[0] else i[0] + "T12:00:00Z", reverse=True)
    newest_note = max((i for i in items if "<category>Close note</category>" in i[1]), key=lambda i: i[0], default=None)
    items = items[:FEED_ITEMS]
    # a day of many research reports must not push the newest close note out of the feed
    if newest_note and newest_note not in items:
        items = sorted(items[:FEED_ITEMS - 1] + [newest_note],
                       key=lambda i: i[0] if "T" in i[0] else i[0] + "T12:00:00Z", reverse=True)
    built = f"<lastBuildDate>{rfc822(items[0][0])}</lastBuildDate>" if items else ""
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n'
            f"<title>Andra Markets</title><link>{xesc(abs_url())}</link>"
            f'<atom:link href="{xesc(abs_url("feed.xml"))}" rel="self" type="application/rss+xml"/>'
            "<description>The Andra Markets daily US close note and research reports.</description>"
            f"<language>en</language>{built}\n" + "\n".join(i[1] for i in items) + "\n</channel></rss>\n")


def write_discovery(notes, library):
    """sitemap.xml, robots.txt and feed.xml at the site root, only with SITE_URL (they need
    absolute addresses). Without it any stale copy is removed, so none is ever published."""
    if not SITE_URL:
        for name in DISCOVERY:
            (OUT / name).unlink(missing_ok=True)
        print("SITE_URL not set: no sitemap.xml, robots.txt or feed.xml")
        return
    (OUT / "sitemap.xml").write_text(sitemap_xml(), encoding="utf-8")
    (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {abs_url('sitemap.xml')}\n", encoding="utf-8")
    (OUT / "feed.xml").write_text(feed_xml(notes, library), encoding="utf-8")
    print(f"wrote sitemap.xml ({len(SITEMAP)} pages in each of {1 + len(i18n.OTHER)} languages), robots.txt and feed.xml")


# Section pages built in their own modules (tools/page_*.py), each returning
# {output path: page HTML}: the Research and Careers sections added on 1 Nov 2026.
PAGE_MODULES = (page_live_markets, page_market_map, page_chart_of_the_day, page_central_banks, page_recession_watch, page_market_history,
                page_interview_simulator, page_firms, page_application_tracker, page_division_test, page_terminal_survey, page_cv_builder, page_crypto, page_hedgefund, page_split_screen)


def main():
    notes = load_notes()
    cal = load_calendar()
    now = dt.datetime.now(dt.timezone.utc)
    companies = load_companies()
    (OUT / "assets" / "search-index.js").write_text(search_index(notes, companies, load_library()), encoding="utf-8")
    (OUT / "index.html").write_text(page(notes))
    (OUT / "dashboards").mkdir(exist_ok=True)
    (OUT / "dashboards" / "index.html").write_text(dashboards_index())
    (OUT / "watch").mkdir(exist_ok=True)
    (OUT / "watch" / "index.html").write_text(watch_redirect())
    (OUT / "404.html").write_text(not_found_page())
    for old_day, new_day in MOVED_NOTES.items():
        for section in ("reports/", "chart-of-the-day/"):
            (OUT / section / old_day).mkdir(parents=True, exist_ok=True)
            (OUT / section / old_day / "index.html").write_text(moved_note_redirect(section, new_day))
    (OUT / "fed-rates").mkdir(exist_ok=True)
    (OUT / "fed-rates" / "index.html").write_text(fedrates_page(load_fedrates()))
    (OUT / "break-into-wall-street").mkdir(exist_ok=True)
    (OUT / "break-into-wall-street" / "index.html").write_text(careers_page())
    (OUT / "recruiting-calendar").mkdir(exist_ok=True)
    (OUT / "recruiting-calendar" / "index.html").write_text(recruiting_page(load_recruiting()))
    topics = load_technicals()
    for t in topics:
        folder = OUT / "break-into-wall-street" / "technicals" / t["slug"]
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(technical_page(t, topics))
    # Yield curve and Fed path are part of Fed & Rates (owner, 30 Oct 2026).
    for old in ("yield-curve", "fed-path"):
        (OUT / "dashboards" / old).mkdir(parents=True, exist_ok=True)
        (OUT / "dashboards" / old / "index.html").write_text(moved_redirect(
            f"dashboards/{old}/", "fed-rates/", "Fed &amp; Rates", "This dashboard is now part of"))
    for path, (to, title, text) in MOVED.items():
        (OUT / path).mkdir(parents=True, exist_ok=True)
        (OUT / path / "index.html").write_text(moved_redirect(path, to, title, text))
    (OUT / "lab").mkdir(exist_ok=True)
    (OUT / "lab" / "index.html").write_text(lab_index())
    (OUT / "careers").mkdir(exist_ok=True)
    (OUT / "careers" / "index.html").write_text(careers_map_page())
    (OUT / "markets").mkdir(exist_ok=True)
    (OUT / "markets" / "index.html").write_text(markets_map_page())
    (OUT / "research-map").mkdir(exist_ok=True)
    (OUT / "research-map" / "index.html").write_text(research_map_page(notes))
    (OUT / "tools-map").mkdir(exist_ok=True)
    (OUT / "tools-map" / "index.html").write_text(tools_map_page())
    for _, theme, name, lede, slugs in TOOL_THEMES:  # the old section addresses send readers to the map
        (OUT / theme).mkdir(parents=True, exist_ok=True)
        (OUT / theme / "index.html").write_text(moved_redirect(
            theme, "tools-map/#" + theme.rstrip("/").split("/")[-1], "the Tools map", f"{name} is now part of"))
    risk = risk_data()
    for i, t in enumerate(LAB_TOOLS):
        (OUT / "lab" / t[0]).mkdir(exist_ok=True)
        (OUT / "lab" / t[0] / "index.html").write_text(lab_page(i, risk))
    sim = sim_data()
    (OUT / "simulators").mkdir(exist_ok=True)
    (OUT / "simulators" / "index.html").write_text(sim_index(sim))
    for slug, make in (("trading-simulator", lambda: terminal_page("intra", sim)),
                       ("trade-the-history", lambda: terminal_page("trading", sim)),
                       ("panic-test", lambda: terminal_page("panic", sim)),
                       ("guess-the-fed", lambda: sim_fed_page(sim)),
                       ("portfolio-builder", lambda: sim_portfolio_page(sim)),
                       ("your-fund", lambda: fund_page(risk)),
                       ("name-the-crash", lambda: quiz_page("name-the-crash", sim_crash())),
                       ("recession-call", lambda: quiz_page("recession-call", sim_recession())),
                       ("higher-or-lower", lambda: quiz_page("higher-or-lower", sim_higher())),
                       ("lump-sum-or-drip", lambda: quiz_page("lump-sum-or-drip", sim_lump(sim)))):
        (OUT / "simulators" / slug).mkdir(exist_ok=True)
        (OUT / "simulators" / slug / "index.html").write_text(make())
    (OUT / "world").mkdir(exist_ok=True)
    (OUT / "world" / "index.html").write_text(world_page(load_world()))
    fx = load_fx()
    (OUT / "fx").mkdir(exist_ok=True)
    (OUT / "fx" / "index.html").write_text(fx_index(fx))
    fx_items = sorted(((fx or {}).get("analyses") or {}).values(), key=lambda a: a["date"], reverse=True)
    for i, a in enumerate(fx_items):
        (OUT / "fx" / a["date"]).mkdir(exist_ok=True)
        (OUT / "fx" / a["date"] / "index.html").write_text(
            fx_page(a, fx_items[i - 1] if i > 0 else None, fx_items[i + 1] if i + 1 < len(fx_items) else None))
    (OUT / "profile").mkdir(exist_ok=True)
    (OUT / "profile" / "index.html").write_text(profile_redirect())
    (OUT / "companies" / "live").mkdir(parents=True, exist_ok=True)
    (OUT / "companies" / "live" / "index.html").write_text(live_page(companies))
    (OUT / "methodology").mkdir(exist_ok=True)
    (OUT / "methodology" / "index.html").write_text(methodology())
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "index.html").write_text(archive(notes))
    library = load_library()
    research_dir = OUT / "research"
    shutil.rmtree(research_dir, ignore_errors=True)
    (research_dir / "pdf").mkdir(parents=True)
    universe = universe_docs(library, notes)
    (research_dir / "index.html").write_text(library_page(universe))
    for r in library:
        shutil.copyfile(r["pdf"], research_dir / "pdf" / f"{r['slug']}.pdf")
    for slug, make in (("interview-prep", lambda: interview_page(notes)), ("sources", sources_page),
                       ("legal", legal_page), ("privacy", privacy_page), ("contact", contact_page),
                       ("account", account_page), ("leagues", leagues_page), ("forum", lambda: forum_page(sim, risk, notes))):
        (OUT / slug).mkdir(exist_ok=True)
        (OUT / slug / "index.html").write_text(make())
    (OUT / "analyzer" / "summary").mkdir(parents=True, exist_ok=True)
    (OUT / "analyzer" / "index.html").write_text(analyzer_page())
    (OUT / "analyzer" / "summary" / "index.html").write_text(analyzer_summary_page())
    (OUT / "portfolio-monitor").mkdir(exist_ok=True)
    (OUT / "portfolio-monitor" / "index.html").write_text(monitor_page(risk, cal, universe, set(companies["order"]) if companies else (), monitor_facts(companies, cal)))
    for i, rec in enumerate(notes):
        newer = notes[i - 1] if i > 0 else None
        older = notes[i + 1] if i + 1 < len(notes) else None
        (REPORTS / rec["date"]).mkdir(exist_ok=True)
        rec["og"] = note_share_image(rec)
        (REPORTS / rec["date"] / "index.html").write_text(report(rec, newer, older, cal))
    (OUT / "calendar").mkdir(exist_ok=True)
    (OUT / "calendar" / "index.html").write_text(calendar_page(cal, now))
    weeks = calendar_weeks(cal)
    for monday in weeks:
        folder = OUT / "calendar" / "week" / monday.isoformat()
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(calendar_week(cal, monday, now, weeks))
    dash_data = load_dash_data()
    for key, cat, name, desc, source in DASHBOARDS:
        folder = OUT / "dashboards" / DASH_PAGES[key][0]
        folder.mkdir(parents=True, exist_ok=True)
        rec = dash_data.get(key)
        # A record cached before the pages existed has no history yet: pending until refetched.
        (folder / "index.html").write_text(dashboard_page(key, cat, name, desc, source, rec if rec and rec.get("detail") else None))
    if companies:
        (OUT / "companies").mkdir(exist_ok=True)
        (OUT / "companies" / "index.html").write_text(companies_index(companies))
        for t in companies["order"]:
            if co_slug(t) == "live":
                continue  # /companies/live/ is the page for every other US company
            folder = OUT / "companies" / co_slug(t)
            folder.mkdir(parents=True, exist_ok=True)
            (folder / "index.html").write_text(company_page(t, companies, cal))
            logo = co_logo(t)
            if logo:
                shutil.copyfile(logo, folder / f"logo{logo.suffix}")
        print(f"wrote {len(companies['order'])} company pages")
    for mod in PAGE_MODULES:
        if mod is page_crypto and not CRYPTO_PUBLIC:
            continue
        for path, html_out in mod.pages(sys.modules[__name__]).items():
            (OUT / path).mkdir(parents=True, exist_ok=True)
            (OUT / path / "index.html").write_text(html_out)
    n_lang = i18n.localize_site(OUT, [g for g in GENERATED if "." not in g], list(generated_pages()))
    print(f"wrote {n_lang} pages in each of {', '.join(i18n.OTHER)}")
    write_discovery(notes, library)
    print(f"Content Security Policy on {secure_pages()} pages")
    print(f"wrote index.html, methodology/index.html, reports/index.html, {len(DASHBOARDS)} dashboard pages, "
          f"{len(notes)} report page(s) and the calendar with {len(weeks)} week page(s)")


# Content Security Policy -----------------------------------------------------

# GitHub Pages sets no security headers, so every page carries its policy in a
# <meta> tag, written after the page itself. Scripts run only from the site's
# own files or as the exact inline scripts the build wrote, each allowed by its
# SHA-256 hash: an injected <script>, or a script from another host, never
# runs. The browser may talk only to the site and the profile API, and plugins,
# a changed <base> and forms posting elsewhere are blocked. Styles keep
# 'unsafe-inline' because pages use style attributes. A <meta> policy cannot
# set frame-ancestors (that needs a response header, so a host in front of
# GitHub Pages). tools/check_site.py fails the deploy if a page lacks it or an
# inline script is not covered.

# Everything the build writes that holds pages (the folders .gitignore lists).
GENERATED = ("index.html", "methodology", "reports", "dashboards", "companies", "profile", "calendar",
             "watch", "learn", "lab", "simulators", "world", "fx", "research", "interview-prep", "sources",
             "legal", "privacy", "fed-rates", "careers", "break-into-wall-street", "recruiting-calendar",
             "chart-of-the-day", "central-banks", "recession-watch", "market-history", "crypto",
             "interview-simulator", "firms", "application-tracker", "division-test", "terminal-features", "cv-builder", "contact", "account", "leagues", "analyzer", "portfolio-monitor", "forum", "tools-map", "research-map", "markets", "live-markets", "market-map", "split-screen",
             "hedge-fund-data", "404.html") + i18n.OTHER
INLINE_SCRIPT = re.compile(r"<script(?P<attrs>[^>]*)>(?P<body>.*?)</script>", re.S)
# Data blocks the browser never runs: the policy does not apply to them.
DATA_SCRIPTS = ("application/json", "application/ld+json")
CSP_META = re.compile(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">\n?')
REFERRER_META = re.compile(r'<meta name="referrer" content="[^"]*">\n?')


def known_inline(body):
    """Whether an inline script is one the build itself writes. The policy hashes
    only these, so text injected into a page from fetched data can never become
    an allowed script, even as a whole <script> element."""
    allowed = {THEME_BOOT, THEME_BOOT + SPACE_BOOT, ARRIVE_BOOT + MOVE_BOOT, ACCOUNT_BOOT, HOME_BOOT, UNI_BOOT, PROFILE_REDIRECT_JS,
               SPECULATION.split(">", 1)[1].rsplit("</script>", 1)[0]}
    # moved_redirect(): a relative address made of the site's own folder names.
    return body in allowed or bool(re.fullmatch(r'location\.replace\("(\.\./)*[a-z0-9/-]*(#[a-z0-9-]+)?"\);', body))


class UnknownInlineScript(ValueError):
    pass


def inline_hashes(page_html):
    """'sha256-...' for each inline script the browser would run, in page order.
    Raises UnknownInlineScript for any inline script the build did not write."""
    out = []
    for m in INLINE_SCRIPT.finditer(page_html):
        attrs = m.group("attrs")
        if re.search(r"\ssrc=", attrs):
            continue
        kind = re.search(r'\stype="([^"]+)"', attrs)
        if kind and kind.group(1).lower() in DATA_SCRIPTS:
            continue
        # the browser hashes the text after turning CRLF and CR into LF
        body = m.group("body").replace("\r\n", "\n").replace("\r", "\n")
        if not known_inline(body):
            raise UnknownInlineScript(f"inline script the build did not write: {body[:80]!r}")
        h = "'sha256-" + base64.b64encode(hashlib.sha256(body.encode("utf-8")).digest()).decode("ascii") + "'"
        if h not in out:
            out.append(h)
    return out


def csp_policy(page_html):
    api = urlsplit(PROFILE_API)
    api_origin = f"{api.scheme}://{api.netloc}" if api.scheme in ("http", "https") and api.netloc else ""
    # Cloudflare's visit count, only on a page that carries its beacon (shell()).
    counted = f'src="{BEACON_SRC}"' in page_html
    # Google Analytics, which assets/consent.js loads once the reader allows it (GA_ID).
    measured = bool(GA_ID) and "assets/consent.js" in page_html
    # Crypto's live pages ask their source themselves from the reader's browser: Pulse mempool.space's API,
    # Liquidations Binance's futures streams (tools/page_crypto.py, pulse_page and liq_page).
    feeds = ("" if "assets/crypto-pulse.js" not in page_html else " https://mempool.space") + ("" if "assets/crypto-liq.js" not in page_html else f" wss://fstream.binance.com {CASCADES_API}")
    # The account page (assets/account.js) calls Supabase, where the accounts are kept.
    accounts = f" {SUPABASE_URL}" if any(f"assets/{a}" in page_html for a in ("account.js", "league-api.js", "division-test.js", "terminal-survey.js", "universe.js")) else ""
    # The map screens of Hedge Fund Data name their basemap in <meta name="hf-tiles"> (tools/page_hedgefund.py):
    # only those hosts are opened, for the tiles MapLibre fetches, and its worker, which it starts from a blob.
    # Profile photos (owner, 9 Dec 2026): the forum and the account page show them from the project's public bucket "avatars", and
    # nothing else of that host is opened to images.
    photos = f" {SUPABASE_URL}/storage/v1/object/public/avatars/" if "assets/forum.js" in page_html or "assets/account.js" in page_html else ""
    maps = sorted(set(re.findall(r"https://[a-z0-9.-]+", html.unescape(m.group(1))))
                  | {"https://gibs.earthdata.nasa.gov"}
                  # The Market Map's time machine: Esri's archive of its imagery and the day each photograph was taken.
                  | ({"https://wayback.maptiles.arcgis.com", "https://metadata.maptiles.arcgis.com"} if "assets/market-map.js" in page_html else set())) if (m := re.search(r'<meta name="hf-tiles" content="([^"]*)">', page_html)) else []
    return "; ".join([
        "default-src 'self'",
        # Third-party scripts by exact path, not their whole host.
        " ".join(["script-src 'self'"] + ([BEACON_SRC] if counted else []) + ([GA_SCRIPT] if measured else [])
                 + inline_hashes(page_html)),
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:" + (f" {GA_REPORT}" if measured else "") + photos + "".join(f" {h}" for h in maps),
        "font-src 'self'",
        "connect-src 'self'" + (f" {api_origin}" if api_origin else "") + (f" {BEACON_REPORT}" if counted else "") + (f" {GA_REPORT}" if measured else "") + accounts + feeds
        + "".join(f" {h}" for h in maps),
        *(["worker-src blob:", "child-src blob:"] if maps else []),
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
    ])


def with_csp(page_html):
    """The page with its policy as the first tag after <meta charset>, so it covers every script."""
    page_html = REFERRER_META.sub("", CSP_META.sub("", page_html))
    policy = csp_policy(page_html)  # quotes are single, base64 has no markup: safe in the attribute as is
    tag = (f'<meta http-equiv="Content-Security-Policy" content="{policy}">\n'
           '<meta name="referrer" content="strict-origin-when-cross-origin">\n')
    anchor = re.search(r"<meta charset=[^>]*>\n?", page_html, re.I) or re.search(r"<head[^>]*>\n?", page_html, re.I)
    if not anchor:
        return page_html
    return page_html[:anchor.end()] + tag + page_html[anchor.end():]


def generated_pages():
    for name in GENERATED:
        path = OUT / name
        if path.is_file():
            yield path
        elif path.is_dir():
            yield from sorted(path.rglob("*.html"))


def secure_pages():
    n = 0
    for f in generated_pages():
        text = f.read_text(encoding="utf-8")
        new = with_csp(text)
        if new != text:
            f.write_text(new, encoding="utf-8")
            n += 1
    return n



if __name__ == "__main__":
    main()
