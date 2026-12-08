"""The Filing Analyzer's data: new filings from EDGAR, read, checked and written as JSON.

    python3 scripts/filings/run.py                 # every company and manager, new filings only
    python3 scripts/filings/run.py --only INTC     # one or a few tickers (comma-separated)
    python3 scripts/filings/run.py --dry-run       # read and parse, no Claude call, nothing written
    python3 scripts/filings/run.py --manual --only INTC   # findings written by hand, no API call

Manual mode (--manual) reads the findings from data/filings-manual/{TICKER}/{accession}.json
instead of calling the API. For a filing with no such file yet it writes the text to read,
with the instructions, to data/filings-manual/_text/{TICKER}-{accession}.txt and skips it.
Manual findings pass the same literal check as the API's.

Writes data/filings/index.json and data/filings/{TICKER}/{accession}.json. A filing
whose accession number is already in the index is skipped; when a newer filing of
the same form arrives, the older file is removed.

Needs SEC_CONTACT_EMAIL, and ANTHROPIC_API_KEY for the companies' findings (13F
findings are computed without it).
"""
import argparse
import datetime as dt
import json
import os
import sys
import threading
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
ROOT = HERE.parents[1]
OUT = ROOT / "data" / "filings"
MANUAL = ROOT / "data" / "filings-manual"

import extract  # noqa: E402
import keywords  # noqa: E402
import parse  # noqa: E402
import thirteenf  # noqa: E402
from edgar import Edgar, archive_url, log, recent_filings  # noqa: E402

ANNUAL = ("10-K", "20-F")
STALE_13F_DAYS = 270
MIN_WORDS = 3000  # fewer words than this in the recognised sections: they were not recognised well
LOCK = threading.Lock()
FULL = False  # --full: read and store the whole report (set in main)


def load_index():
    f = OUT / "index.json"
    return json.loads(f.read_text()) if f.exists() else {"updated": None, "entities": []}


def save_index(index):
    index["updated"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    index["entities"].sort(key=lambda e: (e["kind"] != "company", e.get("rank") or 999, e["name"]))
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":"), ensure_ascii=False) + "\n")


def counts(findings):
    c = {k: 0 for k in extract.CATS}
    for f in findings:
        c[f["category"]] += 1
    return c


def keep_pages(pages, findings, base=None, full=False):
    """The pages stored: every page of a full report, else only the pages with findings
    (finding positions move with them). Pictures link to the filing's own copy at the SEC."""
    used = list(range(len(pages))) if full else sorted({f["at"][0] for f in findings})
    remap = {old: new for new, old in enumerate(used)}
    for f in findings:
        f["at"][0] = remap[f["at"][0]]
    out = []
    for old in used:
        p = pages[old]
        blocks = []
        for b in p["blocks"]:
            nb = {"t": b["t"], "s": b["s"]}
            if b.get("h"):
                nb["h"] = 1
            if b.get("r"):
                nb["r"] = 1
            if b.get("k"):
                nb["k"] = b["k"]
            if b.get("img"):
                src = b["img"]
                nb["img"] = src if src.startswith(("http://", "https://")) or not base else base + src.lstrip("./")
                if b.get("iw") and b.get("ih"):
                    nb["iw"], nb["ih"] = b["iw"], b["ih"]
            blocks.append(nb)
        out.append({"n": p["n"], "label": p["label"], "blocks": blocks})
    return out


def pick_filings(sub):
    """The latest annual report, and the latest 10-Q when it is newer."""
    annual = recent_filings(sub, ANNUAL)
    quarterly = recent_filings(sub, ("10-Q",))
    out = annual[:1]
    if quarterly and (not annual or quarterly[0]["period"] > annual[0]["period"]):
        out.append(quarterly[0])
    return out


def manual_findings(ent, filing, text, pages, read):
    """Findings written by hand for this filing, or None after writing the text to read."""
    f = MANUAL / ent["ticker"] / f"{filing['accession']}.json"
    if f.exists():
        return json.loads(f.read_text())
    (MANUAL / "_text").mkdir(parents=True, exist_ok=True)
    head = extract.PROMPT.split("<filing>")[0].format(
        name=ent["name"], ticker=ent["ticker"], form=filing["form"], period=filing["period"], lo=18, hi=30, text="")
    out = MANUAL / "_text" / f"{ent['ticker']}-{filing['accession']}.txt"
    # The parsed pages, so check_manual.py can verify the findings without the SEC.
    out.with_suffix(".pages.json").write_text(json.dumps({"pages": pages, "read": sorted(read)}))
    out.write_text(head + "Write the answer, as JSON in the schema below, to " + str(f.relative_to(ROOT)) + "\n\n"
                   + json.dumps(extract.SCHEMA) + "\n\n<filing>\n" + text + "\n</filing>\n")
    log(f"{ent['ticker']} {filing['form']} {filing['accession']}: no manual findings yet; text to read in "
        f"{out.relative_to(ROOT)} ({len(text.split()):,} words)")
    return None


def process_company(sec, ent, filing, dry_run=False, manual=False):
    form = parse.base_form(filing["form"])
    html = sec.get(archive_url(ent["cik"], filing["accession"], filing["doc"]))
    doc = parse.parse(html, form)
    pages = doc["pages"]
    read = set(parse.READ[form])
    found = {b["s"] for p in pages for b in p["blocks"]}
    if FULL:
        read = set(found)  # the whole report, financial statements included
    note = None
    in_read = sum(len(b["t"].split()) for p in pages for b in p["blocks"] if b["s"] in read)
    if not read & found or in_read < MIN_WORDS:
        # The sections were not recognised: read everything but the financial statements.
        read = found - {"8", "I.1", "18", "19"}
        note = "sections not recognised; read the whole report"
        if not read - {""}:
            read = {""}
    text, cut = extract.filing_text(pages, read, cap=10 ** 9 if FULL else extract.SECTION_CAP)
    words = len(text.split())
    if cut:
        note = ((note + "; ") if note else "") + "read the first {:,} words of {}".format(
            extract.SECTION_CAP, ", ".join(parse.item_label(k) for k in cut))
    if dry_run:
        log(f"DRY {ent['ticker']} {filing['form']} {filing['accession']}: {len(pages)} pages, "
            f"read {sorted(read & found) if not note or 'recognised' not in note else 'ALL'}, {words:,} words"
            + (f" ({note})" if note else ""))
        return None
    if manual:
        raw = manual_findings(ent, filing, text, pages, read)
        if raw is None:
            return None
        usage = {"model": "manual"}
    else:
        raw, usage = extract.ask_claude(ent["name"], ent["ticker"], filing["form"], filing["period"], text)
    findings, rejected = extract.verify(raw["findings"], pages, read)
    for r in rejected:
        log(f"  rejected [{r['reason']}] {r.get('value')!r}: {r.get('phrase')!r}")
    if len(findings) < 12:
        log(f"{ent['ticker']} {filing['accession']}: only {len(findings)} findings passed the check", )
    if not findings:
        raise RuntimeError("no finding passed the literal check")
    keywords.tag_blocks([b for p in pages for b in p["blocks"]], raw)
    return {
        "pages_total": len(pages), "sections": {k: parse.TITLES[form].get(k, v) for k, v in doc["sections"].items() if k in read},
        "pages": keep_pages(pages, findings, archive_url(ent["cik"], filing["accession"], ""), FULL),
        "findings": findings, "full": FULL,
        "rejected": len(rejected), "candidates": len(raw["findings"]), "words_read": words,
        "usage": usage, "note": note,
        # Two paragraphs for the PDF summary, written with the findings (add_brief.py checks them).
        "brief": raw.get("brief") or [],
    }


def fund_brief(ent, filing):
    """The two paragraphs written for this 13F with add_brief.py, if any."""
    f = MANUAL / ent["ticker"] / f"{filing['accession']}.json"
    return json.loads(f.read_text()).get("brief", []) if f.exists() else []


def process_fund(sec, ent, filing, previous):
    pages, cands, meta = thirteenf.build(sec, ent, filing, previous)
    findings, rejected = extract.verify(cands, pages, check_value=False)
    keywords.tag_blocks([b for p in pages for b in p["blocks"]], {})
    return {"pages_total": len(pages), "sections": {"cover": "Cover and summary page", "table": "Information table"},
            "pages": keep_pages(pages, findings), "findings": findings, "rejected": len(rejected),
            "candidates": len(cands), "manager": meta, "usage": None, "note": None,
            "brief": fund_brief(ent, filing),
            "compared_with": previous["accession"] if previous else None}


def write(index, ent, filing, result, form):
    folder = OUT / ent["ticker"]
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{filing['accession']}.json"
    record = {
        "ticker": ent["ticker"], "name": ent["name"], "cik": ent["cik"], "kind": ent["kind"], "form": filing["form"],
        "period": filing["period"], "filed": filing["filed"], "accession": filing["accession"],
        "url": archive_url(ent["cik"], filing["accession"], filing["doc"]),
        "index_url": archive_url(ent["cik"], filing["accession"], f"{filing['accession']}-index.htm"),
        "extracted": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d"),
        **result,
    }
    (folder / name).write_text(json.dumps(record, separators=(",", ":"), ensure_ascii=False) + "\n")
    with LOCK:
        e = next((x for x in index["entities"] if x["ticker"] == ent["ticker"]), None)
        if e is None:
            e = {k: ent[k] for k in ("ticker", "name", "cik", "kind", "group") if k in ent}
            index["entities"].append(e)
        e.update({k: ent[k] for k in ("name", "rank") if k in ent})
        kept = []
        for old in e.get("filings", []):
            if old["accession"] == filing["accession"]:
                continue
            if parse_family(old["form"]) == parse_family(filing["form"]):
                (folder / old["file"].split("/")[-1]).unlink(missing_ok=True)  # replaced by the newer one
                continue
            kept.append(old)
        kept.append({"form": filing["form"], "period": filing["period"], "filed": filing["filed"],
                     "accession": filing["accession"], "file": f"{ent['ticker']}/{name}",
                     "findings": len(result["findings"]), "counts": counts(result["findings"])})
        e["filings"] = sorted(kept, key=lambda f: f["period"], reverse=True)
        save_index(index)


def parse_family(form):
    return "13F" if form.startswith("13F") else "annual" if form.startswith(ANNUAL) else "quarterly"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="comma-separated tickers (F<cik> for a manager)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--manual", action="store_true", help="findings from data/filings-manual, no API call")
    ap.add_argument("--full", action="store_true", help="read and store the whole report, statements and charts")
    ap.add_argument("--force", action="store_true", help="read filings already in the index again")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--no-funds", action="store_true")
    ap.add_argument("--no-companies", action="store_true")
    ap.add_argument("--limit", type=int, default=0, help="at most this many new filings (0: all)")
    args = ap.parse_args()
    global FULL
    FULL = args.full

    universe = json.loads((OUT / "universe.json").read_text())
    ents = ([] if args.no_companies else universe["companies"]) + ([] if args.no_funds else universe["funds"])
    if args.only:
        want = {t.strip().upper() for t in args.only.split(",")}
        ents = [e for e in ents if e["ticker"].upper() in want]
    index = load_index()
    done = {f["accession"] for e in index["entities"] for f in e.get("filings", [])}
    sec = Edgar()

    jobs = []
    today = dt.date.today()
    for ent in ents:
        try:
            sub = sec.submissions(ent["cik"])
        except Exception as e:
            log(f"{ent['ticker']}: submissions failed: {e}")
            continue
        if ent["kind"] == "fund":
            hr = recent_filings(sub, ("13F-HR",))
            if not hr:
                continue
            if (today - dt.date.fromisoformat(hr[0]["period"])).days > STALE_13F_DAYS:
                log(f"{ent['ticker']} {ent['name']}: last 13F is for {hr[0]['period']}, skipped as stale")
                continue
            prev = next((h for h in hr[1:] if h["period"] < hr[0]["period"]), None)
            if args.force or hr[0]["accession"] not in done:
                jobs.append((ent, hr[0], prev))
        else:
            for f in pick_filings(sub):
                if args.force or f["accession"] not in done:
                    jobs.append((ent, f, None))
    if args.limit:
        jobs = jobs[:args.limit]
    if not args.dry_run and not args.manual and not os.environ.get("ANTHROPIC_API_KEY") and any(e["kind"] == "company" for e, _, _ in jobs):
        log("ANTHROPIC_API_KEY is not set: company filings are skipped (13F reports need no key). "
            "Add it as a repository secret to read them.")
        jobs = [j for j in jobs if j[0]["kind"] == "fund"]
    log(f"{len(jobs)} new filings to read")

    def one(job):
        ent, filing, prev = job
        if ent["kind"] == "fund":
            if args.dry_run:
                log(f"{ent['ticker']} 13F {filing['accession']} period {filing['period']}")
                return
            result = process_fund(sec, ent, filing, prev)
        else:
            result = process_company(sec, ent, filing, args.dry_run, args.manual)
            if result is None:
                return
        write(index, ent, filing, result, filing["form"])
        log(f"{ent['ticker']} {filing['form']} {filing['accession']}: {len(result['findings'])} findings kept "
            f"of {result['candidates']}")

    failed = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {pool.submit(one, j): j for j in jobs}
        for fut in as_completed(futures):
            ent, filing, _ = futures[fut]
            try:
                fut.result()
            except Exception as e:
                failed += 1
                log(f"{ent['ticker']} {filing['form']} {filing['accession']}: FAILED {type(e).__name__}: {e}")
                traceback.print_exc(file=sys.stderr)
    if not args.dry_run:
        save_index(index)
    log(f"done: {len(jobs) - failed} read, {failed} failed")
    return 1 if failed and failed == len(jobs) else 0


if __name__ == "__main__":
    sys.exit(main())
