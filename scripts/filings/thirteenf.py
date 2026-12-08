"""A 13F holdings report as pages and findings, without AI.

A 13F-HR is a cover page (primary_doc.xml) and an information table (XML): one row
per security, often several per security when the manager splits it by sub-manager.
Rows are combined by CUSIP and option type, ranked by value, and set out as pages
of 40. The cover lines use the SEC form's own labels.

Findings are computed from the figures (largest holdings, new positions, largest
adds and cuts against the previous report, options) and their phrase is the
security's name and class as filed, so they pass the same literal check as the
others.
"""
import re
import xml.etree.ElementTree as ET

from edgar import archive_url

ROWS_PER_PAGE = 40
MAX_ROWS = 200  # the largest holdings shown; the totals cover the whole table


def strip_ns(root):
    for el in root.iter():
        if isinstance(el.tag, str) and "}" in el.tag:
            el.tag = el.tag.split("}", 1)[1]
    return root


def find_text(root, path, default=""):
    el = root.find(path)
    return (el.text or "").strip() if el is not None and el.text else default


def documents(sec, cik, accession):
    """(cover XML, information table XML) of a 13F filing."""
    idx = sec.json(archive_url(cik, accession, "index.json"))
    names = [i["name"] for i in idx["directory"]["item"]]
    table = next((n for n in names if n.lower().endswith(".xml") and n != "primary_doc.xml"), None)
    if not table:
        raise RuntimeError("no information table")
    cover = strip_ns(ET.fromstring(sec.get(archive_url(cik, accession, "primary_doc.xml"))))
    info = strip_ns(ET.fromstring(sec.get(archive_url(cik, accession, table))))
    return cover, info


def holdings(info):
    """{(cusip, put/call): row} with values in dollars and shares, combined across sub-managers."""
    out = {}
    for t in info.iter("infoTable"):
        key = (find_text(t, "cusip").upper(), find_text(t, "putCall").upper())
        row = out.setdefault(key, {"name": find_text(t, "nameOfIssuer"), "cls": find_text(t, "titleOfClass"),
                                   "cusip": key[0], "pc": key[1], "value": 0, "shares": 0,
                                   "type": find_text(t, "shrsOrPrnAmt/sshPrnamtType") or "SH"})
        row["value"] += int(float(find_text(t, "value", "0") or 0))
        row["shares"] += int(float(find_text(t, "shrsOrPrnAmt/sshPrnamt", "0") or 0))
    return out


def to_dollars(rows):
    """Some managers still file values in thousands. True if these rows were scaled to dollars."""
    plain = [r for r in rows.values() if not r["pc"] and r["type"] == "SH"]
    shares = sum(r["shares"] for r in plain)
    thousands = bool(shares) and sum(r["value"] for r in plain) / shares < 1
    for r in rows.values():
        r["filed"] = r["value"]
        if thousands:
            r["value"] *= 1000
    return thousands


def money(v):
    a = abs(v)
    s = f"${a / 1e9:.1f}B" if a >= 1e9 else f"${a / 1e6:.0f}M" if a >= 1e6 else f"${a / 1e3:.0f}K"
    return s


def row_text(r):
    pc = f" {r['pc']}" if r["pc"] else ""
    return f"{r['name']} {r['cls']}{pc} {r['cusip']} {r.get('filed', r['value']):,} {r['shares']:,} {r['type']}"


def build(sec, fund, filing, previous=None):
    cik, acc = fund["cik"], filing["accession"]
    cover, info = documents(sec, cik, acc)
    rows = holdings(info)
    prev_rows = {}
    if previous:
        try:
            prev_rows = holdings(documents(sec, cik, previous["accession"])[1])
        except Exception:
            prev_rows = {}
    # Values were reported in thousands before 2023, and a few managers still do.
    thousands = to_dollars(rows)
    to_dollars(prev_rows)
    total = sum(r["value"] for r in rows.values())
    ranked = sorted(rows.values(), key=lambda r: -r["value"])
    manager = find_text(cover, "formData/coverPage/filingManager/name") or fund["name"]
    period = find_text(cover, "formData/coverPage/reportCalendarOrQuarter")
    entries = find_text(cover, "formData/summaryPage/tableEntryTotal")
    value_total = find_text(cover, "formData/summaryPage/tableValueTotal")
    city = find_text(cover, "formData/coverPage/filingManager/address/city")
    cover_blocks = [
        {"t": "FORM 13F COVER PAGE", "h": 1},
        {"t": f"Report for the Calendar Year or Quarter Ended: {period}"},
        {"t": f"Name: {manager}"},
        {"t": f"Address: {city}" if city else "Address:"},
        {"t": f"Report Type: {find_text(cover, 'formData/coverPage/reportType')}"},
        {"t": "FORM 13F SUMMARY PAGE", "h": 1},
        {"t": f"Form 13F Information Table Entry Total: {int(entries):,}" if entries.isdigit() else "Form 13F Information Table Entry Total:"},
        {"t": f"Form 13F Information Table Value Total: {int(value_total):,}" if value_total.isdigit() else "Form 13F Information Table Value Total:"},
    ]
    pages = [{"n": 1, "label": "1", "blocks": [dict(b, s="cover", r=0, h=b.get("h", 0)) for b in cover_blocks]}]
    shown = ranked[:MAX_ROWS]
    where = {}
    for k in range(0, len(shown), ROWS_PER_PAGE):
        n = len(pages) + 1
        blocks = [{"t": "INFORMATION TABLE", "h": 1, "r": 0, "s": "table"},
                  {"t": "Name of issuer · Title of class · CUSIP · Value ($) · Shares or principal", "h": 0, "r": 1, "s": "table"}]
        for r in shown[k:k + ROWS_PER_PAGE]:
            where[(r["cusip"], r["pc"])] = (len(pages), len(blocks))
            blocks.append({"t": row_text(r), "h": 0, "r": 1, "s": "table"})
        pages.append({"n": n, "label": str(n), "blocks": blocks})

    findings = []

    def add(r, value, label, cat, kind="neutral"):
        key = (r["cusip"], r["pc"])
        if key not in where or len(findings) >= 25:
            return
        i, j = where[key]
        phrase = f"{r['name']} {r['cls']}" + (f" {r['pc']}" if r["pc"] else "")
        if len(phrase.split()) < 2:
            return
        if any(f["phrase"] == phrase for f in findings):
            return
        findings.append({"value": value, "label": label, "category": cat, "phrase": phrase, "kind": kind,
                         "section": "table", "page": pages[i]["label"]})

    # Cover figures.
    if value_total.isdigit():
        findings.append({"value": money(int(value_total) * (1000 if thousands else 1)),
                         "label": "Value of all the holdings reported" + (", filed in thousands of dollars" if thousands else ""),
                         "category": "capital", "phrase": "Form 13F Information Table Value Total:", "kind": "neutral",
                         "section": "cover", "page": "1", "_value_ok": True})
    if entries.isdigit():
        findings.append({"value": f"{int(entries):,}", "label": "Rows in the information table",
                         "category": "capital", "phrase": "Form 13F Information Table Entry Total:", "kind": "neutral",
                         "section": "cover", "page": "1", "_value_ok": True})
    longs = [r for r in ranked if not r["pc"]]
    for k, r in enumerate(longs[:8]):
        share = 100 * r["value"] / total if total else 0
        add(r, money(r["value"]), f"{'Largest' if k == 0 else 'No. ' + str(k + 1)} holding, {share:.1f}% of the reported value", "stakes")
    if prev_rows:
        new = [r for r in longs if (r["cusip"], r["pc"]) not in prev_rows]
        for r in new[:5]:
            add(r, "NEW", f"New position since the last report, {money(r['value'])}", "stakes", "neutral")
        moves = []
        for r in longs[:MAX_ROWS]:
            p = prev_rows.get((r["cusip"], r["pc"]))
            if p and p["shares"] > 0 and r["type"] == p["type"]:
                moves.append((r["shares"] / p["shares"] - 1, r))
        adds = sorted([m for m in moves if m[0] > 0.05], key=lambda m: -m[0] * m[1]["value"])[:4]
        cuts = sorted([m for m in moves if m[0] < -0.05], key=lambda m: m[0] * m[1]["value"])[:4]
        for ch, r in adds:
            add(r, f"+{ch * 100:.0f}%", f"Shares held up {ch * 100:.0f}% since the last report", "capital", "pos")
        for ch, r in cuts:
            add(r, f"−{abs(ch) * 100:.0f}%", f"Shares held down {abs(ch) * 100:.0f}% since the last report", "risk", "neg")
    for r in [r for r in ranked if r["pc"]][:3]:
        add(r, r["pc"], f"{r['pc'].title()} options on {r['name'].title()}, {money(r['value'])} of underlying", "products")
    meta = {"manager": manager, "period": period, "entries": int(entries) if entries.isdigit() else len(rows),
            "value_total": int(value_total) * (1000 if thousands else 1) if value_total.isdigit() else total}
    return pages, findings, meta
