"""Writes docs/proposals/interviews.html: the mock of the new Interview simulator (6 Dec 2026).

The owner asked for interviews answered by voice or text, a report at the end of each interview kept in the
account, and the account page as the way back to them; six divisions (IB, S&T, AM/ER, and new: private equity,
quant, fit). AI marking comes later, with the paid plan: this version has none. Made with the site's own page
shell, self-contained like the Careers mock. Run: python3 tools/proposal_interviews.py
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_site as site  # noqa: E402
from proposal_careers_five import standalone  # noqa: E402

OUT = site.ROOT / "docs" / "proposals" / "interviews.html"

CSS = """
.iv [hidden]{display:none!important}
.iv-nav{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 26px;margin:0 auto 8px;font-size:.875rem}
.iv-nav p{width:100%;text-align:center;font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin:0 0 6px}
.iv-nav button{background:none;border:0;padding:6px 0;font:inherit;color:var(--ink-3);cursor:pointer;border-bottom:1px solid transparent}
.iv-nav button[aria-pressed="true"]{color:var(--ink);border-bottom-color:var(--ink)}
.iv-head{text-align:center;padding:clamp(40px,8vh,88px) 0 clamp(32px,5vh,56px)}
.iv .iv-head h1{font-size:clamp(2.75rem,6.5vw,5rem);font-weight:800!important;letter-spacing:-.05em;line-height:.95;margin:0}
.iv-head p{font-size:clamp(1.0625rem,1.5vw,1.1875rem);color:var(--ink-2);max-width:42ch;margin:20px auto 0}
.iv-col{max-width:46rem;margin:0 auto}
.iv-small{font-size:.8125rem;color:var(--ink-3)}
.iv-lab{font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin:0 0 14px}
.iv-gap{height:clamp(56px,10vh,112px)}
.iv-link{color:var(--ink);text-decoration:none;font-weight:500;display:inline-flex;gap:8px;align-items:center}
.iv-link::after{content:"\\2192";color:var(--ink-3);transition:transform .2s var(--ease-out)}
.iv-link:hover::after{transform:translateX(3px);color:var(--ink)}
.iv-txt{background:none;border:0;padding:0;font:inherit;font-size:.875rem;color:var(--ink-2);cursor:pointer;text-decoration:underline 1px var(--rule-strong);text-underline-offset:.25em}

/* choose */
.iv-divs{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid var(--rule-strong)}
.iv-div{background:none;border:0;border-bottom:1px solid var(--rule);padding:22px 18px 22px 0;text-align:left;font:inherit;color:var(--ink-2);cursor:pointer}
.iv-div b{display:block;font-size:1.375rem;font-weight:600;letter-spacing:-.025em;color:var(--ink-2)}
.iv-div span{display:block;font-size:.875rem;margin-top:4px;color:var(--ink-3)}
.iv-div em{font-style:normal;font-size:.6875rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink);margin-left:8px;vertical-align:.25em}
.iv-div[aria-pressed="true"] b{color:var(--ink)}
.iv-div[aria-pressed="true"]{box-shadow:inset 0 -2px 0 var(--ink)}
.iv-div:hover b{color:var(--ink)}
.iv-row{display:flex;flex-wrap:wrap;justify-content:center;gap:28px clamp(40px,8vw,96px);margin-top:44px;text-align:center}
.iv-opts{display:flex;gap:22px;justify-content:center}
.iv-opt{background:none;border:0;border-bottom:1px solid transparent;padding:6px 0;font:inherit;font-size:1.0625rem;color:var(--ink-3);cursor:pointer}
.iv-opt[aria-pressed="true"]{color:var(--ink);border-bottom-color:var(--ink)}
.iv-start{text-align:center;margin-top:48px}
.iv-start p{margin:14px auto 0;max-width:52ch}

/* answering */
.iv-q__top{display:flex;justify-content:space-between;align-items:baseline;color:var(--ink-2);font-variant-numeric:tabular-nums;font-size:.9375rem}
.iv-q__time{font-size:1.5rem;font-weight:300;color:var(--ink)}
.iv-q__bar{height:1px;background:var(--rule);margin:14px 0 48px;position:relative}
.iv-q__bar i{position:absolute;left:0;top:-.5px;height:2px;width:60%;background:var(--ink)}
.iv .iv-q h2{font-size:clamp(1.875rem,3.6vw,2.75rem);font-weight:300!important;letter-spacing:-.035em;line-height:1.15;margin:0}
.iv-mic{display:flex;align-items:center;gap:14px;margin:44px 0 16px;color:var(--ink);font-size:.9375rem}
.iv-wave{display:flex;align-items:center;gap:3px;height:22px}
.iv-wave i{width:2px;height:30%;background:var(--ink);border-radius:1px;animation:iv-w 1s ease-in-out infinite}
.iv-wave i:nth-child(2n){animation-delay:-.3s}.iv-wave i:nth-child(3n){animation-delay:-.6s}.iv-wave i:nth-child(5n){animation-delay:-.15s}
@keyframes iv-w{0%,100%{height:20%}50%{height:100%}}
@media (prefers-reduced-motion:reduce){.iv-wave i{animation:none;height:60%}}
.iv-live{font-size:1.1875rem;line-height:1.6;color:var(--ink-2);min-height:7em;border-top:1px solid var(--rule);padding-top:18px}
.iv-live span{color:var(--ink-3)}
.iv-acts{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:32px;flex-wrap:wrap}

/* check */
.iv-you{border-top:1px solid var(--rule-strong);padding-top:18px}
.iv-meta{display:flex;gap:20px;font-size:.875rem;color:var(--ink-3);font-variant-numeric:tabular-nums;margin-bottom:10px}
.iv-you p{color:var(--ink-2);line-height:1.65;margin:0}
.iv-kp{list-style:none;margin:0;padding:0;border-top:1px solid var(--rule)}
.iv-kp li{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid var(--rule);color:var(--ink)}
.iv-kp li span{font-size:.875rem;color:var(--ink-2);white-space:nowrap}
.iv-kp li.no{color:var(--ink-2)}
.iv-kp li.no span{color:var(--ink-3)}
.iv-model p{color:var(--ink-2);line-height:1.65;margin:0 0 10px}
.iv-rate{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.iv-rate .btn[aria-pressed="false"]{color:var(--ink-3)}
.iv-rate .btn[aria-pressed="false"]::after{opacity:.35}

/* report */
.iv-score{text-align:center}
.iv-score b{display:block;font-size:clamp(4rem,10vw,7rem);font-weight:200;letter-spacing:-.06em;line-height:1;font-variant-numeric:tabular-nums}
.iv-score p{color:var(--ink-2);margin:12px 0 0}
.iv-t{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.iv-t th{font-weight:400;font-size:.8125rem;color:var(--ink-3);text-align:left;padding:0 12px 10px 0;border-bottom:1px solid var(--rule-strong)}
.iv-t td{padding:13px 12px 13px 0;border-bottom:1px solid var(--rule);color:var(--ink-2)}
.iv-t td:first-child{color:var(--ink)}
.iv-t .n{text-align:right;padding-right:0}
.iv-plan{list-style:none;margin:0;padding:0;counter-reset:p;border-top:1px solid var(--rule)}
.iv-plan li{counter-increment:p;display:grid;grid-template-columns:2.2rem 1fr;padding:16px 0;border-bottom:1px solid var(--rule)}
.iv-plan li::before{content:counter(p);color:var(--ink-3);font-variant-numeric:tabular-nums}
.iv-plan b{font-weight:600;color:var(--ink)}
.iv-plan p{margin:4px 0 0;color:var(--ink-2)}
.iv-qs details{border-bottom:1px solid var(--rule)}
.iv-qs summary{display:flex;justify-content:space-between;gap:16px;padding:14px 0;cursor:pointer;list-style:none;color:var(--ink)}
.iv-qs summary::-webkit-details-marker{display:none}
.iv-qs summary span{color:var(--ink-3);font-size:.875rem;white-space:nowrap}
.iv-qs details p{color:var(--ink-2);margin:0 0 16px;line-height:1.6}
.iv-saved{text-align:center;color:var(--ink-2);font-size:.9375rem}

/* account */
.iv-acct{text-align:center}
.iv .iv-acct h2{font-size:clamp(2.5rem,6vw,4.25rem);font-weight:700!important;letter-spacing:-.045em;margin:0}
.iv-acct .mail{color:var(--ink-2);margin:14px 0 26px}
.iv-acct ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.iv-acct li a{color:var(--ink-2);text-decoration:none;font-size:1.0625rem;font-weight:300}
.iv-acct li a.new{color:var(--ink);font-weight:500}
.iv-acct li em{font-style:normal;font-size:.6875rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin-left:8px}
.iv-stats{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;border-top:1px solid var(--rule-strong);border-bottom:1px solid var(--rule)}
.iv-stats div{padding:22px 8px}
.iv-stats b{display:block;font-size:2.25rem;font-weight:300;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.iv-stats span{font-size:.8125rem;color:var(--ink-3)}
.iv-cw{overflow-x:auto;scrollbar-width:none}
.iv-chart{min-width:600px;width:100%;height:auto;display:block;overflow:visible}
.iv-chart text{fill:var(--ink-3);font-size:11px;font-family:inherit;font-variant-numeric:tabular-nums}
.iv-chart .g{stroke:rgba(255,255,255,.07)}
.iv-chart .ln{fill:none;stroke:var(--ink);stroke-width:2;stroke-linecap:round}
.iv-chart .best{stroke:rgba(255,255,255,.45);stroke-dasharray:3 4}
.iv-chart .avg{stroke:rgba(255,255,255,.22);stroke-dasharray:1 3}
.iv-chart .bt{fill:var(--ink)}
.iv-chart .dv{fill:var(--ink-2);font-weight:600;font-size:10px;letter-spacing:.04em}
.iv-chart .d{fill:#000;stroke:var(--ink);stroke-width:1.5}
.iv-chart .last{fill:var(--ink);stroke:#000;stroke-width:3}
.iv-chart .cross{stroke:rgba(255,255,255,.25)}
.iv-chart .tip rect{fill:rgba(12,14,16,.92);stroke:var(--rule-strong)}
.iv-chart .tip text{fill:var(--ink-2);font-size:11.5px}
.iv-chart .tip .t1{fill:var(--ink);font-weight:600;font-size:13px}
.iv-ctl{display:flex;justify-content:space-between;align-items:baseline;gap:16px;flex-wrap:wrap;margin-bottom:18px}
.iv-ctl .iv-opts{gap:16px}.iv-ctl .iv-opt{font-size:.875rem}
.iv-delta{font-size:.9375rem;color:var(--ink-2);margin:0 0 6px}
.iv-upt{color:var(--up-text);font-weight:600}
.iv-bars{list-style:none;margin:0;padding:0;border-top:1px solid var(--rule-strong)}
.iv-bars li{display:grid;grid-template-columns:minmax(0,13rem) 1fr 3.2rem 6.5rem;gap:16px;align-items:center;padding:12px 0;border-bottom:1px solid var(--rule)}
.iv-bars .nm{color:var(--ink)}
.iv-bars em{font-style:normal;font-size:.6875rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin-left:8px}
.iv-bars .bar{height:6px;background:rgba(255,255,255,.06);position:relative}
.iv-bars .bar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,rgba(255,255,255,.35),var(--ink))}
.iv-bars .pc{text-align:right;color:var(--ink);font-variant-numeric:tabular-nums}
.iv-bars .nq{text-align:right;font-size:.8125rem;color:var(--ink-3)}
.iv-share-row{display:flex;justify-content:center;gap:28px;flex-wrap:wrap;margin-top:28px}
/* share */
.iv-card{width:100%;aspect-ratio:1200/630;container-type:inline-size;position:relative;overflow:hidden;
  background:radial-gradient(90% 70% at 50% 120%,rgba(255,255,255,.10),transparent 70%),#050505;
  box-shadow:0 0 0 1px rgba(255,255,255,.06),0 40px 120px -40px rgba(255,255,255,.12)}
.iv-card__spark{position:absolute;left:0;right:0;bottom:0;width:100%;height:41.3%}
.iv-card__dot{position:absolute;width:2.2cqw;height:2.2cqw;border-radius:50%;background:#fff;box-shadow:0 0 2.4cqw rgba(255,255,255,.8)}
.iv-card__in{position:absolute;inset:0;padding:5.2cqw 6cqw;display:flex;flex-direction:column;gap:5cqw}
.iv-card__top{display:flex;justify-content:space-between;align-items:center;font-size:1.5cqw;letter-spacing:.32em;text-transform:uppercase;color:var(--ink-2)}
.iv-card__top span:first-child{display:flex;align-items:center;gap:1.2cqw;color:var(--ink)}
.iv-card__top img{width:2.6cqw;height:auto}
.iv-card__k{margin:0;font-size:2.2cqw;color:var(--ink-2);letter-spacing:-.01em}
.iv-card__s{margin:.4cqw 0 0;font-size:15cqw;font-weight:800;letter-spacing:-.065em;line-height:.85;color:var(--ink)}
.iv-card__s span{font-size:.3em;font-weight:300;color:var(--ink-3);letter-spacing:-.02em;margin-left:.15em}
.iv-card__d{margin:1.8cqw 0 0;font-size:2.2cqw;color:var(--ink-2)}
.iv-sbox{width:min(680px,100%);margin:0 auto;background:#0b0c0e;border:1px solid var(--rule-strong);padding:26px 28px}
.iv-sh{display:flex;align-items:baseline;gap:16px}
.iv .iv-sh h2{font-size:1.375rem;font-weight:600!important;letter-spacing:-.02em;margin:0}
.iv-lnk{background:none;border:0;font:inherit;font-size:.875rem;color:var(--ink-2);cursor:pointer;text-decoration:underline 1px var(--rule-strong);text-underline-offset:.25em}
.iv-cv{display:block;width:100%;height:auto;margin-top:14px;border:1px solid var(--rule)}
.iv-chips{display:flex;gap:2px;flex-wrap:wrap;margin-top:14px}
.iv-chips button{background:none;border:0;border-bottom:1px solid transparent;font:inherit;font-size:.8125rem;color:var(--ink-3);padding:5px 10px;cursor:pointer}
.iv-chips button[aria-pressed="true"]{color:var(--ink);border-bottom-color:var(--ink)}
.iv-net{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}
.iv-b{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 26px;background:none;color:var(--ink);border:1px solid var(--rule-strong);font:inherit;font-weight:600;font-size:.9375rem;text-decoration:none;cursor:pointer}
.iv-b:hover{border-color:var(--ink)}
.iv-note{margin:16px 0 0;font-size:.8125rem;color:var(--ink-3);line-height:1.5}
.iv-dirs{display:grid;grid-template-columns:1fr 1fr;gap:48px 40px;max-width:1180px;margin:0 auto}
.iv-dirs figure{margin:0}
.iv-dirs figcaption{font-size:.9375rem;color:var(--ink-2);margin-bottom:12px}
.iv-dirs figcaption b{color:var(--ink);margin-right:8px}
.iv-port{grid-column:1/-1;max-width:420px;justify-self:center;width:100%}
.iv-cv2{display:block;width:100%;height:auto;box-shadow:0 0 0 1px rgba(255,255,255,.08)}
@media (max-width:820px){.iv-dirs{grid-template-columns:1fr}}
.iv-share{max-width:48rem;margin:0 auto;text-align:center}
.iv-share .iv-what{display:flex;gap:26px;justify-content:center;margin:0 0 28px}
.iv-share .iv-what .iv-opt{font-size:.9375rem}
.iv-share__go{margin-top:40px}
.iv-share__to{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 30px;margin:26px 0 0;padding:0;list-style:none}
.iv-share__to button{background:none;border:0;padding:6px 0;font:inherit;font-size:.9375rem;color:var(--ink-2);cursor:pointer;transition:color .2s}
.iv-share__to button:hover{color:var(--ink)}
.iv-share__to li+li::before{content:"";}
.iv-share__note{margin:40px auto 0;max-width:46ch;font-size:.8125rem;color:var(--ink-3)}
@media (max-width:720px){.iv-divs{grid-template-columns:1fr 1fr}.iv-t .hide{display:none}.iv-bars li{grid-template-columns:1fr 3rem;row-gap:8px}.iv-bars .bar{grid-column:1/-1;order:3}.iv-bars .nq{display:none}}
"""

LIVE = ("You start with the transaction: the purchase price, usually a multiple of EBITDA, and the sources and uses, "
        "how much is debt and how much is the sponsor's equity. Then you project the company's free cash flow over "
        "the holding period, about five years, and use it to pay down the debt")
LIVE_REST = " … and at the end you assume an exit"

YOU = (LIVE + ". At the end you assume an exit, normally at the same multiple you paid, and what's left after "
       "repaying the remaining debt is the equity. You compare it with the equity you put in.")

MODEL = ["Start with the transaction: purchase price, usually a multiple of EBITDA, and sources and uses, which "
         "shows how much debt and sponsor equity fund the price and fees.",
         "Then project the company's operations and free cash flow over the holding period, schedule the debt with "
         "interest and repayments, and finally assume an exit, usually at an EV/EBITDA multiple. Exit enterprise "
         "value less net debt is the sponsor's equity, and comparing it with the equity put in gives the IRR and MOIC."]

KP = [("purchase price, sources and uses", True), ("free cash flow over the holding period", True),
      ("schedule the debt: interest and repayments", False), ("exit multiple gives the IRR and MOIC", False)]

DIVS = [("IB", "Investment banking", "Accounting, valuation, M&A, LBO", False),
        ("S&T", "Sales and trading", "Markets, rates, mental maths", False),
        ("AM/ER", "Asset management, research", "Valuation, stock pitch, markets", False),
        ("PE", "Private equity", "LBO, deal judgement, why PE", True),
        ("Quant", "Quant", "Probability, statistics, puzzles", True),
        ("Fit", "Fit and behavioural", "Your CV, why this firm, STAR", True)]

HIST = [("6 Dec", "PE", "20 min", "6.5 of 8"), ("4 Dec", "IB", "30 min", "7.5 of 12"), ("2 Dec", "Fit", "20 min", "5.5 of 8"),
        ("29 Nov", "IB", "10 min", "2 of 4"), ("27 Nov", "PE", "20 min", "5 of 8"), ("24 Nov", "IB", "20 min", "4 of 8")]


# every interview, oldest first: date, division, score as a share of the questions
ALL = [("13 Nov", "IB", 37.5), ("17 Nov", "S&T", 50), ("20 Nov", "IB", 43.75), ("24 Nov", "IB", 50), ("27 Nov", "PE", 62.5),
       ("29 Nov", "IB", 50), ("2 Dec", "Fit", 68.75), ("4 Dec", "IB", 62.5), ("6 Dec", "PE", 81.25)]
TOPICS = [("Why private equity", 100, 3), ("Deal judgement", 90, 10), ("Behavioural", 81, 16), ("LBO", 78, 14),
          ("Accounting", 70, 20), ("M&A", 60, 10), ("Markets", 55, 9), ("Valuation", 45, 22)]


def chart():
    """Score per interview, oldest first. The scores are not rises or falls: the line is ink, with a soft
    ink wash under it; the best is a dashed rule; each point carries its division under the date. The
    last point shows its reading, as the hover does on the page."""
    w, h, l, r, t, b = 720, 300, 40, 84, 28, 54
    n = len(ALL)
    X = lambda i: l + i * (w - l - r) / (n - 1)
    Y = lambda v: t + (100 - v) * (h - t - b) / 100
    pts = [(X(i), Y(v)) for i, (_, _, v) in enumerate(ALL)]
    grid = "".join(f'<line x1="{l}" x2="{w - r}" y1="{Y(g):.1f}" y2="{Y(g):.1f}" class="g"/><text x="{l - 10}" y="{Y(g) + 4:.1f}" text-anchor="end">{g}%</text>'
                   for g in (0, 25, 50, 75, 100))
    # a smooth line through the points (Catmull-Rom as cubic Béziers)
    d = f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"
    for i in range(n - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f" C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"
    area = d + f" L{pts[-1][0]:.1f},{Y(0):.1f} L{pts[0][0]:.1f},{Y(0):.1f} Z"
    best = max(v for _, _, v in ALL)
    bestl = (f'<line x1="{l}" x2="{w - r}" y1="{Y(best):.1f}" y2="{Y(best):.1f}" class="best"/>'
             f'<text x="{w - r + 8}" y="{Y(best) + 4:.1f}" class="bt">Best {best:.0f}%</text>')
    avg = sum(v for _, _, v in ALL[-5:]) / 5
    avgl = (f'<line x1="{X(n - 5):.1f}" x2="{w - r}" y1="{Y(avg):.1f}" y2="{Y(avg):.1f}" class="avg"/>'
            f'<text x="{w - r + 8}" y="{Y(avg) + 4:.1f}">Last 5: {avg:.0f}%</text>')
    dots = "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{5 if i == n - 1 else 3.5}" class="{"last" if i == n - 1 else "d"}"/>'
                   for i, (x, y) in enumerate(pts))
    labels = "".join(f'<text x="{X(i):.1f}" y="{h - 30}" text-anchor="middle">{dd}</text>'
                     f'<text x="{X(i):.1f}" y="{h - 14}" text-anchor="middle" class="dv">{site.esc(dv)}</text>'
                     for i, (dd, dv, _) in enumerate(ALL))
    lx, ly = pts[-1]
    tip = (f'<g class="tip"><line x1="{lx:.1f}" x2="{lx:.1f}" y1="{t - 6}" y2="{Y(0):.1f}" class="cross"/>'
           f'<rect x="{lx - 154:.1f}" y="{ly + 16:.1f}" width="140" height="50" rx="2"/>'
           f'<text x="{lx - 144:.1f}" y="{ly + 36:.1f}" class="t1">6.5 of 8 · 81%</text>'
           f'<text x="{lx - 144:.1f}" y="{ly + 54:.1f}">6 Dec · Private equity</text></g>')
    return (f'<svg class="iv-chart" viewBox="0 0 {w} {h}" role="img" aria-label="Score per interview: nine interviews from 38% on 13 Nov to 81% on 6 Dec; best 81%.">'
            f'<defs><linearGradient id="ivw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/>'
            f'<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>'
            f'{grid}<path d="{area}" fill="url(#ivw)"/>{avgl}{bestl}<path d="{d}" class="ln"/>{dots}{labels}{tip}</svg>')


def topics_chart():
    """Share of questions nailed per topic, across every interview, best first: ink bars, the weakest two
    marked To review. A share of answers is not a rise or a fall."""
    rows = ""
    for i, (name, pct, nq) in enumerate(TOPICS):
        rev = i >= len(TOPICS) - 2
        rows += (f'<li><span class="nm">{site.esc(name)}{"<em>To review</em>" if rev else ""}</span>'
                 f'<span class="bar"><i style="width:{pct}%"></i></span><span class="pc">{pct}%</span><span class="nq">{nq} questions</span></li>')
    return f'<ul class="iv-bars">{rows}</ul>'


def card():
    """The card to share, 1200 x 630 as it is saved: the horse, the score, the move on the last one and
    the run of scores as a line of light along the foot, like the homepage's horizon. Nothing else."""
    pts = [v for _, _, v in ALL]
    w, h = 1200, 260
    X = lambda i: i * (w - 90) / (len(pts) - 1)
    Y = lambda v: h - 20 - (v - 20) * (h - 60) / 80
    xy = [(X(i), Y(v)) for i, v in enumerate(pts)]
    d = f"M{xy[0][0]:.1f},{xy[0][1]:.1f}"
    for i in range(len(xy) - 1):
        p0, p1, p2, p3 = xy[max(i - 1, 0)], xy[i], xy[i + 1], xy[min(i + 2, len(xy) - 1)]
        d += (f" C{p1[0] + (p2[0] - p0[0]) / 6:.1f},{p1[1] + (p2[1] - p0[1]) / 6:.1f} "
              f"{p2[0] - (p3[0] - p1[0]) / 6:.1f},{p2[1] - (p3[1] - p1[1]) / 6:.1f} {p2[0]:.1f},{p2[1]:.1f}")
    lx = xy[-1][0]
    spark = (f'<svg viewBox="0 0 {w} {h}" preserveAspectRatio="none" class="iv-card__spark" aria-hidden="true"><defs>'
             f'<linearGradient id="ivc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
             f'<linearGradient id="ivs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".15"/><stop offset="1" stop-color="#fff"/></linearGradient>'
             f'<filter id="ivg" x="-5%" y="-50%" width="110%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>'
             f'<path d="{d} L{w},{xy[-1][1]:.1f} L{w},{h} L0,{h} Z" fill="url(#ivc)"/><path d="{d}" fill="none" stroke="#fff" stroke-width="6" opacity=".5" filter="url(#ivg)"/>'
             f'<path d="{d}" fill="none" stroke="url(#ivs)" stroke-width="2.5"/></svg>')
    lx, ly = xy[-1]
    return f"""<div class="iv-card" role="img" aria-label="The card: private equity mock interview, 6.5 of 8, up 18.75 points on the last one.">
  {spark}
  <span class="iv-card__dot" style="left:calc({lx / w * 100:.2f}% - 1.1cqw);top:calc({58.7 + ly / h * 41.3:.2f}% - 1.1cqw)"></span>
  <div class="iv-card__in">
    <div class="iv-card__top"><span><img src="../../assets/andra-mark-dark.png" alt="" width="140" height="160">Andra Markets</span><span>Mock interview</span></div>
    <div><p class="iv-card__k">Private equity</p><p class="iv-card__s">6.5<span>/8</span></p>
      <p class="iv-card__d"><b class="iv-upt">+18.75</b> on my last one</p></div>
  </div>
</div>"""


def body():
    divs = "".join(f'<button type="button" class="iv-div" aria-pressed="{"true" if c == "PE" else "false"}"><b>{site.esc(c)}'
                   f'{"<em>New</em>" if new else ""}</b><span>{site.esc(n)}</span><span>{site.esc(s)}</span></button>'
                   for c, n, s, new in DIVS)
    kp = "".join(f'<li class="{"" if ok else "no"}">{site.esc(k)}<span>{"Said" if ok else "Not said"}</span></li>' for k, ok in KP)
    model = "".join(f"<p>{site.esc(p)}</p>" for p in MODEL)
    hist = "".join(f'<tr><td>{d}</td><td>{v}</td><td class="hide">{m}</td><td class="n">{s}</td><td class="n"><a class="iv-link" href="#">Report</a></td></tr>'
                   for d, v, m, s in HIST)
    wave = "<i></i>" * 14
    return f"""<main id="main" class="page iv">
  <div class="wrap">
    <nav class="iv-nav" aria-label="Mock screens"><p>Interview simulator · mock for approval</p>
      <button type="button" data-p="1" aria-pressed="true">1 · Choose</button>
      <button type="button" data-p="2" aria-pressed="false">2 · Answer aloud</button>
      <button type="button" data-p="3" aria-pressed="false">3 · Check it</button>
      <button type="button" data-p="4" aria-pressed="false">4 · The report</button>
      <button type="button" data-p="5" aria-pressed="false">5 · Your account</button>
      <button type="button" data-p="6" aria-pressed="false">6 · Your interviews</button>
      <button type="button" data-p="7" aria-pressed="false">7 · Share</button>
    </nav>

    <section data-panel="1">
      <header class="iv-head"><h1>Interview simulator</h1><p>A mock interview, answered aloud or typed, against the clock. A report at the end, kept in your account.</p></header>
      <div class="iv-col">
        <p class="iv-lab">Division</p>
        <div class="iv-divs" role="group" aria-label="Division">{divs}</div>
        <div class="iv-row">
          <div><p class="iv-lab">Length</p><div class="iv-opts"><button class="iv-opt" aria-pressed="false">10 min</button><button class="iv-opt" aria-pressed="true">20 min</button><button class="iv-opt" aria-pressed="false">30 min</button></div></div>
          <div><p class="iv-lab">Answer by</p><div class="iv-opts"><button class="iv-opt" aria-pressed="true">Voice</button><button class="iv-opt" aria-pressed="false">Typing</button></div></div>
        </div>
        <div class="iv-start"><button type="button" class="btn">Start the interview</button>
          <p class="iv-small">8 questions, two minutes each. Your voice is turned into text by your browser and the audio is not kept. Signed in, the report is saved to your account; signed out, it stays in this browser.</p></div>
      </div>
    </section>

    <section data-panel="2" hidden>
      <div class="iv-gap"></div>
      <div class="iv-col iv-q">
        <div class="iv-q__top"><span>Private equity · Question 1 of 8 · LBO</span><span class="iv-q__time" role="timer">1:12</span></div>
        <div class="iv-q__bar"><i></i></div>
        <h2>Walk me through an LBO model.</h2>
        <div class="iv-mic"><span class="iv-wave" aria-hidden="true">{wave}</span>Listening</div>
        <p class="iv-live">{site.esc(LIVE)}<span>{site.esc(LIVE_REST)}</span></p>
        <div class="iv-acts"><button type="button" class="iv-txt">Type instead</button><span><button type="button" class="btn btn--ghost">Pause</button> <button type="button" class="btn">I'm done</button></span></div>
      </div>
      <div class="iv-gap"></div>
    </section>

    <section data-panel="3" hidden>
      <div class="iv-gap"></div>
      <div class="iv-col">
        <div class="iv-q__top"><span>Private equity · Question 1 of 8 · LBO</span><span>Walk me through an LBO model.</span></div>
        <div class="iv-gap" style="height:40px"></div>
        <p class="iv-lab">Your answer</p>
        <div class="iv-you"><div class="iv-meta"><span>1:34</span><span>96 words</span><span>Re-record</span></div><p>{site.esc(YOU)}</p></div>
        <div class="iv-gap" style="height:48px"></div>
        <p class="iv-lab">Key points in your answer</p>
        <ul class="iv-kp">{kp}</ul>
        <p class="iv-small" style="margin-top:10px">Found by the words you used, not marked by a person: check them against the model answer.</p>
        <div class="iv-gap" style="height:48px"></div>
        <p class="iv-lab">Model answer</p>
        <div class="iv-model">{model}<p><b style="color:var(--ink);font-weight:600">Likely follow-up:</b> What goes into the uses of funds besides the purchase price?</p></div>
        <div class="iv-gap" style="height:40px"></div>
        <div class="iv-acts"><div class="iv-rate"><span class="iv-small">How did you do?</span><button class="btn btn--ghost" aria-pressed="false">Nailed it</button><button class="btn btn--ghost" aria-pressed="true">Partly</button><button class="btn btn--ghost" aria-pressed="false">Missed</button></div><button type="button" class="btn">Next question</button></div>
      </div>
      <div class="iv-gap"></div>
    </section>

    <section data-panel="4" hidden>
      <div class="iv-gap"></div>
      <div class="iv-col">
        <div class="iv-score"><p class="iv-lab">Private equity · 20 minutes · 6 Dec</p><b>6.5<span style="font-size:.35em;color:var(--ink-3);letter-spacing:-.02em"> of 8</span></b><p>Your best in private equity. Last time 5 of 8.</p></div>
        <div class="iv-gap" style="height:64px"></div>
        <p class="iv-lab">By topic</p>
        <table class="iv-t"><thead><tr><th>Topic</th><th class="n">Nailed</th><th class="n">Partly</th><th class="n">Missed</th><th class="n hide">Key points said</th></tr></thead><tbody>
          <tr><td>LBO</td><td class="n">2</td><td class="n">1</td><td class="n">0</td><td class="n hide">9 of 11</td></tr>
          <tr><td>Deal judgement</td><td class="n">2</td><td class="n">0</td><td class="n">0</td><td class="n hide">6 of 7</td></tr>
          <tr><td>Valuation</td><td class="n">1</td><td class="n">0</td><td class="n">1</td><td class="n hide">3 of 7</td></tr>
          <tr><td>Why private equity</td><td class="n">1</td><td class="n">0</td><td class="n">0</td><td class="n hide">3 of 3</td></tr>
        </tbody></table>
        <div class="iv-gap" style="height:56px"></div>
        <p class="iv-lab">What to work on before the next one</p>
        <ol class="iv-plan">
          <li><div><b>Valuation: say why a multiple fits.</b><p>You missed "When would you use EV/EBITDA rather than P/E?" <a class="iv-link" href="#">Valuation</a></p></div></li>
          <li><div><b>LBO: name the debt schedule.</b><p>In two of three LBO answers you skipped interest and repayments. <a class="iv-link" href="#">LBO</a></p></div></li>
          <li><div><b>Keep it under two minutes.</b><p>Three answers ran past 2:00; the longest 2:41.</p></div></li>
        </ol>
        <div class="iv-gap" style="height:56px"></div>
        <p class="iv-lab">Every answer</p>
        <div class="iv-qs">
          <details open><summary>Walk me through an LBO model.<span>Partly · 1:34</span></summary><p>{site.esc(YOU)}</p></details>
          <details><summary>Why private equity and not banking?<span>Nailed it · 1:22</span></summary><p>…</p></details>
          <details><summary>When would you use EV/EBITDA rather than P/E?<span>Missed · 0:48</span></summary><p>…</p></details>
          <details><summary>Would you invest in a business with falling revenue and rising margins?<span>Nailed it · 1:51</span></summary><p>…</p></details>
        </div>
        <div class="iv-gap" style="height:48px"></div>
        <p class="iv-saved">Saved to your account. <a class="iv-link" href="#">Your interviews</a></p>
        <div class="iv-share-row"><button class="btn" data-go="7">Share your result</button><button class="btn btn--ghost">Another interview</button></div>
      </div>
      <div class="iv-gap"></div>
    </section>

    <section data-panel="5" hidden>
      <div class="iv-gap"></div>
      <div class="iv-acct">
        <h2>Your account.</h2>
        <p class="mail">you@example.com</p>
        <ul>
          <li><a class="new" href="#">Your interviews</a><em>New</em></li>
          <li><a href="#">Application tracker</a></li><li><a href="#">Your fund</a></li><li><a href="#">Trading Simulator</a></li>
          <li><a href="#">Interview simulator</a></li><li><a href="#">Division test</a></li><li><a href="#">CV builder</a></li>
        </ul>
        <div style="margin-top:36px"><button class="btn btn--ghost">Sign out</button></div>
        <p class="iv-small" style="margin-top:40px">The same screen as now, with one more line at the top of the list.</p>
      </div>
      <div class="iv-gap"></div>
    </section>

    <section data-panel="6" hidden>
      <header class="iv-head"><h1>Your interviews</h1><p>Every mock interview you have done, with its report.</p></header>
      <div class="iv-col">
        <div class="iv-stats"><div><b>9</b><span>Interviews</span></div><div><b>81%</b><span>Best, private equity</span></div><div><b>Valuation</b><span>Most missed</span></div></div>
        <div class="iv-gap" style="height:56px"></div>
        <div class="iv-ctl"><p class="iv-lab" style="margin:0">Score per interview</p>
          <div class="iv-opts" role="group" aria-label="Division"><button class="iv-opt" aria-pressed="true">All</button><button class="iv-opt" aria-pressed="false">IB</button><button class="iv-opt" aria-pressed="false">PE</button><button class="iv-opt" aria-pressed="false">S&amp;T</button><button class="iv-opt" aria-pressed="false">Fit</button></div></div>
        <p class="iv-delta"><b class="iv-upt">+18.75</b> points on your last interview, <b class="iv-upt">+43.75</b> since your first.</p>
        <div class="iv-cw">{chart()}</div>
        <p class="iv-small" style="margin-top:10px">Hover or tap a point for its interview (on a phone, swipe along the chart); tap again to open its report. The dashed line is your best, the dotted one the average of your last five.</p>
        <div class="iv-gap" style="height:64px"></div>
        <p class="iv-lab">Your topics, from every answer</p>
        {topics_chart()}
        <p class="iv-small" style="margin-top:10px">Share of the questions you rated Nailed it, Partly counting half.</p>
        <div class="iv-share-row"><button class="btn" data-go="7">Share your progress</button></div>
        <div class="iv-gap" style="height:48px"></div>
        <p class="iv-lab">Every interview</p>
        <table class="iv-t"><thead><tr><th>Date</th><th>Division</th><th class="hide">Length</th><th class="n">Score</th><th class="n"></th></tr></thead><tbody>{hist}</tbody></table>
        <p style="text-align:center;margin-top:18px"><button class="iv-txt">Show all 9</button></p>
        <div class="iv-gap" style="height:40px"></div>
        <p class="iv-small" style="text-align:center">Kept in your account: the answers as text, never the audio. <button class="iv-txt">Delete all</button></p>
      </div>
      <div class="iv-gap"></div>
    </section>
    <section data-panel="7" hidden>
      <header class="iv-head" style="padding-bottom:28px"><h1 style="font-size:clamp(2.25rem,5vw,3.5rem)">The card to share</h1><p>Three directions, on the site's space and the homepage's horizon of light. Choose one; the dialog around it stays as in Leagues.</p></header>
      <div class="iv-dirs">
        <figure><figcaption><b>A</b> Centred, like the homepage</figcaption><canvas class="iv-cv2" id="cvA" width="1200" height="630"></canvas></figure>
        <figure><figcaption><b>B</b> The horse on the horizon</figcaption><canvas class="iv-cv2" id="cvC" width="1200" height="630"></canvas></figure>
        <figure class="iv-port"><figcaption><b>C</b> Upright, for stories and the LinkedIn app (1080 x 1350)</figcaption><canvas class="iv-cv2" id="cvB" width="1080" height="1350"></canvas></figure>
      </div>
      <div class="iv-sbox" role="dialog" aria-labelledby="iv-h-share" style="margin-top:56px">
        <div class="iv-sh"><h2 id="iv-h-share">Share your result</h2><span style="flex:1"></span><button type="button" class="iv-lnk">Close</button></div>
        <p class="iv-note" style="margin-top:6px">(the chosen card here)</p>
        <div class="iv-chips" role="group" aria-label="Card"><button type="button" aria-pressed="true">This interview</button><button type="button" aria-pressed="false">Your best</button><button type="button" aria-pressed="false">All your interviews</button></div>
        <div class="iv-net"><a class="iv-b">X</a><a class="iv-b">LinkedIn</a><a class="iv-b">WhatsApp</a><a class="iv-b">Telegram</a><button type="button" class="iv-b">Copy text and link</button><button type="button" class="iv-b">Save image</button></div>
        <p class="iv-note">Only your score and how it moved, never your answers or your email. Nothing is posted for you.</p>
      </div>
      <div class="iv-gap"></div>
    </section>
  </div>
</main>"""


SCRIPT = """<script>
(function () {
  // The horizon of light of the homepage (assets/horizon.js), drawn once into a WebGL canvas of the card's size
  var FS = ["precision highp float;", "uniform vec2 uRes,uH; uniform float uAspect,uR,uX;",
    "void main(){ vec2 uv=gl_FragCoord.xy/uRes*2.0-1.0; vec2 p=vec2(uv.x*uAspect,uv.y); vec3 col=vec3(0.0);",
    "  vec2 c=vec2(uX*uAspect,uH.y-uR); float dist=length(p-c)-uR; float ax=abs(p.x-uX*uAspect);",
    "  float reach=uAspect*1.25+0.4; float lit=1.0-smoothstep(reach*0.72,reach+0.001,ax);",
    "  float fall=exp(-ax*0.85); float line=exp(-abs(dist)*260.0)*(0.16+0.62*fall)+exp(-abs(dist)*60.0)*0.10*fall;",
    "  float atm=dist>0.0?exp(-dist*6.5)*0.17*fall:exp(dist*13.0)*0.085*fall;",
    "  float core=exp(-length(vec2(ax*4.2,(p.y-uH.y)*8.0)))*0.42; float streak=exp(-ax*55.0)*exp(-abs(p.y-uH.y)*2.4)*0.16;",
    "  col+=vec3(1.0)*((line+atm)*lit+core+streak); gl_FragColor=vec4(col,1.0); }"].join("\\n");
  function horizon(W, H, hy, R, hx) {
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var gl = c.getContext("webgl", { alpha: false, preserveDrawingBuffer: true }); if (!gl) return null;
    function sh(t, src) { var o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 aQ; void main(){ gl_Position=vec4(aQ*2.0-1.0,0.0,1.0); }")); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(pr, "aQ"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(gl.getUniformLocation(pr, "uRes"), W, H); gl.uniform1f(gl.getUniformLocation(pr, "uAspect"), W / H);
    gl.uniform2f(gl.getUniformLocation(pr, "uH"), 0, hy); gl.uniform1f(gl.getUniformLocation(pr, "uR"), R); gl.uniform1f(gl.getUniformLocation(pr, "uX"), hx || 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return c;
  }
  // the planet under the horizon hides the stars; then the light is added over the space
  function sky(g, W, H, hy, R, hx) {
    g.fillStyle = "#000"; g.beginPath(); g.arc(((hx || 0) + 1) / 2 * W, (1 - (hy - R)) / 2 * H, R * H / 2, 0, Math.PI * 2); g.fill();
    var hz = horizon(W, H, hy, R, hx); if (!hz) return;
    g.globalCompositeOperation = "screen"; g.drawImage(hz, 0, 0); g.globalCompositeOperation = "source-over";
  }
  function img(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
  var F = getComputedStyle(document.body).fontFamily, UP = "#1fd27a", INK = "#f2f3f3", INK2 = "#a3a8aa", INK3 = "#6e7477";
  function base(g, W, H, space) {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    if (space) { var k = Math.max(W / space.width, H / space.height); g.globalAlpha = .75; g.drawImage(space, (W - space.width * k) / 2, (H - space.height * k) / 2, space.width * k, space.height * k); g.globalAlpha = 1; }
  }
  // the horse stands on a black ground: drawn with "lighten", the ground gives way to the space and the horse is untouched
  function mark(g, horse, x, y, w, h) { if (!horse) return; g.globalCompositeOperation = "lighten"; g.drawImage(horse, x, y, w, h); g.globalCompositeOperation = "source-over"; }
  function spaced(g, t, x, y, sp, align) {  // letter-spaced capitals, as the site's wordmark
    var w = 0, i; for (i = 0; i < t.length; i++) w += g.measureText(t[i]).width + (i < t.length - 1 ? sp : 0);
    var cx = align === "center" ? x - w / 2 : x; g.textAlign = "left";
    for (i = 0; i < t.length; i++) { g.fillText(t[i], cx, y); cx += g.measureText(t[i]).width + sp; } return w;
  }
  function score(g, x, y, size, align) {
    g.font = "800 " + size + "px " + F; g.letterSpacing = (-size * 0.055) + "px"; var w1 = g.measureText("6.5").width; g.letterSpacing = "0px";
    g.font = "300 " + Math.round(size * 0.3) + "px " + F; var w2 = g.measureText("/8").width + size * 0.06;
    var sx = align === "center" ? x - (w1 + w2) / 2 : x;
    g.fillStyle = INK; g.font = "800 " + size + "px " + F; g.letterSpacing = (-size * 0.055) + "px"; g.textAlign = "left"; g.fillText("6.5", sx, y); g.letterSpacing = "0px";
    g.fillStyle = INK3; g.font = "300 " + Math.round(size * 0.3) + "px " + F; g.fillText("/8", sx + w1 + size * 0.06, y);
  }
  function change(g, x, y, size, align) {
    g.font = "500 " + size + "px " + F; var a = "+18.75", b = " points on my last interview", w = g.measureText(a + b).width;
    var sx = align === "center" ? x - w / 2 : x; g.textAlign = "left";
    g.fillStyle = UP; g.fillText(a, sx, y); g.fillStyle = INK2; g.fillText(b, sx + g.measureText(a).width, y);
  }
  Promise.all([img("__SPACE__"), img("__HORSE__"), document.fonts ? document.fonts.ready : null]).then(function (im) {
    var space = im[0], horse = im[1];
    // A: centred, like the homepage: the mark and the wordmark, the score, the horizon at the foot
    (function () {
      var cv = document.getElementById("cvA"), g = cv.getContext("2d"), W = 1200, H = 630; base(g, W, H, space);
      sky(g, W, H, -0.62, 3.6);
      mark(g, horse, W / 2 - 50, 28, 100, 100);
      g.fillStyle = INK; g.font = "500 17px " + F; spaced(g, "ANDRA MARKETS", W / 2, 146, 6.5, "center");
      g.fillStyle = INK2; g.font = "400 26px " + F; g.textAlign = "center"; g.fillText("Private equity mock interview", W / 2, 228);
      score(g, W / 2, 392, 176, "center");
      change(g, W / 2, 452, 26, "center");
      g.fillStyle = INK3; g.font = "400 18px " + F; g.textAlign = "center"; g.fillText("andramarkets.com/interview-simulator", W / 2, 600);
    })();
    // B: the horse standing on the horizon at the right, the result at the left
    (function () {
      var cv = document.getElementById("cvC"), g = cv.getContext("2d"), W = 1200, H = 630; base(g, W, H, space);
      sky(g, W, H, -0.55, 2.6, 0.42);
      mark(g, horse, 852 - 190, 492 - 380 + 40, 380, 380);
      g.fillStyle = INK; g.font = "500 17px " + F; spaced(g, "ANDRA MARKETS", 84, 96, 6.5);
      g.fillStyle = INK; g.font = "800 58px " + F; g.letterSpacing = "-2.6px"; g.textAlign = "left"; g.fillText("Private equity.", 82, 212); g.letterSpacing = "0px";
      score(g, 78, 388, 170);
      change(g, 84, 446, 26);
      g.fillStyle = INK3; g.font = "400 18px " + F; g.fillText("Mock interview  ·  andramarkets.com/interview-simulator", 84, 572);
    })();
    // C: upright, 1080 x 1350
    (function () {
      var cv = document.getElementById("cvB"), g = cv.getContext("2d"), W = 1080, H = 1350; base(g, W, H, space);
      sky(g, W, H, -0.5, 2.2);
      mark(g, horse, W / 2 - 120, 80, 240, 240);
      g.fillStyle = INK; g.font = "500 24px " + F; spaced(g, "ANDRA MARKETS", W / 2, 330, 9, "center");
      g.fillStyle = INK2; g.font = "400 38px " + F; g.textAlign = "center"; g.fillText("Private equity mock interview", W / 2, 520);
      score(g, W / 2, 760, 280, "center");
      change(g, W / 2, 850, 36, "center");
      g.fillStyle = INK3; g.font = "400 26px " + F; g.textAlign = "center"; g.fillText("andramarkets.com/interview-simulator", W / 2, 1270);
    })();
  });
})();
document.querySelectorAll(".iv-nav button").forEach(function (b) { b.onclick = function () {
  document.querySelectorAll(".iv-nav button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
  document.querySelectorAll("[data-panel]").forEach(function (s) { s.hidden = s.getAttribute("data-panel") !== b.getAttribute("data-p"); });
  scrollTo(0, 0); }; });
document.querySelectorAll("[data-go]").forEach(function (g) { g.onclick = function () { document.querySelector('.iv-nav button[data-p="' + g.getAttribute("data-go") + '"]').click(); }; });
document.querySelectorAll(".iv-div,.iv-opt,.iv-rate .btn").forEach(function (o) { o.onclick = function () {
  o.parentNode.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === o); }); }; });
</script>"""


def main():
    page = site.shell(title="Proposal: Interview simulator, voice and reports", desc="Design proposal.", body=body(),
                      home="../../", base="../../", path="", index=False, head=f"\n<style>{CSS}</style>")
    page = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?', "", page)
    page = page.replace("</body>", SCRIPT + "\n</body>")
    page = page.replace("<!doctype html>", "<!doctype html>\n<!-- Design proposal, 6 Dec 2026. Made by "
                        "tools/proposal_interviews.py with the site's own page shell. Not linked from the site; "
                        "nothing is saved. Every date and score is an example. -->", 1)
    from proposal_careers_five import data_uri
    page = page.replace("__SPACE__", data_uri(site.ROOT / "assets" / "space.webp")).replace("__HORSE__", data_uri(site.ROOT / "andra-horse.png"))
    OUT.write_text(standalone(page), encoding="utf-8")
    print(f"wrote {OUT.relative_to(site.ROOT)}")


if __name__ == "__main__":
    main()
