/* The CV builder (cv-builder/; DESIGN.md, CV builder). The templates come from the page's data block (the
   guide's sample CVs, data/path_to_wall_street.json). What the reader writes is kept in this browser only
   (localStorage, andra-cv: the CV, the template it started from and the paper size) and is never sent. The
   PDF is the browser's own print, of the sheet alone. */
(function () {
  var root = document.querySelector("main.cvb"), data = document.getElementById("cvb-data");
  if (!root || !data) return;
  var T = JSON.parse(data.textContent).templates, STORE = "andra-cv";
  var q = function (s) { return root.querySelector(s); };
  var app = q(".cvb-app"), formEl = q(".cvb-form"), paper = q(".cvb-paper"), box = q(".cvb-box"), work = q(".cvb-work");
  var VERBS = /^(built|led|ran|prepared|analysed|analyzed|created|managed|wrote|grew|cut|designed|developed|presented|organised|organized|trained|researched|drafted|screened|completed|recorded|rewrote|handled|served|tutored|worked|won|argued|used|audited|rotated|lead|manage|organise|organize|run|write|launched|negotiated|delivered|reduced|increased|raised|modelled|modeled|valued|pitched|advised|coordinated|implemented|improved|identified|supported|founded|co-founded|taught|mentored|tested|traded|forecast|forecasted|automated|programmed|coded|published|translated|volunteered|represented|chaired|captained|coached|achieved|ranked|placed|scored|selected|awarded|studied|compared|reviewed|assessed|evaluated|monitored|tracked|summarised|summarized|interviewed|sourced|structured|executed|initiated|streamlined|restructured|reconciled|priced|hedged|backtested|scraped|cleaned|visualised|visualized|wrote|edited|hosted|recruited|grew|doubled|halved|saved|cut|secured|closed|opened|expanded|built)\b/i;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var byId = {}; T.forEach(function (t) { byId[t.id] = t; });
  var copy = function (x) { return JSON.parse(JSON.stringify(x)); };
  function blank() {
    return { name: "", contact: "", sections: [
      { title: "Education", rows: [{ left: "", right: "", sub: "", subright: "", bullets: [] }] },
      { title: "Experience", rows: [{ left: "", right: "", bullets: [] }] },
      { title: "Skills and interests", rows: [{ left: "", bullets: [] }] }] };
  }
  function base(id) { return id && byId[id] ? copy(byId[id].sample) : blank(); }

  // State, kept in this browser -------------------------------------------------------------
  var st = { v: 1, tpl: "ib", paper: "letter", cv: null }, kept = true, timer = 0;
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE));
      if (s && s.v === 1 && s.cv && Array.isArray(s.cv.sections)) return s;
    } catch (e) { /* none, or unreadable */ }
    return null;
  }
  function save() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      try { localStorage.setItem(STORE, JSON.stringify(st)); kept = true; } catch (e) { kept = false; }
      q(".cvb-saved__t").textContent = kept ? "Saved only in this browser. Nothing you write is sent."
        : "This browser is not keeping your CV (a private window, or site data turned off): export it before you leave.";
    }, 250);
  }
  function edited() { return JSON.stringify(st.cv) !== JSON.stringify(base(st.tpl)); }

  // Choosing a template, asking first when it would replace the reader's own words -------------------
  var pending;
  function choose(id) {
    if (edited()) {
      pending = id;
      q(".cvb-ask__t").textContent = id ? "Start from the " + byId[id].name + " template? It replaces the CV you have written here." : "Start blank? It replaces the CV you have written here.";
      q(".cvb-ask").hidden = false; q(".cvb-yes").focus();
      return;
    }
    start(id);
  }
  function start(id) {
    q(".cvb-ask").hidden = true;
    st.tpl = id && byId[id] ? id : null; st.cv = base(st.tpl);
    chips(); form(); draw(); save();
  }
  function chips() { [].forEach.call(root.querySelectorAll(".cvb-chips .chip"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-id") === st.tpl ? "true" : "false"); }); }

  // The form --------------------------------------------------------------------------------
  function checks(lines) {
    var out = [];
    lines.forEach(function (b) {
      b = b.trim(); if (!b) return;
      if (!/\d/.test(b)) out.push("No number: add one if you have it");
      if (!VERBS.test(b)) out.push("Start with a verb (built, led, wrote…)");
      if (b.length > 170) out.push("Longer than two lines: cut it");
    });
    return out.filter(function (x, i) { return out.indexOf(x) === i; });
  }
  function field(label, attrs, value, area, rows) {
    return '<label class="cvb-f"><span>' + label + "</span>" + (area
      ? "<textarea " + attrs + ' rows="' + rows + '">' + esc(value) + "</textarea>"
      : "<input " + attrs + ' value="' + esc(value) + '" autocomplete="off">') + "</label>";
  }
  function form() {
    var cv = st.cv, h = "<h2>You</h2>" + field("Name", 'data-k="name" autocomplete="name"', cv.name) + field("Contact line", 'data-k="contact"', cv.contact);
    cv.sections.forEach(function (s, si) {
      h += '<div class="cvb-sec">' + '<div class="cvb-sec__t">' + field("Section", 'data-s="' + si + '" data-k="title"', s.title) + "</div>";
      s.rows.forEach(function (r, ri) {
        var at = 'data-s="' + si + '" data-r="' + ri + '" ';
        h += '<div class="cvb-item"><div class="cvb-two">' + field("Title", at + 'data-k="left"', r.left) + field("Dates or place", at + 'data-k="right"', r.right) + "</div>" +
          (r.sub !== undefined ? '<div class="cvb-two">' + field("Degree", at + 'data-k="sub"', r.sub) + field("Grade", at + 'data-k="subright"', r.subright) + "</div>" : "") +
          field("Lines, one per line", at + 'data-k="bullets"', (r.bullets || []).join("\n"), true, Math.max(2, (r.bullets || []).length + 1)) +
          '<ul class="cvb-checks" data-checks="' + si + "-" + ri + '">' + checks(r.bullets || []).map(function (c) { return "<li>" + c + "</li>"; }).join("") + "</ul>" +
          '<div class="cvb-bar"><button type="button" class="cvb-txt" data-del="' + si + "-" + ri + '">Remove entry</button></div></div>';
      });
      h += '<div class="cvb-bar"><button type="button" class="cvb-txt" data-add="' + si + '">Add an entry</button><button type="button" class="cvb-txt" data-delsec="' + si + '">Remove section</button></div></div>';
    });
    h += '<button type="button" class="btn btn--ghost cvb-addsec">Add a section</button>';
    formEl.innerHTML = h;
  }
  formEl.addEventListener("input", function (e) {
    var el = e.target, k = el.getAttribute("data-k"), s = el.getAttribute("data-s"), r = el.getAttribute("data-r"), cv = st.cv;
    if (!k) return;
    if (s === null) cv[k] = el.value;
    else if (r === null) cv.sections[s][k] = el.value;
    else if (k === "bullets") {
      var lines = el.value.split("\n");
      cv.sections[s].rows[r].bullets = lines.filter(function (x) { return x.trim(); });
      formEl.querySelector('[data-checks="' + s + "-" + r + '"]').innerHTML = checks(lines).map(function (c) { return "<li>" + c + "</li>"; }).join("");
    } else cv.sections[s].rows[r][k] = el.value;
    draw(); save();
  });
  formEl.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var cv = st.cv, p, focus;
    if (b.hasAttribute("data-del")) { p = b.getAttribute("data-del").split("-"); cv.sections[p[0]].rows.splice(+p[1], 1); focus = '[data-add="' + p[0] + '"]'; }
    else if (b.hasAttribute("data-add")) { p = +b.getAttribute("data-add"); cv.sections[p].rows.push({ left: "", right: "", bullets: [] }); focus = '[data-s="' + p + '"][data-r="' + (cv.sections[p].rows.length - 1) + '"][data-k="left"]'; }
    else if (b.hasAttribute("data-delsec")) { cv.sections.splice(+b.getAttribute("data-delsec"), 1); focus = ".cvb-addsec"; }
    else if (b.classList.contains("cvb-addsec")) { cv.sections.push({ title: "New section", rows: [{ left: "", right: "", bullets: [] }] }); focus = '[data-s="' + (cv.sections.length - 1) + '"][data-k="title"]'; }
    else return;
    form(); draw(); save();
    var f = formEl.querySelector(focus); if (f) f.focus();
  });

  // The sheet and the one-page meter -------------------------------------------------------------
  function sheet() {
    var cv = st.cv, h = '<p class="cvb-name">' + esc(cv.name || "Your name") + '</p><p class="cvb-contact">' + esc(cv.contact) + "</p>";
    cv.sections.forEach(function (s) {
      h += '<div class="cvb-csec"><h4>' + esc(s.title) + "</h4>";
      s.rows.forEach(function (r) {
        if (r.left || r.right) h += '<div class="cvb-row"><b>' + esc(r.left) + "</b>" + (r.right ? "<span>" + esc(r.right) + "</span>" : "") + "</div>";
        if (r.sub || r.subright) h += '<div class="cvb-row cvb-sub"><span>' + esc(r.sub) + "</span><span>" + esc(r.subright) + "</span></div>";
        if (r.bullets && r.bullets.length) h += "<ul>" + r.bullets.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>";
      });
      h += "</div>";
    });
    return h;
  }
  var SIZE = { letter: [816, 1056], A4: [794, 1123] }, wasOver = null;
  function draw() {
    var wh = SIZE[st.paper] || SIZE.letter, H = wh[1];
    paper.style.width = wh[0] + "px";
    paper.innerHTML = sheet();
    paper.style.height = "auto";
    var used = paper.scrollHeight;
    if (!used) return; // hidden (the Edit tab on a phone): drawn again when shown
    var over = used > H, pct = Math.round(100 * used / H), lines = Math.ceil((used - H) / 18);
    paper.style.height = (over ? used : H) + "px";
    paper.insertAdjacentHTML("beforeend", '<div class="cvb-pg" aria-hidden="true" style="top:' + (H - 1) + 'px"></div>');
    q(".cvb-meter").classList.toggle("cvb-meter--over", over);
    q(".cvb-meter__bar i").style.width = Math.min(100, pct) + "%";
    q(".cvb-meter__t").innerHTML = over ? "<b>" + lines + " line" + (lines === 1 ? "" : "s") + " over one page</b> · cut or tighten" : "<b>Fits on one page</b> · " + pct + "% used";
    if (over !== wasOver && wasOver !== null) q("#cvb-live").textContent = over ? "Your CV now runs over one page." : "Your CV fits on one page again.";
    wasOver = over;
    scale();
  }
  function scale() {
    var k = Math.min(1, box.clientWidth / paper.offsetWidth);
    paper.style.transform = "scale(" + k + ")";
    box.style.height = (parseFloat(paper.style.height) * k) + "px";
  }
  window.addEventListener("resize", function () { if (paper.offsetWidth) scale(); });

  // Paper, PDF, tabs, delete ---------------------------------------------------------------------------
  var pageRule = document.createElement("style"); document.head.appendChild(pageRule);
  function papers() {
    [].forEach.call(root.querySelectorAll("[data-paper]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-paper") === st.paper ? "true" : "false"); });
    pageRule.textContent = "@media print{@page{size:" + (st.paper === "A4" ? "A4" : "letter") + ";margin:0}}";
  }
  [].forEach.call(root.querySelectorAll("[data-paper]"), function (b) {
    b.addEventListener("click", function () { st.paper = b.getAttribute("data-paper"); papers(); draw(); save(); });
  });
  var out = document.createElement("div"); out.className = "cvb-print"; document.body.appendChild(out);
  var title = document.title;
  q(".cvb-pdf").addEventListener("click", function () {
    out.innerHTML = '<div class="cvb-sheet" style="width:' + (SIZE[st.paper] || SIZE.letter)[0] + 'px">' + sheet() + "</div>";
    document.title = ((st.cv.name || "").trim() || "Your name") + ", CV";
    window.print();
  });
  window.addEventListener("afterprint", function () { document.title = title; out.innerHTML = ""; });
  [].forEach.call(root.querySelectorAll(".cvb-tabs [role=tab]"), function (b, i, all) {
    b.addEventListener("click", function () { tab(b.getAttribute("data-t")); });
    b.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      var n = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length]; tab(n.getAttribute("data-t")); n.focus();
    });
  });
  function tab(t) {
    work.setAttribute("data-tab", t);
    [].forEach.call(root.querySelectorAll(".cvb-tabs [role=tab]"), function (x) { var on = x.getAttribute("data-t") === t; x.setAttribute("aria-selected", on ? "true" : "false"); x.tabIndex = on ? 0 : -1; });
    draw();
  }
  [].forEach.call(root.querySelectorAll(".cvb-chips .chip"), function (b) { b.addEventListener("click", function () { choose(b.getAttribute("data-id")); }); });
  q(".cvb-blank").addEventListener("click", function () { choose(null); });
  q(".cvb-yes").addEventListener("click", function () { start(pending); });
  q(".cvb-no").addEventListener("click", function () { q(".cvb-ask").hidden = true; });
  q(".cvb-del").addEventListener("click", function () {
    var b = q(".cvb-del");
    if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Delete it from this browser? Yes, delete"; return; }
    b.removeAttribute("data-sure"); b.textContent = "Delete it";
    try { localStorage.removeItem(STORE); } catch (e) { /* nothing kept */ }
    clearTimeout(timer);
    st.tpl = "ib"; st.cv = base("ib"); chips(); form(); draw();
    q(".cvb-saved__t").textContent = "Deleted from this browser. The template below is not saved until you change it.";
  });

  // Start: the reader's saved CV, else the template the link asked for, else the first -----------------
  root.classList.add("cvb--js"); app.hidden = false;
  var saved = load(), want = (location.search.match(/[?&]t=([\w-]+)/) || [])[1];
  if (saved) { st = saved; st.v = 1; if (!SIZE[st.paper]) st.paper = "letter"; if (st.tpl && !byId[st.tpl]) st.tpl = null; }
  else { st.tpl = want && byId[want] ? want : T[0].id; st.cv = base(st.tpl); }
  papers(); chips(); form(); tab("edit");
  if (saved && want && byId[want] && want !== st.tpl) choose(want);
})();
