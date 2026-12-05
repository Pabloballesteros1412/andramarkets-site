"""Division test (division-test/): twelve questions that recommend a division, for readers who are signed in.

Owner-approved mock, 5 Dec 2026 (docs/proposals/division-quiz.html); linked from the account page and the
Careers map, not from the menu (owner, the same day). The questions and their scoring are in
data/division_quiz.json, embedded at build time as a JSON data block with the names of the technical topics;
assets/division-test.js runs the test and keeps the result in the reader's account (Supabase Auth's own
user data, key division_test), so it needs no table of its own. Signed out, the page asks the reader to sign
in. Without JavaScript it says the test needs it.
"""
import json

QUIZ = "division_quiz.json"


def load(site):
    return json.loads((site.ROOT / "data" / QUIZ).read_text(encoding="utf-8"))


def data_block(payload):
    """A JSON data block no text can break out of (the browser never runs it)."""
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    raw = raw.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    return f'<script type="application/json" id="dv-data">{raw}</script>'


def pages(site):
    """{output path: page HTML}. site is tools/build_site.py, for shell(), esc() and the loaders."""
    quiz = load(site)
    topics = {t["slug"]: site.html.unescape(t["name"]) for t in site.load_technicals()}
    for d in quiz["divisions"]:
        missing = [t for t in d["technicals"] if t not in topics]
        assert not missing, f"division test: {d['id']} names unknown topics {missing}"
    payload = {"divisions": quiz["divisions"], "questions": quiz["questions"], "topics": topics}
    n = len(quiz["questions"])
    six = "".join(f'<li><b>{site.esc(d["short"])}</b>{site.esc(d["name"])}</li>' for d in quiz["divisions"])
    esc = site.esc
    body = f"""<main id="main" class="page dv" data-api="{esc(site.SUPABASE_URL)}" data-key="{esc(site.SUPABASE_KEY)}">
  <div class="wrap">
    <section class="dv-start" id="dv-start" aria-labelledby="dv-title">
      <h1 class="dv-start__t" id="dv-title" tabindex="-1">Which division suits you?</h1>
      <p class="dv-start__lede">{n} questions about how you like to work. You get the division that fits you best, why, and where to start.</p>
      <p class="dv-start__meta"><span>{n} questions</span><span>About 3 minutes</span><span class="dv-in">Saved to your account</span></p>
      <div class="dv-js dv-in"><button type="button" class="btn dv-go">Start the test</button></div>
      <div class="dv-js dv-out"><a class="btn" href="../account/">Sign in to take the test</a><p class="dv-gate">Your result is kept with your account, so you can come back to it. <a href="../account/">Create an account</a></p></div>
      <p class="dv-nojs">The test runs in your browser and needs JavaScript, which is off or blocked here. Meanwhile, the <a href="../break-into-wall-street/#pw-roles">roles in Break into Wall Street</a> say what each division does and who it suits.</p>
      <ol class="dv-six">{six}</ol>
    </section>

    <section class="dv-q" id="dv-q" hidden aria-labelledby="dv-qh">
      <div class="dv-marks" aria-hidden="true"></div>
      <p class="dv-read" id="dv-qn"></p>
      <h2 class="dv-q__t" id="dv-qh" tabindex="-1"></h2>
      <div class="dv-opts" role="group" aria-labelledby="dv-qh"></div>
      <div class="dv-qnav"><button type="button" class="dv-text dv-back">Back</button><span class="dv-keys"></span></div>
    </section>

    <section class="dv-res" id="dv-res" hidden aria-labelledby="dv-rname">
      <div class="dv-hero">
        <p class="dv-read">Your division</p>
        <h2 class="dv-hero__t" id="dv-rname" tabindex="-1"></h2>
        <p class="dv-hero__line" id="dv-rline"></p>
        <p class="dv-hero__match" id="dv-rmatch"></p>
      </div>
      <div class="dv-row"><h3>How the six compare<small>Share of the most each could score</small></h3><ol class="dv-rank" id="dv-rank"></ol></div>
      <div class="dv-row"><h3>Why<small>Your answers that pointed here most</small></h3><ul class="dv-why" id="dv-why"></ul></div>
      <div class="dv-row"><h3>Where to start<small>On Andra Markets</small></h3><ul class="dv-next" id="dv-next"></ul></div>
      <div class="dv-saved"><p class="dv-saved__t" id="dv-saved" role="status" aria-live="polite"></p><button type="button" class="btn btn--ghost dv-again">Take the test again</button></div>
    </section>

    <div class="page__body dv-about">
      <section aria-labelledby="dv-how"><h2 id="dv-how">How it works</h2><p>Each answer gives points to the divisions it fits. Each division's points are divided by the most it could score, so a division that more answers can point to is not favoured, and the highest share is your division. The closest other division is shown too, and the reasons are the answers that pointed to yours most.</p><p>A guide, not a verdict: the best test of a division is to try its work, in the technical preparation, the interview simulator and the Trading Simulator.</p></section>
      <section aria-labelledby="dv-keep"><h2 id="dv-keep">What is kept</h2><p>Your result, your answers and the date are kept with your account, so the account page can show your division and you can see it again here. Taking the test again replaces them. Deleting your account deletes them. <a href="../privacy/#account">Privacy and cookies</a></p></section>
    </div>
  </div>
</main>
{data_block(payload)}"""
    return {"division-test/": site.shell(
        title="Which division suits you? Andra Markets",
        desc="Twelve questions about how you like to work, and the markets division that fits you best: investment banking, "
             "sales and trading, quant trading, asset management, equity research or hedge funds.",
        body=body, home="../", base="../", path="division-test/", scripts=("division-test.js",),
        head=f'\n<link rel="stylesheet" href="../assets/division-test.css?v={site.ver("division-test.css")}">')}
