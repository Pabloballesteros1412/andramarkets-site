"""Every piece of text the site shows, as the keys of the translation catalogue (tools/i18n.py).

    python3 tools/i18n_extract.py            # all three sources below
    python3 tools/i18n_extract.py --no-harvest

Three sources:
1. the pages the build writes (their text and attributes), read while their copies are made;
2. the site's scripts (assets/*.js, assets/hf/*.js): their strings and templates, read with
   acorn (tools/i18n_js/ast.js; run `npm ci --prefix tools/i18n_js` once);
3. what the scripts write once a page has loaded: every copy in Spanish, built in English
   (I18N_EMPTY=1), is opened in Chromium (tools/i18n_js/harvest.js, with the machine's
   Playwright) and the keys assets/i18n.js looks up are recorded.

Writes data/i18n/runtime.json (the keys of 2 and 3, by script: each page loads only its scripts'
chunks) and data/i18n/source.json (every key, with where it was first met), then prints how
many keys each language still lacks. tools/i18n_translate.py fills them.
"""
import functools
import http.server
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

os.environ["I18N_EMPTY"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_site  # noqa: E402
import i18n  # noqa: E402

ROOT = i18n.ROOT
JS = ROOT / "tools" / "i18n_js"
H = ""  # where a value goes into a script's string
SKIP_JS = ("search-index.js", "i18n.js", "watchlist-data.js")


def code_like(s):
    """A string that is never shown: a class, a selector, a colour, a font, a path, a key."""
    t = s.replace(H, "").strip()
    if not i18n.LETTERS.search(t):
        return True
    if t in ("use strict",) or re.search(r"://|rgba?\(|\bpx\b|\d+px|=>|\\|\$\{|^[.#\[][\w-]|^[\w-]+(\.[\w-]+)+$|^--|sans-serif|cubic-bezier|translate\(|^M\d|\.(js|css|png|jpg|webp|json|svg)\b", t):
        return True
    if " " not in t and not re.match(r"^[A-Z][a-z]", t) and not re.match(r"^[A-Z]{2,}$", t):
        return True  # a single lower-case word or identifier
    if re.fullmatch(r"[a-z0-9_-]+(?: [a-z0-9_-]+)*", t) and ("-" in t or "_" in t):
        return True  # class lists
    return False


def js_keys(strings, where):
    """The keys of a script's strings, made as the browser makes them (tools/i18n.py)."""
    i18n.TRACE = set()
    for s in strings:
        if code_like(s):
            continue
        s0 = s.replace(H, "0")
        if re.search(r"<[a-zA-Z/!]", s0):
            root = i18n.parse(s0)
            i18n.translate_tree(s0, root, "es", i18n.Edits(), where)
            i18n.translate_attrs(s0, root, "es", i18n.Edits(), where)
        else:
            i18n.translate_text(s0, "es", where)
    got, i18n.TRACE = i18n.TRACE, None
    return got


def ast_chunks():
    files = sorted(p for p in list((ROOT / "assets").glob("*.js")) + list((ROOT / "assets" / "hf").glob("*.js"))
                   if p.name not in SKIP_JS and not p.name.startswith("wl-p-"))
    raw = subprocess.run(["node", str(JS / "ast.js"), *map(str, files)], capture_output=True, text=True, check=True).stdout
    out = {}
    for name, strings in json.loads(raw).items():
        chunk = i18n.COMMON if name in i18n.GLOBAL_SCRIPTS else name
        out.setdefault(chunk, set()).update(js_keys(strings, "js:" + name))
    return out


# The interview simulator's questions and model answers stay in English, as Interview Prep's
# question bank (owner, 11 Dec 2026: interviews with the daily content); its interface is translated.
KEEP_JSON = ("interview-simulator/", "account/interviews/")


def json_strings(o, acc):
    if isinstance(o, str):
        acc.append(o)
    elif isinstance(o, dict):
        for v in o.values():
            json_strings(v, acc)
    elif isinstance(o, list):
        for v in o:
            json_strings(v, acc)
    return acc


def page_json_chunks():
    """The text in the data the pages carry for their scripts (<script type="application/json">)."""
    out = {}
    for f in build_site.generated_pages():
        rel = f.relative_to(build_site.OUT).as_posix()
        if rel.split("/")[0] in i18n.OTHER or rel.startswith(KEEP_JSON) or re.match(r"(reports|fx|chart-of-the-day)/\d", rel):
            continue
        html = f.read_text(encoding="utf-8")
        strings = []
        for m in re.finditer(r'<script type="application/json"[^>]*>(.*?)</script>', html, re.S):
            try:
                strings += json_strings(json.loads(m.group(1)), [])
            except ValueError:
                continue
        if strings:
            keys = js_keys(sorted(set(strings)), "json:" + rel)
            for c in page_chunks(html) or [i18n.COMMON]:
                out.setdefault(c, set()).update(keys)
    return out


def page_chunks(html):
    names = [m.group(1).replace("/", "_") for m in i18n.SCRIPT_SRC.finditer(html)]
    return [n for n in dict.fromkeys(names) if n not in i18n.GLOBAL_SCRIPTS and n != "markets-config.js"]


def harvest(lang="es"):
    out = build_site.OUT
    pages, dated = [], {}
    for f in sorted((out / lang).rglob("*.html")):
        rel = f.relative_to(out / lang).as_posix()
        m = re.match(r"(reports|fx|chart-of-the-day)/\d{4}-", rel)
        if m:
            dated[m.group(1)] = dated.get(m.group(1), 0) + 1
            if dated[m.group(1)] > 2:
                continue
        if rel.startswith("companies/") and rel.count("/") > 1 and len(pages) and sum(p.startswith("companies/") for p in pages) > 6:
            continue
        pages.append(rel)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(out))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory() as tmp:
        pf, of = Path(tmp) / "pages.json", Path(tmp) / "out.json"
        pf.write_text(json.dumps(pages))
        subprocess.run(["node", str(JS / "harvest.js"), f"http://127.0.0.1:{srv.server_address[1]}", lang, str(pf), str(of)], check=True)
        got = json.loads(of.read_text())
    srv.shutdown()
    by_chunk, count = {}, {}
    for rel, keys in got.items():
        chunks = page_chunks((out / lang / rel).read_text(encoding="utf-8")) or [i18n.COMMON]
        for k in keys:
            count[k] = count.get(k, 0) + 1
            i18n.SEEN.setdefault(k, "page:" + rel)
            for c in chunks:
                by_chunk.setdefault(c, set()).add(k)
    # what nearly every page shows (the search, the cookie notice) goes in the common chunk
    common = {k for k, n in count.items() if n >= max(8, len(got) // 4)}
    by_chunk.setdefault(i18n.COMMON, set()).update(common)
    for c in by_chunk:
        if c != i18n.COMMON:
            by_chunk[c] -= common
    print(f"harvest: {len(got)} pages, {len(count)} keys")
    return by_chunk


def main():
    build_site.main()
    static = dict(i18n.SEEN)
    chunks = ast_chunks()
    for c, keys in page_json_chunks().items():
        chunks.setdefault(c, set()).update(keys)
    if "--no-harvest" not in sys.argv:
        for c, keys in harvest().items():
            chunks.setdefault(c, set()).update(keys)
    # the watchlist's text is met only by a reader who is signed in, which the harvest is not
    for c in ("watchlist.js", "watchlist-btn.js"):
        chunks.setdefault(c, set()).update(i18n.runtime_keys().get(c, ()))
    runtime = {c: sorted(k for k in keys if i18n.wanted(i18n.TAGTOK.sub("", k))) for c, keys in sorted(chunks.items())}
    runtime = {c: ks for c, ks in runtime.items() if ks}
    i18n.CATALOGUE.mkdir(parents=True, exist_ok=True)
    (i18n.CATALOGUE / "runtime.json").write_text(json.dumps(runtime, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    source = {k: w for k, w in i18n.SEEN.items() if i18n.wanted(i18n.TAGTOK.sub("", k))}
    (i18n.CATALOGUE / "source.json").write_text(json.dumps(dict(sorted(source.items())), ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    n_rt = len({k for ks in runtime.values() for k in ks})
    print(f"{len(static)} keys in the pages, {n_rt} in the scripts, {len(source)} in all")
    os.environ.pop("I18N_EMPTY", None)
    for lang in i18n.OTHER:
        f = i18n.CATALOGUE / f"{lang}.json"
        cat = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
        missing = [k for k in source if k not in cat]
        print(f"{lang}: {len(cat)} translated, {len(missing)} missing")


if __name__ == "__main__":
    main()
