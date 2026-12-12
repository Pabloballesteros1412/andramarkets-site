"""The site in five languages (owner-approved, 11 Dec 2026: docs/proposals/languages.html).

English is written by build_site.py as always. This module then writes a copy of every
English page for each other language under its own folder (es/, pt/, fr/, de/), with:

- its text translated from the catalogue, data/i18n/<lang>.json (English key -> translation);
  anything the catalogue lacks stays in English, so a missing translation never breaks a page;
- figures and dates in the language's own format (1.234,5; 11 dic 2026), signs and the red
  and green of rises and falls unchanged (DESIGN.md, The Rise and Fall Rule);
- its links to other pages kept inside the language, and its links to files (scripts, styles,
  images, data, PDFs) pointing at the one English copy, so nothing is published twice;
- the runtime (assets/i18n.js with assets/i18n/<lang>.js), which translates in the browser
  the text that the page's scripts write after it loads, with the same keys.

Text inside an element with translate="no" (the close notes, the FX analyses, the Research
Library's summaries, the forum's messages, ...) is never translated: daily content stays in
English (owner, 11 Dec 2026).

Keys. A run of text with its inline markup is one key, so a sentence with a link in it is
translated whole: tags become numbered placeholders (<0>...</0>, <1/>), figures and dates
become {0}, {1}, ... in order. assets/i18n.js builds exactly the same keys in the browser;
tools/i18n_selftest.py checks that both agree.
"""
import html
import json
import os
import re
import shutil
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parent.parent
CATALOGUE = ROOT / "data" / "i18n"

# (code, name in its own language, html lang, og:locale)
LANGS = (("en", "English", "en", "en_US"), ("es", "Español", "es", "es_ES"), ("pt", "Português", "pt", "pt_BR"),
         ("fr", "Français", "fr", "fr_FR"), ("de", "Deutsch", "de", "de_DE"))
OTHER = tuple(c for c, *_ in LANGS if c != "en")
NAMES = {c: n for c, n, *_ in LANGS}

# ---------------------------------------------------------------------------- keys

WS = re.compile(r"\s+")
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
          "October", "November", "December"]
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MON_RE = r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
DAY_RE = r"(?:Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:r(?:s(?:day)?)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)"
# One pattern for figures and dates, tried left to right. Kept identical to TOKEN in assets/i18n.js:
# no lookbehind there (older Safari), so the character before a figure is checked in code.
TOKEN_SRC = (r"(?:(" + DAY_RE + r"),? )?(\d{1,2}) (" + MON_RE + r")\.?(?: (\d{4}))?(?![\w])"   # (Mon )14 Dec( 2026)
             r"|(?:(" + DAY_RE + r"),? )?(" + MON_RE + r")\.? (\d{1,2})(?:, (\d{4}))?(?![\w])"     # (Mon, )Dec 14(, 2026)
             r"|(" + MON_RE + r")\.? (\d{4})(?![\w])"                                             # Dec 2026
             r"|(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)")                                   # 1,234.5
TOKEN = re.compile(TOKEN_SRC)


def _month(name):
    for i, m in enumerate(MONTHS):
        if name.lower().startswith(m[:3].lower()):
            return i, len(name.rstrip(".")) > 3 and name not in ("June", "July", "Sept")
    return 0, False


def _day(name):
    for i, d in enumerate(DAYS):
        if name.lower().startswith(d[:3].lower()):
            return i, len(name) > 4
    return 0, False


TAG_PIECE = re.compile(r"(</?\d+/?>)")


def tokenize(text):
    """(template, tokens): figures and dates replaced by {0}, {1}, ...; each token is
    ("n", "1,234.5") or ("d", (weekday or None, day or None, month, year or None, long month?, long day?)).
    The tag placeholders of a run (<0>, </0>, <1/>) are left as they are."""
    out, toks = [], []
    for piece in TAG_PIECE.split(text):
        if TAG_PIECE.fullmatch(piece):
            out.append(piece)
        else:
            out.append(_tokenize(piece, toks))
    return "".join(out), toks


def _tokenize(text, toks):
    out, pos = [], 0
    for m in TOKEN.finditer(text):
        s, e = m.span()
        g = m.groups()
        if g[10] is not None:  # a figure
            prev = text[s - 1] if s else ""
            nxt = text[e:e + 2]
            if prev and (prev.isdigit() or prev in ".,_") or prev.isalpha() and prev.isascii() and not _unit_prefix(text, s) \
                    or re.match(r"[.,]\d", nxt):
                continue
            tok = ("n", g[10])
        else:
            prev = text[s - 1] if s else ""
            if prev.isalnum():
                continue
            if g[2]:
                wd, d, mo, y = g[0], g[1], g[2], g[3]
            elif g[5]:
                wd, mo, d, y = g[4], g[5], g[6], g[7]
            else:
                wd, d, mo, y = None, None, g[8], g[9]
            mi, longm = _month(mo)
            wi, longd = _day(wd) if wd else (None, False)
            tok = ("d", (wi, int(d) if d else None, mi, int(y) if y else None, longm, longd))
        out.append(text[pos:s])
        out.append("{%d}" % len(toks))
        toks.append(tok)
        pos = e
    out.append(text[pos:])
    return "".join(out)


def _unit_prefix(text, s):
    """A figure right after a letter is a figure only after a currency or a known prefix
    (US$5, Q3 stays Q3: 'Q' is not a prefix, so Q3 is left as text)."""
    return text[max(0, s - 2):s] in ("US", "C$", "A$", "HK", "R$") or text[s - 1] in "$€£¥₹"


# Each language's figures and dates (DESIGN.md: figures in the language's own format).
FMT = {
    "es": {"dec": ",", "grp": ".", "mon": ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"],
           "month": ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
           "wd": ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"],
           "day": ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"], "my": "{m} de {y}", "dm": "{d} {m}", "dmy": "{d} {m} {y}"},
    "pt": {"dec": ",", "grp": ".", "mon": ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
           "month": ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
           "wd": ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"],
           "day": ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"], "my": "{m} de {y}", "dm": "{d} {m}", "dmy": "{d} {m} {y}"},
    "fr": {"dec": ",", "grp": " ", "mon": ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
           "month": ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
           "wd": ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."],
           "day": ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"], "my": "{m} {y}", "dm": "{d} {m}", "dmy": "{d} {m} {y}"},
    "de": {"dec": ",", "grp": ".", "mon": ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."],
           "month": ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
           "wd": ["Mo.", "Di.", "Mi.", "Do.", "Fr.", "Sa.", "So."],
           "day": ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"], "my": "{m} {y}", "dm": "{d}. {m}", "dmy": "{d}. {m} {y}"},
}


def fmt_token(tok, lang):
    kind, v = tok
    if lang == "en":
        raise ValueError
    f = FMT[lang]
    if kind == "n":
        return v.replace(",", "\x00").replace(".", f["dec"]).replace("\x00", f["grp"])
    wi, d, mi, y, longm, longd = v
    mname = f["month"][mi] if longm else f["mon"][mi]
    if d is None:
        s = f["my"].format(m=f["month"][mi] if longm else mname, y=y)
    elif y is None:
        s = f["dm"].format(d=d, m=mname)
    else:
        s = f["dmy"].format(d=d, m=mname, y=y)
    if wi is not None:
        s = (f["day"][wi] if longd else f["wd"][wi]) + " " + s
    return s


def fill(template, toks, lang):
    return re.sub(r"\{(\d+)\}", lambda m: fmt_token(toks[int(m.group(1))], lang) if int(m.group(1)) < len(toks) else m.group(0), template)


LETTERS = re.compile(r"[A-Za-z]{2}")
FIGURE_ONLY = re.compile(r"^[\s\d{}+\-−–—%$€£¥.,:;/()×x~≈<>|·*#&@!?'’\"=\[\]]*(?:bp|bps|pp|pts?|[kKmMbBtT]|bn|tn|mn|yr?s?|[dwmyDWMY]|[YQH]\d?)?[\s\d{}%.,)]*$")


def wanted(text):
    """Whether a piece of text is worth a key: it has words in it."""
    return bool(LETTERS.search(text))


# ---------------------------------------------------------------------------- catalogue

_cat = {}


# Translations made at deploy time by tools/i18n_translate.py auto, for text met only on the live
# site (the 3,000 company pages, the data-filled sections), kept in the Actions cache. The
# committed catalogue wins where both have a key.
AUTO = ROOT / ".cache" / "i18n"


def catalogue(lang):
    if os.environ.get("I18N_EMPTY") == "1":
        return {}  # tools/i18n_extract.py: the copies in English, to read what their scripts write
    if lang not in _cat:
        cat = {}
        for f in (AUTO / f"{lang}.json", CATALOGUE / f"{lang}.json"):
            if f.exists():
                cat.update(json.loads(f.read_text(encoding="utf-8")))
        _cat[lang] = cat
    return _cat[lang]


def site_keys(out, english_pages):
    """Every key of the English pages as written (no copy is made): {key: page}."""
    keep, os.environ["I18N_EMPTY"] = os.environ.get("I18N_EMPTY"), "1"
    try:
        for f in english_pages:
            rel = f.relative_to(out).as_posix()
            if rel.split("/")[0] in OTHER:
                continue
            src = words_phrase(f.read_text(encoding="utf-8"), OTHER[0])
            root = parse(src)
            translate_tree(src, root, OTHER[0], Edits(), rel)
            translate_attrs(src, root, OTHER[0], Edits(), rel)
    finally:
        if keep is None:
            os.environ.pop("I18N_EMPTY", None)
        else:
            os.environ["I18N_EMPTY"] = keep
    return dict(SEEN)


SEEN = {}  # key -> where it was first met (for tools/i18n_extract.py)


TRACE = None  # a set, while tools/i18n_extract.py wants every key looked up


def translate_key(key, lang, where=""):
    if where and key not in SEEN:
        SEEN[key] = where
    if where and TRACE is not None:
        TRACE.add(key)
    t = catalogue(lang).get(key)
    return t if t and same_marks(key, t) else None


MARK = re.compile(r"</?\d+/?>|\{\d+\}")


def same_marks(a, b):
    """A translation must keep every tag and figure placeholder of its key, or it is not used."""
    return sorted(MARK.findall(a)) == sorted(MARK.findall(b))


def translate_text(text, lang, where=""):
    """Plain text (an attribute, a title): its translation with figures localized, or None."""
    lead, core, trail = _split_ws(text)
    norm = WS.sub(" ", html.unescape(core))
    if not norm:
        return None
    tpl, toks = tokenize(norm)
    if not wanted(tpl):
        if toks and FIGURE_ONLY.match(tpl):
            return lead + fill(tpl, toks, lang) + trail
        return None
    t = translate_key(tpl, lang, where)
    if t is None:
        return None
    return lead + fill(t, toks, lang) + trail


def _split_ws(s):
    m = re.match(r"^(\s*)(.*?)(\s*)$", s, re.S)
    return m.group(1), m.group(2), m.group(3)


# ---------------------------------------------------------------------------- HTML

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
RAW = {"script", "style", "textarea", "title"}
INLINE = {"a", "abbr", "b", "bdi", "bdo", "br", "cite", "code", "data", "dfn", "em", "i", "kbd", "mark", "q", "s",
          "samp", "small", "span", "strong", "sub", "sup", "time", "u", "var", "wbr", "img", "svg", "label", "del", "ins"}
ATOMIC = {"code", "kbd", "samp", "var", "img", "svg", "br", "wbr", "input", "select", "textarea", "canvas", "math", "iframe", "video", "audio", "object"}
ATTRS = ("title", "alt", "aria-label", "placeholder", "aria-description", "aria-roledescription", "aria-valuetext", "data-tip", "data-title")
TOK_RE = re.compile(r"<!--.*?-->|<!\w[^>]*>|<(/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+))?)*)\s*(/?)>|[^<]+|<", re.S)
ATTR_RE = re.compile(r"([^\s=/>]+)(?:\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+))?")


class Node:
    __slots__ = ("tag", "attrs", "start", "end", "inner_start", "inner_end", "kids", "parent", "text", "raw")

    def __init__(self, tag, start, end=None, attrs="", parent=None):
        self.tag, self.start, self.end, self.attrs, self.parent = tag, start, end, attrs, parent
        self.inner_start = self.inner_end = None
        self.kids, self.text, self.raw = [], None, False


def parse(src):
    """A light tree of the page with the source offsets of every node, so the page can be
    rewritten in place: everything not translated stays byte for byte as the build wrote it."""
    root = Node("#root", 0, len(src))
    root.inner_start, root.inner_end = 0, len(src)
    cur, pos = root, 0
    while pos < len(src):
        m = TOK_RE.match(src, pos)
        tok = m.group(0)
        if m.group(2) and not m.group(1):  # start tag
            tag = m.group(2).lower()
            node = Node(tag, m.start(), attrs=m.group(3) or "", parent=cur)
            cur.kids.append(node)
            node.inner_start = m.end()
            if tag in VOID or m.group(4):
                node.end = node.inner_end = m.end()
            elif tag in RAW:
                close = re.compile(r"</%s\s*>" % tag, re.I).search(src, m.end())
                ce = close.start() if close else len(src)
                node.inner_end = ce
                node.end = close.end() if close else len(src)
                node.raw = True
                pos = node.end
                continue
            else:
                cur = node
            pos = m.end()
        elif m.group(2):  # end tag
            tag = m.group(2).lower()
            n = cur
            while n is not root and n.tag != tag:
                n = n.parent
            if n is not root:
                # close everything still open inside it
                c = cur
                while c is not n:
                    c.inner_end = c.end = m.start()
                    c = c.parent
                n.inner_end = m.start()
                n.end = m.end()
                cur = n.parent
            pos = m.end()
        elif tok.startswith("<!"):
            pos = m.end()
        else:
            t = Node("#text", m.start(), m.end(), parent=cur)
            t.text = tok
            cur.kids.append(t)
            pos = m.end()
    while cur is not root:
        cur.inner_end = cur.end = len(src)
        cur = cur.parent
    return root


def attr_map(attrs):
    out = {}
    for m in ATTR_RE.finditer(attrs):
        v = m.group(2)
        if v and v[0] in "\"'":
            v = v[1:-1]
        out[m.group(1).lower()] = html.unescape(v) if v is not None else ""
    return out


def no_translate(node):
    a = attr_map(node.attrs)
    return a.get("translate") == "no" or "notranslate" in a.get("class", "").split()


def is_inline(node, memo):
    """Text, or an inline element with only inline content: part of a run of text."""
    if node.tag == "#text":
        return True
    if id(node) in memo:
        return memo[id(node)]
    if node.tag in ATOMIC:
        r = node.tag != "svg" or not _has_svg_text(node)
    elif node.tag not in INLINE or node.raw or no_translate(node):
        r = node.tag in INLINE and no_translate(node)  # an untranslated inline element is atomic
    else:
        r = all(is_inline(k, memo) for k in node.kids)
    memo[id(node)] = r
    return r


def _has_svg_text(node):
    return any(k.tag in ("text", "title", "tspan", "desc") or _has_svg_text(k) for k in node.kids if k.tag != "#text")


class Edits:
    def __init__(self):
        self.items = []  # (start, end, replacement)

    def add(self, s, e, r):
        self.items.append((s, e, r))

    def apply(self, src):
        out, pos = [], 0
        for s, e, r in sorted(self.items, key=lambda x: x[0]):
            if s < pos:
                continue
            out.append(src[pos:s])
            out.append(r)
            pos = e
        out.append(src[pos:])
        return "".join(out)


def run_key(src, nodes, memo):
    """The key of a run of nodes, and the parts to rebuild it: (key, tokens, elements)."""
    parts, elems = [], []

    def walk(ns):
        for n in ns:
            if n.tag == "#text":
                parts.append(html.unescape(n.text))
            elif n.tag in ATOMIC or (n.tag in INLINE and no_translate(n)) or not n.kids and n.inner_start == n.inner_end:
                k = len(elems)
                elems.append(n)
                parts.append("<%d/>" % k)
            else:
                k = len(elems)
                elems.append(n)
                parts.append("<%d>" % k)
                walk(n.kids)
                parts.append("</%d>" % k)

    walk(nodes)
    raw = WS.sub(" ", "".join(parts))
    # whitespace next to a tag counts as one space wherever it is
    return raw, elems


TAGTOK = re.compile(r"<(/?)(\d+)(/?)>")


def rebuild(src, translated, elems):
    """The source of a translated run: the translation's text escaped, each tag placeholder
    turned back into the element it stands for (its own start and end tags, untouched)."""
    out = []
    pos = 0
    for m in TAGTOK.finditer(translated):
        out.append(_esc(translated[pos:m.start()]))
        k = int(m.group(2))
        e = elems[k]
        if m.group(3):  # <k/>
            out.append(src[e.start:e.end])
        elif m.group(1):  # </k>
            out.append(src[e.inner_end:e.end])
        else:
            out.append(src[e.start:e.inner_start])
        pos = m.end()
    out.append(_esc(translated[pos:]))
    return "".join(out)


def _esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def translate_tree(src, root, lang, edits, where):
    memo = {}

    def visit(node):
        if node.tag != "#root" and (node.raw or no_translate(node) or node.tag in ("svg",) and not _has_svg_text(node)):
            return
        run = []
        for k in node.kids + [None]:
            if k is not None and is_inline(k, memo) and not (k.tag != "#text" and node.tag == "#root"):
                run.append(k)
                continue
            if run:
                do_run(run)
                run = []
            if k is not None and k.tag != "#text":
                visit(k)

    def do_run(run):
        # trim the whitespace at either end of the run: it stays as written
        key, elems = run_key(src, run, memo)
        lead, core, trail = _split_ws(key)
        if not core:
            return
        tpl, toks = tokenize(core)
        plain = TAGTOK.sub("", tpl)
        if not wanted(plain):
            if toks and FIGURE_ONLY.match(plain):
                # figures alone: only their format changes, text node by text node
                for n in _texts(run):
                    t = translate_text(n.text, lang)
                    if t is not None:
                        edits.add(n.start, n.end, _esc(t))
            return
        t = translate_key(tpl, lang, where)
        if t is None:
            # no translation for the whole run: try each text node on its own
            if len(run) > 1 or run[0].tag != "#text":
                for n in _texts(run):
                    tt = translate_text(n.text, lang, None)
                    if tt is not None:
                        edits.add(n.start, n.end, _esc(tt))
            return
        start, end = run[0].start, run[-1].end
        body = rebuild(src, fill(t, toks, lang), elems)
        s_lead, _, s_trail = _split_ws(src[start:end])
        edits.add(start, end, s_lead + body + s_trail)

    visit(root)


def _texts(run):
    for n in run:
        if n.tag == "#text":
            yield n
        elif n.tag not in ATOMIC and not no_translate(n):
            yield from _texts(n.kids)


def iter_tags(root):
    for k in root.kids:
        if k.tag != "#text":
            yield k
            if not k.raw:
                yield from iter_tags(k)


def translate_attrs(src, root, lang, edits, where):
    meta_names = ("description", "og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description")
    # a page of daily content (a close note, an FX analysis) keeps its title and description in English,
    # as its text: they are made of its headline and its standfirst
    daily = bool(re.search(r"<body[^>]*\sdata-daily", src))

    def under_no(node):
        n = node
        while n is not None and n.tag != "#root":
            if no_translate(n):
                return True
            n = n.parent
        return False

    for n in iter_tags(root):
        a = attr_map(n.attrs)
        targets = [k for k in ATTRS if a.get(k)]
        if n.tag == "meta" and not daily and (a.get("name") in meta_names or a.get("property") in meta_names) and a.get("content"):
            targets.append("content")
        if n.tag == "input" and a.get("type") in ("submit", "button", "reset") and a.get("value"):
            targets.append("value")
        if not targets or under_no(n):
            continue
        new_attrs = n.attrs
        for k in targets:
            t = translate_text(a[k], lang, where)
            if t is not None:
                new_attrs = _set_attr(new_attrs, k, t)
        if new_attrs != n.attrs:
            edits.add(n.start, n.inner_start if n.inner_start else n.end, src[n.start:n.start + 1 + len(n.tag)] + new_attrs + _tag_close(src, n))
    # the <title>
    for n in iter_tags(root):
        if n.tag == "title" and not daily:
            t = translate_text(src[n.inner_start:n.inner_end], lang, where)
            if t is not None:
                edits.add(n.inner_start, n.inner_end, _esc(t))


def _tag_close(src, n):
    end = n.inner_start if n.inner_start else n.end
    head = src[n.start:end]
    m = re.search(r"\s*/?>$", head)
    return m.group(0) if m else ">"


def _set_attr(attrs, name, value):
    v = html.escape(value, quote=True)
    pat = re.compile(r'(\s%s\s*=\s*)("[^"]*"|\'[^\']*\'|[^\s>]+)' % re.escape(name), re.I)
    if pat.search(attrs):
        return pat.sub(lambda m: m.group(1) + '"' + v + '"', attrs, count=1)
    return attrs + f' {name}="{v}"'


# ---------------------------------------------------------------------------- addresses

URL_ATTRS = ("href", "src", "action", "poster", "data-src", "data-href", "srcset", "data-tex", "data-sign", "data-horse", "imagesrcset")


class Site:
    """Where pages are: every folder the build writes pages to (build_site.GENERATED)."""

    def __init__(self, out, page_dirs):
        self.out = out
        self.page_dirs = set(page_dirs)

    def is_page(self, path):
        """path: site path with no leading slash ('dashboards/', 'index.html', 'reports/x/')."""
        if path in ("", "index.html", "404.html"):
            return True
        top = path.split("/", 1)[0]
        if top not in self.page_dirs:
            return False
        last = path.rsplit("/", 1)[-1]
        return last == "" or last == "index.html" or "." not in last


def rel(from_dir, to_path):
    """A relative address from a page's folder (site path, ending in /) to a site path."""
    a = [p for p in from_dir.split("/") if p]
    b = to_path.split("/")
    i = 0
    while i < len(a) and i < len(b) - 1 and a[i] == b[i]:
        i += 1
    up = "../" * (len(a) - i)
    rest = "/".join(b[i:])
    return (up + rest) or "./"


def rewrite_url(url, page_dir, lang, site, lang_link=False):
    """An address in the English page at page_dir (site path ending in /), as written in its
    copy at lang/page_dir: pages inside the language, files at their one English copy."""
    if not url or url.startswith(("#", "mailto:", "tel:", "data:", "javascript:", "blob:", "{")) or re.match(r"^[a-z][a-z0-9+.-]*:", url) or url.startswith("//"):
        return url
    if url.startswith("/"):
        return url
    base = "https://x/" + page_dir
    full = urlsplit(urljoin(base, url))
    path = full.path.lstrip("/")
    tail = ("?" + full.query if full.query else "") + ("#" + full.fragment if full.fragment else "")
    if lang_link:
        target = path
    elif site.is_page(path) and not path.startswith(tuple(c + "/" for c in OTHER)):
        target = lang + "/" + path
    else:
        target = path
    r = rel(lang + "/" + page_dir, target)
    if target.endswith("/") and not r.endswith("/") and r != "./":
        r += "/"
    if r == "" or (r == "./" and not tail):
        r = "./"
    elif r == "./" and tail:
        r = tail if tail.startswith("#") else "./" + tail
        return r
    return r + tail


def rewrite_urls(src, root, page_dir, lang, site, edits):
    for n in iter_tags(root):
        if n.tag == "#text":
            continue
        a = attr_map(n.attrs)
        new = n.attrs
        lang_link = "hreflang" in a and n.tag == "a"
        for k in URL_ATTRS:
            if k not in a:
                continue
            v = a[k]
            if k in ("srcset", "imagesrcset"):
                nv = ", ".join(" ".join([rewrite_url(p.split()[0], page_dir, lang, site)] + p.split()[1:]) for p in v.split(",") if p.strip())
            else:
                nv = rewrite_url(v, page_dir, lang, site, lang_link)
            if nv != v:
                new = _set_attr(new, k, nv)
        if n.tag == "body" and "data-base" in a:
            new = _set_attr(new, "data-base", "../" + a["data-base"])
        for k, v in a.items():
            # every other data-base (the tools' own) is the root, for files: one level more
            if k == "data-base" and n.tag != "body":
                new = _set_attr(new, k, "../" + v)
        if new != n.attrs:
            edits.add(n.start, n.inner_start if n.inner_start else n.end, src[n.start:n.start + 1 + len(n.tag)] + new + _tag_close(src, n))


# ---------------------------------------------------------------------------- pages

LANG_SLOT = re.compile(r"\{\{lang:(\w+)\}\}")


def page_of(page_path):
    """The address of a page file: 'dashboards/index.html' -> 'dashboards/', 'index.html' -> ''."""
    return page_path[:-len("index.html")] if page_path.endswith("index.html") else page_path


def fill_lang_links(src, page_path):
    """The switcher's {{lang:xx}} in an English page: the address of this page in xx."""
    page_dir = page_path.rsplit("/", 1)[0] + "/" if "/" in page_path else ""
    target = page_of(page_path)
    if page_path == "404.html":
        # served at every depth: its addresses start from the root, as the rest of it
        return LANG_SLOT.sub(lambda m: "/" + ("" if m.group(1) == "en" else m.group(1) + "/"), src)
    return LANG_SLOT.sub(lambda m: rel(page_dir, ("" if m.group(1) == "en" else m.group(1) + "/") + target) or "./", src)


WORDS = re.compile(r'(<(\w+) [^>]*data-i18n-words[^>]*>)(.*?)(</\2>)', re.S)


def words_phrase(src, lang):
    """An element whose words are each wrapped (the homepage's statement, lit word by word):
    translated as one phrase, then wrapped again word by word."""
    def one(m):
        spans = re.findall(r'(<span class="w">)(.*?)</span>', m.group(3))
        if not spans:
            return m.group(0)
        phrase = " ".join(html.unescape(w) for _, w in spans)
        t = translate_text(phrase, lang, "words")
        if t is None:
            return m.group(0)
        return m.group(1) + " ".join(f'<span class="w">{_esc(w)}</span>' for w in t.split()) + m.group(4)
    return WORDS.sub(one, src)


def localize_page(src, page_path, lang, site, chunks):
    """The copy of one English page in lang. page_path: site path of the file ('dashboards/index.html')."""
    page_dir = page_path.rsplit("/", 1)[0] + "/" if "/" in page_path else ""
    src = words_phrase(src, lang)
    # two passes: a translated run is rebuilt from the source it was parsed from, so the
    # attributes and addresses inside it are settled first, then the text is translated
    root = parse(src)
    edits = Edits()
    translate_attrs(src, root, lang, edits, page_path)
    rewrite_urls(src, root, page_dir, lang, site, edits)
    src = edits.apply(src)
    root = parse(src)
    edits = Edits()
    translate_tree(src, root, lang, edits, page_path)
    out = edits.apply(src)
    # the document's language, and the language word in the switcher
    out = re.sub(r'<html lang="en"', f'<html lang="{lang}"', out, count=1)
    out = out.replace('<meta property="og:locale" content="en_US">', f'<meta property="og:locale" content="{dict((c, l) for c, _, _, l in LANGS)[lang]}">')
    out = re.sub(r'(<a [^>]*hreflang="(\w+)"[^>]*?)( aria-current="true")?(>)',
                 lambda m: m.group(1) + (' aria-current="true"' if m.group(2) == lang else "") + m.group(4), out)
    out = re.sub(r'(<a [^>]*hreflang="en"[^>]*?) aria-current="true"', r"\1", out) if lang != "en" else out
    out = out.replace('data-lang-code>EN<', f'data-lang-code>{lang.upper()}<').replace('aria-label="Language: English"', f'aria-label="Language: {NAMES[lang]}"')
    # canonical and og:url: the page's own address in its language
    out = re.sub(r'(<link rel="canonical" href="https?://[^"]*?/)([^"]*)"', lambda m: f'{m.group(1)}{lang}/{m.group(2)}"', out, count=1)
    out = re.sub(r'(<meta property="og:url" content="https?://[^"]*?/)([^"]*)"', lambda m: f'{m.group(1)}{lang}/{m.group(2)}"', out, count=1)
    # the runtime: after everything else in <head>, deferred, so it runs before the page's own scripts
    depth = page_dir.count("/") + 1
    up = "../" * depth
    if "</head>" in out and ("<script" in out.split("</head>", 1)[1]):
        tags = runtime_tags(out, lang, up, chunks)
        out = out.replace("</head>", tags + "</head>", 1)
    return use_menu_css(out, lang, chunks.get("menu", {}))


def localize_site(out, page_dirs, english_pages, write=True):
    """Write every English page's copy in each language. english_pages: Paths of the English
    pages (build_site.generated_pages()). Returns the number of pages written per language."""
    site = Site(out, page_dirs)
    for lang in OTHER:
        shutil.rmtree(out / lang, ignore_errors=True)
    chunks = write_runtime(out, page_dirs)
    chunks["menu"] = write_menu_css(out)
    n = 0
    pages = [p for p in english_pages if p.relative_to(out).parts[0] not in OTHER]
    texts = {}
    for f in pages:
        relp = f.relative_to(out).as_posix()
        text = f.read_text(encoding="utf-8")
        filled = fill_lang_links(text, relp)
        if filled != text:
            f.write_text(filled, encoding="utf-8")
        texts[f] = filled
    for lang in OTHER:
        for f in pages:
            relp = f.relative_to(out).as_posix()
            if relp == "404.html":
                continue  # GitHub Pages serves only the one at the root
            text = texts[f]
            loc = localize_page(text, relp, lang, site, chunks)
            if write:
                dest = out / lang / relp
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_text(loc, encoding="utf-8")
            n += 1
    return n // max(1, len(OTHER))


COMMON = "_common"  # the chunk every page loads: the scripts on every page (site.js, consent.js, lang.js ...)
GLOBAL_SCRIPTS = ("site.js", "consent.js", "lang.js", "space.js", "i18n.js")


def runtime_keys():
    """data/i18n/runtime.json: {chunk: [keys]}, the text the scripts write, by script
    (tools/i18n_extract.py). A chunk is a script's file name, or _common."""
    f = CATALOGUE / "runtime.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


def write_runtime(out, page_dirs=()):
    """assets/i18n/<lang>/<chunk>.js: what the browser needs to translate what each script writes,
    and assets/i18n/<lang>.js: the language's formats, the folders of pages and the common chunk.
    Returns {"v": engine version, lang: {chunk: version}}."""
    import hashlib
    chunks = runtime_keys()
    d = out / "assets" / "i18n"
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True, exist_ok=True)
    vers = {"v": hashlib.sha1((ROOT / "assets" / "i18n.js").read_bytes()).hexdigest()[:10]}
    for lang in OTHER:
        cat = catalogue(lang)
        vers[lang] = {}
        (d / lang).mkdir(exist_ok=True)

        def table(keys):
            return {k: cat[k] for k in keys if k in cat and cat[k] != k and same_marks(k, cat[k])}

        def js(obj):
            return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

        head = {"lang": lang, "fmt": FMT[lang], "pages": sorted(page_dirs), "t": table(chunks.get(COMMON, []))}
        body = f"window.ANDRA_I18N={js(head)};\n"
        (d / f"{lang}.js").write_text(body, encoding="utf-8")
        vers[lang][COMMON] = hashlib.sha1(body.encode()).hexdigest()[:10]
        for name, keys in chunks.items():
            if name == COMMON:
                continue
            t = table(keys)
            if not t:
                continue
            body = f"Object.assign(window.ANDRA_I18N.t,{js(t)});\n"
            (d / lang / name).write_text(body, encoding="utf-8")
            vers[lang][name] = hashlib.sha1(body.encode()).hexdigest()[:10]
    return vers


# The header's Menu button sooner where the section names are longer (owner, 12 Dec 2026): in these
# languages the bar collapses to the mark and Menu, as at 960px and below, from the width where its
# row no longer fits (measured every 20px from 1600px down to 961px). The homepage's own bar
# (assets/home.css) folds at 860px; French needs it at 900px.
MENU_AT = {"es": 1340, "pt": 1360, "fr": 1420}
MENU_CSS = ("site.css", "theme.css")
MENU_HOME_AT = {"fr": 900}
HEADER_SEL = re.compile(r"\.(?:nav|nav__[\w-]+|nav-[\w-]+|site-header|menu-btn|brand|brand__[\w-]+|search-btn|contact-btn"
                        r"|lang|lang__[\w-]+|bar|sheet|rail)(?![\w-])")


def _blocks(css):
    """Top-level at-rule blocks: (start, prelude end, end) of each, comments and strings skipped."""
    i, n, depth, start, pre = 0, len(css), 0, None, None
    while i < n:
        c = css[i]
        if css.startswith("/*", i):
            i = css.find("*/", i + 2)
            i = n if i < 0 else i + 2
            continue
        if c in "\"'":
            j = i + 1
            while j < n and css[j] != c:
                j += 2 if css[j] == "\\" else 1
            i = j + 1
            continue
        if c == "{":
            if depth == 0:
                pre = i
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0 and start is not None:
                yield start, pre, i + 1
                start = None
        elif depth == 0 and c == "@" and start is None:
            start = i
        elif depth == 0 and not c.isspace() and start is None:
            start = -1  # an ordinary rule: skipped
        if depth == 0 and c == "}" and start == -1:
            start = None
        i += 1


def menu_css(css, at, base=960, also=()):
    """css with the header's own base/base+1px media blocks moved to at/at+1px, and its max-width blocks
    at the widths in also (the bar's other steps below the fold, e.g. Search as its glass) to at too;
    every other rule as it was."""
    widths = "|".join(str(w) for w in (base, base + 1) + tuple(also))
    q_re = re.compile(r"\((max|min)-width:\s*(%s)px\)" % widths)
    out, pos = [], 0
    for a, b, e in _blocks(css):
        if a < 0 or not css.startswith("@media", a) or not q_re.search(css[a:b]):
            continue
        body = re.sub(r"/\*.*?\*/", "", css[b + 1:e - 1], flags=re.S)
        sels = [m.group(1).strip() for m in re.finditer(r"([^{};]+)\{", body)]
        sels = [x for x in sels if not x.startswith("@")]
        if not sels or not all(HEADER_SEL.search(part) for x in sels for part in x.split(",")):
            continue
        q = q_re.sub(lambda m: f"({m.group(1)}-width: {at + 1 if m.group(2) == str(base + 1) else at}px)", css[a:b])
        out.append(css[pos:a] + q)
        pos = b
    out.append(css[pos:])
    return "".join(out)


def write_menu_css(out):
    """assets/<name>.<lang>.css for each language whose bar collapses sooner; returns {lang: {name: version}}."""
    import hashlib
    vers = {}
    jobs = [(lang, name, at, 960, (1100,)) for lang, at in MENU_AT.items() for name in MENU_CSS]
    jobs += [(lang, "home.css", at, 860, ()) for lang, at in MENU_HOME_AT.items()]
    for lang, name, at, base, also in jobs:
        body = menu_css((out / "assets" / name).read_text(encoding="utf-8"), at, base, also)
        (out / "assets" / f"{name.rsplit('.', 1)[0]}.{lang}.css").write_text(body, encoding="utf-8")
        vers.setdefault(lang, {})[name] = hashlib.sha1(body.encode()).hexdigest()[:10]
    return vers


def use_menu_css(html, lang, vers):
    """Point a page in lang at its header stylesheets and tell site.js where the menu collapses."""
    for name, v in vers.get(lang, {}).items():
        stem = name.rsplit(".", 1)[0]
        html = re.sub(r'(href="[^"]*?assets/)' + re.escape(name) + r'(?:\?v=\w+)?"',
                      lambda m: f'{m.group(1)}{stem}.{lang}.css?v={v}"', html)
    if lang in MENU_AT:
        html = re.sub(r"<html\b", f'<html data-menu-at="{MENU_AT[lang]}"', html, count=1)
    return html


SCRIPT_SRC = re.compile(r'<script[^>]*\ssrc="[^"]*?assets/((?:hf/)?[\w.-]+\.js)(?:\?[^"]*)?"')


def runtime_tags(out_html, lang, up, vers):
    """The runtime's scripts for a page: the language's head file, the chunk of each of the page's
    scripts that has one, then the engine; deferred, before the page's own scripts."""
    v = vers[lang]
    tags = [f'<script src="{up}assets/i18n/{lang}.js?v={v[COMMON]}" defer></script>']
    seen = set()
    for m in SCRIPT_SRC.finditer(out_html):
        name = m.group(1).replace("/", "_")
        if name in v and name != COMMON and name not in seen:
            seen.add(name)
            tags.append(f'<script src="{up}assets/i18n/{lang}/{name}?v={v[name]}" defer></script>')
    tags.append(f'<script src="{up}assets/i18n.js?v={vers["v"]}" defer></script>')
    return "".join(tags) + "\n"
