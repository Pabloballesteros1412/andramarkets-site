"""Build in-site mocks of Pulse and Liquidations from a built Crypto page's shell (header, footer)."""
import re
R = "/home/user/andramarkets-site/"
shell = open(R + "crypto/network/index.html").read()
shell = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?', "", shell)
src = open(R + "docs/proposals/crypto-pulse.html").read()
css = re.search(r"<style>(.*?)</style>", src, re.S).group(1)
js = re.search(r"<script>(.*?)</script>", src, re.S).group(1)

# keep only the pieces' own rules; the site supplies type, ground, chips, buttons and heads
keep = []
for block in re.split(r"\n(?=/\* )", css):
    if block.startswith("/* 1. The pulse") or block.startswith("/* 2. Liquidations"):
        keep.append(block)
own = """
.cx .num,.cx td{font-variant-numeric:tabular-nums}
.cx .up{color:var(--up-text)}.cx .dn{color:var(--down-text)}
.cx .bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;margin-top:22px}
.cx .bar .sp{flex:1}
.cx .bar .filters{margin:0}
.live-dot{display:inline-flex;align-items:center;gap:8px;font-size:.8125rem;letter-spacing:.08em;text-transform:uppercase;color:var(--ink-2)}
.live-dot i{width:7px;height:7px;border-radius:50%;background:var(--ink);animation:beat 1.6s ease-in-out infinite}
@keyframes beat{50%{opacity:.25}}
.paused .live-dot i{animation:none;opacity:.35}
.cx .src{font-size:.8125rem;color:var(--ink-3);margin-top:12px}
.cx .key{display:flex;gap:18px;font-size:.8125rem;color:var(--ink-2)}
.cx .key i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px;vertical-align:0}
@media (prefers-reduced-motion:reduce){.live-dot i,.feed li{animation:none}}
"""
style = "<style>" + own + "\n".join(keep) + "</style>"

def part(sec_id):
    m = re.search(rf'<section class="part" id="{sec_id}".*?</section>', src, re.S).group(0)
    m = re.sub(r'\s*<div class="note".*?</div>\n', "\n", m, flags=re.S)
    m = re.sub(r'<p class="crumbs">.*?</p>\s*', "", m)
    m = re.sub(r'<h2 class="ph" id="[^"]+">(.*?)</h2>\s*<p class="lede">(.*?)</p>', "", m, flags=re.S)
    m = m.replace('class="act"', 'class="btn btn--ghost btn--sm"')
    m = re.sub(r'<span role="group" aria-label="Coin">(.*?)</span>', lambda g: '<div class="filters dd__ranges" role="group" aria-label="Coin">' + g.group(1).replace("</button> <button", "</button><button").replace('class="chip"', 'type="button" class="chip"') + "</div>", m, flags=re.S)
    m = re.sub(r'^<section class="part" id="[^"]+" aria-labelledby="[^"]+">', "", m).replace("</section>", "")
    return m

SECT = [("crypto/exchanges/", "Where it trades"), ("crypto/prices/", "Prices"), ("crypto/compare/", "Compare"), ("crypto/bitcoin/", "Bitcoin"),
        ("crypto/pulse/", "Pulse"), ("crypto/liquidations/", "Liquidations"), ("crypto/derivatives/", "Derivatives"), ("crypto/network/", "Network"), ("crypto/stablecoins/", "Stablecoins &amp; DeFi")]

def page(name, title, lede, meta, sec_id, guard_off):
    more = " · ".join(f'<span aria-current="page">{t}</span>' if t == name else f'<a href="../../{p}">{t}</a>' for p, t in SECT)
    main = f"""<main id="main" class="page dd cs-page cx"><div class="wrap">
<p class="cx-mock">Mock · {name} as it would sit in the site · every figure simulated</p>
<header class="page__head dd__head"><h1 class="page__title">{title}</h1>
<p class="lede">{lede}</p>
<p class="note__meta">{meta}</p></header>
{part(sec_id)}
<nav class="cs-more" aria-label="Crypto"><span class="cs-more__k">In Crypto</span> {more}</nav></div></main>"""
    body = re.sub(r'<main id="main".*?</main>', lambda _: main, shell, flags=re.S)
    foot = "".join(f'<a href="../../{p}">{t}</a>' for p, t in SECT)
    body = re.sub(r'(<p class="foot__gt">Crypto</p>).*?(</div>)', lambda g: g.group(1) + foot + g.group(2), body, flags=re.S)
    body = re.sub(r"<title>.*?</title>", f"<title>{name}: Crypto: Andra Markets (mock)</title>", body)
    j = js
    # only one piece on the page
    if guard_off == "pulse":
        j = j.replace("pulseStep(now, dt); liqStep(now, dt);", "liqStep(now, dt);").replace("pulseDraw(now); liqDraw(now);", "liqDraw(now);")
        j = j.replace("function size() { P.g = fit(P.c); Q.g = fit(Q.c); }", "function size() { Q.g = fit(Q.c); }")
        j = re.sub(r"/\* -+ 1\. The pulse -+ \*/.*?(?=/\* -+ 2\.)", "", j, flags=re.S)
    else:
        j = j.replace("pulseStep(now, dt); liqStep(now, dt);", "pulseStep(now, dt);").replace("pulseDraw(now); liqDraw(now);", "pulseDraw(now);")
        j = j.replace("function size() { P.g = fit(P.c); Q.g = fit(Q.c); }", "function size() { P.g = fit(P.c); }")
        j = re.sub(r"/\* -+ 2\. Liquidations -+ \*/.*?(?=/\* -+ loop)", "", j, flags=re.S)
    tagstyle = "<style>.cx-mock{font-size:.75rem;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);border:1px dashed var(--rule-strong);display:inline-block;padding:3px 8px;margin:0 0 18px}</style>"
    body = body.replace("</head>", style + tagstyle + "\n</head>").replace("</body>", f"<script>{j}</script>\n</body>")
    return body

open(R + "docs/proposals/crypto-pulse-site.html", "w").write(page("Pulse", "Bitcoin, breathing",
    "Every transaction sent to Bitcoin, the moment it is sent. Each light waits in line by the fee it pays; when a miner finds a block, the ones that fit leave with it.",
    "<span>mempool.space</span><span>Live</span><span>No cookies</span>", "pulse-part", "liq"))
open(R + "docs/proposals/crypto-liquidations-site.html", "w").write(page("Liquidations", "Forced out",
    "Traders who borrowed to bet are closed out by the exchange when the price moves against them. Each drop is one of them, the moment it happens, as large as the bet.",
    "<span>Binance futures</span><span>Live</span><span>No cookies</span>", "liq-part", "pulse"))
print("ok")
