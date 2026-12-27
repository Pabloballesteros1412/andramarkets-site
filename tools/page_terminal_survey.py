"""Terminal features (terminal-features/): a survey on what readers want in the financial terminal InvestIQ and
Andra Markets are planning.

Owner-approved mock, 27 Dec 2026 (docs/proposals/terminal-survey.html): twelve questions on features in four
parts, any number of answers, a field for the reader's own in each, and a last open question. In English only
(owner, the same day): the page is marked translate="no", so its copies in other languages keep the English text.
No account. The questions are in data/terminal_survey.json; their ids are what the database keeps, so an id never
changes once the survey is open. assets/terminal-survey.js moves between the parts and sends the answers to
terminal_survey_send (docs/terminal-survey.sql). Not in the menu, the search or the sitemap: the owner links it from the Forum.
"""
import json
import re


def pages(site):
    """{output path: page HTML}. site is tools/build_site.py, for shell(), esc() and ver()."""
    esc = site.esc
    parts = json.loads((site.ROOT / "data" / "terminal_survey.json").read_text(encoding="utf-8"))["parts"]
    seen = set()
    for q in (q for p in parts for q in p["questions"]):
        for key in [f'{q["id"]}.{o}' for o, _ in q["options"]]:
            assert re.fullmatch(r"[a-z]+\.[a-z0-9-]{1,40}", key) and key not in seen, f"terminal survey: bad id {key}"
            seen.add(key)

    def own(key, label):
        return (f'<label class="ts-own"><span>{label}</span>'
                f'<textarea rows="1" maxlength="500" data-own="{key}"></textarea></label>')

    def question(q):
        opts = "".join(f'<label class="ts-opt"><input type="checkbox" value="{q["id"]}.{o}"><span>{esc(t)}</span></label>'
                       for o, t in q["options"])
        return (f'<div class="ts-q" role="group" aria-labelledby="ts-{q["id"]}" data-q="{q["id"]}"><div><h2 id="ts-{q["id"]}">{esc(q["title"])}</h2></div>'
                f'<div><div class="ts-opts">{opts}</div>{own(q["id"], "Something else? Write it here")}</div></div>')

    tabs = "".join(f'<li><button type="button" data-part="{i}" aria-label="{esc(p["name"])}">{esc(p["name"])}<small></small></button></li>' for i, p in enumerate(parts))
    last = ('<div class="ts-q" role="group" aria-labelledby="ts-last" data-q="last"><div><h2 id="ts-last">The one you&rsquo;ve never found</h2>'
            "<p>Which feature have you never found anywhere and would love to have?</p></div>"
            f'<div>{own("last", "In your own words")}</div></div>')
    sections = "".join(
        f'<section class="ts-part" data-panel="{i}" aria-label="{esc(p["name"])}"{" hidden" if i else ""}>'
        f'<p class="ts-how"><b>{esc(p["name"])}</b>Pick as many as you like. Skip what doesn&rsquo;t matter to you.</p>'
        + "".join(question(q) for q in p["questions"]) + (last if i == len(parts) - 1 else "") + "</section>"
        for i, p in enumerate(parts))
    body = f"""<main id="main" class="page ts" translate="no" lang="en" data-api="{esc(site.SUPABASE_URL)}" data-key="{esc(site.SUPABASE_KEY)}">
  <div class="wrap">
    <p class="ts-crumbs"><a href="../forum/">Forum</a> / Terminal features</p>
    <noscript><p class="ts-nojs">This survey needs JavaScript, which is off or blocked here.</p></noscript>
    <form class="ts-form" id="ts-form" novalidate>
      <header class="ts-head"><h1>What should our terminal do?</h1>
        <p>InvestIQ and Andra Markets are planning a financial terminal, in the spirit of Bloomberg. Tell us which features you want in it.</p></header>
      <ol class="ts-tabs">{tabs}</ol>
      {sections}
      <div class="ts-foot"><button type="button" class="ts-text" data-act="back" hidden>Back</button><p role="status" id="ts-status"></p><button type="submit" class="btn" id="ts-next">Next</button></div>
      <p class="ts-anon">No account needed. We don&rsquo;t ask for your name or email. <a href="../privacy/#collect">What we keep</a></p>
    </form>
    <section class="ts-done" id="ts-done" hidden aria-labelledby="ts-thanks">
      <header class="ts-head"><h1 id="ts-thanks" tabindex="-1">Thank you</h1><p>Here is what you asked for.</p></header>
      <ul class="ts-sum" id="ts-sum"></ul>
      <div class="ts-end"><a class="btn" href="../forum/">Talk about it in the Forum</a><button type="button" class="ts-text" data-act="edit">Change my answers</button></div>
    </section>
  </div>
</main>"""
    return {"terminal-features/": site.shell(
        title="What should our terminal do? Andra Markets",
        desc="InvestIQ and Andra Markets are planning a financial terminal. Tell us which features you want in it.",
        body=body, home="../", base="../", path="terminal-features/", scripts=("terminal-survey.js",), index=False,
        head=f'\n<link rel="stylesheet" href="../assets/terminal-survey.css?v={site.ver("terminal-survey.css")}">')}
