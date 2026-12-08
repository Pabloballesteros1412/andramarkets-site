#!/usr/bin/env python3
"""Sample of the PDF the crawler hands over at the end. Writes
summary-light.html and summary-dark.html for one filing; print them to A4."""
import datetime, html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
HERE = Path(__file__).resolve().parent
CATS = [("capital", "Capital", "Money in and money out"), ("risk", "Risk", "What the company itself warns about"),
        ("tech", "Technology", "What it is building"), ("stakes", "Stakes", "Who owns what"),
        ("rivals", "Rivals", "Who it is up against"), ("products", "Products", "What it sells")]
e = html.escape

# Written by hand for the sample, from the findings only.
BRIEF = [
    "Intel closed 2025 with revenue of $52.9 billion, $248 million less than the year before. The foundry business lost "
    "$10.3 billion at the operating level, against $13.3 billion in 2024, and adjusted free cash flow stayed negative at $1,612 million.",
    "The report leans on Intel 18A, the node that introduces RibbonFET and PowerVia, and states that the next one, Intel 14A, "
    "could be paused or discontinued without a significant external customer. New holders came in during the year: the U.S. "
    "Department of Commerce received 275 million shares and NVIDIA bought 215 million at $23.28.",
]

def tone(v): return "up" if v.startswith("+") else "down" if v[0] in "−-" else ""
def day(s): return datetime.date.fromisoformat(s).strftime("%-d %b %Y")
def where(f):
    bits = ["Item " + str(f["section"])] if f.get("section") else []
    if f.get("page"): bits.append("p. %d" % f["page"])
    return ", ".join(bits)

def main(ticker, acc):
    d = json.loads((ROOT / "data/filings-manual" / ticker / (acc + ".json")).read_text())
    m = json.loads((HERE.parent / "intc-mock.json").read_text())
    fs = d["findings"]
    tag = "%s · %s · %s" % (m["ticker"], m["form"], m["fy"])
    run = '<header class="run"><span>Andra Markets · Filing summary</span><span>%s</span></header>' % e(tag)
    groups = [CATS[0:2], CATS[2:4], CATS[4:6]]
    fpages = {k: 3 + gi for gi, g in enumerate(groups) for k, _, _ in g}
    last = 3 + len(groups)

    toc = [("01", "The essentials", 2), ("02", "Findings", 3), ("03", "Names in the report", last), ("04", "Source and method", last)]
    cover = """<section class="page cover"><div class="brand"><img src="../../../../andra-horse.png" alt=""><span>Andra Markets</span><em>Filing summary</em></div>
<div class="title"><p class="eyebrow">Form %s · Fiscal year %s</p><h1>%s</h1>
<p class="lede">What the annual report says, in the company’s own words: %d findings from %d pages.</p></div>
<dl class="meta"><div><dt>Ticker</dt><dd>%s</dd></div><div><dt>Period ended</dt><dd>%s</dd></div><div><dt>Filed with the SEC</dt><dd>%s</dd></div><div><dt>Pages read</dt><dd>%d</dd></div></dl>
<ol class="toc">%s</ol></section>""" % (m["form"], m["period"][:4], e(m["name"]), len(fs), m["pages_total"], m["ticker"], day(m["period"]), day(m["filed"]),
        m["pages_total"], "".join("<li><b>%s</b><span>%s</span><i>%d</i></li>" % t for t in toc))

    top = [f for f in fs if re.match(r"^[$+−-]", f["value"]) or f["value"].endswith("%")][:6]
    cells = "".join('<div class="big"><p class="fig %s">%s</p><p class="lab">%s</p><p class="src">%s</p></div>'
                    % (tone(f["value"]), e(f["value"]), e(f["label"]), e(where(f))) for f in top)
    counts = "".join("<tr><td>%s</td><td class='sub2'>%s</td><td class='n'>%d</td><td class='n'>%d</td></tr>"
                     % (n, s, sum(f["category"] == k for f in fs), fpages[k]) for k, n, s in CATS)
    ess = """<section class="page">%s<p class="num">01</p><h2>The essentials</h2>%s
<div class="grid">%s</div>
<h3>Findings by subject</h3><table class="counts"><thead><tr><th>Subject</th><th></th><th class="n">Findings</th><th class="n">Page</th></tr></thead><tbody>%s</tbody></table></section>""" % (
        run, "".join('<p class="p">%s</p>' % e(x) for x in BRIEF), cells, counts)

    fp, sub = [], 1
    for gi, g in enumerate(groups):
        body = ""
        for k, n, s in g:
            rows = "".join('<tr><td class="val %s">%s</td><td><p class="lab">%s</p><p class="quote">“%s”</p></td><td class="src">%s</td></tr>'
                           % (tone(f["value"]), e(f["value"]), e(f["label"]), e(f["phrase"]), e(where(f))) for f in fs if f["category"] == k)
            body += ('<h3 class="cat"><b>2.%d</b>%s<i>%s</i></h3><table class="find"><thead><tr><th>Figure</th><th>Finding and source text</th>'
                     '<th class="r">Where</th></tr></thead><tbody>%s</tbody></table>' % (sub, n, s, rows))
            sub += 1
        head = '<p class="num">02</p><h2>Findings</h2><p class="p">Each finding is followed by the passage of the report it is taken from.</p>' if gi == 0 else ""
        fp.append('<section class="page">%s%s%s</section>' % (run, head, body))

    cols = "".join('<div><h4>%s <span>%d</span></h4><ul>%s</ul></div>' % (t, len(d[k]), "".join("<li>%s</li>" % e(x) for x in d[k]))
                   for k, t in (("competitors", "Competitors"), ("products", "Products"), ("technologies", "Technologies")))
    end = """<section class="page">%s<p class="num">03</p><h2>Names in the report</h2><div class="cols">%s</div>
<p class="num sp">04</p><h2>Source and method</h2>
<table class="srcs"><tbody><tr><td>Document</td><td>%s, Form %s for the period ended %s</td></tr><tr><td>Filed</td><td>%s, U.S. Securities and Exchange Commission</td></tr>
<tr><td>Accession no.</td><td>%s</td></tr><tr><td>Original</td><td><a href="%s">%s</a></td></tr>
<tr><td>Method</td><td>The full document was read. Each figure and quotation is taken from its text and checked against it word for word.</td></tr></tbody></table>
<p class="legal">This summary repeats what the company wrote in its own report. It is not investment advice and makes no recommendation to buy or sell any security. Check the original document before relying on any figure. © Andra Markets.</p></section>""" % (
        run, cols, e(m["name"]), m["form"], day(m["period"]), day(m["filed"]), m["accession"], m["url"], m["url"].replace("https://", ""))

    pages = [cover, ess] + fp + [end]
    n = len(pages)
    out = "".join(p.replace("</section>", '<footer><span>andramarkets.com</span><span>%d / %d</span></footer></section>' % (j + 1, n)) for j, p in enumerate(pages))
    for theme in ("light", "dark"):
        (HERE / ("summary-%s.html" % theme)).write_text(
            TEMPLATE.replace("{{BODY}}", out).replace("{{THEME}}", theme).replace("{{TITLE}}", e("%s %s summary" % (m["name"], m["form"]))))

TEMPLATE = """<!doctype html><html lang="en" class="{{THEME}}"><head><meta charset="utf-8"><title>{{TITLE}}</title><style>
@font-face{font-family:Inter;font-weight:400;src:url(../../../../assets/fonts/inter-latin-400.ttf)}
@font-face{font-family:Inter;font-weight:500;src:url(../../../../assets/fonts/inter-latin-500.ttf)}
@font-face{font-family:Inter;font-weight:600;src:url(../../../../assets/fonts/inter-latin-600.ttf)}
@font-face{font-family:Inter;font-weight:800;src:url(../../../../assets/fonts/inter-latin-800.ttf)}
@page{size:A4;margin:0}
.light{--bg:#fff;--ink:#0d0e0f;--ink2:#474b4e;--ink3:#7b8083;--rule:#d9dbdc;--strong:#0d0e0f;--up:#0a7d44;--down:#c81e28;--glow:none}
.dark{--bg:#000;--ink:#f2f3f3;--ink2:#a3a8aa;--ink3:#74797c;--rule:#2a2d2f;--strong:#f2f3f3;--up:#1fd27a;--down:#ff4b52;--glow:radial-gradient(120% 40% at 50% 108%,rgba(242,243,243,.15),transparent 70%)}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:var(--bg);color:var(--ink);font:400 9.6pt/1.5 Inter,system-ui,sans-serif;font-feature-settings:"tnum"}
.page{position:relative;width:210mm;height:297mm;padding:30mm 22mm 24mm;overflow:hidden;page-break-after:always;background:var(--bg)}
.run,footer{position:absolute;left:22mm;right:22mm;display:flex;justify-content:space-between;font-size:7.6pt;color:var(--ink3)}
.run{top:14mm;padding-bottom:3mm;border-bottom:.25mm solid var(--rule);font-weight:500}
footer{bottom:12mm}
.up{color:var(--up)}.down{color:var(--down)}
.num{font-weight:600;font-size:9pt;color:var(--ink3);letter-spacing:.06em}.num.sp{margin-top:6mm}
h2{font-weight:800;font-size:24pt;line-height:1.1;letter-spacing:-.025em;margin:1mm 0 6mm}
.p{color:var(--ink2);font-size:10.4pt;line-height:1.55;max-width:150mm;margin-bottom:3mm}
h3{font-weight:600;font-size:8pt;letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);margin:10mm 0 2mm}
th{text-align:left;font-weight:500;font-size:7.2pt;letter-spacing:.06em;text-transform:uppercase;color:var(--ink3);padding:0 0 1.8mm;border-bottom:.25mm solid var(--strong)}
table{width:100%;border-collapse:collapse}td{vertical-align:top;border-bottom:.25mm solid var(--rule)}
.r,.n{text-align:right}.src{font-size:7.6pt;color:var(--ink3)}
.cover{padding-top:16mm;display:flex;flex-direction:column;background:var(--glow),var(--bg)}
.brand{display:flex;align-items:center;gap:3.5mm;font-weight:800;font-size:11pt;letter-spacing:-.01em;padding-bottom:5mm;border-bottom:.25mm solid var(--strong)}
.brand img{width:9mm;height:9mm;border-radius:1.4mm}.brand em{margin-left:auto;font-style:normal;font-weight:500;font-size:8pt;letter-spacing:.08em;text-transform:uppercase;color:var(--ink2)}
.title{margin-top:62mm}.eyebrow{font-weight:600;font-size:9pt;letter-spacing:.08em;text-transform:uppercase;color:var(--ink2)}
h1{font-weight:800;font-size:58pt;line-height:1;letter-spacing:-.035em;margin-top:5mm}
.lede{font-size:14pt;line-height:1.4;color:var(--ink2);margin-top:7mm;max-width:130mm}
.meta{display:grid;grid-template-columns:repeat(4,1fr);margin-top:auto;border-top:.25mm solid var(--strong);border-bottom:.25mm solid var(--rule);padding:5mm 0}
.meta dt{font-size:7.2pt;color:var(--ink3);letter-spacing:.06em;text-transform:uppercase}.meta dd{font-weight:600;font-size:12pt;margin-top:.8mm}
.toc{list-style:none;margin:6mm 0 4mm}.toc li{display:flex;gap:6mm;padding:1.3mm 0;font-size:10pt}.toc b{font-weight:500;color:var(--ink3);width:8mm}.toc i{margin-left:auto;font-style:normal;color:var(--ink3)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);column-gap:9mm;margin-top:8mm}
.big{border-top:.25mm solid var(--strong);padding:5mm 0 9mm}
.fig{font-weight:800;font-size:27pt;line-height:1;letter-spacing:-.03em}
.big .lab{margin-top:3mm;font-size:9.6pt;line-height:1.4}.big .src{margin-top:1.5mm}
.counts td{padding:2.2mm 0}.counts td:first-child{font-weight:600;width:34mm}.sub2{color:var(--ink2)}
.cat{display:flex;align-items:baseline;gap:3mm;font-size:12pt;font-weight:800;letter-spacing:-.01em;text-transform:none;color:var(--ink);margin:11mm 0 4mm}
.cat b{font-weight:500;color:var(--ink3);font-size:9pt}.cat i{margin-left:auto;font-style:normal;font-weight:400;font-size:8.4pt;color:var(--ink3)}
.run+.cat{margin-top:0}
.find td{padding:3mm 0}.find .val{font-weight:800;font-size:13pt;letter-spacing:-.02em;line-height:1.2;width:36mm;white-space:nowrap}
.find .lab{font-weight:500;font-size:10pt}.quote{color:var(--ink2);font-size:8.6pt;margin-top:.6mm}
.find .src{text-align:right;width:26mm;white-space:nowrap;padding-top:3.6mm}
.cols{display:grid;grid-template-columns:repeat(3,1fr);column-gap:9mm}
h4{font-weight:600;font-size:8pt;letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);padding-bottom:1.8mm;border-bottom:.25mm solid var(--strong);display:flex;justify-content:space-between}h4 span{color:var(--ink3);font-weight:500}
.cols ul{list-style:none}.cols li{padding:.7mm 0;border-bottom:.25mm solid var(--rule);font-size:9.4pt}
.srcs td{padding:1.7mm 0;font-size:9pt}.srcs td:first-child{width:34mm;color:var(--ink3)}.srcs tr:first-child td{border-top:.25mm solid var(--strong)}
a{color:inherit;text-decoration:none;word-break:break-all}
.legal{margin-top:4mm;font-size:7.8pt;line-height:1.5;color:var(--ink3)}
</style></head><body>{{BODY}}</body></html>"""

if __name__ == "__main__":
    main(*(sys.argv[1:3] if len(sys.argv) > 2 else ("INTC", "0000050863-26-000011")))
