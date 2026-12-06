"""Interview simulator (interview-simulator/): a timed mock interview, answered aloud.

Owner-approved format (1 Nov 2026): pick a track (IB, S&T, AM/ER) and a length (10, 20
or 30 minutes); each question appears with a countdown, you answer aloud (notes
optional), then see the model answer and its key points and rate yourself (Nailed it,
Partly, Missed). At the end, a result by topic with links to the pages to review.
assets/interview-sim.js runs it in the browser: no microphone, nothing recorded or
sent; progress and best results stay in localStorage.

Questions are used as they are, from two places:
- the eleven technical topics, data/technicals/<topic>.json (the practice cards);
- data/interview_prep.json: its question bank (one topic per subject) and its weekly
  block ("week": each topic's title and "Say it in an interview" text, with the dates
  of the close notes its figures come from). The weekly block is offered only while it
  is under two weeks old, so a stale week never shows as this week's.

data/interview_simulator.json is kept by hand (see its *_rule fields):
- Tracks: a question belongs to every track that lists its topic.
- Review page: the page the question comes from, a technical topic's training page
  (../break-into-wall-street/technicals/<topic>/) or the Interview Prep question bank
  (../interview-prep/#ip-bank; the weekly block: ../interview-prep/#ip-week).
- Length: "lengths" gives the number of questions for 10, 20 and 30 minutes; each
  question has answer_seconds on the clock, and the rest of the time is for checking.
- Same: questions that ask the same thing in two files; one interview draws one of them.
- Key points: two to four short phrases from each model answer's own words. A key point
  is kept only if every figure in it, and every word of three letters or more that is
  not a filler word, appears in that answer; the build prints the ones it drops.
"""
import datetime as dt
import hashlib
import json
import re

FILLER = set("""a an the and or of to in on at for by with from as is are be it its not you your
what how why when then than this that these those can may do does was were has have had but if
so all any one each per which who there their they them we me my yes no""".split())
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
WEEK_DAYS = 14  # the weekly block is offered while it is younger than this


def _norm(text):
    return text.lower().replace("−", "-").replace("’", "'")


def _blocks_bank(text):
    """A bank answer: paragraphs split by a blank line; a block of "1. " lines is a numbered
    list (as ip_blocks() in build_site.py renders it on Interview Prep)."""
    out = []
    for block in text.strip().split("\n\n"):
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if lines and all(re.match(r"\d+\. ", ln) for ln in lines):
            out.append(["ol", [re.sub(r"^\d+\. ", "", ln) for ln in lines]])
        elif lines:
            out.append(["p", " ".join(lines)])
    return out


def _plain(blocks):
    return " ".join(b[1] if b[0] == "p" else " ".join(b[1]) for b in blocks)


def _key_points(points, answer, where, warn):
    """Keep a key point only if its figures and its words are in the model answer."""
    text = _norm(answer)
    figures = set(NUMBER.findall(text))
    kept = []
    for p in points:
        low = _norm(p)
        missing = [n for n in NUMBER.findall(low) if n not in figures]
        missing += [w for w in re.findall(r"[a-z]+", low) if len(w) > 2 and w not in FILLER and w not in text]
        if missing:
            warn(f"key point dropped ({where}): {p!r}; not in the answer: {', '.join(missing)}")
        else:
            kept.append(p)
    return kept


def _qid(topic, question):
    return hashlib.sha1(f"{topic}|{question}".encode("utf-8")).hexdigest()[:10]


def _join(names):
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def load(site, today=None):
    """The simulator's data: tracks, lengths, topics and questions, checked."""
    warnings = []

    def warn(msg):
        warnings.append(msg)

    cfg = json.loads((site.ROOT / "data" / "interview_simulator.json").read_text(encoding="utf-8"))
    kp = cfg.get("key_points", {})
    topics, questions = {}, []

    def add(topic, q, blocks, follow="", kp_file=None, ctx="", sources=None, qid=None):
        points = []
        if kp_file is not None:
            if q in kp.get(kp_file, {}):
                points = _key_points(kp[kp_file][q], _plain(blocks), f"{kp_file}: {q}", warn)
            else:
                warn(f"no key points for {kp_file}: {q}")
        questions.append({"id": qid or _qid(topic, q), "t": topic, "q": q, "a": blocks, "f": follow, "k": points,
                          "c": ctx, "s": sources or []})

    for t in site.load_technicals():
        slug = t["slug"]
        topics[slug] = {"id": slug, "name": t["name"], "src": "Technical preparation",
                        "href": f"../break-into-wall-street/technicals/{slug}/"}
        for x in t["questions"]:
            add(slug, x["q"], [["p", p] for p in x["a"]], x.get("follow", ""), slug)

    ip = json.loads(site.IPREP.read_text(encoding="utf-8"))
    for c in ip["categories"]:
        topics[f"ip-{c['id']}"] = {"id": f"ip-{c['id']}", "name": c["name"], "src": "Interview Prep question bank",
                                   "href": "../interview-prep/#ip-bank"}
    for x in ip["questions"]:
        add(f"ip-{x['cat']}", x["q"], _blocks_bank(x["a"]), x.get("follow", ""), "interview-prep")

    # The weekly block, as it is: its title, its "say" text and its close-note dates.
    week = ip.get("week") or {}
    today = today or dt.date.today()
    if week.get("topics") and week.get("updated"):
        updated = dt.date.fromisoformat(week["updated"])
        monday = dt.date.fromisoformat(week["of"])
        if (today - updated).days < WEEK_DAYS:
            published = {rec["date"] for rec in site.load_notes()}
            topics["ip-week"] = {"id": "ip-week", "name": "This week's markets",
                                 "src": f"Interview Prep, week of {site.day_med(monday)}",
                                 "href": "../interview-prep/#ip-week"}
            for w in week["topics"]:
                srcs = []
                for day in w.get("sources", []):
                    d = dt.date.fromisoformat(day)
                    srcs.append([f"{d.day} {d:%b}", f"../reports/{day}/" if day in published else ""])
                add("ip-week", "What moved markets this week? Talk me through this story.", [["p", w["say"]]],
                    ctx=w["title"], sources=srcs, qid=_qid("ip-week", w["title"]))
        else:
            warn(f"weekly block of {week['of']} is {(today - updated).days} days old: left out")

    # Key points written for a question that no longer exists (its wording changed).
    asked = {(q["t"] if not q["t"].startswith("ip-") else "interview-prep", q["q"]) for q in questions}
    for f, entries in kp.items():
        for q in entries:
            if (f, q) not in asked:
                warn(f"key points for a question not found: {f}: {q}")

    # Questions that ask the same thing share a group: one interview draws one of them.
    by_ref = {(q["t"], q["q"]): q for q in questions}
    for i, group in enumerate(cfg.get("same", [])):
        for ref in group:
            q = by_ref.get(tuple(ref))
            if q:
                q["g"] = f"g{i}"
            else:
                warn(f"same-question group {i + 1}: not found: {ref[0]}: {ref[1]}")

    counts = {}
    for q in questions:
        counts[q["t"]] = counts.get(q["t"], 0) + 1
    tracks = []
    for tr in cfg["tracks"]:
        for t in tr["topics"]:
            if t not in topics and t != "ip-week":
                warn(f"track {tr['id']}: unknown topic {t}")
        tracks.append({"id": tr["id"], "chip": tr["chip"], "name": tr["name"],
                       "topics": [t for t in tr["topics"] if counts.get(t)]})
    for t in topics.values():
        t["n"] = counts.get(t["id"], 0)
        t["tracks"] = [tr["id"] for tr in tracks if t["id"] in tr["topics"]]
    for msg in warnings:
        print(f"interview simulator: {msg}")
    return {"secs": int(cfg["answer_seconds"]), "lengths": cfg["lengths"], "tracks": tracks,
            "topics": topics, "qs": questions, "warnings": warnings}


def _words_secs(secs):
    words = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five"}
    if secs % 60 == 0 and secs // 60 in words:
        m = secs // 60
        return f"{words[m]} minute{'s' if m > 1 else ''}"
    return f"{secs // 60}:{secs % 60:02d}"


SUBS = {"ib": "Accounting, valuation, M&A, LBO", "st": "Markets, rates, mental maths",
        "am": "Valuation, stock pitch, markets", "pe": "LBO, deal judgement, why PE",
        "quant": "Probability, statistics, puzzles", "fit": "Your CV, why this firm, STAR"}
NEW = ("pe", "quant", "fit")


def share_dialog(site, base):
    """The dialog to share a result or progress (assets/interview-core.js draws the card), for both pages."""
    url = site.esc(site.abs_url("interview-simulator/"))
    return f"""<div class="iv-dlg" id="iv-share" hidden data-url="{url}">
  <div class="iv-sbox" role="dialog" aria-modal="true" aria-labelledby="iv-h-share">
    <div class="iv-sh"><h2 id="iv-h-share" tabindex="-1">Share your result</h2><button type="button" class="iv-txt" data-close>Close</button></div>
    <canvas class="iv-cv" width="1200" height="630" role="img" aria-label="" data-space="{base}assets/space.webp" data-horse="{base}andra-horse.png"></canvas>
    <div class="iv-chips" role="group" aria-label="Card"><button type="button" data-card="this" aria-pressed="true">This interview</button><button type="button" data-card="best" aria-pressed="false">Your best</button><button type="button" data-card="all" aria-pressed="false">All your interviews</button></div>
    <div class="iv-net"><a class="iv-b" data-net="x" href="#" target="_blank" rel="noopener">X</a><a class="iv-b" data-net="li" href="#" target="_blank" rel="noopener">LinkedIn</a><a class="iv-b" data-net="wa" href="#" target="_blank" rel="noopener">WhatsApp</a><a class="iv-b" data-net="tg" href="#" target="_blank" rel="noopener">Telegram</a><button type="button" class="iv-b" data-copy>Copy text and link</button><button type="button" class="iv-b" data-save>Save image</button></div>
    <p class="iv-sstat" aria-live="polite"></p>
    <p class="iv-note">Only your score and how it moved, never your answers or your email. Nothing is posted for you: each button opens that network with the text and the link ready. For Instagram or TikTok, save the image and post it there.</p>
  </div>
</div>"""


def payload(site, d=None):
    """The JSON both pages read (#iv-data): divisions, topics with their page to review, and the questions."""
    d = d or load(site)
    p = {"secs": d["secs"], "lengths": d["lengths"],
         "tracks": [dict(t, sub=SUBS.get(t["id"], "")) for t in d["tracks"]],
         "topics": {k: {"name": v["name"], "src": v["src"], "href": v["href"]} for k, v in d["topics"].items()},
         "qs": [{k: v for k, v in q.items() if v not in ("", [], None)} for q in d["qs"]]}
    return json.dumps(p, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c")


def pages(site):
    """{output path: page HTML}. site is tools/build_site.py, for shell(), esc() and the Supabase address."""
    esc = site.esc
    d = load(site)
    tracks, topics, qs = d["tracks"], d["topics"], d["qs"]
    secs_words = _words_secs(d["secs"])
    default_len = d["lengths"][1]["minutes"] if len(d["lengths"]) > 1 else d["lengths"][0]["minutes"]
    divs = "".join(
        f'<button type="button" class="iv-div" data-isim-track="{t["id"]}" aria-pressed="{"true" if i == 0 else "false"}">'
        f'<b>{esc(t["chip"])}</b><span>{esc(t["name"])}</span><span>{esc(SUBS.get(t["id"], ""))}</span></button>'
        for i, t in enumerate(tracks))
    lens = "".join(
        f'<button type="button" class="iv-opt" data-isim-len="{x["minutes"]}" aria-pressed="{"true" if x["minutes"] == default_len else "false"}">{x["minutes"]} min</button>'
        for x in d["lengths"])
    data = payload(site, d)

    # What each division covers: the documented rule, and the way in without JavaScript.
    order = [t for t in topics if not t.startswith("ip-")] + [t for t in topics if t.startswith("ip-")]
    chip_of = {t["id"]: t["chip"] for t in tracks}
    rows = ""
    for tid in order:
        t = topics[tid]
        if not t["n"]:
            continue
        tags = ", ".join(esc(chip_of[x]) for x in t["tracks"]) or "None"
        rows += (f'<tr><th scope="row"><a href="{t["href"]}">{esc(t["name"])}</a><span>{esc(t["src"])}</span></th>'
                 f'<td class="num">{t["n"]}</td><td>{tags}</td></tr>')
    first, *more = d["lengths"]
    lengths = _join([f'{first["minutes"]} minutes is {first["questions"]} questions']
                    + [f'{x["minutes"]} minutes {x["questions"]}' for x in more])
    total = len(qs)
    in_topics = sum(1 for t in topics.values() if t["n"])
    league = f' data-league-api="{esc(site.SUPABASE_URL)}" data-league-key="{esc(site.SUPABASE_KEY)}"'

    body = f"""<main id="main" class="page iv"{league}>
  <div class="wrap">
    <header class="iv-head"><h1>Interview simulator</h1><p>A mock interview, answered aloud or typed, against the clock. A report at the end, kept in your account.</p></header>
    <section id="isim" aria-labelledby="isim-title" hidden>
      <h2 class="visually-hidden" id="isim-title">Mock interview</h2>
      <div class="iv-col" id="iv-choose">
        <p class="iv-lab" id="iv-l-div">Division</p>
        <div class="iv-divs" role="group" aria-labelledby="iv-l-div">{divs}</div>
        <div class="iv-row">
          <div><p class="iv-lab" id="iv-l-len">Length</p><div class="iv-opts" role="group" aria-labelledby="iv-l-len">{lens}</div></div>
          <div><p class="iv-lab" id="iv-l-mode">Answer by</p><div class="iv-opts" role="group" aria-labelledby="iv-l-mode"><button type="button" class="iv-opt" data-isim-mode="voice" aria-pressed="true">Voice</button><button type="button" class="iv-opt" data-isim-mode="type" aria-pressed="false">Typing</button></div></div>
        </div>
        <div class="iv-start" id="iv-startbox"></div>
      </div>
      <div id="iv-stage" hidden></div>
      <p class="visually-hidden" id="isim-live" aria-live="polite"></p>
    </section>
    <p class="iv-nojs">The simulator needs JavaScript. Every question and its model answer are on the pages listed under What each division covers, below.</p>
    <script type="application/json" id="iv-data">{data}</script>
    <div class="iv-gap"></div>
    <div class="iv-col iv-about">
      <section aria-labelledby="isim-how">
        <h2 id="isim-how">How it works</h2>
        <p>Choose a division, a length and how to answer. Each question has {secs_words} on the clock. Answer aloud, as you would in the room, and your browser writes down what you say as you say it; or type. When you are done, see your answer beside the key points it says, the model answer and the likely follow-up, and rate yourself: Nailed it, Partly or Missed. The clock never moves you on.</p>
        <p>{lengths}. Questions are drawn at random and spread across the division's topics, those you have not had yet first, and never the same question twice.</p>
        <p>At the end, the report: your score, with Nailed it as one and Partly as half, each topic, what to work on before the next one and every answer. Signed in, it is kept in <a href="../account/interviews/">Your interviews</a>, with your progress over time; signed out, in this browser.</p>
        <p>The key points come from the model answer's own words, and a point counts as said when your answer uses its words: a guide, not a mark. Model answers are a starting point: say them in your own words.</p>
        <p>Answering aloud uses your browser's own speech recognition: in Chrome and Edge it sends the sound to its maker's servers to turn it into text. This site never receives or keeps the audio, only the text you see. In Firefox, type. See the <a href="../privacy/">privacy policy</a>.</p>
        <p>Educational material. Not investment advice.</p>
      </section>
      <section aria-labelledby="isim-cov">
        <h2 id="isim-cov">What each division covers</h2>
        <p>{total} questions in {in_topics} topics.</p>
        <div class="iv-tw"><table class="iv-cov">
          <caption class="visually-hidden">Topics, their questions and divisions</caption>
          <thead><tr><th scope="col">Topic and page to review</th><th scope="col" class="num">Questions</th><th scope="col">Divisions</th></tr></thead>
          <tbody>{rows}</tbody>
        </table></div>
      </section>
    </div>
    <div class="iv-gap"></div>
  </div>
  {share_dialog(site, "../")}
</main>"""
    mine = f"""<main id="main" class="page iv"{league}>
  <div class="wrap">
    <header class="iv-head"><h1>Your interviews</h1><p>Every mock interview you have done, with its report.</p></header>
    <div id="yi"></div>
    <p class="iv-nojs">Your interviews need JavaScript.</p>
    <script type="application/json" id="iv-data">{payload(site, dict(d, qs=[]))}</script>
    <div class="iv-gap"></div>
  </div>
  {share_dialog(site, "../../")}
</main>"""
    css = f'\n<link rel="stylesheet" href="{{}}assets/interview.css?v={site.ver("interview.css")}">'
    return {"account/interviews/": site.shell(
        title="Your interviews: Andra Markets",
        desc="Your mock interviews on Andra Markets, with their reports and your progress.",
        body=mine, home="../../", base="../../", path="account/interviews/", index=False,
        scripts=("league-api.js", "interview-core.js", "your-interviews.js"), head=css.format("../../")),
            "interview-simulator/": site.shell(
        title="Interview simulator: Andra Markets",
        desc="A mock interview for IB, S&amp;T, asset management, private equity, quant and fit: answer aloud or typed against the clock, check the key points and get a report.",
        body=body, home="../", base="../", path="interview-simulator/",
        scripts=("league-api.js", "interview-core.js", "interview-sim.js"),
        head=css.format("../"))}
