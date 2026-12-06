"""Writes docs/proposals/careers-five.html: the mock of five Careers tools, second version (6 Dec 2026).

The owner found the first mock flat and the stock pitch and cover letter weak, and asked for something much
cleaner on the site's own background. So this mock is made with the site's own page shell (header, starfield,
type, footer) from tools/build_site.py, with the mock's styles and its small script inline (the Content
Security Policy is taken out: the mock is a file, not a page of the site). Run: python3 tools/proposal_careers_five.py
"""
import base64
import mimetypes
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_site as site  # noqa: E402

OUT = site.ROOT / "docs" / "proposals" / "careers-five.html"

CSS = """
.k5{--k5-blue:120,185,255}
.k5 [hidden]{display:none!important}
.k5-nav{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 26px;margin:0 auto 8px;font-size:.875rem}
.k5-nav p{width:100%;text-align:center;font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);margin:0 0 6px}
.k5-nav button{background:none;border:0;padding:6px 0;font:inherit;color:var(--ink-3);cursor:pointer;border-bottom:1px solid transparent}
.k5-nav button[aria-pressed="true"]{color:var(--ink);border-bottom-color:var(--ink)}
.k5-head{text-align:center;padding:clamp(40px,8vh,88px) 0 clamp(36px,6vh,64px)}
.k5 .k5-head h1{font-size:clamp(2.75rem,6.5vw,5rem);font-weight:800!important;letter-spacing:-.05em;line-height:.95;margin:0}
.k5-head p{font-size:clamp(1.0625rem,1.5vw,1.1875rem);color:var(--ink-2);max-width:40ch;margin:20px auto 0}
.k5-col{max-width:44rem;margin:0 auto}
.k5-small{font-size:.8125rem;color:var(--ink-3)}
.k5-link{color:var(--ink);text-decoration:none;font-weight:500;display:inline-flex;gap:8px;align-items:center}
.k5-link::after{content:"\\2192";color:var(--ink-3);transition:transform .2s var(--ease-out)}
.k5-link:hover::after{transform:translateX(3px);color:var(--ink)}
.k5-big{font-size:clamp(2.5rem,5vw,3.75rem);font-weight:300;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.k5-up{color:var(--up-text)}
.k5-gap{height:clamp(64px,12vh,128px)}
.k5-sec-t{font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3);text-align:center;margin:0 0 28px}

/* fields: no boxes, one quiet line */
.k5-f{display:block}
.k5-f>span{display:block;font-size:.8125rem;color:var(--ink-3);margin-bottom:6px}
.k5-f input,.k5-f textarea,.k5-f select{display:block;width:100%;padding:10px 0;border:0;border-bottom:1px solid var(--rule-strong);background:none;border-radius:0;outline:0;font:inherit;font-size:1.0625rem;line-height:1.55;color:var(--ink);resize:none}
.k5-f textarea{field-sizing:content;min-height:3.2em}
.k5-f input:focus,.k5-f textarea:focus{border-bottom-color:var(--ink)}
.k5-f select option{background:#000}

/* 1 Online tests */
.k5-tests{display:grid;grid-template-columns:repeat(3,1fr);gap:48px;text-align:center}
.k5-tests h2{font-size:1.75rem;font-weight:600!important;letter-spacing:-.03em;margin:0}
.k5-tests p{color:var(--ink-2);margin:10px auto 18px;max-width:26ch}
.k5-q{max-width:46rem;margin:0 auto}
.k5-q__top{display:flex;justify-content:space-between;align-items:baseline;font-variant-numeric:tabular-nums;color:var(--ink-2)}
.k5-q__time{font-size:1.5rem;font-weight:300;color:var(--ink)}
.k5-q__bar{height:1px;background:var(--rule);margin:14px 0 44px;position:relative}
.k5-q__bar i{position:absolute;left:0;top:-.5px;height:2px;width:62%;background:rgb(var(--k5-blue))}
.k5 .k5-q h2{font-size:clamp(1.625rem,3vw,2.25rem);font-weight:300!important;letter-spacing:-.03em;line-height:1.2;margin:0 0 36px}
.k5-table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;margin-bottom:44px}
.k5-table th{font-weight:400;font-size:.8125rem;color:var(--ink-3);text-align:right;padding:0 0 10px}
.k5-table td{text-align:right;padding:8px 0;font-size:1.0625rem}
.k5-table th:first-child,.k5-table td:first-child{text-align:left}
.k5-opts{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}
.k5-opt{background:none;border:0;border-top:1px solid var(--rule-strong);padding:18px 0 0;font:inherit;font-size:1.25rem;color:var(--ink-2);cursor:pointer;text-align:left;font-variant-numeric:tabular-nums}
.k5-opt small{display:block;font-size:.75rem;color:var(--ink-3);margin-bottom:4px}
.k5-opt:hover{color:var(--ink)}
.k5-opt[aria-pressed="true"]{color:var(--ink);border-top:2px solid rgb(var(--k5-blue));padding-top:17px}
.k5-score{text-align:center}
.k5-score .k5-big{font-size:clamp(4rem,10vw,7rem);font-weight:800;letter-spacing:-.06em}
.k5-score p{color:var(--ink-2);margin:14px 0 0}
.k5-rev{max-width:44rem;margin:48px auto 0;list-style:none;padding:0}
.k5-rev li{padding:18px 0;border-top:1px solid var(--rule)}
.k5-rev b{font-weight:600}
.k5-rev p{margin:6px 0 0;color:var(--ink-2)}

/* 2 Your preparation */
.k5-next{text-align:center;max-width:40rem;margin:0 auto}
.k5-next p:first-child{font-size:.8125rem;color:var(--ink-3);margin:0}
.k5 .k5-next h2{font-size:clamp(1.75rem,3.4vw,2.5rem);font-weight:600!important;letter-spacing:-.03em;margin:10px 0 12px}
.k5-next p{color:var(--ink-2);margin:0 0 26px}
.k5-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:56px 40px;max-width:60rem;margin:0 auto}
.k5-stat{text-align:center;text-decoration:none;color:inherit;display:block}
.k5-stat .k5-big{display:block}
.k5-stat b{display:block;font-weight:500;margin-top:12px}
.k5-stat small{display:block;font-size:.875rem;color:var(--ink-3);margin-top:4px}
.k5-stat:hover b{text-decoration:underline 1px var(--rule-strong);text-underline-offset:.25em}

/* 3 Stock pitch */
.k5-pick{max-width:30rem;margin:0 auto;text-align:center}
.k5-pick input{text-align:center;font-size:1.375rem!important}
.k5-call{display:flex;justify-content:center;gap:28px;margin-top:18px}
.k5-call button{background:none;border:0;font:inherit;color:var(--ink-3);padding:4px 0;cursor:pointer;border-bottom:1px solid transparent}
.k5-call button[aria-pressed="true"]{color:var(--ink);border-bottom-color:var(--ink)}
.k5-figs{display:grid;grid-template-columns:repeat(4,1fr);gap:32px;max-width:56rem;margin:56px auto 0;text-align:center}
.k5-figs .k5-big{font-size:clamp(1.875rem,3.4vw,2.5rem);display:block}
.k5-figs small{display:block;color:var(--ink-3);font-size:.8125rem;margin-top:8px}
.k5-src{text-align:center;margin-top:22px}
.k5-steps{list-style:none;padding:0;margin:0;counter-reset:k5}
.k5-step{display:grid;grid-template-columns:3rem 1fr;gap:0 8px;padding:0 0 52px}
.k5-step::before{counter-increment:k5;content:counter(k5,decimal-leading-zero);font-size:.8125rem;color:var(--ink-3);font-variant-numeric:tabular-nums;padding-top:3px}
.k5 .k5-step .k5-step__t{font-size:1.25rem;font-weight:600!important;letter-spacing:-.02em;margin:0}
.k5-step__why{color:var(--ink-2);margin:6px 0 16px}
.k5-step .k5-f{grid-column:2}
.k5-checks{grid-column:2;display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:10px;font-size:.8125rem;color:var(--ink-3)}
.k5-checks span::before{content:"\\00b7";margin-right:6px}
.k5-checks .ok{color:var(--ink-2)}
.k5-checks .ok::before{content:"\\2713";margin-right:6px}
.k5-say{max-width:44rem;margin:0 auto}
.k5-say__top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:26px;color:var(--ink-2);font-size:.9375rem}
.k5-say__top b{color:var(--ink);font-weight:600}
.k5-say__text{font-size:clamp(1.25rem,2.2vw,1.5rem);font-weight:300;letter-spacing:-.015em;line-height:1.55}
.k5-say__text p{margin:0 0 1em}
.k5-say__text em{font-style:normal;color:var(--ink-3)}
.k5-acts{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;margin-top:36px}

/* 4 Cover letter */
.k5-cl{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(40px,5vw,88px);align-items:start}
.k5-cl__form .k5-f{margin-bottom:34px}
.k5-tip{font-size:.875rem;color:var(--ink-3);margin-top:8px}
.k5-tip b{color:var(--ink-2);font-weight:500}
.k5-two{display:grid;grid-template-columns:1fr 1fr;gap:0 24px}
.k5-sheet{position:sticky;top:96px}
.k5-meter{display:flex;justify-content:space-between;gap:16px;font-size:.875rem;color:var(--ink-2);margin-bottom:14px}
.k5-meter b{color:var(--ink);font-weight:600}
.k5-paper{background:#fff;color:#14191d;padding:56px 64px;font-family:"Inter","Helvetica Neue",Arial,sans-serif;font-size:12px;line-height:1.6;letter-spacing:0;text-align:left;aspect-ratio:816/1056}
.k5-paper p{margin:0 0 11px}
.k5-paper .from{display:flex;justify-content:space-between;color:#535b61;margin-bottom:28px}
.k5-paper .from b{color:#14191d;font-weight:650;font-size:15px;letter-spacing:-.01em}
.k5-lchecks{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:.8125rem;color:var(--ink-2);margin-top:16px}
.k5-lchecks span::before{content:"\\2713";margin-right:6px}

/* 5 Follow-ups */
.k5-fu{max-width:48rem;margin:0 auto;list-style:none;padding:0}
.k5-fu li{display:grid;grid-template-columns:7rem 1fr auto;gap:24px;align-items:baseline;padding:22px 0;border-top:1px solid var(--rule)}
.k5-fu li:last-child{border-bottom:1px solid var(--rule)}
.k5-fu__when{font-weight:600;font-variant-numeric:tabular-nums}
.k5-fu__who b{font-weight:600}
.k5-fu__who p{margin:4px 0 0;color:var(--ink-2);font-size:.9375rem}
.k5-fu__acts{display:flex;gap:18px;font-size:.875rem}
.k5-fu__acts a{color:var(--ink-2)}
.k5-contact{max-width:48rem;margin:0 auto}
.k5-contact .k5-two{gap:26px 24px}
.k5-contact__note{margin-top:20px;color:var(--ink-2)}

.k5-notes{max-width:48rem;margin:clamp(96px,14vh,160px) auto 0;padding-top:22px;border-top:1px dashed var(--rule-strong);font-size:.875rem;color:var(--ink-3)}
.k5-notes h2{font-size:.9375rem!important;color:var(--ink-2)!important;font-weight:600!important;margin:0 0 10px}
.k5-notes li{margin:6px 0}
@media (max-width:860px){
  .k5-tests,.k5-stats{grid-template-columns:1fr;gap:44px}
  .k5-stats{grid-template-columns:1fr 1fr}
  .k5-opts{grid-template-columns:1fr}
  .k5-figs{grid-template-columns:1fr 1fr}
  .k5-cl{grid-template-columns:1fr}
  .k5-sheet{position:static}
  .k5-fu li{grid-template-columns:1fr}
}
"""

PITCH = [
    ("Your call, in one sentence",
     "What you would do and the one reason. The interviewer should be able to repeat it.",
     "Buy Microsoft: the market pays for its cloud growth but not yet for how much of that growth turns into profit.",
     ["Says buy or sell", "One sentence"]),
    ("What the market misses",
     "Your view against the consensus. If you agree with everyone, there is no pitch.",
     "Investors treat it as a growth story priced at 36 times earnings. The point they underrate is the margin: at 45.6% it is 18.5 points above the peers' median, and it held last year while revenue grew 15.7%.",
     ["Has a number", "Names the consensus"]),
    ("Two or three drivers, each with evidence",
     "One per line. Each a fact you can defend, with a number.",
     "Revenue grew 15.7% in the year to June 2026, faster than most of its peers\nOperating margin of 45.6%, against 27.1% for the peers\nFree cash flow covers its dividend and buybacks with room to spare",
     ["Three drivers", "Every line has a number"]),
    ("Valuation: what you would pay and why",
     "One multiple, against the peers, and the assumption that makes it fair.",
     "At 36.4 times earnings against 29.8 for the peers it is not cheap. The premium is fair if earnings grow at least 12% a year for three years: today's price is then 26 times the earnings of 2029.",
     ["Names a multiple", "Compares with peers", "States the assumption"]),
    ("What would prove you wrong",
     "The risk, and the sign you would watch for.",
     "Customers cut cloud budgets. I would watch the growth rate of its cloud revenue: two quarters below 12% and the premium is no longer earned.",
     ["Names a risk", "Says what to watch"]),
    ("When the market will see it",
     "A catalyst with a date.",
     "Results for the quarter to December, due in late January 2027.",
     ["Has a date"]),
]


def pitch_steps():
    out = ""
    for title, why, text, checks in PITCH:
        rows = max(2, text.count("\n") + 2)
        out += (f'<li class="k5-step"><div><h2 class="k5-step__t">{site.esc(title)}</h2><p class="k5-step__why">{site.esc(why)}</p></div>'
                f'<label class="k5-f"><span class="visually-hidden">{site.esc(title)}</span>'
                f'<textarea rows="{rows}" data-pitch>{site.esc(text)}</textarea></label>'
                f'<p class="k5-checks">{"".join(f"<span class=ok>{site.esc(c)}</span>" for c in checks)}</p></li>')
    return out


LETTER = [
    ("Opening: the programme, and why you are writing",
     "One sentence on who you are, one on what draws you. Skip \"I am writing to apply\": the subject line says it.",
     "As a third-year economics student who has spent the last year valuing companies for our investment society, I would like to join Evercore's 2027 Investment Banking Summer Analyst programme in New York."),
    ("Why this firm",
     "Something only true of this firm: a conversation, a group, a deal it advised on. Not its size or its rank.",
     "Two conversations made me sure of it. An analyst in the restructuring group explained how, on a team of four, she drafted the first version of every client page herself; an associate in M&A described sitting in on board discussions within his first year. I want to learn the work that closely."),
    ("Why you: two pieces of evidence",
     "Two things you did, each with a number. Show the skill the analyst job needs, do not name it.",
     "Last summer, as an intern in a corporate finance firm, I built the three-statement model and the discounted cash flow for the sale of a food producer, and screened 40 buyers for the teaser. At university I lead six students who write a weekly markets note now read by 300 members."),
    ("Close: what you ask for",
     "One line. Ask for the conversation, thank them, stop.",
     "I would welcome the chance to discuss how I could contribute to your team. Thank you for your time and consideration."),
]


def letter_fields():
    out = ""
    for title, tip, text in LETTER:
        out += (f'<label class="k5-f"><span>{site.esc(title)}</span><textarea rows="4">{site.esc(text)}</textarea></label>'
                f'<p class="k5-tip" style="margin:-24px 0 34px">{site.esc(tip)}</p>')
    return out


def body():
    esc = site.esc
    say = (
        "<p><em>I would buy Microsoft.</em> The market pays for its cloud growth, but not yet for how much of that growth turns into profit.</p>"
        "<p>Investors treat it as a growth story at 36 times earnings. What they underrate is the margin: at 45.6%, it is 18.5 points above its peers, and it held last year while revenue grew 15.7%.</p>"
        "<p><em>Three things support that.</em> Growth faster than the peers. A margin of 45.6% against 27.1%. And free cash flow that covers its dividend and buybacks with room to spare.</p>"
        "<p><em>On valuation,</em> at 36 times earnings against 30 for the peers it is not cheap. The premium is fair if earnings grow at least 12% a year for three years: today's price is then 26 times the earnings of 2029.</p>"
        "<p><em>I would be wrong</em> if customers cut cloud budgets; two quarters of cloud growth below 12% and the premium is no longer earned. <em>The next test</em> is the results for the quarter to December, in late January.</p>")
    letter = "".join(f"<p>{esc(t)}</p>" for _, _, t in LETTER)
    return f"""<main id="main" class="page k5">
  <div class="wrap">
    <nav class="k5-nav" aria-label="Proposals"><p>Five Careers tools · second mock, for approval</p>
      <button type="button" aria-pressed="true" data-p="1">Online tests</button><button type="button" aria-pressed="false" data-p="2">Your preparation</button><button type="button" aria-pressed="false" data-p="3">Stock pitch</button><button type="button" aria-pressed="false" data-p="4">Cover letter</button><button type="button" aria-pressed="false" data-p="5">Networking follow-ups</button>
    </nav>

    <section data-panel="1">
      <header class="k5-head"><h1>Online tests</h1><p>The timed tests firms send before the first interview. Practise under the clock, then see the working.</p></header>
      <div class="k5-tests">
        <div><h2>Numerical</h2><p>Tables and charts: percentages, ratios, growth, currencies.</p><p class="k5-small">20 questions · 20 minutes<br>Your best: 16 of 20</p><a class="k5-link" href="#">Start</a></div>
        <div><h2>Logical</h2><p>Series, rules and which conclusion follows.</p><p class="k5-small">20 questions · 15 minutes<br>Not taken yet</p><a class="k5-link" href="#">Start</a></div>
        <div><h2>Verbal</h2><p>A short passage, then true, false or cannot say.</p><p class="k5-small">20 questions · 15 minutes<br>Not taken yet</p><a class="k5-link" href="#">Start</a></div>
      </div>
      <div class="k5-gap"></div>
      <p class="k5-sec-t">A question</p>
      <div class="k5-q">
        <div class="k5-q__top"><span>Question 7 of 20</span><span class="k5-q__time">12:24</span></div>
        <div class="k5-q__bar" aria-hidden="true"><i></i></div>
        <h2>By what percentage did Company B's operating profit grow from 2024 to 2025?</h2>
        <table class="k5-table"><thead><tr><th>Operating profit, $m</th><th>2023</th><th>2024</th><th>2025</th></tr></thead>
          <tbody><tr><td>Company A</td><td>412</td><td>455</td><td>498</td></tr><tr><td>Company B</td><td>238</td><td>260</td><td>299</td></tr><tr><td>Company C</td><td>91</td><td>87</td><td>104</td></tr></tbody></table>
        <div class="k5-opts" role="group" aria-label="Answers">
          <button type="button" class="k5-opt" aria-pressed="false"><small>1</small>9.2%</button><button type="button" class="k5-opt" aria-pressed="false"><small>2</small>13.0%</button><button type="button" class="k5-opt" aria-pressed="true"><small>3</small>15.0%</button><button type="button" class="k5-opt" aria-pressed="false"><small>4</small>16.5%</button><button type="button" class="k5-opt" aria-pressed="false"><small>5</small>25.6%</button>
        </div>
      </div>
      <div class="k5-gap"></div>
      <p class="k5-sec-t">The result</p>
      <div class="k5-score"><span class="k5-big">16 / 20</span><p>Numerical, in 17 minutes 40 seconds. Your best so far.</p></div>
      <ul class="k5-rev">
        <li><b>7 · Right.</b> 15.0%<p>(299 − 260) ÷ 260 = 39 ÷ 260 = 15.0%.</p></li>
        <li><b>8 · Not right.</b> You chose 1.08; the answer is 1.12<p>Convert first, then divide: €840m at $1.10 is $924m, and $924m ÷ $825m = 1.12.</p></li>
      </ul>
    </section>

    <section data-panel="2" hidden>
      <header class="k5-head"><h1>Your preparation</h1><p>Everything you have done on Andra Markets, and what to do next.</p></header>
      <div class="k5-next"><p>Next</p><h2>Valuation: 14 cards to go</h2><p>Investment banking interviews lean on it most, and it is your weakest topic.</p><a class="btn" href="#">Continue</a></div>
      <div class="k5-gap"></div>
      <div class="k5-stats">
        <a class="k5-stat" href="#"><span class="k5-big">74%</span><b>Investment banking</b><small>Your division, 2 Dec</small></a>
        <a class="k5-stat" href="#"><span class="k5-big">86<span class="k5-small" style="font-size:.45em"> / 240</span></span><b>Technical cards known</b><small>Accounting strongest, LBO weakest</small></a>
        <a class="k5-stat" href="#"><span class="k5-big">6<span class="k5-small" style="font-size:.45em"> / 8</span></span><b>Key points per answer</b><small>Last mock interview, 4 Dec</small></a>
        <a class="k5-stat" href="#"><span class="k5-big">16<span class="k5-small" style="font-size:.45em"> / 20</span></span><b>Numerical test</b><small>Logical and verbal not taken</small></a>
        <a class="k5-stat" href="#"><span class="k5-big">6</span><b>Applications sent</b><small>2 interviews · 2 follow-ups due</small></a>
        <a class="k5-stat" href="#"><span class="k5-big">91%</span><b>Of a page</b><small>Your CV fits on one page</small></a>
      </div>
      <p class="k5-small" style="text-align:center;margin-top:64px">Your division is kept with your account. The rest is read from this browser.</p>
    </section>

    <section data-panel="3" hidden>
      <header class="k5-head"><h1>Pitch a stock</h1><p>Six questions, and a two-minute pitch you can say aloud in an interview.</p></header>
      <div class="k5-pick"><label class="k5-f"><span>Company</span><input value="Microsoft"></label>
        <div class="k5-call" role="group" aria-label="Your call"><button type="button" aria-pressed="true">Buy</button><button type="button" aria-pressed="false">Sell</button></div></div>
      <div class="k5-figs">
        <div><span class="k5-big">36.4x</span><small>P/E · peers 29.8x</small></div>
        <div><span class="k5-big k5-up">+15.7%</span><small>Revenue growth, a year</small></div>
        <div><span class="k5-big">45.6%</span><small>Operating margin · peers 27.1%</small></div>
        <div><span class="k5-big">$486.20</span><small><span class="k5-up">+1.2%</span> on the day</small></div>
      </div>
      <p class="k5-small k5-src">From Microsoft's page in Companies, at the close of 4 December 2026 (figures here are an example).</p>
      <div class="k5-gap"></div>
      <div class="k5-col"><ol class="k5-steps">{pitch_steps()}</ol></div>
      <div class="k5-gap" style="height:40px"></div>
      <div class="k5-say">
        <div class="k5-say__top"><span><b>Your pitch</b> · 182 words</span><span>About 1 min 20 s aloud</span></div>
        <div class="k5-say__text">{say}</div>
        <div class="k5-acts"><a class="btn" href="#">Practise it against the clock</a><a class="btn btn--ghost" href="#">Copy</a></div>
        <p class="k5-small" style="text-align:center;margin-top:22px">Practice for an interview. Andra Markets does not tell anyone what to buy or sell.</p>
      </div>
    </section>

    <section data-panel="4" hidden>
      <header class="k5-head"><h1>Cover letter</h1><p>Four paragraphs, each with a clear job. Written for one firm and one programme.</p></header>
      <div class="k5-cl">
        <div class="k5-cl__form">
          <div class="k5-two" style="margin-bottom:34px"><label class="k5-f"><span>Firm</span><select><option>Evercore</option></select></label><label class="k5-f"><span>Programme</span><select><option>2027 IB Summer Analyst</option></select></label></div>
          {letter_fields()}
        </div>
        <div class="k5-sheet">
          <div class="k5-meter"><span><b>Fits on one page</b> · 241 words</span><span>US Letter · A4</span></div>
          <div class="k5-paper">
            <div class="from"><span><b>Candidate Name</b><br>City, Country · email@example.com</span><span>4 December 2026</span></div>
            <p>Evercore<br>2027 Investment Banking Summer Analyst, New York</p>
            <p>Dear Recruiting Team,</p>
            {letter}
            <p>Yours sincerely,<br>Candidate Name</p>
          </div>
          <p class="k5-lchecks"><span>Names Evercore</span><span>Two numbers</span><span>Under 300 words</span><span>No stock phrases</span></p>
          <div class="k5-acts" style="justify-content:flex-start"><a class="btn" href="#">Export PDF</a><a class="btn btn--ghost" href="#">Copy as text</a></div>
        </div>
      </div>
    </section>

    <section data-panel="5" hidden>
      <header class="k5-head"><h1>Follow-ups</h1><p>Who to write to this week, and with which message. In the Application tracker, above your applications.</p></header>
      <ul class="k5-fu">
        <li><span class="k5-fu__when">Today</span><div class="k5-fu__who"><b>Analyst, restructuring</b> · Evercore<p>No reply to your email of 27 November.</p></div><span class="k5-fu__acts"><a href="#">Write</a><a href="#">Done</a></span></li>
        
        <li><span class="k5-fu__when">Today</span><div class="k5-fu__who"><b>Recruiter</b> · Moelis<p>Your superday was yesterday: a thank-you note.</p></div><span class="k5-fu__acts"><a href="#">Write</a><a href="#">Done</a></span></li>
        <li><span class="k5-fu__when">Thursday</span><div class="k5-fu__who"><b>Associate, M&amp;A</b> · Lazard<p>A week after your call: tell them what you did with their advice.</p></div><span class="k5-fu__acts"><a href="#">Write</a><a href="#">Done</a></span></li>
      </ul>
      <div class="k5-gap"></div>
      <p class="k5-sec-t">A contact, in an application</p>
      <div class="k5-contact">
        <div class="k5-two"><label class="k5-f"><span>Name or role</span><input value="Analyst, restructuring"></label><label class="k5-f"><span>How to reach them</span><input value="LinkedIn"></label>
          <label class="k5-f"><span>Last contact</span><input value="27 November 2026"></label><label class="k5-f"><span>Where it stands</span><select><option>I wrote, no reply yet</option><option>We spoke</option><option>They replied</option></select></label></div>
        <p class="k5-contact__note">Follow up on 4 December, a week after you wrote, with "No reply after a week". <a href="#">Change the date</a></p>
      </div>
    </section>

    <section class="k5-notes" aria-labelledby="k5-n">
      <h2 id="k5-n">For the owner to approve</h2>
      <ul>
        <li>On the site's own page: its header, starfield, type and footer. No boxes and far fewer lines: space separates things, and each screen has one thing to look at.</li>
        <li>Online tests (online-tests/): three tests of 20 questions written for the site, a worked answer for each, best scores kept in this browser. Right and wrong in words, never red or green.</li>
        <li>Your preparation: a part of the account page, signed in only. One next step, then six figures, each a link to its tool.</li>
        <li>Stock pitch (stock-pitch/): six questions with what a good answer does, checks under each (a number, a date, the consensus named), the pitch written as you type with its time aloud. The company's figures from its own page; a rise or a fall in green or red with its sign.</li>
        <li>Cover letter (cover-letter/): four paragraphs with what each must do, the letter on a white sheet with checks (names the firm, has numbers, under 300 words, no stock phrases such as "passionate" or "dynamic"), PDF as in the CV builder.</li>
        <li>Follow-ups: in the Application tracker, from each contact's last contact and where it stands, with the networking message to use.</li>
      </ul>
    </section>
  </div>
</main>"""


SCRIPT = """<script>
document.querySelectorAll(".k5-nav button").forEach(function (b) { b.onclick = function () {
  document.querySelectorAll(".k5-nav button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
  document.querySelectorAll("[data-panel]").forEach(function (s) { s.hidden = s.getAttribute("data-panel") !== b.getAttribute("data-p"); });
  scrollTo(0, 0); }; });
document.querySelectorAll(".k5-opt,.k5-call button").forEach(function (o) { o.onclick = function () {
  o.parentNode.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === o); }); }; });
</script>"""


def data_uri(path):
    """A file as a data: address, so the mock opens on its own, with no other file beside it."""
    mime = mimetypes.guess_type(path.name)[0] or ("font/woff2" if path.suffix == ".woff2" else "image/webp")
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def standalone(page):
    """Inline the site's styles, images and the scripts the page needs, and drop the rest (the cookie
    notice, the favicons), so the file looks the same opened anywhere: a viewer, an email, a phone."""
    assets = site.ROOT / "assets"

    def css(m):
        text = (assets / m.group(1)).read_text(encoding="utf-8")
        text = re.sub(r'url\("([^"]+)"\)', lambda u: f'url("{data_uri(assets / u.group(1))}")', text)
        return f"<style>{text}</style>"
    page = re.sub(r'<link rel="stylesheet" href="\.\./\.\./assets/([\w.-]+\.css)\?v=\w+">', css, page)
    page = re.sub(r'<link rel="(?:preload|icon|apple-touch-icon)"[^>]*>\n?', "", page)
    page = re.sub(r'src="\.\./\.\./assets/([\w.-]+\.(?:png|webp))"', lambda m: f'src="{data_uri(assets / m.group(1))}"', page)

    def js(m):
        name = m.group(1)
        if name not in ("site.js", "space.js"):
            return ""
        return "<script>" + (assets / name).read_text(encoding="utf-8").replace("</script", "<\\/script") + "</script>"
    page = re.sub(r'<script src="\.\./\.\./assets/([\w.-]+\.js)\?v=\w+"[^>]*></script>', js, page)
    return page


def main():
    page = site.shell(title="Proposal: five Careers tools, second mock", desc="Design proposal.", body=body(),
                      home="../../", base="../../", path="", index=False, head=f"\n<style>{CSS}</style>")
    page = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?', "", page)
    page = page.replace("</body>", SCRIPT + "\n</body>")
    page = page.replace("<!doctype html>", "<!doctype html>\n<!-- Design proposal, second mock, 6 Dec 2026. Made by "
                        "tools/proposal_careers_five.py with the site's own page shell. Not linked from the site; "
                        "nothing is saved. Every name, firm and figure is an example. -->", 1)
    page = standalone(page)
    OUT.write_text(page, encoding="utf-8")
    print(f"wrote {OUT.relative_to(site.ROOT)}")


if __name__ == "__main__":
    main()
