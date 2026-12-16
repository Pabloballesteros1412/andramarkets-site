#!/usr/bin/env python3
"""Builds what the MCP server (worker-mcp/) serves: worker-mcp/assets/index.json, one entry for every
document of the Research Library, and worker-mcp/assets/doc/<id>.txt, the text of each one.

The documents are the same ones the galaxy shows (tools/build_site.py, universe_docs): the library's
reports (text read from their PDF with pdftotext, else pypdf), every filing the Filing Analyzer has read
(its brief and findings, not the filing itself, which stays at the SEC) and every published close note.
Run by .github/workflows/mcp-api.yml before it deploys the Worker; nothing it writes is committed.
"""
import collections
import datetime as dt
import json
import math
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "worker-mcp" / "assets"
SITE = "https://andramarkets.com/"
STOP = set("""a about above after again against all also am an and any are as at be because been before being below between both but by can
could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its just
more most my no nor not now of off on once only or other our out over own same she should so some such than that the their them then there
these they this those through to too under until up very was we were what when where which while who whom why will with would you your
said says per cent percent year years quarter month week day new one two three first last may might must""".split())


def words(text):
    return [w for w in re.findall(r"[a-z][a-z0-9&'-]{2,}", text.lower()) if w not in STOP]


def pdf_text(path):
    if shutil.which("pdftotext"):
        out = subprocess.run(["pdftotext", "-enc", "UTF-8", str(path), "-"], capture_output=True, timeout=120)
        if out.returncode == 0:
            return out.stdout.decode("utf-8", "replace")
    from pypdf import PdfReader
    return "\n\n".join((p.extract_text() or "") for p in PdfReader(str(path)).pages)


def tidy(text):
    text = text.replace("\f", "\n\n").replace("\r", "")
    text = re.sub(r"[ \t]+\n", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def day(iso):
    d = dt.date.fromisoformat(iso)
    return f"{d.day} {d:%B %Y}"


def reports():
    f = DATA / "reports" / "index.json"
    for r in (json.loads(f.read_text(encoding="utf-8")).get("reports", []) if f.exists() else []):
        pdf = DATA / "reports" / "pdf" / f"{r['slug']}.pdf"
        if r.get("published") is False or not pdf.exists():
            continue
        weekly = r.get("type") == "weekly"
        yield {"id": r["slug"], "kind": "weekly" if weekly else "research", "title": r["title"], "date": r["date"],
               "summary": r.get("summary", ""), "tags": r.get("tags", []), "url": f"{SITE}research/pdf/{r['slug']}.pdf",
               "meta": f"{r['pages']} pages, PDF" if r.get("pages") else "PDF"}, tidy(pdf_text(pdf))


def filings():
    f = DATA / "filings" / "index.json"
    for e in (json.loads(f.read_text(encoding="utf-8")).get("entities", []) if f.exists() else []):
        for g in e.get("filings", []):
            src = DATA / "filings" / g["file"]
            if not src.exists():
                continue
            d = json.loads(src.read_text(encoding="utf-8"))
            fund = e.get("kind") == "fund"
            title = f'{e["name"]}: {g["form"]}' + (f', period to {day(g["period"])}' if g.get("period") else "")
            brief = [b for b in (d.get("brief") or []) if b]
            lines = [title, f'Filed {day(g["filed"])}. Read by the Andra Markets Filing Analyzer.', ""]
            lines += ["Brief", ""] + brief + [""]
            sections = d.get("sections") or {}
            finds = d.get("findings") or []
            if finds:
                lines += ["Findings", ""]
                for x in finds:
                    where = ", ".join(v for v in (sections.get(str(x.get("section")), ""), f'page {x["page"]}' if x.get("page") else "") if v)
                    lines.append(f'- {x.get("value", "")}: {x.get("label", "")}'
                                 + (f' ("{x["phrase"]}")' if x.get("phrase") else "")
                                 + (f' [{x.get("kind")}]' if x.get("kind") else "") + (f' ({where})' if where else ""))
                lines.append("")
            if d.get("url"):
                lines.append(f'The filing itself, at the SEC: {d["url"]}')
            yield {"id": f'{e["ticker"]}-{g["accession"]}', "kind": "fund" if fund else "filing", "title": title,
                   "date": g["filed"], "summary": brief[0] if brief else "", "tags": ["funds" if fund else "filings"],
                   "ticker": e["ticker"], "form": g["form"], "url": f'{SITE}analyzer/?t={e["ticker"]}',
                   "meta": f'{len(finds)} findings' + (f', {d["pages_total"]} pages read' if d.get("pages_total") else "")}, "\n".join(lines)


NOTE_PARTS = [("desk_view", "Desk view"), ("equities", "Equities"), ("rates", "Rates"), ("credit", "Credit"), ("fx", "FX"),
              ("commodities", "Commodities"), ("volatility", "Volatility"), ("digital", "Digital assets"),
              ("international", "International"), ("correlation", "Cross-asset")]


def notes():
    for f in sorted((DATA / "notes").glob("*.json")):
        rec = json.loads(f.read_text(encoding="utf-8"))
        n = rec.get("note") or {}
        if rec.get("published") is False or not n.get("headline"):
            continue
        lines = [n["headline"], f'Close note for {day(rec["date"])}.', "", n.get("standfirst", ""), ""]
        if n.get("takeaways"):
            lines += ["Takeaways", ""] + [f"- {t}" for t in n["takeaways"]] + [""]
        for k, name in NOTE_PARTS:
            if isinstance(n.get(k), str) and n[k].strip():
                lines += [name, "", n[k].strip(), ""]
        if n.get("watching"):
            lines += ["Watching", ""] + [f"- {t}" for t in n["watching"]] + [""]
        yield {"id": f'note-{rec["date"]}', "kind": "note", "title": n["headline"], "date": rec["date"],
               "summary": n.get("standfirst", ""), "tags": ["notes"], "url": f'{SITE}reports/{rec["date"]}/', "meta": "Close note"}, "\n".join(lines)


def main():
    docs = [x for src in (reports, filings, notes) for x in src()]
    if not docs:
        sys.exit("No documents found under data/: nothing to serve.")
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "doc").mkdir(parents=True)
    df = collections.Counter()
    bags = []
    for meta, text in docs:
        bag = collections.Counter(words(text))
        bags.append(bag)
        df.update(bag.keys())
    index = []
    for (meta, text), bag in zip(docs, bags):
        if not re.fullmatch(r"[A-Za-z0-9._-]+", meta["id"]):
            sys.exit(f"Bad document id: {meta['id']}")
        top = sorted(bag, key=lambda w: bag[w] * math.log(1 + len(docs) / df[w]), reverse=True)[:60]
        text = tidy(text)
        (OUT / "doc" / f"{meta['id']}.txt").write_text(text + "\n", encoding="utf-8")
        index.append(dict(meta, words=len(text.split()), keys=" ".join(top)))
    index.sort(key=lambda d: (d["date"], d["id"]), reverse=True)
    if len({d["id"] for d in index}) != len(index):
        sys.exit("Two documents share an id.")
    (OUT / "index.json").write_text(json.dumps({"built": dt.date.today().isoformat(), "docs": index}, ensure_ascii=False), encoding="utf-8")
    kinds = collections.Counter(d["kind"] for d in index)
    print(f"{len(index)} documents: " + ", ".join(f"{n} {k}" for k, n in sorted(kinds.items())))


if __name__ == "__main__":
    main()
