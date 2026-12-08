"""Builds docs/proposals/crawler/intc-mock.json: Intel's real 10-K text from the cover to p.10,
with the seventeen findings of the owner's reference video, each put through the literal check."""
import json, re, sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../scripts/filings"))
import parse, extract, keywords

SRC = sys.argv[1] if len(sys.argv) > 1 else "intc.htm"  # the 10-K HTML from EDGAR
r = parse.parse(open(SRC, "rb").read(), "10-K")
allp = r["pages"]
nums = [int(p["label"]) for p in allp if str(p["label"]).isdigit()]
pages = allp[:12]
pages[0]["label"], pages[1]["label"] = "Cover", ""
FOOT = ["Cover", "Organization of Our Form 10-K", "Forward-Looking Statements", "Forward-Looking Statements",
        "Overview and Our Strategy", "Our Strategy", "Our Strategy", "Our Business", "Our Business",
        "Our Business", "Our Business", "Our Business"]
for p, f in zip(pages, FOOT):
    p["foot"] = f

F = [
 ("$99.3B", "Market value held by non-affiliates", "capital", "$99.3 billion"),
 ("4,995M", "Shares outstanding, Jan 16 2026", "capital", "4,995 million shares"),
 ("14A", "Could be paused without a big customer", "risk", "pause or discontinuation of our pursuit of Intel 14A"),
 ("USG", "Government holds a significant equity stake", "capital", "U.S. government's acquisition of significant equity interests in us"),
 ("ONLY ONE", "Leading-edge logic R&D + volume fab in the US", "tech", "the only company undertaking research, design and development"),
 ("NVIDIA", "Co-developing x86 + AI products", "products", "strategic partnership with NVIDIA"),
 ("18A", "RibbonFET + PowerVia: two industry firsts", "tech", "gate-all-around transistors (RibbonFET) and backside power delivery (PowerVia)"),
 ("OHIO", "New fab construction slowed", "risk", "slowed the pace of construction for our new Ohio wafer fabrication facility"),
 ("DE + PL", "Planned expansions discontinued", "risk", "discontinued planned expansions in Germany (fab) and Poland"),
 ("FEW", "External foundry customers so far", "risk", "few external customers to date"),
 ("51%", "Altera stake sold, Sep 12 2025", "stakes", "divestiture of 51% of Altera"),
 ("AMD", "Primary client CPU rival", "rivals", "CCG's primary competitor is AMD"),
 ("1 OF 3", "Investing in 2nm (with TSMC, Samsung)", "rivals", "one of three companies (the others being TSMC and Samsung)"),
 ("80%", "Stake in Mobileye", "stakes", "80% ownership interest in Mobileye"),
 ("68%", "Stake in IMS (mask writers)", "stakes", "68% ownership interest in IMS"),
 ("~1/2", "CCG sales still on Intel 7 Core chips", "products", "almost half of our CCG product sales by revenue"),
 ("TSMC", "Still makes key tiles for Intel", "rivals", "TSMC and other third-party foundry suppliers"),
]
cands = [{"value": v, "label": l, "category": c, "phrase": ph} for v, l, c, ph in F]
kept, rej = extract.verify(cands, pages, lo=12, hi=25, check_value=False)
_, strict = extract.verify(cands, pages, lo=12, hi=25, check_value=True)
print("kept", len(kept), "rejected", [(x["value"], x["reason"]) for x in rej])
print("would fail the value rule:", [(x["value"], x["reason"]) for x in strict])
for f in kept:
    f["where"] = pages[f["at"][0]]["foot"]

ents = {"competitors": ["AMD", "TSMC", "Samsung", "NVIDIA", "Apple", "Qualcomm", "MediaTek", "Broadcom", "Arm", "GlobalFoundries", "UMC", "SMIC"],
        "products": ["Core Ultra", "Xeon", "Panther Lake", "Mobileye", "IMS", "Altera", "CPUs", "CPU", "GPU", "GPUs", "SoC", "Gaudi"],
        "technologies": ["18A", "14A", "EUV", "RibbonFET", "PowerVia", "semiconductor", "foundry", "Foundry", "nodes", "node", "lithography", "packaging", "x86", "AI", "2nm"]}
out = []
for p in pages:
    keywords.tag_blocks(p["blocks"], ents)
    blocks = []
    for b in p["blocks"]:
        nb = {"t": b["t"], "s": b["s"]}
        for k in ("h", "r", "k"):
            if b.get(k): nb[k] = b[k] if k == "k" else 1
        blocks.append(nb)
    out.append({"n": p.get("n"), "label": p["label"], "foot": p["foot"], "blocks": blocks})

doc = {"ticker": "INTC", "name": "Intel Corp", "cik": 50863, "kind": "company", "form": "10-K", "period": "2025-12-27",
       "filed": "2026-01-23", "accession": "0000050863-26-000011", "fy": "FY25",
       "url": "https://www.sec.gov/Archives/edgar/data/50863/000005086326000011/intc-20251227.htm",
       "index_url": "https://www.sec.gov/Archives/edgar/data/50863/000005086326000011/0000050863-26-000011-index.htm",
       "mock": "The seventeen findings of the reference video, written by hand, then put through the pipeline's literal check. The real file comes from Claude.",
       "pages_total": max(nums), "color": "#0068b5", "pages": out, "findings": kept}
json.dump(doc, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "intc-mock.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print("pages_total", max(nums), "words", sum(len(b["t"].split()) for p in out for b in p["blocks"]))
