"""Fill the translation catalogue (data/i18n/<lang>.json) for the site in five languages.

    python3 tools/i18n_translate.py merge es path/to/batch.json [...]
        Adds translations made by hand or by an agent: a batch is {"<i>": "<translation>"} beside
        its input {"<i>": {"text": key, "where": ...}} (the same name under in/ instead of out/,
        or given with --in). Every translation must keep its key's placeholders (<0>, </0>, <1/>,
        {0}); one that does not is left out and listed.

    python3 tools/i18n_translate.py api [--max-chars N]
        Translates every key of data/i18n/source.json (written by tools/i18n_extract.py) that a
        language lacks, with Claude (ANTHROPIC_API_KEY), following data/i18n/GLOSSARY.md, and
        adds them to the catalogue. --max-chars caps the English sent in one run.

    python3 tools/i18n_translate.py auto [--max-chars N]
        At deploy time (.github/workflows/pages.yml), after the build: the keys of the pages just
        built and of data/i18n/runtime.json that no catalogue has yet (text met only on the live
        site: the company pages, sections filled from data) are translated with Claude, as api
        does, into .cache/i18n/<lang>.json, which the Actions cache keeps from one deploy to the
        next. Prints "rebuild" when it added any, so the workflow builds the pages again with them.
        Without ANTHROPIC_API_KEY it does nothing: those texts stay in English.

    python3 tools/i18n_translate.py missing
        Prints how many keys each language lacks.
"""
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import i18n  # noqa: E402

CAT = i18n.CATALOGUE
MODEL = os.environ.get("I18N_MODEL", "claude-sonnet-5-5")
LANG_NAMES = {"es": "Spanish (Spain)", "pt": "Portuguese (Brazil)", "fr": "French (France)", "de": "German (Germany)"}


def load(lang):
    f = CAT / f"{lang}.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


def save(lang, cat):
    (CAT / f"{lang}.json").write_text(json.dumps(dict(sorted(cat.items())), ensure_ascii=False, indent=0) + "\n", encoding="utf-8")


def check(key, tr):
    """Why a translation cannot be used, or None."""
    if not isinstance(tr, str) or not tr.strip():
        return "empty"
    if not i18n.same_marks(key, tr):
        return "placeholders differ"
    # tags must still nest: every <k> closed by </k> in order
    stack = []
    for m in re.finditer(r"<(/?)(\d+)(/?)>", tr):
        if m.group(3):
            continue
        if m.group(1):
            if not stack or stack.pop() != m.group(2):
                return "tags do not nest"
        else:
            stack.append(m.group(2))
    if stack:
        return "tags do not nest"
    return None


def merge(lang, files, in_dir=None):
    cat = load(lang)
    added, bad = 0, []
    for f in map(Path, files):
        # out/es_b2.p1.json answers in/b2.json: a part file covers some of its batch's keys
        name = re.sub(r"\.p\d+(?=\.json$)", "", re.sub(r"^\w\w_", "", f.name))
        src = (Path(in_dir) if in_dir else f.parent.parent / "in") / name
        keys = json.loads(src.read_text(encoding="utf-8"))
        out = json.loads(f.read_text(encoding="utf-8"))
        for i, tr in out.items():
            if i not in keys:
                bad.append((f.name, i, "not in the batch", ""))
                continue
            key = keys[i]["text"]
            why = check(key, tr)
            if why:
                bad.append((f.name, i, why, key[:80]))
                continue
            cat[key] = tr
            added += 1
    save(lang, cat)
    print(f"{lang}: {added} added, {len(bad)} left out, {len(cat)} in all")
    for b in bad[:40]:
        print("  ", *b)
    return bad


def source():
    return json.loads((CAT / "source.json").read_text(encoding="utf-8"))


def missing():
    src = source()
    for lang in i18n.OTHER:
        cat = load(lang)
        m = [k for k in src if k not in cat]
        print(f"{lang}: {len(m)} missing ({sum(map(len, m))} characters)")


PROMPT = """You translate the website of Andra Markets, a markets research platform, from English into {name}.
Follow this glossary and style guide exactly:

{glossary}

You get a JSON object: each value is a piece of the site's text, with "where" it appears (a page or a script).
Translate each "text". Rules:
- <0>...</0> and <1/> stand for the page's own elements (links, bold, icons); {{0}} for a figure or date.
  Keep every one of them, exactly as written, as many times as in the text; move them only if {name} needs it.
- Keep leading and trailing spaces as they are. Keep the meaning, the register and the length close to the English.
- A text that is a name, a ticker, code or otherwise not to be translated: return it unchanged.
Answer with one JSON object only, the same numbers as keys and the translations as values, nothing else."""


def call(prompt, payload):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise SystemExit("ANTHROPIC_API_KEY is not set")
    body = json.dumps({"model": MODEL, "max_tokens": 16000, "system": prompt,
                       "messages": [{"role": "user", "content": json.dumps(payload, ensure_ascii=False)}]}).encode()
    for attempt in range(4):
        req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=body, headers={
            "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                data = json.loads(r.read())
            text = "".join(b.get("text", "") for b in data["content"] if b.get("type") == "text")
            m = re.search(r"\{.*\}", text, re.S)
            return json.loads(m.group(0)) if m else {}
        except Exception as e:  # network, rate limit, a malformed answer: wait and try again
            print("  retry:", str(e)[:120])
            time.sleep(10 * (attempt + 1))
    return {}


def api(max_chars, src=None, auto=False):
    glossary = (CAT / "GLOSSARY.md").read_text(encoding="utf-8")
    src = source() if src is None else src
    sent = added = 0
    for lang in i18n.OTHER:
        cat = load(lang)
        if auto:
            have = dict(cat)
            auto_file = i18n.AUTO / f"{lang}.json"
            mine = json.loads(auto_file.read_text(encoding="utf-8")) if auto_file.exists() else {}
            have.update(mine)
            todo = [k for k in src if k not in have]
            cat = mine
        else:
            todo = [k for k in src if k not in cat]
        prompt = PROMPT.format(name=LANG_NAMES[lang], glossary=glossary)
        i = 0
        while i < len(todo) and sent < max_chars:
            batch, n = {}, 0
            while i < len(todo) and n < 12000:
                batch[str(len(batch))] = {"text": todo[i], "where": src[todo[i]]}
                n += len(todo[i])
                i += 1
            sent += n
            out = call(prompt, batch)
            ok = 0
            for j, item in batch.items():
                if not check(item["text"], out.get(j)):
                    cat[item["text"]] = out[j]
                    ok += 1
            added += ok
            if auto:
                i18n.AUTO.mkdir(parents=True, exist_ok=True)
                (i18n.AUTO / f"{lang}.json").write_text(json.dumps(cat, ensure_ascii=False) + "\n", encoding="utf-8")
            else:
                save(lang, cat)
            print(f"{lang}: {ok} of {len(batch)} translated")
    print(f"{sent} characters sent")
    return added


def auto(max_chars):
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print("ANTHROPIC_API_KEY not set: new text stays in English")
        return
    import build_site
    keys = i18n.site_keys(build_site.OUT, list(build_site.generated_pages()))
    for chunk in i18n.runtime_keys().values():
        for k in chunk:
            keys.setdefault(k, "script")
    keys = {k: w for k, w in keys.items() if i18n.wanted(i18n.TAGTOK.sub("", k))}
    if api(max_chars, keys, auto=True):
        print("rebuild")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "missing"
    if cmd == "merge":
        args = [a for a in sys.argv[3:] if not a.startswith("--in=")]
        ind = next((a[5:] for a in sys.argv[3:] if a.startswith("--in=")), None)
        merge(sys.argv[2], args, ind)
    elif cmd in ("api", "auto"):
        mc = int(sys.argv[sys.argv.index("--max-chars") + 1]) if "--max-chars" in sys.argv else 10 ** 9
        api(mc) if cmd == "api" else auto(mc)
    else:
        missing()
