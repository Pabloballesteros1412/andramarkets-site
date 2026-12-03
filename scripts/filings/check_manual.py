"""Check hand-written findings offline, against the pages run.py --manual cached.

    python3 scripts/filings/check_manual.py data/filings-manual/INTC/0000050863-26-000011.json

Prints each finding kept or rejected (with the reason) and the count per category.
The same check run.py applies; nothing is written.
"""
import json
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import extract  # noqa: E402

TEXT = HERE.parents[1] / "data" / "filings-manual" / "_text"


def check(path):
    path = Path(path)
    cache = TEXT / f"{path.parent.name}-{path.stem}.pages.json"
    if not cache.exists():
        print(f"{path}: no cached pages at {cache}; run run.py --manual --only {path.parent.name} first")
        return 1
    doc = json.loads(cache.read_text())
    try:
        raw = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        print(f"{path}: not valid JSON: {e}")
        return 1
    missing = [k for k in ("findings", "competitors", "products", "technologies") if k not in raw]
    if missing:
        print(f"{path}: missing keys {missing}")
        return 1
    kept, rejected = extract.verify(raw["findings"], doc["pages"], set(doc["read"]))
    for f in rejected:
        print(f"REJECTED [{f['reason']}] {f.get('value')!r}: {f.get('phrase')!r}")
    c = Counter(f["category"] for f in kept)
    print(f"{path.parent.name} {path.stem}: {len(kept)} kept of {len(raw['findings'])} | "
          + ", ".join(f"{k} {c.get(k, 0)}" for k in extract.CATS))
    return 0 if kept and not [f for f in rejected if f["reason"] != "over the limit"] else 1


if __name__ == "__main__":
    sys.exit(max(check(a) for a in sys.argv[1:]))
