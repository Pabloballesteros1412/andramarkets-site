#!/usr/bin/env python3
"""Fetch what the Market Map's Now shows: earthquakes, storms and volcanoes.

Run by .github/workflows/hedgefund-data.yml every half hour. Writes .cache/hf/events.json
(schema "andra.events/1", Actions cache, never committed or published as it is):

    quakes    magnitude 5 or more in the last seven days (USGS, public domain)
    storms    open tropical and severe storms with a position in the last three days, and
              volcanoes with a report in the last fourteen (NASA EONET)

Each source keeps its last good copy with its own date; tools/page_market_map.py leaves out one
older than a day. "r" is the distance in km within which the page and the alerts look for places.

    python3 tools/events_data.py
"""
import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dashboard_data import get, log  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "hf" / "events.json"
SCHEMA = "andra.events/1"
USGS = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson"
EONET = "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&category=severeStorms,volcanoes"
KNOT = 1.852


def ms(iso):
    return int(dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


def place(p):
    lon, lat = float(p[0]), float(p[1])
    if not (-180 <= lon <= 180 and -90 <= lat <= 90):
        raise ValueError(f"not a place: {p}")
    return [round(lon, 3), round(lat, 3)]


def quakes(raw, now):
    out = []
    for f in json.loads(raw)["features"]:
        a, m = f["properties"], f["properties"].get("mag")
        if m is None or m < 5 or a.get("type") != "earthquake" or now - a["time"] > 7 * 864e5:
            continue
        out.append({"id": f"q:{f['id']}", "k": "quake", "n": f"M{m:.1f}", "w": a.get("place") or "", "t": a["time"], "m": round(m, 1),
                    "p": place(f["geometry"]["coordinates"]), "z": round(f["geometry"]["coordinates"][2]), "r": 300 if m >= 7 else 200 if m >= 6 else 100})
    return out


def storms(raw, now):
    out = []
    for e in json.loads(raw)["events"]:
        points = [g for g in e["geometry"] if g.get("type") == "Point"]
        if not points:
            continue
        last, storm = points[-1], e["categories"][0]["id"] == "severeStorms"
        t = ms(last["date"])
        if now - t > (3 if storm else 14) * 864e5:
            continue
        name, _, where = e["title"].partition(", ")
        v = {"id": f"e:{e['id']}", "k": "storm" if storm else "volc", "n": name, "w": where, "t": t, "p": place(last["coordinates"]), "r": 300 if storm else 100}
        if storm:
            v["tr"] = [place(g["coordinates"]) for g in points]
            if last.get("magnitudeValue") and last.get("magnitudeUnit") == "kts":
                v["m"] = round(last["magnitudeValue"] * KNOT)
        out.append(v)
    return out


def main():
    try:
        out = json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        out = {}
    out["schema"] = SCHEMA
    now = dt.datetime.now(dt.timezone.utc)
    for key, url, read in (("quakes", USGS, quakes), ("storms", EONET, storms)):
        try:
            v = read(get(url), now.timestamp() * 1000)
            out[key] = {"fetched": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "events": v}
            log(f"{key}: {len(v)}")
        except Exception as e:  # noqa: BLE001
            log(f"{key} failed, keeping the last copy: {type(e).__name__}: {e}", "warning")
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
