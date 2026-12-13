#!/usr/bin/env python3
"""Sync the Filing Analyzer's data between data/filings/ and the private Supabase
Storage bucket "filings".

The analyzer's data lives in the bucket, not the public repo (moved 13 Dec 2026).
The weekly reader (run.py) still writes to data/filings/ in its checkout; this
script carries the current index down before a run and the results back up after,
so nothing of the analyzer's data is committed to the public repo.

  bucket_sync.py pull-index   download index.json from the bucket, so run.py knows
                              which filings are already read and reads only new ones
  bucket_sync.py push         upload every index.json and TICKER/accession.json under
                              data/filings/ to the bucket (upsert); universe.json and
                              anything the analyzer never serves are left out

Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment. Stdlib only.
"""
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "filings"
BUCKET = "filings"
# The files the analyzer serves (the same shape its Edge Function accepts).
FILE = re.compile(r"^(index\.json|[A-Z0-9][A-Z0-9.-]{0,11}/[0-9]{10}-[0-9]{2}-[0-9]{6}\.json)$")


def cfg():
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        sys.exit("bucket_sync: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY")
    return url, key


def _req(method, url, key, data=None):
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header("Authorization", "Bearer " + key)
    r.add_header("apikey", key)
    if data is not None:
        r.add_header("Content-Type", "application/json")
        r.add_header("x-upsert", "true")
    return urllib.request.urlopen(r, timeout=60)


def pull_index():
    url, key = cfg()
    try:
        body = _req("GET", f"{url}/storage/v1/object/{BUCKET}/index.json", key).read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print("bucket_sync: no index.json in the bucket yet (first run); reading all")
            return
        raise
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "index.json").write_bytes(body)
    print(f"bucket_sync: pulled index.json ({len(body)} bytes)")


def push():
    url, key = cfg()
    n = 0
    for p in sorted(OUT.rglob("*.json")):
        rel = p.relative_to(OUT).as_posix()
        if not FILE.match(rel):
            continue
        _req("POST", f"{url}/storage/v1/object/{BUCKET}/{rel}", key, data=p.read_bytes())
        n += 1
    print(f"bucket_sync: pushed {n} files to the bucket")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "pull-index":
        pull_index()
    elif cmd == "push":
        push()
    else:
        sys.exit("usage: bucket_sync.py pull-index|push")
