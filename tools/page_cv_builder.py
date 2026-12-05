"""CV builder (cv-builder/): write a one-page CV from the guide's templates, see it as you type, print it to PDF.

Owner-approved mock, 5 Dec 2026 (docs/proposals/cv-builder.html); linked from "A one-page CV" in Break into
Wall Street (Edit this template, under each sample), the Careers map and the account page, not from the menu.
The thirteen templates are the guide's own (data/path_to_wall_street.json, cv.templates), embedded at build
time as a JSON data block; assets/cv-builder.js does the rest in the browser. What the reader writes is kept in
this browser only (localStorage, andra-cv) and is never sent: the page loads nothing from other sites. The
PDF is the browser's own print, of the sheet alone. Without JavaScript the page says the builder needs it and
links to the sample CVs.
"""
import json


def data_block(payload):
    """A JSON data block no text can break out of (the browser never runs it)."""
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    raw = raw.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    return f'<script type="application/json" id="cvb-data">{raw}</script>'


def pages(site):
    """{output path: page HTML}. site is tools/build_site.py, for shell(), esc() and the data."""
    cv = json.loads(site.CAREERS_DATA.read_text(encoding="utf-8"))["cv"]
    tpls = [{"id": t["id"], "chip": t.get("chip", t["name"]), "name": t["name"], "sample": t["sample"]}
            for t in cv["templates"]]
    n = len(tpls)
    words = {12: "twelve", 13: "thirteen", 14: "fourteen", 15: "fifteen"}.get(n, str(n))
    esc = site.esc
    chips = "".join(f'<button type="button" class="chip" data-id="{esc(t["id"])}" aria-pressed="false">{esc(t["chip"])}</button>'
                    for t in tpls)
    body = f"""<main id="main" class="page cvb">
  <div class="wrap">
    <p class="dd__crumbs"><a href="../break-into-wall-street/">Break into Wall Street</a> <span aria-hidden="true">/</span> CV builder</p>
    <header class="cvb-head">
      <h1 class="cvb-head__t">CV builder</h1>
      <p class="cvb-head__lede">Start from one of the {words} templates, write your own, and see it on one page as you type. Export it as a PDF.</p>
    </header>
    <p class="cvb-nojs">The CV builder runs in your browser and needs JavaScript, which is off or blocked here. The <a href="../break-into-wall-street/#pw-cv">sample CVs in Break into Wall Street</a> show each template, with what to put first.</p>

    <div class="cvb-app" hidden>
      <div class="cvb-start">
        <p class="cvb-lab" id="cvb-from">Start from</p>
        <div class="cvb-chips" role="group" aria-labelledby="cvb-from">{chips}</div>
        <button type="button" class="cvb-txt cvb-blank">Or start blank</button>
        <p class="cvb-ask" hidden role="alert"><span class="cvb-ask__t"></span> <button type="button" class="cvb-txt cvb-yes">Replace it</button> <button type="button" class="cvb-txt cvb-no">Keep mine</button></p>
      </div>

      <div class="cvb-tabs" role="tablist" aria-label="CV builder"><button type="button" role="tab" id="cvb-t-edit" aria-controls="cvb-form" aria-selected="true" data-t="edit">Edit</button><button type="button" role="tab" id="cvb-t-preview" aria-controls="cvb-prev" aria-selected="false" data-t="preview">Preview</button></div>

      <div class="cvb-work" data-tab="edit">
        <div class="cvb-form" id="cvb-form" role="tabpanel" aria-labelledby="cvb-t-edit"></div>
        <div class="cvb-prev" id="cvb-prev" role="tabpanel" aria-labelledby="cvb-t-preview">
          <div class="cvb-meter"><span class="cvb-meter__t"></span><span class="cvb-meter__bar" aria-hidden="true"><i></i></span></div>
          <p class="visually-hidden" role="status" aria-live="polite" id="cvb-live"></p>
          <div class="cvb-box" role="region" aria-label="Your CV as it will print"><div class="cvb-paper"></div></div>
          <div class="cvb-foot">
            <button type="button" class="btn cvb-pdf">Export PDF</button>
            <span class="cvb-lab" id="cvb-paper-l">Paper</span>
            <span role="group" aria-labelledby="cvb-paper-l" class="cvb-papers"><button type="button" class="chip" data-paper="letter" aria-pressed="true">US Letter</button><button type="button" class="chip" data-paper="A4" aria-pressed="false">A4</button></span>
          </div>
          <p class="cvb-saved"><span class="cvb-saved__t">Saved only in this browser. Nothing you write is sent.</span> <button type="button" class="cvb-txt cvb-del">Delete it</button></p>
        </div>
      </div>
    </div>

    <div class="page__body cvb-about">
      <section aria-labelledby="cvb-how"><h2 id="cvb-how">How it works</h2><p>Pick the template closest to you, by division, profile or country, or start blank, and write over it. The sheet on the right is the page as it will print. Above it, the meter says whether your CV still fits on one page and, if not, by how many lines it runs over. Under each entry, short checks flag a line with no number, a line that does not start with a verb, and a line longer than two lines on the page.</p><p>Export PDF opens your browser's print window with the sheet alone: choose Save as PDF there. Name the file after yourself, for example "Name, CV". Every name, firm and figure in the templates is an example to replace with your own.</p></section>
      <section aria-labelledby="cvb-keep"><h2 id="cvb-keep">Kept in this browser</h2><p>What you write is saved in this browser's storage on this device, and only there. It is never sent to Andra Markets or anyone else: there is no account and no server behind the builder, and the page loads nothing from other sites. Delete it removes it, and so does clearing this site's data in your browser or closing a private window. The PDF you save is yours to keep. <a href="../privacy/#storage">Privacy and cookies</a></p><p>A guide, not a promise: no template or check can guarantee an interview. Each firm decides what it asks for; follow its instructions where they differ.</p></section>
    </div>
  </div>
</main>
{data_block({"templates": tpls})}"""
    return {"cv-builder/": site.shell(
        title="CV builder: a one-page finance CV, Andra Markets",
        desc=f"Write a one-page CV for investment banking, sales and trading, asset management, research, quant or hedge "
             f"funds from {words} templates, see it on one page as you type and export it as a PDF. Kept in your browser.",
        body=body, home="../", base="../", path="cv-builder/", scripts=("cv-builder.js",),
        head=f'\n<link rel="stylesheet" href="../assets/cv-builder.css?v={site.ver("cv-builder.css")}">')}
