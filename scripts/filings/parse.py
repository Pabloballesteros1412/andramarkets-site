"""A filing's HTML as pages of text blocks, each block tagged with its section.

EDGAR filings are print documents. Pages are marked in one of two ways: CSS page
breaks (page-break-before/after), or, in layouts converted from print, a fixed
792pt box per page with every line positioned inside it. Each page usually ends
with its printed page number; we keep it as the page label when it follows the
previous one, else count on from it.

Output of parse(): {"pages": [{"n": 1, "label": "3", "blocks": [{"t": text,
"h": 1 if heading, "r": 1 if table row, "s": section key}]}], "sections": {key: title}}
"""
import re
from collections import Counter

import lxml.html

BLOCK = {"p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "table", "center", "blockquote", "ul", "ol", "hr", "body"}
SPACE = re.compile(r"\s+")
PAGE_NUM = re.compile(r"^(?:page\s+)?([0-9]{1,3}|[ivxlc]{1,6}|[A-Z]-?[0-9]{1,3}|F-[0-9]{1,3})$", re.I)
FOOTER = re.compile(r"^(?:[^.]{0,60}?\s)?(?:page\s+)?([0-9]{1,3}|F-[0-9]{1,3})$", re.I)
NOISE = re.compile(r"^(table of contents|index|back to contents|return to table of contents)$", re.I)

SIZE = re.compile(r"font-size:([0-9.]+)(pt|px)")
TOP = re.compile(r"(?:^|;)top:([0-9.]+)pt")
LINE_H = re.compile(r"line-height:([0-9.]+)pt")
HEIGHT = re.compile(r"(?:^|;)height:([0-9.]+)pt")
LEFT = re.compile(r"(?:^|;)left:([0-9.]+)pt")
BOLD = re.compile(r"font-weight:(bold|bolder|[6-9]00)")
NOT_BOLD = re.compile(r"font-weight:(normal|lighter|[1-5]00)")

# Section headings. Standard forms number their items ("Item 1A. Risk Factors",
# "ITEM 3.KEY INFORMATION"); some (Intel's 10-K, ASML's 20-F) use their own order
# with the item's name as the heading, so names map too.
ITEM = re.compile(r"^item\s*(\d{1,2}[a-d]?)\s*(?:[.:\-–—]\s*|\s+|$)(.*)$", re.I)
PART = re.compile(r"^part\s+(i{1,3}|iv)\b", re.I)
NAMED = [
    (re.compile(r"^risk factors\b", re.I), "1A"),
    (re.compile(r"^management'?s discussion and analysis", re.I), "7"),
    (re.compile(r"^operating and financial review", re.I), "7"),
    (re.compile(r"^quantitative and qualitative disclosures? about market risk", re.I), "7A"),
    (re.compile(r"^legal proceedings\b", re.I), "3"),
    (re.compile(r"^cybersecurity\b", re.I), "1C"),
    (re.compile(r"^(business|our business|business overview|fundamentals of our business)$", re.I), "1"),
    (re.compile(r"^(consolidated )?financial statements\b", re.I), "8"),
]
# A 10-Q's named sections wherever its parts are (or are not) marked, and a
# 20-F's, which number the same subjects differently.
Q_NAMED = {"7": "I.2", "7A": "I.3", "1A": "II.1A", "3": "II.1"}
F20_NAMED = {"1A": "3", "1": "4", "7": "5", "7A": "11", "8": "18", "3": "8"}

# The sections the analyzer reads, by form. 10-Q items carry their part.
READ = {
    "10-K": ["1", "1A", "1C", "3", "7", "7A"],
    "10-Q": ["I.2", "I.3", "II.1", "II.1A", "II.5"],
    "20-F": ["3", "4", "4A", "5", "11"],
}
TITLES = {
    "10-K": {"1": "Business", "1A": "Risk Factors", "1C": "Cybersecurity", "3": "Legal Proceedings",
             "7": "Management's Discussion and Analysis", "7A": "Market Risk"},
    "10-Q": {"I.2": "Management's Discussion and Analysis", "I.3": "Market Risk", "II.1": "Legal Proceedings",
             "II.1A": "Risk Factors", "II.5": "Other Information"},
    "20-F": {"3": "Key Information", "4": "Information on the Company", "4A": "Unresolved Staff Comments",
             "5": "Operating and Financial Review", "11": "Market Risk"},
}


def clean(text):
    return SPACE.sub(" ", text.replace(" ", " ").replace("​", "")).strip()


def style_of(el):
    return (el.get("style") or "").replace(" ", "").lower()


def is_hidden(el):
    return "display:none" in style_of(el) or el.tag in ("script", "style", "ix:header", "head", "title")


def inherited(node, root, test):
    """The first answer `test` gives from node up to root, else None (styles inherit)."""
    cur = node
    while cur is not None:
        if isinstance(cur.tag, str):
            r = test(cur)
            if r is not None:
                return r
        if cur is root:
            break
        cur = cur.getparent()
    return None


def _weight(e):
    if e.tag in ("b", "strong", "h1", "h2", "h3", "h4", "h5", "h6", "th"):
        return True
    st = style_of(e)
    if BOLD.search(st):
        return True
    if NOT_BOLD.search(st):
        return False
    return None


def _size(e):
    m = SIZE.search(style_of(e))
    return float(m.group(1)) * (0.75 if m.group(2) == "px" else 1) if m else None


def text_nodes(el):
    return [c for c in el.iter() if isinstance(c.tag, str) and (c.text or "").strip()]


def is_bold(el):
    nodes = text_nodes(el)
    return bool(nodes) and all(inherited(c, el, _weight) for c in nodes)


def font_size(el):
    """The largest font size (pt) the element's text is set in, 0 if none is given."""
    return max([inherited(c, el, _size) or 0.0 for c in text_nodes(el)] or [0.0])


def left_of(el):
    for c in el.iter():
        if isinstance(c.tag, str):
            m = LEFT.search(style_of(c))
            if m:
                return float(m.group(1))
    return None


def has_block_child(el):
    for c in el.iterdescendants():
        if isinstance(c.tag, str) and c.tag.lower() in BLOCK and not is_hidden(c):
            return True
    return False


class Walker:
    def __init__(self):
        self.pages = [[]]

    def brk(self):
        if self.pages[-1]:
            self.pages.append([])

    def emit(self, text, el, row=False, cells=1):
        text = clean(text)
        if not text:
            return
        st = style_of(el)
        top, lh = TOP.search(st), LINE_H.search(st)
        short = len(text) < 140
        self.pages[-1].append({"t": text, "bold": short and is_bold(el), "size": font_size(el),
                               "r": row and cells > 1, "top": float(top.group(1)) if top else None,
                               "lh": float(lh.group(1)) if lh else None, "left": left_of(el)})

    def image(self, el):
        """A picture (a chart, a diagram) as a block of its own, where it stands in the text."""
        src = (el.get("src") or "").strip()
        if not src or src.startswith("data:"):
            return
        st = style_of(el)
        dims = []
        for k in ("width", "height"):
            m = re.search(rf"(?:^|;){k}:([0-9.]+)(px|pt)", st)
            v = el.get(k)
            dims.append(float(m.group(1)) * (4 / 3 if m.group(2) == "pt" else 1) if m
                        else float(v) if v and v.replace(".", "", 1).isdigit() else None)
        w, h = dims
        if (w is not None and w < 60) or (h is not None and h < 40):
            return  # rules, bullets, check boxes, small logos
        self.pages[-1].append({"t": "", "img": src, "w": round(w) if w else None, "h": round(h) if h else None,
                               "bold": False, "size": None, "r": False, "top": None, "lh": None, "left": None})

    def images(self, el):
        for im in el.iter("img"):
            if not is_hidden(im):
                self.image(im)

    def walk(self, el):
        if not isinstance(el.tag, str) or is_hidden(el):
            return
        if el.tag.lower() == "img":
            self.image(el)
            return
        st = style_of(el)
        tag = el.tag.lower()
        h = HEIGHT.search(st)
        page_box = tag == "div" and "position:relative" in st and h is not None and float(h.group(1)) >= 600
        if page_box or "page-break-before:always" in st or "break-before:page" in st:
            self.brk()
        if tag == "table":
            for tr in el.iter("tr"):
                cells = [clean(td.text_content()) for td in tr if isinstance(td.tag, str) and td.tag.lower() in ("td", "th")]
                cells = [c for c in cells if c and c not in ("$", "%", ")", "(")]
                if cells:
                    joined = " ".join(cells)
                    # "Item 1A." | "Risk Factors" set as a table: a heading, not a row.
                    heading_row = len(cells) <= 3 and len(joined) < 140 and is_bold(tr)
                    self.emit(joined, tr, row=not heading_row, cells=len(cells))
                self.images(tr)
        elif tag in BLOCK and not has_block_child(el):
            self.emit(el.text_content(), el)
            self.images(el)
        elif tag in BLOCK:
            # A block that mixes block children (a heading set as a table, say) with loose
            # inline text: each run of inline text between the blocks is a paragraph of its own.
            run, run_el = [], [None]

            def flush():
                if run:
                    self.emit(" ".join(run), run_el[0] if run_el[0] is not None else el)
                run.clear(); run_el[0] = None

            if el.text and el.text.strip():
                run.append(el.text)
            for c in el:
                if not isinstance(c.tag, str) or is_hidden(c):
                    pass
                elif c.tag.lower() in BLOCK or c.tag.lower() in ("table", "hr") or has_block_child(c):
                    flush()
                    self.walk(c)
                else:
                    t = c.text_content()
                    if t.strip():
                        run.append(t)
                        if run_el[0] is None:
                            run_el[0] = c
                    if c.tag.lower() == "img" or c.find(".//img") is not None:
                        flush()
                        self.images(c)
                if c.tail and c.tail.strip():
                    run.append(c.tail)
            flush()
        else:
            for c in el:
                self.walk(c)
        if page_box or "page-break-after:always" in st or "break-after:page" in st:
            self.brk()


def body_font(blocks):
    """The font size most of the text is set in."""
    c = Counter()
    for b in blocks:
        if b["size"]:
            c[b["size"]] += len(b["t"])
    return c.most_common(1)[0][0] if c else 0


def join_lines(raw, is_heading):
    """Lines of a positioned layout back into paragraphs: a line joins the one above
    when it follows at about one line's distance, in the same type, is not indented
    further, and neither is a heading."""
    out = []
    for b in raw:
        prev = out[-1] if out else None
        if (prev and not b.get("img") and not prev.get("img") and b["top"] is not None and prev.get("top") is not None and not b["r"] and not prev["r"]
                and not is_heading(b) and not is_heading(prev) and b["size"] == prev["size"]):
            lh = b["lh"] or prev["lh"] or 12
            gap = b["top"] - prev["top"]
            indent = b["left"] is not None and prev["left0"] is not None and b["left"] > prev["left0"] + 6
            if 0 < gap <= lh * 1.45 and not indent:
                sep = "" if prev["t"].endswith("-") and prev["t"][-2:-1].isalpha() else " "
                prev["t"] += sep + b["t"]
                prev["top"] = b["top"]
                continue
        nb = dict(b)
        nb["left0"] = b["left"]
        out.append(nb)
    return out


def parse(html_bytes, form):
    doc = lxml.html.fromstring(html_bytes)
    body = doc.find("body") if doc.find("body") is not None else doc
    w = Walker()
    w.walk(body)
    raw_pages = [p for p in w.pages if p]
    body_size = body_font([b for p in raw_pages for b in p])

    def is_heading(b):
        if b.get("img"):
            return False
        big = body_size and b["size"] >= body_size * 1.08
        text = b["t"]
        if b["r"] or len(text) >= 160:
            return False
        # "Item 1A. Risk Factors." on its own line is a heading, bold or not.
        m = ITEM.match(text)
        if m and len(m.group(2).split()) <= 16 and not re.search(r"\s\d{1,3}$", m.group(2)):
            return True
        return len(text) < 140 and not text.endswith((".", ";", ",")) and bool(b["bold"] or big)

    pages, sections = [], {}
    part, current, prev = "", "", 0
    for i, raw in enumerate(raw_pages):
        label = None
        # The printed page number: a short numeric block at the foot (or head) of the page, or a
        # running footer that ends in it ("Risk Factors 31"). Only a number that
        # follows the last one counts, so a figure at the foot of a table is kept.
        for j in [*range(len(raw) - 1, max(-1, len(raw) - 4), -1), *range(min(2, len(raw)))]:
            m = PAGE_NUM.match(raw[j]["t"]) or FOOTER.match(raw[j]["t"])
            if not m:
                continue
            got = m.group(m.lastindex)
            if not got.isdigit() or (0 < int(got) - prev <= 3 if prev else int(got) <= i + 4):
                label = got
                raw = raw[:j] + raw[j + 1:]
                break
        if label is None and prev:
            label = str(prev + 1)
        if label and label.isdigit():
            prev = int(label)
        raw = join_lines(raw, is_heading)
        # A contents page (Intel's "Organization of Our Form 10-K") names several
        # sections as headings: none of them starts there.
        starts = {section_key(b["t"], is_heading(b), part, form) for b in raw} - {None}
        words = sum(len(b["t"].split()) for b in raw)
        contents_page = len(starts) >= 2 and words < 300 or len(starts) >= 4 and words < 600
        blocks = []
        for b in raw:
            text = b["t"]
            if NOISE.match(text):
                continue
            heading = is_heading(b)
            pm = PART.match(text)
            if heading and pm and len(text) < 80:
                part = pm.group(1).upper()
            key = None if contents_page else section_key(text, heading, part, form)
            if key:
                current = key
                sections.setdefault(key, text[:120])
            nb = {"t": text, "h": 1 if heading else 0, "r": 1 if b["r"] else 0, "s": current}
            if b.get("img"):
                nb.update(img=b["img"], iw=b["w"], ih=b["h"])
            blocks.append(nb)
        pages.append({"n": i + 1, "label": label or str(i + 1), "blocks": blocks})
    return {"pages": pages, "sections": sections}


def section_key(text, heading, part, form):
    """The section a heading starts, e.g. "1A", "II.1A" in a 10-Q, or None."""
    if not heading or len(text) > 160:
        return None
    text = text.replace("’", "'").replace("‘", "'")
    m = ITEM.match(text)
    if m:
        num = m.group(1).upper()
        # A table of contents line ends in a page number; real headings do not.
        if re.search(r"\s\d{1,3}$", m.group(2)):
            return None
        return f"{part}.{num}" if form.startswith("10-Q") and part else num
    for rx, num in NAMED:
        if rx.match(text):
            if form.startswith("10-Q"):
                return Q_NAMED.get(num, f"{part}.{num}" if part else num)
            if form.startswith("20-F"):
                return F20_NAMED.get(num, num)
            return num
    return None


def base_form(form):
    return "10-K" if form.startswith("10-K") else "10-Q" if form.startswith("10-Q") else "20-F"


def item_label(key):
    """'II.1A' -> 'Part II Item 1A', '7' -> 'Item 7'."""
    if not key:
        return ""
    part, _, num = key.rpartition(".")
    return (f"Part {part} " if part else "") + "Item " + num
