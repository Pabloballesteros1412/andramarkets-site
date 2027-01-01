#!/usr/bin/env python3
"""Fetch where the Market Map's cameras are: public cameras that cost nothing to show.

Run by .github/workflows/hedgefund-data.yml. Writes .cache/hf/cams.json (schema "andra.cams/1",
Actions cache, never committed or published as it is). Only the list is kept: where each camera is,
its name and the reference its picture is asked by. The pictures themselves are never copied; the
reader's browser asks each source for them, or plays the source's own player.

    tfl     Transport for London's JamCams (Open Government Licence), a picture and a ten-second film
    nyc     New York City DOT traffic cameras
    ca      Caltrans CCTV, the twelve districts of California
    wa      Washington State DOT
    hk      Hong Kong Transport Department traffic snapshots (data.gov.hk)
    sg      Singapore LTA traffic images (data.gov.sg); its pictures change address, so the page asks
    fi      Finland's road weather cameras (Fintraffic Digitraffic, CC BY 4.0)
    nz      New Zealand Transport Agency
    yt      Live streams on YouTube placed by hand in data/market-map/cams.json; one YouTube no
            longer has, or that may not be embedded, is left out
    windy   Windy's webcams, with WINDY_API_KEY (free): the page plays Windy's own player, as its
            free terms ask. At most 1,050 cameras a country on the free plan.

Each source keeps its last good copy with its own date and is asked again only when that copy is
older than its row in EVERY says. Rows are [lon, lat, name, reference] and whatever the source adds.

    python3 tools/cams_data.py            # every source that is due
    python3 tools/cams_data.py tfl yt     # these, now
"""
import datetime as dt
import gzip
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dashboard_data import get, log  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "hf" / "cams.json"
HAND = ROOT / "data" / "market-map" / "cams.json"
SCHEMA = "andra.cams/1"
BIG = 24 * 1024 * 1024
WINDY = "https://api.windy.com/webcams/api/v3/"
WINDY_PAGE, WINDY_LAST, WINDY_CALLS, WINDY_SECONDS = 50, 1000, 4000, 20 * 60
# Hours a copy stands before its source is asked again.
EVERY = {"tfl": 24, "nyc": 24, "ca": 24, "wa": 24, "hk": 24 * 7, "sg": 24, "fi": 24, "nz": 24, "yt": 6, "windy": 24 * 7}


def row(lon, lat, name, ref, *more):
    lon, lat = float(lon), float(lat)
    if not (-180 <= lon <= 180 and -90 <= lat <= 90) or (abs(lon) < 1e-6 and abs(lat) < 1e-6):
        raise ValueError("not a place")
    name = re.sub(r"\s+", " ", str(name or "")).strip()[:90]
    if not name or not ref:
        raise ValueError("no name")
    return [round(lon, 4), round(lat, 4), name, str(ref), *more]


def rows(items, read):
    """Every item read() makes a row of; one it cannot read is left out."""
    out = []
    for it in items:
        try:
            v = read(it)
        except (KeyError, TypeError, ValueError, AttributeError, IndexError):
            continue
        if v:
            out.append(v)
    return out


def tfl():
    def read(c):
        p = {a["key"]: a["value"] for a in c["additionalProperties"]}
        if p.get("available") != "true":
            return None
        m = re.fullmatch(r"https://s3-eu-west-1\.amazonaws\.com/jamcams\.tfl\.gov\.uk/([\w.]+)\.jpg", p["imageUrl"])
        return row(c["lon"], c["lat"], c["commonName"], m.group(1))
    return rows(json.loads(get("https://api.tfl.gov.uk/Place/Type/JamCam", limit=BIG)), read)


def nyc():
    def read(c):
        if c.get("isOnline") != "true" or not re.fullmatch(r"[0-9a-f-]{36}", c["id"]):
            return None
        return row(c["longitude"], c["latitude"], c["name"], c["id"])
    return rows(json.loads(get("https://webcams.nyctmc.org/api/cameras", limit=BIG)), read)


def ca():
    out = []
    for d in range(1, 13):
        def read(c, d=d):
            c = c["cctv"]
            if c["inService"] != "true":
                return None
            m = re.fullmatch(rf"https://cwwp2\.dot\.ca\.gov/data/d{d}/cctv/image/([\w-]+)/\1\.jpg", c["imageData"]["static"]["currentImageURL"])
            w = c["location"]
            return row(w["longitude"], w["latitude"], f'{w["locationName"]}, {w["nearbyPlace"]}' if w.get("nearbyPlace") else w["locationName"], f"{d}/{m.group(1)}")
        try:
            out += rows(json.loads(get(f"https://cwwp2.dot.ca.gov/data/d{d}/cctv/cctvStatusD{d:02d}.json", limit=BIG))["data"], read)
        except Exception as e:  # noqa: BLE001
            log(f"ca: district {d} left out: {type(e).__name__}: {e}", "warning")
    if not out:
        raise ValueError("no district answered")
    return out


def wa():
    base = ("https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/0/query"
            "?where=1%3D1&outFields=CameraTitle,ImageURL&outSR=4326&orderByFields=OBJECTID&f=json&resultRecordCount=1000&resultOffset=")

    def read(f):
        m = re.fullmatch(r"https://images\.wsdot\.wa\.gov/([\w./-]+\.jpg)", f["attributes"]["ImageURL"])
        return row(f["geometry"]["x"], f["geometry"]["y"], f["attributes"]["CameraTitle"], m.group(1))
    out, at = [], 0
    while at < 20000:
        page = json.loads(get(base + str(at), limit=BIG))
        feats = page.get("features") or []
        out += rows(feats, read)
        at += len(feats)
        if not feats or not page.get("exceededTransferLimit"):
            break
    return out


def hk():
    def read(c):
        key = c.findtext("key")
        if not re.fullmatch(r"\w+", key) or c.findtext("url") != f"https://tdcctv.data.one.gov.hk/{key}.JPG":
            return None
        return row(c.findtext("longitude"), c.findtext("latitude"), re.sub(r"\s*\[\w+\]$", "", c.findtext("description")), key)
    return rows(ET.fromstring(get("https://static.data.gov.hk/td/traffic-snapshot-images/code/Traffic_Camera_Locations_En.xml", limit=BIG)).iter("image"), read)


def sg():
    def read(c):
        return row(c["location"]["longitude"], c["location"]["latitude"], f'Camera {c["camera_id"]}', c["camera_id"])
    return rows(json.loads(get("https://api.data.gov.sg/v1/transport/traffic-images"))["items"][0]["cameras"], read)


def fi():
    # Digitraffic answers only a request that takes gzip.
    def read(f):
        p = f["properties"]
        views = [v["id"] for v in p["presets"] if v.get("inCollection") and re.fullmatch(r"C\d+", v["id"])]
        if p.get("collectionStatus") != "GATHERING" or not views:
            return None
        return row(f["geometry"]["coordinates"][0], f["geometry"]["coordinates"][1], p["name"].replace("_", " "), ".".join(views))
    return rows(json.loads(gzip.decompress(get("https://tie.digitraffic.fi/api/weathercam/v1/stations", {"Accept-Encoding": "gzip", "Digitraffic-User": "andramarkets.com"}, limit=BIG)))["features"], read)


def nz():
    def read(c):
        if c.findtext("offline") == "true" or c.findtext("underMaintenance") == "true" or not re.fullmatch(r"\d+", c.findtext("id")):
            return None
        return row(c.findtext("longitude"), c.findtext("latitude"), f'{c.findtext("name")}: {c.findtext("description")}' if c.findtext("name") else c.findtext("description"), c.findtext("id"))
    return rows(ET.fromstring(get("https://trafficnz.info/service/traffic/rest/4/cameras/all", limit=BIG)).findall("camera"), read)


def hand():
    return hashlib.sha1(HAND.read_bytes()).hexdigest()[:12]


def yt():
    """The streams placed by hand that YouTube still has and lets other pages play."""
    out = []
    for c in json.loads(HAND.read_text(encoding="utf-8"))["yt"]:
        vid = c["id"]
        if not re.fullmatch(r"[\w-]{11}", vid):
            continue
        try:
            get("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(f"https://www.youtube.com/watch?v={vid}", safe=""))
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 404):  # gone, private, or not to be embedded
                log(f"yt: {vid} ({c['n']}) left out: HTTP {e.code}", "warning")
                continue
        except Exception:  # noqa: BLE001  a check that could not be made keeps the stream
            pass
        out.append(row(c["p"][0], c["p"][1], c["n"], vid, c["k"], c["by"]))
        time.sleep(0.15)
    return out


def windy():
    key = os.environ.get("WINDY_API_KEY", "").strip()
    if not key:
        raise LookupError("no WINDY_API_KEY")
    calls, t0, seen = [0], time.monotonic(), {}

    def ask(path):
        if calls[0] >= WINDY_CALLS or time.monotonic() - t0 > WINDY_SECONDS:
            raise TimeoutError("the run's share of calls is spent")
        calls[0] += 1
        time.sleep(0.12)
        return json.loads(get(WINDY + path, {"x-windy-api-key": key}, limit=BIG))

    def read(c):
        if c.get("status") != "active":
            return None
        w = c["location"]
        live = 1 if (c.get("player") or {}).get("live") else 0
        return row(w["longitude"], w["latitude"], c["title"], int(c["webcamId"]), live)

    def sweep(query):
        """Every camera of the query the free plan lets be listed; its total."""
        at, total = 0, None
        while at <= WINDY_LAST and (total is None or at < total):
            page = ask(f"webcams?{query}&limit={WINDY_PAGE}&offset={at}&include=location,player")
            total = int(page.get("total") or 0)
            got = page.get("webcams") or []
            for v in rows(got, read):
                seen[v[3]] = v
            if not got:
                break
            at += WINDY_PAGE
        return total or 0

    regions = {}
    for r in ask("regions"):
        regions.setdefault(str(r.get("code", "")).split(".")[0], []).append(r["code"])
    done = True
    try:
        for c in sorted(x["code"] for x in ask("countries")):
            # A country with more than the plan lists at once is asked region by region.
            if sweep(f"countries={c}") > WINDY_LAST + WINDY_PAGE:
                for r in sorted(regions.get(c, [])):
                    sweep(f"regions={r}")
    except TimeoutError as e:
        done = False
        log(f"windy: stopped early with {len(seen)} cameras: {e}", "warning")
    if not seen:
        raise ValueError("no camera read")
    return list(seen.values()), done


SOURCES = {"tfl": tfl, "nyc": nyc, "ca": ca, "wa": wa, "hk": hk, "sg": sg, "fi": fi, "nz": nz, "yt": yt, "windy": windy}


def main(only):
    try:
        out = json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        out = {}
    if out.get("schema") != SCHEMA:
        out = {"schema": SCHEMA, "src": {}}
    now = dt.datetime.now(dt.timezone.utc)
    for key, read in SOURCES.items():
        had = out["src"].get(key)
        if only and key not in only:
            continue
        if not only and had:
            age = now - dt.datetime.strptime(had["fetched"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
            if age < dt.timedelta(hours=EVERY[key]) and not (key == "yt" and had.get("hand") != hand()):
                continue
        try:
            got = read()
            cams, whole = got if isinstance(got, tuple) else (got, True)
            # A list cut short, or one that lost more than half of itself, does not replace a fuller one.
            if had and len(cams) < len(had["cams"]) * (0.5 if whole else 1):
                raise ValueError(f"only {len(cams)} of {len(had['cams'])}")
            out["src"][key] = {"fetched": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "cams": sorted(cams, key=lambda v: (v[3], v[0]))}
            if key == "yt":
                out["src"][key]["hand"] = hand()
            log(f"{key}: {len(cams)}")
        except LookupError as e:
            log(f"{key}: skipped, {e}")
        except Exception as e:  # noqa: BLE001
            log(f"{key} failed, keeping the last copy: {type(e).__name__}: {e}", "warning")
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    log(f"cameras: {sum(len(s['cams']) for s in out['src'].values())} in {len(out['src'])} sources")
    return 0


if __name__ == "__main__":
    sys.exit(main(set(sys.argv[1:]) & set(SOURCES)))
