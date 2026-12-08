#!/usr/bin/env python3
"""Add the two-paragraph brief to hand-written findings files.

    python3 scripts/filings/add_brief.py batch.json

batch.json maps "TICKER/accession" to [paragraph, paragraph]. A brief is
refused if it carries a number that is not in that filing's findings.
"""
import json, re, sys
from pathlib import Path

MANUAL = Path(__file__).resolve().parents[2] / "data" / "filings-manual"
NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")

def nums(s):
    return {n.replace(",", "").rstrip(".") for n in NUM.findall(s)}

def main(batch):
    bad = 0
    for key, paras in json.loads(Path(batch).read_text()).items():
        f = MANUAL / (key + ".json")
        d = json.loads(f.read_text())
        head = (MANUAL / "_text" / (key.replace("/", "-") + ".txt")).read_text()[:600]
        known = nums(" ".join(x["value"] + " " + x["label"] + " " + x["phrase"] for x in d["findings"]) + head)
        extra = nums(" ".join(paras)) - known
        if extra or len(paras) != 2 or re.search(r"\b(should|recommend\w*|undervalued|overvalued|attractive|cheap|expensive|bullish|bearish)\b", " ".join(paras), re.I):
            print(f"{key}: refused {sorted(extra)}"); bad += 1; continue
        d["brief"] = paras
        f.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    return bad

if __name__ == "__main__":
    sys.exit(1 if main(sys.argv[1]) else 0)
