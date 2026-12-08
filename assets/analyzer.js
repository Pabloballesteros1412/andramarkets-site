/* Filing Analyzer (analyzer/). A drone flies over a filing's real text and stops at each finding
   of the subjects the reader chose; an end card counts them and a brief is built from them with
   templates. No AI runs in the browser: the text and the findings are the records that
   scripts/filings/run.py writes, handed over by the Edge Function "filings" to the accounts of
   the preview only (assets/league-api.js). The drone itself is assets/analyzer-drone.js.

   The film is one frame 1080 units wide, scaled to the screen. Every coordinate below is in
   those units. */
(function () {
  "use strict";

  // ---------- Constants ----------
  var CATS = ["capital", "risk", "tech", "stakes", "rivals", "products"];
  var CAT_NAME = { capital: "Capital", risk: "Risk", tech: "Fabs", stakes: "Stakes", rivals: "Rivals", products: "Products" };
  // Colour says what a finding means, not its subject: green good, red bad, orange a risk, pink a plain fact.
  var TONE = { good: "#00E06A", bad: "#FF2D3F", risk: "#FF8A00", data: "#FF4FA3" }, TONES = ["good", "risk", "bad", "data"], TONE_RGB = {};
  TONES.forEach(function (t) { var h = TONE[t]; TONE_RGB[t] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
  function tone(f) { return f.category === "risk" ? "risk" : f.kind === "pos" ? "good" : f.kind === "neg" ? "bad" : "data"; }
  function fcol(f) { return TONE[tone(f)]; }
  function frgb(f) { return TONE_RGB[tone(f)]; }
  // Subjects have no colour of their own any more, except risk.
  var CAT_COL = { capital: TONE.data, risk: TONE.risk, tech: TONE.data, stakes: TONE.data, rivals: TONE.data, products: TONE.data };
  var CAT_RGB = {};
  TONES.forEach(function (t) { CAT_COL[t] = TONE[t]; });
  // Words are coloured by what they say too: a keyword of the risk subject is orange, a word of gain green, a word of loss red.
  var GOOD_W = /^(growth|grew|grow|grows|increase[ds]?|increasing|higher|record|profit(s|able|ability)?|gains?|gained|improve[ds]?|improvements?|strong(er)?|strength|exceed(ed|s)?|expand(ed|s|ing)?|expansion|benefit(s|ed)?|leading|leadership|success(ful|fully)?|advantages?|opportunit(y|ies)|award(ed|s)?|innovati(on|ons|ve))$/;
  var BAD_W = /^(loss(es)?|decline[ds]?|declining|decrease[ds]?|lower|impairments?|adverse(ly)?|weak(er|ness)?|delay(s|ed)?|shortages?|litigation|lawsuits?|penalt(y|ies)|default|fail(ed|s|ure|ures)?|harm(ed|ful)?|negative(ly)?|restructuring|layoffs?|disruptions?|discontinu(e|ed|ation)|slowed|deficit)$/;
  function wordTone(el) {
    var t = (el.textContent || "").toLowerCase().replace(/[^a-z]/g, "");
    if (el.dataset.c === "risk") return "risk";
    return GOOD_W.test(t) ? "good" : BAD_W.test(t) ? "bad" : el.dataset.c ? "data" : "";
  }
  CATS.concat(TONES).forEach(function (c) { var h = CAT_COL[c]; CAT_RGB[c] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
  var DEPTH = { quick: { n: 6, name: "Quick" }, standard: { n: 12, name: "Standard" }, deep: { n: 99, name: "Deep" } };
  var EFFECTS = ["marker", "circle", "brackets", "wave", "redact", "callout"];
  var LEGS = [38, 78, 112, 148];              // degrees from the heading, front to back
  var REACH = [160, 136, 128, 152];           // at the craft's base size
  var GROUP_A = [0, 3, 5, 6];                 // one tetrapod (legs: L1 R1 L2 R2 L3 R3 L4 R4)
  var KNEE = ["#8FA3B8", "#F2C14E", "#F28C38", "#F29BB7", "#A98BFF", "#4C8DFF", "#F28C38", "#F2C14E"];
  var MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace';
  var MARK = 0.6, HOLD = 0.25;                 // seconds the laser takes to select a phrase, and the rest on it after
  var FW = 1080, PB = 152, S = 2, WIDE = false, SIDE = 440, TOP = 0;             // frame width, panel bottom, craft scale
  var BUG = "drone", API = window.AndraLeague;
  window.AnalyzerDrone = { drone: window.AnalyzerDrone };
  var BS = BUG === "drone" ? 1.7 : BUG === "horsetop" ? 1.75 : BUG === "horse" ? 2.1 : BUG === "mantis" ? 1.9 : 1;      // the drone is drawn at the craft's size, legs and all
  var REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var $ = function (id) { return document.getElementById(id); };
  var frame = $("frame"), world = $("world"), canvas = $("canvas"), ctx = canvas.getContext("2d"), logEl = $("log");

  // ---------- Profile (localStorage, wrapped) and the URL ----------
  function loadProfile() {
    var p = { t: "INTC", c: CATS.slice(), d: "deep" };
    try { var s = JSON.parse(localStorage.getItem("andra.analyzer") || "null"); if (s) p = Object.assign(p, s); } catch (e) { /* private mode */ }
    var q = new URLSearchParams(location.search);
    if (q.get("t")) p.t = q.get("t").toUpperCase();
    if (q.get("c")) p.c = q.get("c").split(",").filter(function (c) { return CATS.indexOf(c) >= 0; });
    if (q.get("d") && DEPTH[q.get("d")]) p.d = q.get("d");
    if (!p.c || !p.c.length) p.c = CATS.slice();
    return p;
  }
  function saveProfile(p) {
    try { localStorage.setItem("andra.analyzer", JSON.stringify(p)); } catch (e) { /* private mode */ }
    var q = new URLSearchParams(location.search);
    q.set("t", p.t); q.set("c", p.c.join(",")); q.set("d", p.d);
    try { history.replaceState(null, "", "?" + q.toString()); } catch (e) { /* file: */ }
  }
  var profile = loadProfile();

  // ---------- Data ----------
  var index = { entities: [] };
  // The data is not published with the site: the Edge Function "filings" hands it to an account that may
  // open the analyzer (assets/league-api.js carries the session). A refusal closes the page.
  function getJSON(file) {
    return API.fn("filings", { f: file }).then(function (j) { if (!j || j.error) throw new Error((j && j.error) || "server"); return j; });
  }
  function loadIndex() { return getJSON("index.json").then(function (ix) { index = ix; }); }
  function loadFiling(t) {
    var e = index.entities.find(function (x) { return x.ticker === t; }) || index.entities[0];
    return getJSON(e.filings[0].file).then(function (d) { d._ent = e; d._file = e.filings[0].file; return d; });
  }
  function shortName(n) { return (n || "").replace(/,? (Inc|Corp|Corporation|Co|LLC|L\.?P\.?|Ltd|plc|N\.V\.|SE|AG|Holdings?)\.?$/i, "").replace(/\s+/g, " "); }
  function mono(t) { return t.replace(/^F\d+$/, "13F").slice(0, 4); }
  function docName(d) { return shortName(d.manager ? d.manager.manager : (d._ent && d._ent.name) || d.name); }
  function fy(d) { return d.fy || (d.kind === "fund" ? "Q" + Math.ceil((+d.period.slice(5, 7)) / 3) + " " + d.period.slice(2, 4) : "FY" + d.period.slice(2, 4)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function sectionName(k) { return k === "cover" ? "Cover" : k === "table" ? "Information table" : k ? "Item " + String(k).split(".").pop() : ""; }
  function whereOf(f) { return f.where || (doc.pages[f.at[0]] && doc.pages[f.at[0]].foot) || sectionName(f.section) || "Cover"; }
  function pageRef(label) { return /^\d+$/.test(String(label)) ? "P." + label : String(label || "").toUpperCase(); }

  // ---------- Pages as words ----------
  var W = null, sheets = [], doc = null, plan = [], wordsScanned = 0;
  function buildPages(d) {
    world.innerHTML = "";
    world.style.setProperty("--co", d.color || "#0068b5");
    var frag = document.createDocumentFragment();
    d.pages.forEach(function (p, pi) {
      var cover = String(p.label).toLowerCase() === "cover";
      var sh = document.createElement("article"); sh.className = "cr-sheet" + (cover ? " cr-sheet--cover" : ""); sh.dataset.p = pi;
      var top = document.createElement("span"); top.className = "cr-sheet__top"; top.textContent = "Table of Contents";
      sh.appendChild(top);
      p.blocks.forEach(function (b, bi) {
        var el = document.createElement("p");
        if (b.h) el.className = "h" + (cover && /^(FORM 10-K|FORM 20-F|FORM 10-Q|[A-Z ,.&]+ CORPORATION|[A-Z ,.&]+ INC\.?)$/.test(b.t) ? " xl" : "");
        else if (b.r) el.className = "r";
        var cats = {};
        (b.k || []).forEach(function (k) { cats[k[0]] = k[1]; });
        var toks = b.t.split(" ");
        for (var i = 0; i < toks.length; i++) {
          var s = document.createElement("span");
          s.textContent = toks[i];
          s.dataset.k = pi + "." + bi + "." + i;
          if (cats[i]) s.dataset.c = cats[i];
          el.appendChild(s);
          if (i < toks.length - 1) el.appendChild(document.createTextNode(" "));
        }
        sh.appendChild(el);
      });
      var foot = document.createElement("div"); foot.className = "cr-sheet__foot";
      foot.innerHTML = "<span>" + esc(p.foot || sectionName(p.blocks[0] && p.blocks[0].s) || (cover ? "Cover" : "")) + "</span><b>" + esc(/^\d+$/.test(String(p.label)) ? p.label : "") + "</b>";
      sh.appendChild(foot);
      frag.appendChild(sh);
    });
    world.appendChild(frag);
  }

  function measure() {
    var base = world.getBoundingClientRect(), k = 1 / scale;
    var spans = world.querySelectorAll("span[data-k]");
    W = { x: new Float32Array(spans.length), y: new Float32Array(spans.length), w: new Float32Array(spans.length), h: new Float32Array(spans.length),
          cat: new Array(spans.length), key: {}, grid: {}, seen: new Uint8Array(spans.length), el: spans };
    for (var i = 0; i < spans.length; i++) {
      var r = spans[i].getBoundingClientRect();
      W.x[i] = (r.left - base.left) * k; W.y[i] = (r.top - base.top) * k; W.w[i] = r.width * k; W.h[i] = r.height * k;
      W.cat[i] = wordTone(spans[i]);
      W.key[spans[i].dataset.k] = i;
      var gk = ((W.x[i] + W.w[i] / 2) >> 6) + ":" + ((W.y[i] + W.h[i] / 2) >> 6);
      (W.grid[gk] || (W.grid[gk] = [])).push(i);
    }
    sheets = Array.prototype.map.call(world.querySelectorAll(".cr-sheet"), function (el) {
      var r = el.getBoundingClientRect(), p = doc.pages[+el.dataset.p];
      return { top: (r.top - base.top) * k, bottom: (r.bottom - base.top) * k, left: (r.left - base.left) * k, right: (r.right - base.left) * k, label: p.label, foot: p.foot };
    });
    W.height = world.scrollHeight;
  }
  function near(x, y, r, fn) {
    var x0 = (x - r) >> 6, x1 = (x + r) >> 6, y0 = (y - r) >> 6, y1 = (y + r) >> 6, r2 = r * r;
    for (var gx = x0; gx <= x1; gx++) for (var gy = y0; gy <= y1; gy++) {
      var cell = W.grid[gx + ":" + gy];
      if (!cell) continue;
      for (var n = 0; n < cell.length; n++) {
        var i = cell[n], dx = W.x[i] + W.w[i] / 2 - x, dy = W.y[i] + W.h[i] / 2 - y;
        if (dx * dx + dy * dy <= r2) fn(i, dx * dx + dy * dy);
      }
    }
  }
  function phraseRects(f) {
    var a = f.at, lines = [];
    for (var t = a[2]; t < a[3]; t++) {
      var i = W.key[a[0] + "." + a[1] + "." + t];
      if (i === undefined) continue;
      var L = lines[lines.length - 1];
      if (L && Math.abs(L.y - W.y[i]) < 4) L.r = W.x[i] + W.w[i];
      else lines.push({ x: W.x[i], y: W.y[i], r: W.x[i] + W.w[i], h: W.h[i] });
    }
    lines.forEach(function (L) { L.w = L.r - L.x; });
    return lines;
  }

  // ---------- Panel ----------
  var found = [], curPage = 0, lastCat = "";
  function renderTabs() {
    var counts = {}; found.forEach(function (f) { counts[f.category] = (counts[f.category] || 0) + 1; });
    var tabs = $("tabs"); tabs.innerHTML = "";
    CATS.forEach(function (c) {
      var b = document.createElement("span");
      b.className = "cr-tab" + (counts[c] ? " has" : "") + (c === lastCat ? " on" : "");
      b.style.setProperty("--c", CAT_COL[c]);
      b.innerHTML = "<i></i>" + CAT_NAME[c] + " " + (counts[c] || 0);
      tabs.appendChild(b);
    });
  }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function updateSub() {
    var sh = sheets[curPage];
    var lab = sh ? (/^\d+$/.test(String(sh.label)) ? sh.label : String(sh.label || "–").toUpperCase()) : "–";
    $("sub").textContent = "WORDS SCANNED " + wordsScanned.toLocaleString("en-US") + "  ·  PAGE " + lab + " / " + doc.pages_total + "  ·  " + mono(doc.ticker) + " " + doc.form + " " + fy(doc);
    var n = sh && /^\d+$/.test(String(sh.label)) ? +sh.label : 0;
    $("progress").style.width = (FW * n / doc.pages_total).toFixed(1) + "px";
  }
  function addRow(f) {
    found.push(f); lastCat = f.category;
    var li = document.createElement("li"); li.style.setProperty("--c", fcol(f));
    li.innerHTML = '<span class="v">' + esc(f.value) + '</span><span class="t"><span class="l">' + esc(f.label) + '</span><span class="w">' +
      esc(CAT_NAME[f.category].toUpperCase() + "  ·  " + whereOf(f) + ", " + pageRef(f.page)) + "</span></span>";
    var ol = $("found"); ol.insertBefore(li, ol.firstChild);
    while (ol.children.length > (WIDE ? 40 : 3)) ol.removeChild(ol.lastChild);
    var b = $("stFound"); b.textContent = pad2(found.length);
    b.classList.add("hot"); b.style.color = fcol(f);
    requestAnimationFrame(function () { requestAnimationFrame(function () { b.classList.remove("hot"); b.style.color = ""; }); });
    renderTabs();
  }

  // ---------- The terminal: lines typed out, a block cursor in the colour of the moment ----------
  var tq = [], tlines = [], typing = null, tcol = "";
  function say(text, cls, col) { tq.push({ text: text, cls: cls || "", col: col || "" }); }
  function tick(dt) {
    if (!typing && tq.length) { typing = tq.shift(); typing.n = 0; tlines.push(typing); if (tlines.length > 7) tlines.shift(); }
    if (typing) {
      typing.n = Math.min(typing.text.length, typing.n + dt * (tq.length > 2 ? 160 : 70));
      if (typing.col) tcol = typing.col;
      if (typing.n >= typing.text.length) typing = null;
      renderLog();
    }
  }
  function renderLog() {
    logEl.style.setProperty("--c", tcol || "#d0d0d0");
    logEl.innerHTML = tlines.map(function (L, i) {
      var t = esc(L.text.slice(0, Math.floor(L.n))), st = L.col ? ' style="color:' + L.col + '"' : "";
      return "<span class=\"" + L.cls + "\"" + st + ">" + t + "</span>" + (i === tlines.length - 1 ? '<span class="cur"></span>' : "");
    }).join("\n");
  }

  // ---------- Frame and canvas ----------
  var DPR = Math.min(1.5, window.devicePixelRatio || 1), scale = 1, H = 1920;
  function resize() {
    // Under the site's header. On a wide screen the filing stands at the left and the banner becomes a column
    // at the right, out of the scaled frame, listing every finding; on a narrow one it is the slim banner on top.
    var vw = innerWidth, vh = innerHeight, hd = document.querySelector(".site-header"), panel = $("panel");
    TOP = hd ? Math.max(0, Math.round(hd.getBoundingClientRect().bottom)) : 0;
    WIDE = vw >= 1100; PB = WIDE ? 0 : 152;
    document.documentElement.classList.toggle("an-wide", WIDE);
    document.documentElement.style.setProperty("--an-top", TOP + "px");
    if (WIDE && panel.parentNode === frame) $("cr").appendChild(panel);
    else if (!WIDE && panel.parentNode !== frame) frame.insertBefore(panel, canvas);
    var area = WIDE ? vw - SIDE : vw;
    scale = WIDE ? Math.min((area - 64) / FW, 0.9) : Math.min(vw / FW, vw > 700 ? (vh - TOP) / 1350 : 9);
    H = (vh - TOP) / scale;
    frame.style.transform = "scale(" + scale + ")";
    frame.style.top = TOP + "px";
    frame.style.left = ((area - FW * scale) / 2) + "px";
    frame.style.height = H + "px";
    canvas.style.height = H + "px";
    canvas.width = Math.round(FW * scale * DPR); canvas.height = Math.round(H * scale * DPR);
  }
  var cam = { y: 0, v: 0 };
  function camTarget() { return Math.max(0, Math.min(W.height - H, craft.y - (PB + (H - PB) * 0.42))); }

  // ---------- The craft ----------
  var craft = null;
  function makeDrone(x, y) {
    var legs = [];
    for (var i = 0; i < 8; i++) {
      var pair = i >> 1, side = i % 2 === 0 ? -1 : 1;
      legs.push({ pair: pair, side: side, ang: LEGS[pair] * Math.PI / 180, reach: REACH[pair], foot: null, from: null, to: null, t: 1, dur: 5, col: KNEE[i], lift: 0 });
    }
    return { x: x, y: y, h: Math.PI / 2, v: 0, legs: legs, group: 0, gTick: 0, silk: 1 };
  }
  function legRest(sp, L) {
    var a = sp.h + L.side * L.ang, r = L.reach * S * 0.8;
    return [sp.x + Math.cos(a) * r, sp.y + Math.sin(a) * r];
  }
  function legHip(sp, L) {
    var a = sp.h + L.side * (0.35 + L.pair * 0.5), r = 9 * S;
    return [sp.x + Math.cos(sp.h) * 4 * S + Math.cos(a) * r, sp.y + Math.sin(sp.h) * 4 * S + Math.sin(a) * r];
  }
  function snapToWord(x, y) {
    var best = -1, bd = 1e9;
    near(x, y, 34 * S + 8, function (i, d2) { if (d2 < bd) { bd = d2; best = i; } });
    if (best < 0) return { x: x, y: y, cat: "" };
    return { x: W.x[best] + W.w[best] / 2, y: W.y[best] + W.h[best] * 0.6, cat: W.cat[best] };
  }

  // ---------- Effects and particles ----------
  var settled = [], ripples = [], boxes = [], marks = [], confetti = [], waves = [], flights = [], live = null;
  function ripple(x, y, cat) { ripples.push({ x: x, y: y, t: 0, col: cat ? CAT_RGB[cat] : [150, 150, 150] }); }

  // ---------- The run ----------
  var state = "idle", stepIdx = 0, timer = 0, effectIdx = 0;
  function choosePlan(d) {
    var all = d.findings.filter(function (f) { return profile.c.indexOf(f.category) >= 0; });
    var n = DEPTH[profile.d].n;
    if (all.length > n) {
      var pick = [], step = all.length / n;
      for (var k = 0; k < n; k++) pick.push(all[Math.floor(k * step)]);
      all = pick;
    }
    return all;
  }
  function start() {
    found = []; lastCat = ""; $("found").innerHTML = ""; $("stFound").textContent = "00"; $("brief").hidden = true;
    tq = []; tlines = []; typing = null; tcol = ""; logEl.innerHTML = "";
    ripples = []; boxes = []; marks = []; confetti = []; waves = []; flights = []; live = null;
    out = null; setOut(false); $("brief").classList.remove("in");
    if (W) W.seen.fill(0);
    settled = [];
    wordsScanned = 0; stepIdx = 0; effectIdx = 0; curPage = 0;
    doc.findings.forEach(function (f) { delete f._logged; });
    plan = choosePlan(doc); renderTabs(); updateSub();
    cam.y = 0; cam.v = 0;
    var form = doc.form, cik = String(doc.cik || "").padStart(10, "0");
    say("$ andra analyze --cik " + cik + " --form " + form + (doc.kind === "fund" ? " --period " + doc.period : " --fy " + doc.period.slice(0, 4)));
    say("  fetched filing · " + doc.pages_total + "+ pages · indexing…", "d");
    var first = plan[0] ? phraseRects(plan[0])[0] : null, sh = sheets[plan[0] ? plan[0].at[0] : 0] || sheets[0];
    // As in the video: the first page is shown from its top and the craft comes down on its thread there.
    var lx = first && first.y < sh.top + 700 ? Math.min(sh.right - 140, Math.max(sh.left + 180, first.x + 120)) : sh.left + 300;
    var ly = first && first.y < sh.top + 700 ? Math.max(sh.top + 260, first.y - 140) : sh.top + 330;
    cam.y = Math.max(0, Math.min(W.height - H, sh.top - 505));
    craft = makeDrone(lx, cam.y + PB - 120);
    craft.dropFrom = craft.y; craft.dropTo = ly;
    craft.legs.forEach(function (L) { L.foot = legRest(craft, L); });
    state = REDUCED ? "end" : "intro"; timer = 0;
    world.style.transform = "translate3d(0," + (-cam.y).toFixed(1) + "px,0)";
    if (REDUCED) { plan.forEach(function (f) { found.push(f); }); finish(true); }
  }
  function pageAt(y) {
    for (var i = 0; i < sheets.length; i++) if (y < sheets[i].bottom + 17) return i;
    return sheets.length - 1;
  }

  function wob0(now, far, dist) { return Math.sin(now / (far ? 330 : 240)) * (far ? 0.8 : 0.3) * Math.min(1, dist / 300); }
  function update(dt, now) {
    if (picking) return;
    tick(dt);
    if (!craft || state === "idle" || state === "end" || state === "rest") return;
    var sp = craft;
    timer += dt;
    if (state === "outro") return outro();

    if (state === "intro") {
      if (timer > 0.45) { state = "drop"; timer = 0; say("  " + BUG + " deployed"); }
    } else if (state === "drop") {
      var k = Math.min(1, timer / 0.9), e = 1 - Math.pow(1 - k, 3);
      sp.y = sp.dropFrom + (sp.dropTo - sp.dropFrom) * e;
      if (BUG === "craft") sp.legs.forEach(function (L) { var r = legRest(sp, L); L.foot = [sp.x + (r[0] - sp.x) * (0.5 + 0.5 * e), sp.y + (r[1] - sp.y) * (0.5 + 0.5 * e) + (1 - e) * 12 * S]; });
      if (k >= 1) { state = "walk"; timer = 0; if (BUG === "craft") sp.legs.forEach(function (L) { var s = snapToWord(L.foot[0], L.foot[1]); L.foot = [s.x, s.y]; ripple(s.x, s.y, s.cat); }); }
    } else if (state === "walk") {
      sp.silk = Math.max(0, sp.silk - dt * 1.5);
      var f = plan[stepIdx];
      if (!f) { state = "done"; timer = 0; say("  done · " + found.length + " findings · " + new Set(plan.map(function (x) { return x.category; })).size + " categories"); return; }
      var rs = phraseRects(f), L0 = rs[0];
      if (!L0) { stepIdx++; return; }
      if (!f._logged) { f._logged = true; say("> seek " + pageRef(f.page).toLowerCase() + " · " + whereOf(f).toLowerCase(), "d"); }
      var shp0 = sheets[f.at[0]];
      var tx = Math.min(shp0.right - 60, Math.max(L0.x + Math.min(L0.w, 160) * 0.5, shp0.left + 80)), ty = L0.y + L0.h + 95;   // well under the phrase, so the beams are seen reaching it
      var dx = tx - sp.x, dy = ty - sp.y, dist = Math.hypot(dx, dy);
      var far = dist > 900, vmax = far ? 2000 : 2600;   // the craft's darting between findings, at a pace down the pages that can be followed (owner, 8 Dec 2026)
      var want0 = Math.min(vmax, 340 + dist * 9);
      sp.v = sp.v > want0 ? want0 : sp.v + (want0 - sp.v) * Math.min(1, dt * 12);
      var want = Math.atan2(dy + dx * (dist > 200 ? wob0(now, far, dist) : 0), dx - dy * (dist > 200 ? wob0(now, far, dist) : 0)), dh = ((want - sp.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      sp.h += dh * Math.min(1, dt * (dist < 200 ? 12 : 7));
      // It weaves across the page as it goes down, nose into the turn, and sweeps the words on both sides.
      var wob = Math.sin(now / (far ? 330 : 240)) * (far ? 0.8 : 0.3) * Math.min(1, dist / 300);
      var mv = Math.min(dist, sp.v * dt);
      var inv = dist > 0.001 ? 1 / dist : 0, ux = dx * inv, uy = dy * inv, sway = dist > 200 ? wob : 0;
      sp.x += (ux - uy * sway) * mv; sp.y += (uy + ux * sway) * mv;
      var shp = sheets[pageAt(sp.y)]; if (shp) sp.x = Math.max(shp.left + 50, Math.min(shp.right - 50, sp.x));
      if (dist < 22) {
        state = "mark"; timer = 0; sp.v = 0;
        f._fx = "marker";   // one way of marking: the laser selects the phrase
        say('  match "' + (f.phrase.length > 40 ? f.phrase.slice(0, 40) : f.phrase) + '"', "", fcol(f));
        live = { f: f, rects: rs, t: 0, fx: f._fx };
      }
    } else if (state === "mark") {
      var lr = live.rects, cx = (lr[0].x + lr[0].r) / 2, cy = lr[0].y + lr[0].h / 2;
      var want2 = Math.atan2(cy - sp.y, cx - sp.x), dh2 = ((want2 - sp.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      sp.h += dh2 * Math.min(1, dt * 5);
      live.t += dt;
      if (live.t >= MARK && !live.burst) {
        live.burst = true;
        var f2 = live.f, col = frgb(f2);
        marks.push({ f: f2, rects: lr, fx: live.fx, t0: now });
        for (var c = 0; c < 0; c++) {   // no confetti: the phrase is the picture
          var a = Math.random() * Math.PI * 2, s = 120 + Math.random() * 320;
          confetti.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 160, t: 0, life: 0.9 + Math.random() * 0.6, sz: 5 + Math.random() * 5, col: fcol(f2) });
        }
        flights.push({ f: f2, x0: lr[0].x, y0: lr[0].y - 52, t: 0 });   // above the phrase, never over it
      }
      if (live.t >= MARK + HOLD) { live = null; stepIdx++; state = "walk"; timer = 0; }
    } else if (state === "done") {
      if (timer > 1 && !flights.length) finish(false);
    }

    // Scan what lies near: keywords keep a box in their colour; other words keep a faint grey frame.
    near(sp.x, sp.y, 170, function (i) {
      if (W.seen[i]) return;
      W.seen[i] = 1; wordsScanned++;
      boxes.push({ i: i, t0: now, keep: !!W.cat[i] });
    });
    curPage = pageAt(sp.y); updateSub();

    // Flyers: the air they push leaves a ring on the words under their shadow, as footsteps do.
    if (BUG !== "craft" && BUG.indexOf("horse") && BUG !== "mantis" && state === "walk") {
      sp.wash = (sp.wash || 0) + dt;
      // One ring under each rotor in turn, on the word below it, as the craft's feet leave them.
      if (sp.wash > 0.07) {
        sp.wash = 0; sp.rk = ((sp.rk || 0) + 1) % 4;
        var qx = sp.rk < 2 ? 1 : -1, qy = sp.rk % 2 ? 1 : -1, ro = 19 * S * BS, ch0 = Math.cos(sp.h), sh0 = Math.sin(sp.h);
        var sw0 = snapToWord(sp.x + (qx * ch0 - qy * sh0) * ro, sp.y + (qx * sh0 + qy * ch0) * ro); ripple(sw0.x, sw0.y, sw0.cat);
      }
    }
    // Gait: alternating tetrapod, the groups swap every four to six frames.
    var moving = BUG === "craft" && state === "walk" && sp.v > 16;
    sp.gTick++;
    var stepFrames = sp.v > 1400 ? 4 : sp.v > 500 ? 5 : 6;
    if (moving && sp.gTick >= stepFrames) {
      sp.gTick = 0; sp.group ^= 1;
      sp.legs.forEach(function (L, i) {
        if ((sp.group === 0) !== (GROUP_A.indexOf(i) >= 0)) return;
        var r = legRest(sp, L), lead = Math.min(0.1, 70 / Math.max(sp.v, 1));
        var gx = r[0] + Math.cos(sp.h) * sp.v * lead, gy = r[1] + Math.sin(sp.h) * sp.v * lead;
        if (Math.hypot(L.foot[0] - gx, L.foot[1] - gy) < L.reach * S * 0.16) return;
        var s = snapToWord(gx, gy);
        L.from = L.foot.slice(); L.to = [s.x, s.y]; L.toCat = s.cat; L.t = 0; L.dur = stepFrames;
      });
    }
    if (BUG === "craft") sp.legs.forEach(function (L) {
      if (L.t < 1) {
        L.t = Math.min(1, L.t + 1 / L.dur);
        var e = L.t < 0.5 ? 2 * L.t * L.t : 1 - Math.pow(-2 * L.t + 2, 2) / 2;
        L.foot = [L.from[0] + (L.to[0] - L.from[0]) * e, L.from[1] + (L.to[1] - L.from[1]) * e];
        L.lift = Math.sin(Math.PI * L.t);
        if (L.t >= 1) { L.lift = 0; ripple(L.to[0], L.to[1], L.toCat); }
      } else if (!moving && state !== "drop" && state !== "intro") {
        var r2 = legRest(sp, L);
        if (Math.hypot(L.foot[0] - r2[0], L.foot[1] - r2[1]) > L.reach * S * 0.55) { var s2 = snapToWord(r2[0], r2[1]); L.from = L.foot.slice(); L.to = [s2.x, s2.y]; L.toCat = s2.cat; L.t = 0; L.dur = 7; }
      }
    });

    // Camera: a soft spring.
    if (state !== "intro") {
      var tgt = camTarget();
      cam.v += (tgt - cam.y) * 0.05 - cam.v * 0.3;
      cam.y += cam.v * Math.min(2, dt * 60);
    }
    world.style.transform = "translate3d(0," + (-cam.y).toFixed(1) + "px,0)";
  }

  // ---------- Drawing ----------
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function draw(now) {
    var k = scale * DPR;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, FW, H);
    if (!craft || !W) return;
    if (out) return drawOutro(now);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, PB + 2, FW, H - PB); ctx.clip();
    ctx.translate(0, -cam.y);
    var top = cam.y + PB - 40, bot = cam.y + H + 40;

    // Word frames
    // Frames that have settled are drawn in one path per colour; only the ones still moving are drawn one by one.
    ctx.lineWidth = 1;
    for (var b = boxes.length - 1; b >= 0; b--) {
      var bx = boxes[b], i = bx.i, age = (now - bx.t0) / 1000;
      if (age > (bx.keep ? 0.3 : 1.4)) { settled.push(i); boxes.splice(b, 1); continue; }
      if (W.y[i] < top || W.y[i] > bot) continue;
      var x = W.x[i] - 2, y = W.y[i] + 1, w = W.w[i] + 4, h = W.h[i] - 1;
      if (bx.keep) {
        var kk = Math.min(1, age / 0.28), sc = 0.55 + 0.45 * (1 - Math.pow(1 - kk, 3)) + Math.sin(kk * Math.PI) * 0.12;
        var col = CAT_RGB[W.cat[i]], cxw = x + w / 2, cyw = y + h / 2;
        ctx.fillStyle = rgba(col, 0.38); ctx.strokeStyle = rgba(col, 1);
        ctx.fillRect(cxw - w * sc / 2, cyw - h * sc / 2, w * sc, h * sc);
        ctx.strokeRect(cxw - w * sc / 2 + 0.5, cyw - h * sc / 2 + 0.5, w * sc - 1, h * sc - 1);
      } else {
        var fade = Math.max(0, 1 - age / 1.4);
        ctx.fillStyle = "rgba(90,94,98," + (0.12 * fade).toFixed(3) + ")"; ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = "rgba(120,124,128," + (0.24 + 0.4 * fade).toFixed(3) + ")"; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      }
    }
    var paths = { "": new Path2D() };
    TONES.forEach(function (c) { paths[c] = new Path2D(); });
    for (var n = 0; n < settled.length; n++) {
      var j = settled[n];
      if (W.y[j] < top || W.y[j] > bot) continue;
      paths[W.cat[j]].rect(W.x[j] - 1.5, W.y[j] + 1.5, W.w[j] + 3, W.h[j] - 2);
    }
    ctx.strokeStyle = "rgba(120,124,128,0.24)"; ctx.stroke(paths[""]);
    TONES.forEach(function (c) { ctx.fillStyle = rgba(CAT_RGB[c], c === "data" ? 0.22 : 0.38); ctx.fill(paths[c]); ctx.strokeStyle = rgba(CAT_RGB[c], 1); ctx.stroke(paths[c]); });

    // Kept marks: the phrase stays lit, its pill above it.
    marks.forEach(function (m) {
      var col = frgb(m.f), r0 = m.rects[0];
      if (r0.y < top - 100 || r0.y > bot + 100) return;
      m.rects.forEach(function (r) { ctx.fillStyle = rgba(col, 0.62); ctx.fillRect(r.x - 2, r.y + 1, r.w + 4, r.h - 1); ctx.fillStyle = rgba(col, 1); ctx.fillRect(r.x - 2, r.y + r.h, r.w + 4, 2.5); });
      pill(r0.x + 6, r0.y - 20, CAT_NAME[m.f.category].toUpperCase(), fcol(m.f), 12);
    });

    if (live) drawEffect(live, now);

    for (var r = ripples.length - 1; r >= 0; r--) {
      var rp = ripples[r]; rp.t += 1 / 60;
      if (rp.t > 0.6) { ripples.splice(r, 1); continue; }
      ctx.strokeStyle = rgba(rp.col, 0.6 * (1 - rp.t / 0.6)); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rp.x, rp.y, 6 + rp.t * 22 * S, 0, Math.PI * 2); ctx.stroke();
    }
    for (var q = waves.length - 1; q >= 0; q--) {
      var wv = waves[q]; wv.t += 1 / 60;
      if (wv.t > 0.9) { waves.splice(q, 1); continue; }
      var e = 1 - Math.pow(1 - wv.t / 0.9, 3);
      ctx.strokeStyle = rgba(wv.col, 0.8 * (1 - wv.t / 0.9)); ctx.lineWidth = 3 * (1 - e) + 1;
      ctx.beginPath(); ctx.arc(wv.x, wv.y, 20 + e * 130 * S, 0, Math.PI * 2); ctx.stroke();
    }
    for (var c = confetti.length - 1; c >= 0; c--) {
      var p = confetti[c]; p.t += 1 / 60;
      if (p.t > p.life) { confetti.splice(c, 1); continue; }
      p.vy += 800 / 60; p.vx *= 0.985; p.x += p.vx / 60; p.y += p.vy / 60;
      ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 7); ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz); ctx.restore();
    }
    ctx.globalAlpha = 1;

    if (BUG === "craft") drawDrone(craft, now);
    else {
      var ct = (now / 1000) / 1.8, ci = Math.floor(ct) % 4, cf = ct - Math.floor(ct), ca = TONE_RGB[TONES[ci]], cb = TONE_RGB[TONES[(ci + 1) % 4]];
      var cc = [ca[0] + (cb[0] - ca[0]) * cf | 0, ca[1] + (cb[1] - ca[1]) * cf | 0, ca[2] + (cb[2] - ca[2]) * cf | 0];
      window.AnalyzerDrone[BUG](ctx, craft, now, { S: S * BS, cc: cc, state: state, live: live, ripple: ripple, snap: snapToWord, col: CAT_COL, fcol: fcol, mark: MARK });
    }
    ctx.restore();

    // Values flying to the panel, over the panel
    for (var fl = flights.length - 1; fl >= 0; fl--) {
      var F = flights[fl]; F.t += 1 / 60 / 0.7;
      var fx0 = F.x0, fy0 = F.y0 - cam.y, tx = 64, ty = 270;
      var k2 = Math.min(1, F.t), e2 = k2 < 0.5 ? 4 * k2 * k2 * k2 : 1 - Math.pow(-2 * k2 + 2, 3) / 2;
      var mx = (fx0 + tx) / 2 + 180, my = Math.min(fy0, ty) + 60;
      var bez = function (u) { return [(1 - u) * (1 - u) * fx0 + 2 * (1 - u) * u * mx + u * u * tx, (1 - u) * (1 - u) * fy0 + 2 * (1 - u) * u * my + u * u * ty]; };
      var col2 = fcol(F.f);
      ctx.strokeStyle = col2; ctx.globalAlpha = 0.8 * (1 - Math.max(0, k2 - 0.75) * 4); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(fx0, fy0);
      for (var s = 1; s <= 20; s++) { var pt = bez(e2 * s / 20); ctx.lineTo(pt[0], pt[1]); }
      ctx.stroke(); ctx.globalAlpha = 1;
      var hp = bez(e2);
      tag(hp[0], hp[1], F.f.value, col2);
      if (F.t >= 1) {
        flights.splice(fl, 1); addRow(F.f);
        say("  [OK] " + F.f.value + " -> " + CAT_NAME[F.f.category].toUpperCase(), "", col2);
      }
    }
  }

  function pill(x, y, text, col, size) {
    ctx.font = "700 " + size + "px Inter, sans-serif";
    var w = ctx.measureText(text).width + size * 1.4 + text.length * 1.2, h = size + 8;
    ctx.fillStyle = col; rr(x, y, w, h, h / 2); ctx.fill();
    ctx.fillStyle = "#000";
    var cx = x + size * 0.7;
    for (var i = 0; i < text.length; i++) { ctx.fillText(text[i], cx, y + size + 2.5); cx += ctx.measureText(text[i]).width + 1.2; }
    return w;
  }
  function tag(x, y, text, col) {
    ctx.font = "700 24px " + MONO;
    var w = ctx.measureText(text).width + 18;
    ctx.fillStyle = "#000"; rr(x - 2, y - 22, w, 36, 7); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = col; ctx.fillText(text, x + 7, y + 5);
  }

  function drawEffect(L, now) {
    var f = L.f, col = frgb(f), hex = fcol(f), rs = L.rects, k = Math.min(1, L.t / MARK);
    var ek = k;   // in step with the laser's point
    var minX = Math.min.apply(null, rs.map(function (r) { return r.x; })), maxX = Math.max.apply(null, rs.map(function (r) { return r.r; }));
    var minY = rs[0].y, maxY = rs[rs.length - 1].y + rs[rs.length - 1].h;
    var total = rs.reduce(function (a, r) { return a + r.w; }, 0);
    if (L.fx === "marker") {
      var left = total * ek;
      rs.forEach(function (r) { var w = Math.max(0, Math.min(r.w + 4, left)); left -= r.w; ctx.fillStyle = rgba(col, 0.62); ctx.fillRect(r.x - 2, r.y + 1, w, r.h - 1); });
    } else if (L.fx === "circle") {
      var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, rx = (maxX - minX) / 2 + 18, ry = (maxY - minY) / 2 + 12;
      ctx.strokeStyle = hex; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath();
      var n = 64, end = Math.floor(n * 1.08 * ek);
      for (var s = 0; s <= end; s++) {
        var a = -2.4 + s / n * Math.PI * 2, j = 1 + Math.sin(s * 1.7 + f.phrase.length) * 0.035;
        var px = cx + Math.cos(a) * rx * j, py = cy + Math.sin(a) * ry * j + s * 0.08;
        if (s) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    } else if (L.fx === "brackets") {
      var pad = 8 + (1 - ek) * 70, len = 14;
      ctx.strokeStyle = hex; ctx.lineWidth = 3; ctx.globalAlpha = Math.min(1, k * 3);
      [[minX - pad, minY - pad, 1, 1], [maxX + pad, minY - pad, -1, 1], [minX - pad, maxY + pad, 1, -1], [maxX + pad, maxY + pad, -1, -1]].forEach(function (c) {
        ctx.beginPath(); ctx.moveTo(c[0] + c[2] * len, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * len); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    } else if (L.fx === "wave") {
      var left2 = total * ek;
      ctx.strokeStyle = hex; ctx.lineWidth = 2.5;
      rs.forEach(function (r) {
        var w = Math.max(0, Math.min(r.w, left2)); left2 -= r.w; if (w <= 0) return;
        ctx.beginPath();
        for (var x = 0; x <= w; x += 2) { var y = r.y + r.h + 2 + Math.sin((x + now / 30) / 5) * 3; if (x) ctx.lineTo(r.x + x, y); else ctx.moveTo(r.x + x, y); }
        ctx.stroke();
      });
    } else if (L.fx === "redact") {
      var cover = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65, left3 = total * (1 - cover);
      rs.forEach(function (r) {
        var gone = Math.max(0, Math.min(r.w + 4, left3)); left3 -= r.w;
        ctx.fillStyle = "#0b0b0b"; ctx.fillRect(r.x - 2 + gone, r.y, Math.max(0, r.w + 4 - gone), r.h);
      });
    } else if (L.fx === "callout") {
      var ax = Math.min(maxX + 120, 980), ay = minY - 60, bx = maxX - 8, by = minY + 2;
      var hx = ax + (bx - ax) * ek, hy = ay + (by - ay) * ek;
      ctx.strokeStyle = hex; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hx, hy); ctx.stroke();
      var ang = Math.atan2(by - ay, bx - ax);
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(ang - 0.45) * 12, hy - Math.sin(ang - 0.45) * 12); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(ang + 0.45) * 12, hy - Math.sin(ang + 0.45) * 12); ctx.stroke();
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.font = "700 13px Inter, sans-serif";
      var t = CAT_NAME[f.category].toUpperCase() + " · " + f.value;
      pill(Math.min(ax - 10, 1000 - ctx.measureText(t).width - 40), ay - 26, t, hex, 13);
      ctx.globalAlpha = 1;
    }
  }

  function taper(ax, ay, bx, by, wa, wb, fill) {
    var dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
    ctx.beginPath();
    ctx.moveTo(ax + nx * wa, ay + ny * wa); ctx.lineTo(bx + nx * wb, by + ny * wb);
    ctx.lineTo(bx - nx * wb, by - ny * wb); ctx.lineTo(ax - nx * wa, ay - ny * wa);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function ik(hx, hy, fx, fy, l1, l2, outX, outY, open) {
    var dx = fx - hx, dy = fy - hy, d = Math.min(l1 + l2 - 0.5, Math.max(Math.abs(l1 - l2) + 0.5, Math.hypot(dx, dy)));
    d *= 1 - 0.14 * open;  // a lifted foot opens the knee
    var a = Math.atan2(dy, dx), c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), b = Math.acos(Math.max(-1, Math.min(1, c)));
    var k1 = [hx + Math.cos(a + b) * l1, hy + Math.sin(a + b) * l1], k2 = [hx + Math.cos(a - b) * l1, hy + Math.sin(a - b) * l1];
    var s1 = (k1[0] - outX) * (k1[0] - outX) + (k1[1] - outY) * (k1[1] - outY), s2 = (k2[0] - outX) * (k2[0] - outX) + (k2[1] - outY) * (k2[1] - outY);
    return s1 > s2 ? k1 : k2;
  }
  function legPoints(sp, L) {
    var hp = legHip(sp, L), f = L.foot, l1 = L.reach * S * 0.42, l2 = L.reach * S * 0.6;
    var kn = ik(hp[0], hp[1], f[0], f[1], l1, l2, sp.x, sp.y, L.lift);
    var tx = kn[0] + (f[0] - kn[0]) * 0.7, ty = kn[1] + (f[1] - kn[1]) * 0.7;
    var nx = -(f[1] - kn[1]), ny = f[0] - kn[0], nd = Math.hypot(nx, ny) || 1, side = ((tx - sp.x) * nx + (ty - sp.y) * ny) > 0 ? 1 : -1;
    tx += nx / nd * 4 * S * side; ty += ny / nd * 4 * S * side;
    return { hp: hp, kn: kn, tb: [tx, ty], f: f };
  }
  function drawLeg(P, shade) {
    var a = shade ? "rgba(0,0,0,0.15)" : null;
    taper(P.hp[0], P.hp[1], P.kn[0], P.kn[1], 2.6 * S, 2.0 * S, a || "#1b1c1e");
    taper(P.kn[0], P.kn[1], P.tb[0], P.tb[1], 2.0 * S, 1.3 * S, a || "#131415");
    taper(P.tb[0], P.tb[1], P.f[0], P.f[1], 1.2 * S, 0.3 * S, a || "#0c0d0e");
  }

  function drawDrone(sp, now) {
    var ch = Math.cos(sp.h), sh = Math.sin(sp.h);
    if (sp.silk > 0) {
      ctx.strokeStyle = "rgba(110,110,110," + (0.75 * sp.silk) + ")"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(sp.x, cam.y + PB); ctx.lineTo(sp.x, sp.y); ctx.stroke();
    }
    // Scan cone ahead of the eyes, its colour turning slowly, a line sweeping side to side
    var ex = sp.x + ch * 18 * S, ey = sp.y + sh * 18 * S, ct = (now / 1000) / 1.8, ci = Math.floor(ct) % 6, cf = ct - Math.floor(ct);
    var ca = TONE_RGB[TONES[ci % 4]], cb = TONE_RGB[TONES[(ci + 1) % 4]];
    var cc = [ca[0] + (cb[0] - ca[0]) * cf | 0, ca[1] + (cb[1] - ca[1]) * cf | 0, ca[2] + (cb[2] - ca[2]) * cf | 0];
    var R = 150 * S, spread = 0.42;
    var g = ctx.createRadialGradient(ex, ey, 6, ex, ey, R);
    g.addColorStop(0, rgba(cc, 0.3)); g.addColorStop(1, rgba(cc, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.arc(ex, ey, R, sp.h - spread, sp.h + spread); ctx.closePath(); ctx.fill();
    var sw = sp.h + Math.sin(now / 420) * spread;
    ctx.strokeStyle = rgba(cc, 0.8); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(sw) * R, ey + Math.sin(sw) * R); ctx.stroke();

    var pts = sp.legs.map(function (L) { return legPoints(sp, L); });
    // Shadow (9, 13) at 0.15: body and legs
    ctx.save(); ctx.translate(9 * S, 13 * S);
    pts.forEach(function (P) { drawLeg(P, true); });
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h);
    ctx.beginPath(); ctx.ellipse(-22 * S, 0, 19 * S, 14.5 * S, 0, 0, Math.PI * 2); ctx.ellipse(2 * S, 0, 12 * S, 9.5 * S, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); ctx.restore();

    // Legs: three tapered segments, hairs on the tibia, a coloured ring at the knee
    pts.forEach(function (P, i) {
      drawLeg(P, false);
      var kn = P.kn, tb = P.tb, base = Math.atan2(tb[1] - kn[1], tb[0] - kn[0]);
      ctx.strokeStyle = "rgba(28,29,31,0.95)"; ctx.lineWidth = 1.1;
      for (var hI = 1; hI <= 6; hI++) {
        var u = hI / 7, hx = kn[0] + (tb[0] - kn[0]) * u, hy = kn[1] + (tb[1] - kn[1]) * u, ang = base + (hI % 2 ? 2.3 : -2.3);
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(ang) * 5 * S, hy + Math.sin(ang) * 5 * S); ctx.stroke();
      }
      ctx.fillStyle = "#202224"; ctx.beginPath(); ctx.arc(kn[0], kn[1], 2.8 * S, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = sp.legs[i].col; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(kn[0], kn[1], 3.2 * S, 0, Math.PI * 2); ctx.stroke();
    });

    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h); ctx.scale(S, S);
    // Abdomen 38 x 29, behind
    var ga = ctx.createRadialGradient(-27, -6, 1, -22, 0, 21);
    ga.addColorStop(0, "#5a5e62"); ga.addColorStop(0.45, "#1d1e20"); ga.addColorStop(1, "#030303");
    ctx.fillStyle = ga; ctx.beginPath(); ctx.ellipse(-22, 0, 19, 14.5, 0, 0, Math.PI * 2); ctx.fill();
    // Four chevrons pointing forward: lime, yellow, cyan, magenta from the back
    ["#A98BFF", "#F2C14E", "#4C8DFF", "#F28C38"].forEach(function (c, i) {
      var x = -33 + i * 5.6, w = 5.6 - Math.abs(i - 1.5) * 0.5;
      ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(x - 2.6, -w); ctx.lineTo(x + 1.4, 0); ctx.lineTo(x - 2.6, w); ctx.stroke();
    });
    ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.beginPath(); ctx.ellipse(-28, -7, 6, 2.6, -0.25, 0, Math.PI * 2); ctx.fill();
    // Pedipalps and chelicerae
    ctx.strokeStyle = "#1b1c1e"; ctx.lineWidth = 2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(10, -5); ctx.quadraticCurveTo(17, -9, 21, -6); ctx.moveTo(10, 5); ctx.quadraticCurveTo(17, 9, 21, 6); ctx.stroke();
    ctx.fillStyle = "#0b0b0c"; ctx.beginPath(); ctx.ellipse(13, -2.6, 3.4, 2, 0.2, 0, Math.PI * 2); ctx.ellipse(13, 2.6, 3.4, 2, -0.2, 0, Math.PI * 2); ctx.fill();
    // Cephalothorax 24 x 19
    var gc = ctx.createRadialGradient(-2, -4, 1, 0, 0, 13);
    gc.addColorStop(0, "#5c6064"); gc.addColorStop(0.55, "#1e1f21"); gc.addColorStop(1, "#040404");
    ctx.fillStyle = gc; ctx.beginPath(); ctx.ellipse(0, 0, 12, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.26)"; ctx.beginPath(); ctx.ellipse(-3, -4.2, 3.6, 1.6, -0.2, 0, Math.PI * 2); ctx.fill();
    // Six red-orange eyes with a pulsing halo
    var pulse = 0.5 + 0.5 * Math.sin(now / 300);
    [[8, -3.2, 1.8], [8, 3.2, 1.8], [5.6, -5.4, 1.3], [5.6, 5.4, 1.3], [9.8, -1.1, 1.2], [9.8, 1.1, 1.2]].forEach(function (e) {
      ctx.fillStyle = "rgba(255,80,30," + (0.2 + 0.25 * pulse) + ")"; ctx.beginPath(); ctx.arc(e[0], e[1], e[2] + 1.6 + pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff4a1c"; ctx.beginPath(); ctx.arc(e[0], e[1], e[2], 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,236,214,0.9)"; ctx.beginPath(); ctx.arc(e[0] - e[2] * 0.35, e[1] - e[2] * 0.35, e[2] * 0.35, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  // ---------- The end card and the brief (templates over the findings; no AI) ----------
  function fmtDate(p, short) { var d = new Date(p + "T12:00:00Z"); return isNaN(d) ? p : d.toLocaleDateString("en-US", { day: "numeric", month: short ? "short" : "long", year: "numeric", timeZone: "UTC" }); }
  function signClass(v) { return /^\+/.test(v) ? "up" : /^[−-]\d/.test(v) ? "dn" : ""; }
  // ---------- From the reading to the brief ----------
  // The drone leaves the page and rises; the filing falls away behind it; every finding it marked flies to it as
  // a point of light in the finding's colour and takes its place in a column, while the count climbs; the column
  // becomes the brief and the drone parks in the corner. fast (Skip, reduced motion) goes straight to the last frame.
  function setOut(on) { frame.classList.toggle("out", on); $("cr").classList.toggle("out", on); }
  var out = null, T_RISE = 0.9, T_FLY = 0.75, T_SHOW = 2.7, T_PARK = 0.9;
  function ease(x) { x = Math.max(0, Math.min(1, x)); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function finish(fast) {
    var sp = craft, n = marks.length, cy = cam.y + Math.min(H * 0.24, 360), gap = Math.min(26, (H - (cy - cam.y) - 300) / Math.max(1, n));
    out = { x0: sp.x, y0: sp.y, cx: FW / 2, cy: cy, k: 1, n: 0, shown: false, top: cam.y, motes: marks.map(function (m, i) {
      var r = m.rects[0];
      return { f: m.f, x0: r.x + r.w / 2, y0: Math.max(cam.y - 80, Math.min(cam.y + H + 80, r.y + r.h / 2)), x1: FW / 2 - 250, y1: cy + 250 + i * gap,
        w: 200 + ((i * 97) % 300), t0: 0.45 + (n > 1 ? i / (n - 1) : 0) * 1.0, seen: r.y > cam.y + PB && r.y < cam.y + H };
    }) };
    world.style.transformOrigin = "540px " + (cam.y + H / 2).toFixed(0) + "px";
    setOut(true);
    state = "outro"; timer = fast ? T_SHOW + T_PARK : 0; sp.v = 0;
    if (fast) outro();
  }
  function outro() {
    var sp = craft, o = out, t = timer, e = ease(t / T_RISE);
    sp.x = o.x0 + (o.cx - o.x0) * e; sp.y = o.y0 + (o.cy - o.y0) * e;
    o.n = o.motes.filter(function (m) { return t >= m.t0 + T_FLY; }).length;
    if (t >= T_SHOW) {
      if (!o.shown) { o.shown = true; showEnd(); }
      var p = ease((t - T_SHOW) / T_PARK);
      sp.x = o.cx + ((WIDE ? 130 : FW - 120) - o.cx) * p;   // beside the brief, never over it sp.y = o.cy + (o.top + 190 - o.cy) * p; o.k = 1 - 0.5 * p;
      if (t >= T_SHOW + T_PARK) state = "rest";
    }
  }
  function drawOutro(now) {
    var o = out, t = timer, fade = 1 - Math.min(1, Math.max(0, (t - T_SHOW) / 0.5));
    ctx.save(); ctx.translate(0, -cam.y);
    // The marks on the page go out as their lights leave them.
    o.motes.forEach(function (m, i) {
      var a = 1 - Math.min(1, t / m.t0), mk = marks[i];
      if (a <= 0 || !m.seen) return;
      mk.rects.forEach(function (r) { ctx.fillStyle = rgba(frgb(m.f), 0.62 * a); ctx.fillRect(r.x - 2, r.y + 1, r.w + 4, r.h - 1); });
    });
    // The column: each light lands at the head of its row and the row draws itself out.
    o.motes.forEach(function (m) {
      var u = (t - m.t0) / T_FLY, c = frgb(m.f);
      if (u <= 0) return;
      if (u < 1) {
        var q = ease(u), mx = (m.x0 + o.cx) / 2 + (m.x0 < o.cx ? -120 : 120), my = Math.min(m.y0, o.cy) - 60;
        var x = (1 - q) * (1 - q) * m.x0 + 2 * (1 - q) * q * mx + q * q * m.x1, y = (1 - q) * (1 - q) * m.y0 + 2 * (1 - q) * q * my + q * q * m.y1;
        var g = ctx.createRadialGradient(x, y, 0, x, y, 26); g.addColorStop(0, rgba(c, 0.9)); g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
      } else {
        var grow = Math.min(1, (u - 1) / 0.5), w = m.w * (1 - Math.pow(1 - grow, 3));
        ctx.globalAlpha = fade;
        ctx.fillStyle = rgba(c, 1); ctx.beginPath(); ctx.arc(m.x1, m.y1, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(c, 0.55); ctx.fillRect(m.x1 + 16, m.y1 - 3, w, 6);
        ctx.globalAlpha = 1;
      }
    });
    // The count, under the drone.
    if (t > 0.4 && fade > 0) {
      ctx.globalAlpha = Math.min(1, (t - 0.4) / 0.4) * fade; ctx.textAlign = "center";
      ctx.fillStyle = "#f2f3f3"; ctx.font = "800 64px Inter, sans-serif"; ctx.fillText(String(o.n), o.cx, o.cy + 196);
      ctx.fillStyle = "#a3a8aa"; ctx.font = "600 13px Inter, sans-serif"; ctx.fillText(o.n === 1 ? "F I N D I N G" : "F I N D I N G S", o.cx, o.cy + 222);
      ctx.globalAlpha = 1; ctx.textAlign = "left";
    }
    var ct = (now / 1000) / 1.8, ci = Math.floor(ct) % 4, cf = ct - Math.floor(ct), ca = TONE_RGB[TONES[ci]], cb = TONE_RGB[TONES[(ci + 1) % 4]];
    var cc = [ca[0] + (cb[0] - ca[0]) * cf | 0, ca[1] + (cb[1] - ca[1]) * cf | 0, ca[2] + (cb[2] - ca[2]) * cf | 0];
    window.AnalyzerDrone[BUG](ctx, craft, now, { S: S * BS * o.k, cc: cc, state: state, live: null, ripple: ripple, snap: snapToWord, col: CAT_COL, fcol: fcol });
    ctx.restore();
  }

  function showEnd() {
    var d = doc, fs = choosePlan(d), name = docName(d);
    var by = {}; fs.forEach(function (f) { (by[f.category] = by[f.category] || []).push(f); });
    $("endN").textContent = fs.length;
    $("endK").textContent = (fs.length === 1 ? "FINDING" : "FINDINGS") + " PULLED FROM " + name.toUpperCase() + "’S " + d.form;
    var pills = $("endPills"); pills.innerHTML = "";
    CATS.forEach(function (c, i) {
      if (!by[c]) return;
      var s = document.createElement("span"); s.style.setProperty("--c", CAT_COL[c]); s.style.animationDelay = (0.35 + i * 0.14) + "s";
      s.textContent = CAT_NAME[c].toUpperCase() + " " + by[c].length; pills.appendChild(s);
    });
    var later = 0.35 + 6 * 0.14 + 0.2;
    Array.prototype.forEach.call(document.querySelectorAll(".cr-card0 .b,.cr-card0 .s,.cr-card0 .u,.cr-card0 .src,.cr-card0 .acts"), function (el, i) { el.style.animationDelay = (later + i * 0.15) + "s"; });
    $("endSrc").textContent = "Source: " + name + " Form " + d.form + ", " + (d.kind === "fund" ? "period ended " : "fiscal year ended ") + fmtDate(d.period, true) + ".";

    $("briefKicker").textContent = name + " · Form " + d.form + " · period ended " + fmtDate(d.period);
    var subj = CATS.filter(function (c) { return by[c]; }).map(function (c) { return CAT_NAME[c] + " (" + by[c].length + ")"; });
    $("briefLede").textContent = fs.length + (fs.length === 1 ? " finding" : " findings") + " from the " + (d.kind === "fund" ? "holdings report" : "filing") +
      " in the subjects you chose, " + subj.join(", ") + ", in the order the " + (d.kind === "fund" ? "report" : "filing") + " gives them.";
    var body = $("briefBody"); body.innerHTML = "";
    (d.brief || []).forEach(function (x) { var p = document.createElement("p"); p.className = "cr-brief__p"; p.textContent = x; body.appendChild(p); });
    CATS.forEach(function (c) {
      if (!by[c]) return;
      var sec = document.createElement("section"); sec.className = "cr-cat"; sec.style.setProperty("--c", CAT_COL[c]);
      sec.innerHTML = "<h2><i></i>" + CAT_NAME[c] + " <span>" + by[c].length + "</span></h2>";
      var list = document.createElement("div");
      by[c].forEach(function (f) {
        var card = document.createElement("article"); card.className = "cr-card";
        card.innerHTML = '<span class="v ' + signClass(f.value) + '">' + esc(f.value) + '</span><span class="l">' + esc(f.label) + "</span><q>" + esc(f.phrase) + "</q>" +
          '<span class="m"><button type="button" data-go="' + d.findings.indexOf(f) + '">' + esc(whereOf(f)) + ", " + esc(pageRef(f.page).toLowerCase()) + '</button><a href="' + esc(d.url) + '" target="_blank" rel="noopener">EDGAR ↗</a></span>';
        list.appendChild(card);
      });
      sec.appendChild(list); body.appendChild(sec);
    });
    $("briefSource").textContent = "Source: SEC EDGAR, accession " + d.accession + ", filed " + fmtDate(d.filed) + ".";
    $("brief").hidden = false; $("brief").scrollTop = 0;
    // Each line of the brief comes in after the one above it.
    Array.prototype.forEach.call(document.querySelectorAll(".cr-brief__in > *, #briefBody > *, .cr-card"), function (el, i) { el.style.setProperty("--i", Math.min(i, 40)); });
    $("brief").classList.add("in");
  }
  $("btnRead").addEventListener("click", function () { $("briefSec").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" }); });
  $("briefBody").addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]"); if (!b) return;
    var f = doc.findings[+b.dataset.go], r = phraseRects(f)[0];
    $("brief").hidden = true; out = null; setOut(false);
    if (r) { cam.y = Math.max(0, r.y - (PB + (H - PB) * 0.35)); cam.v = 0; world.style.transform = "translate3d(0," + (-cam.y) + "px,0)"; craft.x = r.x + 80; craft.y = r.y + 90; }
    state = "look";
  });

  // ---------- Set-up: company, subjects, depth ----------
  var sel = 0, shown = [];
  function renderList(q) {
    q = (q || "").trim().toLowerCase();
    shown = index.entities.filter(function (e) { return !q || e.ticker.toLowerCase().indexOf(q) === 0 || (e.name || "").toLowerCase().indexOf(q) >= 0; }).slice(0, 40);
    sel = Math.max(0, shown.findIndex(function (e) { return e.ticker === profile.t; }));
    var ul = $("list"); ul.innerHTML = "";
    shown.forEach(function (e, i) {
      var li = document.createElement("li"); li.setAttribute("role", "option"); li.setAttribute("aria-selected", i === sel ? "true" : "false");
      li.innerHTML = '<span class="lg">' + esc(mono(e.ticker)) + "</span><span>" + esc(shortName(e.name)) + '</span><span class="tk">' + esc(e.filings[0].form) + "</span>";
      li.addEventListener("click", function () { sel = i; profile.t = e.ticker; renderList($("q").value); });
      ul.appendChild(li);
    });
  }
  function renderChips() {
    var ch = $("chips"); ch.innerHTML = "";
    CATS.forEach(function (c) {
      var b = document.createElement("button"); b.type = "button"; b.className = "cr-chip"; b.style.setProperty("--c", CAT_COL[c]);
      b.setAttribute("aria-pressed", profile.c.indexOf(c) >= 0 ? "true" : "false");
      b.innerHTML = "<i></i>" + CAT_NAME[c];
      b.addEventListener("click", function () {
        var on = profile.c.indexOf(c) >= 0;
        if (on && profile.c.length === 1) return;
        profile.c = on ? profile.c.filter(function (x) { return x !== c; }) : CATS.filter(function (x) { return x === c || profile.c.indexOf(x) >= 0; });
        renderChips();
      });
      ch.appendChild(b);
    });
    var dp = $("depth"); dp.innerHTML = "";
    Object.keys(DEPTH).forEach(function (k) {
      var b = document.createElement("button"); b.type = "button"; b.className = "cr-chip"; b.textContent = DEPTH[k].name;
      b.setAttribute("aria-pressed", profile.d === k ? "true" : "false");
      b.addEventListener("click", function () { profile.d = k; renderChips(); });
      dp.appendChild(b);
    });
  }
  // Nothing is read while the reader is choosing: the film waits, and on a first visit there is no filing behind.
  var picking = false;
  function openSetup() { picking = true; $("setup").hidden = false; renderList(""); renderChips(); $("q").value = ""; setTimeout(function () { $("q").focus(); }, 30); }
  $("q").addEventListener("input", function () { renderList(this.value); });
  $("q").addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, Math.min(shown.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1))); if (shown[sel]) profile.t = shown[sel].ticker; renderList(this.value); }
    if (e.key === "Enter" && shown[sel]) { profile.t = shown[sel].ticker; go(); }
  });
  $("go").addEventListener("click", go);
  $("coBtn").addEventListener("click", openSetup);
  $("btnSetup2").addEventListener("click", openSetup);
  [$("btnReplay"), $("btnReplay2"), $("btnReplay3")].forEach(function (b) { b.addEventListener("click", function () { if (doc) start(); }); });
  $("btnSkip").addEventListener("click", function () { if (!doc) return; flights.forEach(function (F) { addRow(F.f); }); flights = []; if (!out) finish(true); });
  function go() { picking = false; $("cr").classList.remove("wait"); $("setup").hidden = true; saveProfile(profile); open(profile.t); }

  function open(t) {
    state = "idle";
    loadFiling(t).then(function (d) {
      doc = d;
      $("coName").textContent = docName(d);
      $("coForm").textContent = d.form + " " + fy(d);
      $("coLogo").textContent = mono(d.ticker);
      buildPages(d);
      resize();
      return (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { measure(); start(); });
    }).catch(function (err) { say("! could not load the filing: " + err.message); });
  }

  // ---------- Loop ----------
  var last = performance.now(), fpsN = 0, fpsT = 0;
  function frameLoop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    fpsN++; fpsT += dt; if (fpsT > 1) { window.__analyzerFps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
    update(dt, now); draw(now);
    requestAnimationFrame(frameLoop);
  }
  addEventListener("resize", function () { resize(); if (doc) measure(); });
  resize();
  function closed(why) {
    var g = $("gate"); $("cr").hidden = true; g.hidden = false;
    g.querySelector("[data-why]").textContent = why === "signin" ? "Sign in to open it." : why === "closed" ? "It is not open yet." : "It could not be loaded. Try again in a minute.";
    g.querySelector("a").hidden = why !== "signin";
  }
  if (!API || !API.ready || !API.signed()) return closed("signin");
  loadIndex().then(function () {
    $("cr").hidden = false; resize();
    var q = new URLSearchParams(location.search);
    renderTabs();
    if (q.get("t") || q.get("setup") === "0") { saveProfile(profile); open(profile.t); } else { $("cr").classList.add("wait"); openSetup(); }
    requestAnimationFrame(frameLoop);
  }, function (err) { closed(err.message); });
  $("btnPdf").addEventListener("click", function () { if (doc) window.open("summary/?f=" + encodeURIComponent(doc._file), "_blank", "noopener"); });
})();
