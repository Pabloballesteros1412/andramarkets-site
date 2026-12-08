#!/usr/bin/env python3
"""Add the two-paragraph brief to hand-written findings files.

    python3 scripts/filings/add_brief.py batch.json

batch.json maps "TICKER/accession" to [paragraph, paragraph]. A brief is
refused if it carries a number that is not in that filing's findings.

A 13F has no hand-written findings: its key is "F{cik}/accession", the numbers
are checked against the exported record in data/filings, and the brief is kept
in data/filings-manual so the next export carries it.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANUAL = ROOT / "data" / "filings-manual"
EXPORTED = ROOT / "data" / "filings"
NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")

def nums(s):
    return {n.replace(",", "").rstrip(".") for n in NUM.findall(s)}

def main(batch):
    bad = 0
    for key, paras in json.loads(Path(batch).read_text()).items():
        f = MANUAL / (key + ".json")
        fund = re.match(r"F\d+/", key)
        if fund:
            out = EXPORTED / (key + ".json")
            d = json.loads(out.read_text())
            head = d["name"] + " " + d["period"]
        else:
            d = json.loads(f.read_text())
            head = (MANUAL / "_text" / (key.replace("/", "-") + ".txt")).read_text()[:600]
        known = nums(" ".join(x["value"] + " " + x["label"] + " " + x["phrase"] for x in d["findings"]) + head)
        extra = nums(" ".join(paras)) - known
        if extra or len(paras) != 2 or re.search(r"\b(should|recommend\w*|undervalued|overvalued|attractive|cheap|expensive|bullish|bearish)\b", " ".join(paras), re.I):
            print(f"{key}: refused {sorted(extra)}"); bad += 1; continue
        d["brief"] = paras
        if fund:
            out.write_text(json.dumps(d, separators=(",", ":"), ensure_ascii=False) + "\n")
            f.parent.mkdir(parents=True, exist_ok=True)
            d = {"brief": paras}
        f.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    return bad

if __name__ == "__main__":
    sys.exit(1 if main(sys.argv[1]) else 0)
