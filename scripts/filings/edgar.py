"""SEC EDGAR client for the Filing Analyzer.

The SEC asks every automated client for a User-Agent with a contact address and
allows ten requests a second. The contact comes from SEC_CONTACT_EMAIL (the same
secret tools/insiders_data.py uses); requests are spaced to eight a second.
"""
import gzip
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request

RATE = 8.0  # requests a second, under the SEC's ten


def log(msg):
    print(msg, file=sys.stderr, flush=True)


class Edgar:
    def __init__(self, contact=None):
        contact = (contact or os.environ.get("SEC_CONTACT_EMAIL") or "").strip()
        if not contact:
            raise SystemExit("SEC_CONTACT_EMAIL is not set: the SEC refuses clients without a contact address.")
        self.ua = f"AndraMarkets Filing Analyzer {contact}"
        self._lock = threading.Lock()
        self._next = 0.0

    def _wait(self):
        with self._lock:
            now = time.monotonic()
            if now < self._next:
                time.sleep(self._next - now)
            self._next = max(now, self._next) + 1.0 / RATE

    def get(self, url, tries=4):
        for attempt in range(tries):
            self._wait()
            req = urllib.request.Request(url, headers={"User-Agent": self.ua, "Accept-Encoding": "gzip"})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    raw = r.read()
                    if r.headers.get("Content-Encoding") == "gzip":
                        raw = gzip.decompress(raw)
                    return raw
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    raise
                if attempt == tries - 1:
                    raise
                # 403 and 429 are the SEC asking us to slow down.
                time.sleep(2 ** attempt * (5 if e.code in (403, 429) else 1))
            except (urllib.error.URLError, TimeoutError):
                if attempt == tries - 1:
                    raise
                time.sleep(2 ** attempt)

    def json(self, url):
        return json.loads(self.get(url))

    def submissions(self, cik):
        return self.json(f"https://data.sec.gov/submissions/CIK{int(cik):010d}.json")


def archive_url(cik, accession, name=""):
    return f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{name}"


def recent_filings(sub, forms):
    """The filings of the given forms in the submissions JSON, newest first."""
    r = sub["filings"]["recent"]
    out = []
    for i, form in enumerate(r["form"]):
        if form in forms:
            out.append({"form": form, "accession": r["accessionNumber"][i], "period": r["reportDate"][i],
                        "filed": r["filingDate"][i], "doc": r["primaryDocument"][i]})
    return out
