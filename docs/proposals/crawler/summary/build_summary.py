#!/usr/bin/env python3
"""Sample of the PDF the crawler hands over at the end: writes summary.html
for one filing. Print it to PDF with a browser (A4, backgrounds on)."""
import html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
HERE = Path(__file__).resolve().parent
CATS = [("capital", "Capital", "#FFD600"), ("risk", "Risk", "#FF2E88"), ("tech", "Technology", "#17E0FF"),
        ("stakes", "Stakes", "#9BFF3A"), ("rivals", "Rivals", "#FF7A1A"), ("products", "Products", "#B38FFF")]
e = html.escape

def tone(v):
    """Red or green only where the figure itself carries a sign."""
    return "up" if v.startswith("+") else "down" if v[0] in "−-" else ""

def where(f):
    bits = ["Item " + str(f["section"])] if f.get("section") else []
    if f.get("page"): bits.append("p. %d" % f["page"])
    return " · ".join(bits)

def main(ticker, acc):
    d = json.loads((ROOT / "data/filings-manual" / ticker / (acc + ".json")).read_text())
    meta = json.loads((HERE.parent / "intc-mock.json").read_text())
    fs = d["findings"]
    tag = "%s · Form %s · %s" % (meta["ticker"], meta["form"], meta["fy"])
    pages = []

    pages.append("""<section class="page cover">
<img class="horse" src="../../../../andra-horse.png" alt="">
<p class="eyebrow">Andra Markets · Filing summary</p>
<h1>%s</h1>
<p class="lede">%s</p>
<dl class="meta"><div><dt>Period ended</dt><dd>%s</dd></div><div><dt>Filed with the SEC</dt><dd>%s</dd></div>
<div><dt>Pages read</dt><dd>%d</dd></div><div><dt>Findings</dt><dd>%d</dd></div></dl>
</section>""" % (e(meta["name"]), e(tag), meta["period"], meta["filed"], meta["pages_total"], len(fs)))

    top = [f for f in fs if re.match(r"^[$+−-]", f["value"]) or f["value"].endswith("%")][:6]
    cells = "".join('<div class="big"><p class="fig %s">%s</p><p class="lab">%s</p><p class="src">%s</p></div>'
                    % (tone(f["value"]), e(f["value"]), e(f["label"]), e(where(f))) for f in top)
    counts = "".join('<li><i style="background:%s"></i>%s <b>%d</b></li>' % (c, n, sum(f["category"] == k for f in fs))
                     for k, n, c in CATS)
    pages.append('<section class="page"><h2>The essentials</h2><p class="sub">The six figures to keep from this report.</p>'
                 '<div class="grid">%s</div><h3>What the crawler marked</h3><ul class="counts">%s</ul></section>' % (cells, counts))

    for i in range(0, len(CATS), 2):
        body = ""
        for k, n, c in CATS[i:i + 2]:
            rows = "".join('<div class="row"><p class="val %s">%s</p><div><p class="lab">%s</p><p class="quote">“%s”</p></div>'
                           '<p class="src">%s</p></div>' % (tone(f["value"]), e(f["value"]), e(f["label"]), e(f["phrase"]), e(where(f)))
                           for f in fs if f["category"] == k)
            body += '<h3 class="cat"><i style="background:%s"></i>%s</h3>%s' % (c, n, rows)
        head = '<h2>All findings</h2><p class="sub">Each one with the words of the report it comes from.</p>' if i == 0 else ""
        pages.append('<section class="page">%s%s</section>' % (head, body))

    lists = "".join('<h3>%s</h3><p class="names">%s</p>' % (t, " · ".join(e(x) for x in d[k]))
                    for k, t in (("competitors", "Competitors named"), ("products", "Products"), ("technologies", "Technologies")) if d.get(k))
    pages.append('<section class="page"><h2>Who and what the report names</h2>%s'
                 '<h3>Source</h3><p class="names">%s, Form %s for the period ended %s, as filed with the U.S. Securities and Exchange Commission.<br>'
                 '<a href="%s">%s</a></p>'
                 '<p class="legal">This summary only repeats what the company wrote in its own report. It is not investment advice and '
                 'says nothing about whether to buy or sell. Check the original document before relying on any figure.</p></section>'
                 % (lists, e(meta["name"]), meta["form"], meta["period"], meta["url"], meta["url"].replace("https://", "")))

    n = len(pages)
    out = "".join(p.replace("</section>", '<footer><span>Andra Markets · %s</span><span>%d / %d</span></footer></section>' % (e(tag), j + 1, n))
                  for j, p in enumerate(pages))
    (HERE / "summary.html").write_text(TEMPLATE.replace("{{BODY}}", out).replace("{{TITLE}}", e(meta["name"] + " " + meta["form"] + " summary")))

TEMPLATE = """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{{TITLE}}</title><style>
@font-face{font-family:Inter;font-weight:400;src:url(../../../../assets/fonts/inter-latin-400.ttf)}
@font-face{font-family:Inter;font-weight:500;src:url(../../../../assets/fonts/inter-latin-500.ttf)}
@font-face{font-family:Inter;font-weight:600;src:url(../../../../assets/fonts/inter-latin-600.ttf)}
@font-face{font-family:Inter;font-weight:800;src:url(../../../../assets/fonts/inter-latin-800.ttf)}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:#000;color:#f2f3f3;font:400 10.5pt/1.45 Inter,system-ui,sans-serif;font-feature-settings:"tnum"}
.page{position:relative;width:210mm;height:297mm;padding:22mm 20mm 24mm;overflow:hidden;page-break-after:always}
footer{position:absolute;left:20mm;right:20mm;bottom:12mm;display:flex;justify-content:space-between;font-size:8pt;color:#74797c}
h1{font-weight:800;font-size:54pt;line-height:1;letter-spacing:-.03em}
h2{font-weight:800;font-size:26pt;line-height:1.05;letter-spacing:-.025em}
h3{font-weight:600;font-size:9pt;letter-spacing:.08em;text-transform:uppercase;color:#a3a8aa;margin:11mm 0 3mm}
.sub{color:#a3a8aa;margin-top:2.5mm}
.up{color:#1fd27a}.down{color:#ff4b52}
.cover{display:flex;flex-direction:column;justify-content:flex-end;background:radial-gradient(120% 45% at 50% 108%,rgba(242,243,243,.16),transparent 70%) #000}
.horse{position:absolute;top:20mm;left:20mm;width:26mm;height:26mm}
.eyebrow{font-weight:600;font-size:9pt;letter-spacing:.08em;text-transform:uppercase;color:#a3a8aa;margin-bottom:6mm}
.lede{font-size:15pt;color:#a3a8aa;margin-top:5mm}
.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:8mm;margin:22mm 0 14mm;border-top:.3mm solid #2a2d2f;padding-top:6mm}
.meta dt{font-size:8pt;color:#74797c;letter-spacing:.06em;text-transform:uppercase}.meta dd{font-weight:600;font-size:13pt;margin-top:1mm}
.grid{display:grid;grid-template-columns:1fr 1fr;column-gap:14mm;margin-top:10mm}
.big{border-top:.3mm solid #2a2d2f;padding:6mm 0 8mm}
.fig{font-weight:800;font-size:34pt;line-height:1;letter-spacing:-.03em}
.big .lab{margin-top:3mm;font-size:11pt}
.src{font-size:8pt;color:#74797c}.big .src{margin-top:1.5mm}
.counts{list-style:none;display:flex;flex-wrap:wrap;gap:3mm 9mm;color:#a3a8aa}.counts b{color:#f2f3f3;font-weight:600}
i{display:inline-block;width:2.4mm;height:2.4mm;border-radius:50%;margin-right:2.2mm}
.cat{margin-top:9mm;color:#f2f3f3}
h2+.sub+.cat{margin-top:9mm}.page>.cat:first-child{margin-top:0}
.row{display:grid;grid-template-columns:34mm 1fr 24mm;column-gap:6mm;align-items:baseline;border-top:.3mm solid #2a2d2f;padding:3.4mm 0}
.val{font-weight:800;font-size:15pt;letter-spacing:-.02em;line-height:1.1}
.row .lab{font-weight:500}.quote{color:#a3a8aa;font-size:9pt;margin-top:.8mm}
.row .src{text-align:right}
.names{font-size:11.5pt;line-height:1.7;color:#f2f3f3}
a{color:#a3a8aa;font-size:9pt;text-decoration:none;word-break:break-all}
.legal{position:absolute;left:20mm;right:20mm;bottom:24mm;border-top:.3mm solid #2a2d2f;padding-top:5mm;font-size:8.5pt;color:#74797c}
</style></head><body>{{BODY}}</body></html>"""

if __name__ == "__main__":
    main(*(sys.argv[1:3] if len(sys.argv) > 2 else ("INTC", "0000050863-26-000011")))
