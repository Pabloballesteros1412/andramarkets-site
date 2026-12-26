#!/usr/bin/env python3
"""Tell the Edge Function map-alerts what is happening, for the readers who follow a place on the Market Map.

Run by .github/workflows/hedgefund-data.yml after its figures are fetched. Sends the earthquakes, storms and volcanoes of
.cache/hf/events.json fetched in the last three hours, and the chokepoints whose ships a day fell by a fifth or more in the
last week PortWatch has against the week before. The function (supabase/functions/map-alerts/) tells each reader each thing
once. Without the secret MAP_ALERTS_KEY it does nothing, so no email leaves until the owner sets it.

    python3 tools/map_alerts.py [--dry-run]
"""
import datetime as dt
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HF = ROOT / ".cache" / "hf"
URL = os.environ.get("SUPABASE_URL", "").strip() or "https://dykflnzntjqfrkiickfl.supabase.co"
FALL = .8
OLD = dt.timedelta(days=21)  # PortWatch runs about a week late; anything older is not news


def load(name):
    try:
        return json.loads((HF / name).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def events(copy, now):
    out = []
    for part in ("quakes", "storms"):
        p = copy.get(part) or {}
        try:
            at = dt.datetime.strptime(p["fetched"], "%Y-%m-%dT%H:%M:%SZ")
        except (KeyError, ValueError):
            continue
        if now - at < dt.timedelta(hours=3):
            out += [{k: e[k] for k in ("id", "k", "n", "m", "p", "r") if k in e} for e in p["events"]]
    return out


def falls(portwatch, now):
    """Chokepoints down a fifth on the week; the id carries the ISO fortnight, so one that keeps falling is told every two weeks."""
    out = []
    if not portwatch.get("last"):
        return out
    last = dt.date.fromisoformat(portwatch["last"])
    if now.date() - last > OLD:
        return out
    for c in portwatch["chokepoints"]:
        v = c["total"][-14:]
        if len(v) < 14 or any(x is None for x in v):
            continue
        before, week = sum(v[:7]) / 7, sum(v[7:]) / 7
        # Under five ships a day a week is too few to say anything.
        if before >= 5 and week <= before * FALL:
            slug = re.sub(r"[^a-z]+", "-", c["name"].lower()).strip("-")
            out.append({"id": f"fall:{slug}:{last.toordinal() // 14}", "day": last.isoformat(), "p": [c["lon"], c["lat"]], "now": round(week, 1), "before": round(before, 1)})
    return out


def main():
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    body = {"action": "run", "events": events(load("events.json"), now), "straits": falls(load("ships.json").get("portwatch") or {}, now)}
    print(f"{len(body['events'])} events, {len(body['straits'])} chokepoints down a fifth")
    key = os.environ.get("MAP_ALERTS_KEY", "").strip()
    if "--dry-run" in sys.argv:
        print(json.dumps(body["straits"], indent=1))
        return 0
    if not key:
        print("MAP_ALERTS_KEY is not set: no alert sent")
        return 0
    req = urllib.request.Request(f"{URL}/functions/v1/map-alerts", data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "x-alerts-key": key})
    with urllib.request.urlopen(req, timeout=120) as r:
        out = json.loads(r.read(10000))
    print(f"sent {out.get('sent')}, failed {out.get('failed')}")
    return 0 if out.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
