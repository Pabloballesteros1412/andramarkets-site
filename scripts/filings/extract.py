"""Findings from a filing's text: one call to Claude per filing, then a literal check.

Claude reads the sections the analyzer uses and proposes findings. A finding is
kept only if its phrase appears word for word in one block of the filing text
(spacing and typographic quotes aside), has 2 to 12 words, and its value can be
read in that same block. Page and section are taken from where the phrase was
found, not from what the model said.
"""
import json
import os
import re

MODEL = os.environ.get("FILINGS_MODEL", "claude-opus-5-5")
CATS = ["capital", "risk", "tech", "stakes", "rivals", "products"]

PROMPT = """You are reading an SEC filing for Andra Markets' Filing Analyzer, which shows readers the key facts a filing discloses. You extract facts; you never judge whether to buy, sell or hold anything.

Company: {name} ({ticker}). Form {form} for the period ended {period}.

The text below is the filing's own text, in order. Lines starting "[[p.N · Item X]]" mark where page N and section Item X begin. Lines starting "| " are table rows.

Return {lo} to {hi} findings: the facts a careful reader would most want from this filing, spread across the document and across as many of these six categories as the filing supports:
- capital: money figures: revenue, margins, cash, debt, capital spending, buybacks, dividends, guidance amounts.
- risk: risk factors, legal and regulatory proceedings, concentration, dependence, uncertainty.
- tech: technology, manufacturing, facilities, process, R&D, AI and data infrastructure.
- stakes: ownership stakes, investments, joint ventures, subsidiaries, acquisitions, divestitures, large shareholders, government interests.
- rivals: named competitors and the competitive position.
- products: products, segments, customers, launches, markets served.

For each finding:
- value: the key figure or word, at most 12 characters, as a reader would quote it ("$4.5B", "22%", "18A", "OHIO", "3 nm"). It must come from the same sentence as the phrase.
- label: one line in plain English, under 90 characters, saying what the value is.
- category: one of the six above.
- phrase: copied EXACTLY, character for character, from ONE line of the text: 2 to 12 consecutive words that contain or sit next to the value. Do not fix spelling, do not join lines, do not paraphrase. If you cannot copy it exactly, leave the finding out.
- page: the N of the nearest "[[p.N" marker above the phrase.
- section: the Item of that marker (for example "1A").
- kind: "pos" if the fact is favourable for the company, "neg" if unfavourable, "neutral" otherwise.

Also list names that appear in the text exactly as written: competitors (companies named as competing with {name}), products (product and brand names), technologies (named technologies, process nodes, platforms). At most 25 of each.

<filing>
{text}
</filing>"""

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["findings", "competitors", "products", "technologies"],
    "properties": {
        "findings": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["value", "label", "category", "phrase", "page", "section", "kind"],
            "properties": {
                "value": {"type": "string"}, "label": {"type": "string"},
                "category": {"type": "string", "enum": CATS},
                "phrase": {"type": "string"}, "page": {"type": "integer"}, "section": {"type": "string"},
                "kind": {"type": "string", "enum": ["pos", "neg", "neutral"]},
            }}},
        "competitors": {"type": "array", "items": {"type": "string"}},
        "products": {"type": "array", "items": {"type": "string"}},
        "technologies": {"type": "array", "items": {"type": "string"}},
    },
}


def norm(s):
    """Spacing and typographic quotes and dashes as plain characters, for the literal check."""
    s = s.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    s = s.replace(" ", " ").replace("‑", "-")
    return re.sub(r"\s+", " ", s).strip()


SECTION_CAP = 40000  # words read per section; JPMorgan's MD&A runs to 144,000


def filing_text(pages, read, cap=SECTION_CAP):
    """The text Claude reads: the blocks of the sections in `read`, with page markers.
    Returns (text, [sections cut at the cap])."""
    out, mark = [], None
    from parse import item_label
    used, cut = {}, set()
    for p in pages:
        for b in p["blocks"]:
            if b.get("img") or b["s"] not in read:
                continue
            n = len(b["t"].split())
            if used.get(b["s"], 0) + n > cap:
                cut.add(b["s"])
                continue
            used[b["s"]] = used.get(b["s"], 0) + n
            m = (p["n"], b["s"])
            if m != mark:
                out.append(f"[[p.{p['label']} · {item_label(b['s'])}]]")
                mark = m
            out.append(("| " if b["r"] else "") + b["t"])
    return "\n".join(out), sorted(cut)


def ask_claude(name, ticker, form, period, text, lo=12, hi=25):
    import anthropic
    client = anthropic.Anthropic()
    prompt = PROMPT.format(name=name, ticker=ticker, form=form, period=period, lo=lo + 6, hi=hi + 5, text=text)
    # Streaming: the input is long. Refusal fallbacks are on (server-side, "default" routing).
    with client.beta.messages.stream(
        model=MODEL,
        max_tokens=32000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        msg = stream.get_final_message()
    if msg.stop_reason == "refusal":
        raise RuntimeError(f"Claude declined the filing: {getattr(msg, 'stop_details', None)}")
    if msg.stop_reason == "max_tokens":
        raise RuntimeError("Claude's answer was cut off at max_tokens")
    data = json.loads(next(b.text for b in msg.content if b.type == "text"))
    usage = {"input": msg.usage.input_tokens, "output": msg.usage.output_tokens, "model": msg.model}
    return data, usage


NUM = re.compile(r"\d+(?:[.,]\d+)*")


def value_in(value, block):
    """The value can be read in the block: its figures for a number, its words otherwise."""
    nums = NUM.findall(value)
    nb = norm(block)
    if nums:
        return all(n in nb or n.replace(",", "") in nb.replace(",", "") for n in nums)
    words = [w for w in re.findall(r"[A-Za-z][A-Za-z0-9\-]+", value)]
    return bool(words) and all(w.lower() in nb.lower() for w in words)


def verify(candidates, pages, read=None, lo=12, hi=25, check_value=True):
    """Keep the findings whose phrase is in the text word for word. Returns (kept, rejected)."""
    index = []  # (page i, block j, normalised text)
    for i, p in enumerate(pages):
        for j, b in enumerate(p["blocks"]):
            if read is None or b["s"] in read:
                index.append((i, j, norm(b["t"])))
    kept, rejected, seen = [], [], set()
    for f in candidates:
        phrase = norm(f.get("phrase", ""))
        why = None
        n = len(phrase.split())
        if not 2 <= n <= 12:
            why = f"phrase has {n} words"
        elif f.get("category") not in CATS:
            why = "unknown category"
        elif phrase in seen:
            why = "duplicate phrase"
        else:
            hits = [(i, j, t) for i, j, t in index if phrase in t]
            if not hits:
                why = "phrase not in the text"
            else:
                # Prefer the page the model named, else the first place it is found.
                want = str(f.get("page"))
                i, j, t = next((h for h in hits if pages[h[0]]["label"] == want), hits[0])
                if check_value and not value_in(f.get("value", ""), t):
                    why = "value not in the phrase's paragraph"
        if why:
            rejected.append(dict(f, reason=why))
            continue
        seen.add(phrase)
        start = t.index(phrase)
        tok0 = t[:start].count(" ")
        tok1 = tok0 + phrase.count(" ") + 1
        b = pages[i]["blocks"][j]
        kept.append({"value": f["value"].strip()[:16], "label": f["label"].strip(), "category": f["category"],
                     "phrase": phrase, "kind": f.get("kind", "neutral"), "section": b["s"],
                     "page": pages[i]["label"], "at": [i, j, tok0, tok1]})
    # In document order, at most `hi`.
    kept.sort(key=lambda f: f["at"])
    if len(kept) > hi:
        # Drop from the most crowded category first, so the six stay represented.
        from collections import Counter
        while len(kept) > hi:
            c = Counter(f["category"] for f in kept)
            top = c.most_common(1)[0][0]
            idx = max(k for k, f in enumerate(kept) if f["category"] == top)
            rejected.append(dict(kept.pop(idx), reason="over the limit"))
    return kept, rejected
