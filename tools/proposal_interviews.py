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
.iv-chart{width:100%;height:auto;display:block}
.iv-chart text{fill:var(--ink-3);font-size:11px;font-family:inherit}
@media (max-width:720px){.iv-divs{grid-template-columns:1fr 1fr}.iv-t .hide{display:none}}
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


def chart():
    """Score per interview, as a share of the questions, oldest first: ink, not a rise or a fall."""
    pts = [50, 62.5, 50, 68.75, 62.5, 81.25]
    w, h, l, r, t, b = 640, 170, 34, 24, 12, 26
    xs = [l + i * (w - l - r) / (len(pts) - 1) for i in range(len(pts))]
    ys = [t + (100 - p) * (h - t - b) / 100 for p in pts]
    grid = "".join(f'<line x1="{l}" x2="{w - r}" y1="{t + (100 - g) * (h - t - b) / 100:.1f}" y2="{t + (100 - g) * (h - t - b) / 100:.1f}" stroke="rgba(255,255,255,.08)"/>'
                   f'<text x="0" y="{t + (100 - g) * (h - t - b) / 100 + 4:.1f}">{g}%</text>' for g in (0, 50, 100))
    line = " ".join(f"{x:.1f},{y:.1f}" for x, y in zip(xs, ys))
    dots = "".join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3" fill="var(--ink)"/>' for x, y in zip(xs, ys))
    labels = "".join(f'<text x="{x:.1f}" y="{h - 6}" text-anchor="middle">{d}</text>'
                     for x, d in zip(xs, ["24 Nov", "27 Nov", "29 Nov", "2 Dec", "4 Dec", "6 Dec"]))
    return (f'<svg class="iv-chart" viewBox="0 0 {w} {h}" role="img" aria-label="Score per interview, from 50% on 24 Nov to 81% on 6 Dec">'
            f'{grid}<polyline points="{line}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>{dots}{labels}</svg>')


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
        <div class="iv-start" style="margin-top:28px"><button class="btn">Another interview</button></div>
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
        <div class="iv-stats"><div><b>6</b><span>Interviews</span></div><div><b>81%</b><span>Best, private equity</span></div><div><b>Valuation</b><span>Most missed</span></div></div>
        <div class="iv-gap" style="height:48px"></div>
        <p class="iv-lab">Score per interview</p>
        {chart()}
        <div class="iv-gap" style="height:48px"></div>
        <table class="iv-t"><thead><tr><th>Date</th><th>Division</th><th class="hide">Length</th><th class="n">Score</th><th class="n"></th></tr></thead><tbody>{hist}</tbody></table>
        <div class="iv-gap" style="height:40px"></div>
        <p class="iv-small" style="text-align:center">Kept in your account: the answers as text, never the audio. <button class="iv-txt">Delete all</button></p>
      </div>
      <div class="iv-gap"></div>
    </section>
  </div>
</main>"""


SCRIPT = """<script>
document.querySelectorAll(".iv-nav button").forEach(function (b) { b.onclick = function () {
  document.querySelectorAll(".iv-nav button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
  document.querySelectorAll("[data-panel]").forEach(function (s) { s.hidden = s.getAttribute("data-panel") !== b.getAttribute("data-p"); });
  scrollTo(0, 0); }; });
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
    OUT.write_text(standalone(page), encoding="utf-8")
    print(f"wrote {OUT.relative_to(site.ROOT)}")


if __name__ == "__main__":
    main()
