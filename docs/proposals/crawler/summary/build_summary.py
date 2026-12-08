#!/usr/bin/env python3
"""Sample of the PDF the crawler hands over at the end, in the white annotated
format: writes summary.html for one filing. Print it to A4 with a browser."""
import html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
HERE = Path(__file__).resolve().parent
CATS = [("capital", "Capital", "Money in, money out"), ("risk", "Risk", "What the company itself warns about"),
        ("tech", "Technology", "What it is building"), ("stakes", "Stakes", "Who owns what"),
        ("rivals", "Rivals", "Who it is up against"), ("products", "Products", "What it sells")]
e = html.escape

# Hand notes for the sample, keyed by the finding's value: (side, text, mark).
# Each one only restates a fact printed in the report.
NOTES = {
    "$52.9B": ("r", "flat: −$248M vs 2024", "circle"),
    "$10.3B": ("l", "was $13.3B a year ago", "circle"),
    "−$1,612M": ("r", "still burning cash", "under"),
    "14A": ("l", "needs a big outside customer", "box"),
    "43%": ("r", "3 customers!", "circle"),
    "BBB": ("l", "cut in Aug 2025", "under"),
    "18A": ("r", "the node everything rests on", "circle"),
    "$307M": ("l", "tiny next to a $10.3B loss", "under"),
    "275M": ("r", "U.S. government is now a holder", "under"),
    "$5.0B": ("l", "215M shares at $23.28", "circle"),
    "TSMC": ("r", "rival and supplier at once", "box"),
    "+9%": ("l", "hyperscalers", "circle"),
}

def tone(v):
    return "up" if v.startswith("+") else "down" if v[0] in "−-" else ""

def where(f):
    bits = ["Item " + str(f["section"])] if f.get("section") else []
    if f.get("page"): bits.append("p. %d" % f["page"])
    return ", ".join(bits)

def row(f, i):
    side, text, mark = NOTES.get(f["value"], (None, None, None))
    val = '<span class="%s %s">%s</span>' % (mark or "", tone(f["value"]), e(f["value"]))
    note = '<span class="note %s" style="--r:%sdeg">%s</span>' % (side, (-3, 2, -2, 3)[i % 4], e(text)) if text else ""
    quote = '<span class="hl">%s</span>' % e(f["phrase"]) if mark == "circle" else e(f["phrase"])
    return ('<tr><td class="val">%s%s</td><td>%s</td><td class="q">“%s”</td><td class="src">%s</td></tr>'
            % (val, note, e(f["label"]), quote, e(where(f))))

def main(ticker, acc):
    d = json.loads((ROOT / "data/filings-manual" / ticker / (acc + ".json")).read_text())
    meta = json.loads((HERE.parent / "intc-mock.json").read_text())
    fs = d["findings"]
    top = [f for f in fs if re.match(r"^[$+−-]", f["value"]) or f["value"].endswith("%")][:4]
    kpis = "".join('<div><p class="k %s">%s</p><p class="kl">%s</p></div>' % (tone(f["value"]), e(f["value"]), e(f["label"])) for f in top)
    body = """<header class="mast"><span>ANDRA MARKETS · FILING CRAWLER</span><span>%s %s · FILED %s</span></header>
<h1>%s: what the %s says</h1>
<p class="dek">A reading of the annual report for the period ended %s. %d pages read, %d findings marked, each with the words it comes from.</p>
<div class="kpi">%s</div>
<h2><b>1.0</b> The report in brief <i>Written from the findings below</i></h2>
<p class="p">Intel closed 2025 with revenue of $52.9 billion, <span class="hl">$248 million less than the year before</span>. The foundry business lost $10.3 billion at the operating level, less than the $13.3 billion of 2024, and adjusted free cash flow stayed negative at $1,612 million.<span class="note r" style="--r:-3deg;top:1mm">smaller loss, still a loss</span></p>
<p class="p">The report leans on Intel 18A, the node that brings RibbonFET and PowerVia, and says plainly that the next one, Intel 14A, <span class="under">could be paused or dropped without a significant external customer</span>. Money came from new holders: the U.S. Department of Commerce received 275 million shares and NVIDIA bought 215 million at $23.28.<span class="note l" style="--r:2deg;top:6mm">new owners on the register</span></p>
""" % (meta["ticker"], meta["form"], meta["filed"], e(meta["name"]), meta["form"], meta["period"], meta["pages_total"], len(fs), kpis)

    n = 2
    for k, name, sub in CATS:
        rows = [f for f in fs if f["category"] == k]
        if not rows: continue
        body += ('<section><h2><b>%d.0</b> %s <i>%s</i></h2><table><thead><tr><th>Figure</th><th>What it is</th>'
                 '<th>In the report’s words</th><th>Where</th></tr></thead><tbody>%s</tbody></table></section>'
                 % (n, name, sub, "".join(row(f, i + n) for i, f in enumerate(rows))))
        n += 1

    names = "".join('<tr><td class="nk">%s</td><td>%s</td></tr>' % (t, ", ".join(e(x) for x in d[k]))
                    for k, t in (("competitors", "Competitors"), ("products", "Products"), ("technologies", "Technologies")) if d.get(k))
    body += """<section><h2><b>%d.0</b> Names in the report <i>Every company, product and technology it mentions</i></h2>
<table class="names"><tbody>%s</tbody></table></section>
<div class="close"><div class="verdict">In one line: sales flat, foundry still losing $10.3B, and 18A has to work.<br>Read Item 1A before anything else.</div>
<section class="end"><h2><b>%d.0</b> Source and method <i>Where this comes from</i></h2>
<p class="small">%s, Form %s for the period ended %s, filed with the U.S. Securities and Exchange Commission on %s. Original document: %s</p>
<p class="small">Every figure and quotation above is taken from that document and was checked against its text. The notes in blue restate facts printed in the report. This summary is not investment advice and says nothing about whether to buy or sell.</p></section></div>
""" % (n, names, n + 1, e(meta["name"]), meta["form"], meta["period"], meta["filed"], meta["url"].replace("https://", ""))
    (HERE / "summary.html").write_text(TEMPLATE.replace("{{BODY}}", body).replace("{{TITLE}}", e(meta["name"] + " " + meta["form"] + " summary")))

TEMPLATE = """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{{TITLE}}</title><style>
@font-face{font-family:Inter;font-weight:400;src:url(../../../../assets/fonts/inter-latin-400.ttf)}
@font-face{font-family:Inter;font-weight:500;src:url(../../../../assets/fonts/inter-latin-500.ttf)}
@font-face{font-family:Inter;font-weight:600;src:url(../../../../assets/fonts/inter-latin-600.ttf)}
@font-face{font-family:Inter;font-weight:800;src:url(../../../../assets/fonts/inter-latin-800.ttf)}
@font-face{font-family:Caveat;font-weight:600;src:url(caveat-600.woff2)}
@page{size:A4;margin:16mm 0 17mm}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:#fff;color:#111;font:400 9.4pt/1.45 Inter,system-ui,sans-serif;font-feature-settings:"tnum";padding:0 36mm}
.mast{display:flex;justify-content:space-between;font-weight:600;font-size:7.4pt;letter-spacing:.09em;border-top:.7mm solid #111;border-bottom:.2mm solid #111;padding:1.8mm 0}
h1{font-weight:800;font-size:23pt;line-height:1.08;letter-spacing:-.025em;margin-top:7mm}
.dek{color:#444;margin-top:3mm;font-size:10pt}
.kpi{display:grid;grid-template-columns:repeat(4,1fr);border-top:.2mm solid #111;border-bottom:.2mm solid #111;margin-top:7mm}
.kpi div{padding:3mm 3mm 3mm 0}.kpi div+div{border-left:.2mm solid #bbb;padding-left:3mm}
.k{font-weight:800;font-size:15pt;letter-spacing:-.02em}.kl{font-size:7.4pt;color:#444;line-height:1.3;margin-top:.8mm}
h2{display:flex;align-items:baseline;gap:2.5mm;font-weight:800;font-size:11.5pt;border-bottom:.2mm solid #111;padding-bottom:1.2mm;margin:6mm 0 2mm;break-after:avoid}
h2 b{font-weight:800}h2 i{margin-left:auto;font-weight:400;font-size:8pt;color:#555}
.p{position:relative;margin-top:2.5mm;text-align:justify}
table{width:100%;border-collapse:collapse}
th{text-align:left;font-weight:600;font-size:6.8pt;letter-spacing:.07em;text-transform:uppercase;color:#555;padding:1mm 2mm 1mm 0;border-bottom:.2mm solid #999}
td{vertical-align:top;padding:1.55mm 2.5mm 1.55mm 0;border-bottom:.15mm solid #ccc;position:relative}
tr{break-inside:avoid}
.val{font-weight:800;font-size:11pt;white-space:nowrap;width:24mm}.q{color:#444;font-size:8.3pt;width:39%}
.src{font-size:7.4pt;color:#666;white-space:nowrap;text-align:right;padding-right:0;width:17mm}
.up{color:#0a7d44}.down{color:#c81e28}
.names td{font-size:9pt}.nk{font-weight:600;width:28mm}
.small{font-size:8pt;color:#444;margin-top:2mm;word-break:break-word}
.close{break-inside:avoid}
/* the pen */
.note,.verdict{font-family:Caveat,sans-serif;font-weight:600;color:#1f3fb4}
.note{position:absolute;top:0;width:29mm;font-size:13.5pt;line-height:.95;white-space:normal;transform:rotate(var(--r,-2deg));letter-spacing:0}
.note.l{right:calc(100% + 4mm);text-align:right}.note.r{left:calc(100% + 4mm)}
td .note.l{right:auto;left:-33mm}td .note.r{left:calc(138mm + 4mm)}
.circle,.box,.under{position:relative;display:inline-block}
.circle:after{content:"";position:absolute;inset:-1.6mm -2.6mm -1.4mm -2.4mm;border:.38mm solid #1f3fb4;border-radius:52% 48% 55% 45%/58% 46% 54% 42%;transform:rotate(-4deg)}
.box:after{content:"";position:absolute;inset:-1mm -1.8mm;border:.38mm solid #1f3fb4;border-radius:.6mm 1.2mm .5mm 1mm;transform:rotate(-1.5deg)}
.under{display:inline}.under,.val .under{text-decoration:underline;text-decoration-color:#1f3fb4;text-decoration-thickness:.38mm;text-underline-offset:.9mm}
.hl{background:linear-gradient(transparent 12%,#fff07a 12%,#fff07a 92%,transparent 92%);padding:0 .4mm}
.verdict{width:max-content;max-width:100%;margin:7mm auto 0;padding:3mm 6mm;font-size:17pt;line-height:1.05;text-align:center;border:.45mm solid #1f3fb4;border-radius:1.2mm 2.4mm 1mm 2mm;transform:rotate(-1.2deg);break-inside:avoid}
</style></head><body>{{BODY}}</body></html>"""

if __name__ == "__main__":
    main(*(sys.argv[1:3] if len(sys.argv) > 2 else ("INTC", "0000050863-26-000011")))
