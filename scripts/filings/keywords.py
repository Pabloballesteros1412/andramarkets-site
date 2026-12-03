"""Rule-based keyword tags for the coloured boxes the spider leaves behind.

Each block's text is split on single spaces (the page does the same), and a
token gets a category when it is a figure (capital), a word from one of the
lists below, or part of a name Claude found in the filing (competitors,
products, technologies), which are only used if they appear in the text.
"""
import re

FIGURE = re.compile(r"^[(\[]?[$€£¥]?\d[\d,.]*(%|x|bn|m|b)?[)\],.;:]*$", re.I)
YEAR = re.compile(r"^[(\[]?(19|20)\d\d[)\],.;:]*$")  # 2025 is a date, not a figure
UNITS = {"billion", "million", "trillion", "percent", "bps", "basis"}
WORDS = {
    "risk": r"risks?|uncertain\w*|litigation|lawsuits?|tariffs?|sanctions?|regulat\w+|declin\w+|impair\w+|adverse\w*|"
            r"volatil\w+|restrict\w+|breach\w*|cyber\w*|defaults?|downturns?|shortages?|loss(es)?|disrupt\w+|penalt\w+",
    "tech": r"wafers?|fabs?|nodes?|nm|lithography|euv|ai|gpus?|cpus?|semiconductors?|chips?|data|cloud|software|packaging|"
            r"foundry|manufactur\w+|r&d|compute|computing|algorithms?|models?|patents?|research|engineering",
    "stakes": r"stakes?|ownership|owned|shareholders?|stockholders?|equity|joint|ventures?|subsidiar\w+|acqui\w+|"
              r"divest\w+|investments?|warrants?|non-controlling|holdings?|affiliates?",
    "rivals": r"competitors?|competition|competitive\w*|compet\w+|rivals?",
    "products": r"products?|customers?|segments?|launch\w*|brands?|services?|platforms?|devices?|portfolio",
}
WORD_RX = {cat: re.compile(rf"^({rx})$", re.I) for cat, rx in WORDS.items()}
STRIP = re.compile(r"^[\W_]+|[\W_]+$")


def tag_blocks(blocks, entities):
    """Adds "k": [[token, category], ...] to each block."""
    names = []  # (tokens, category), longest first
    for cat, key in (("rivals", "competitors"), ("products", "products"), ("tech", "technologies")):
        for name in entities.get(key, []):
            toks = name.split()
            if 1 <= len(toks) <= 5 and len(name) >= 2:
                names.append(([STRIP.sub("", t).lower() for t in toks], cat))
    names.sort(key=lambda x: -len(x[0]))
    for b in blocks:
        toks = b["t"].split(" ")
        bare = [STRIP.sub("", t).lower() for t in toks]
        tags = {}
        for k, (tok, low) in enumerate(zip(toks, bare)):
            if not low:
                continue
            if FIGURE.match(tok) and any(ch.isdigit() for ch in tok) and not YEAR.match(tok):
                tags[k] = "capital"
                if k + 1 < len(bare) and bare[k + 1] in UNITS:
                    tags[k + 1] = "capital"
                continue
            for cat, rx in WORD_RX.items():
                if rx.match(low):
                    tags[k] = cat
                    break
        for parts, cat in names:
            n = len(parts)
            for k in range(len(bare) - n + 1):
                if bare[k:k + n] == parts:
                    for m in range(k, k + n):
                        tags[m] = cat
        if tags:
            b["k"] = sorted([k, c] for k, c in tags.items())
