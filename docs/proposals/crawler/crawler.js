/* Filing Crawler (proposal). A spider walks a filing's real text and stops at each
   finding of the subjects the reader chose; then a brief is built from the findings
   with templates. No server, no AI in the browser: everything comes from the JSON
   that scripts/filings/run.py writes. */
(function () {
  "use strict";

  // ---------- Constants ----------
  var CATS = ["capital", "risk", "tech", "stakes", "rivals", "products"];
  var CAT_NAME = { capital: "Capital", risk: "Risk", tech: "Fabs/Tech", stakes: "Stakes", rivals: "Rivals", products: "Products" };
  var CAT_COL = { capital: "#FFD600", risk: "#FF2E88", tech: "#17E0FF", stakes: "#9BFF3A", rivals: "#FF7A1A", products: "#B38FFF" };
  var CAT_RGB = {};
  CATS.forEach(function (c) { var h = CAT_COL[c]; CAT_RGB[c] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; });
  var DEPTH = { quick: { n: 6, name: "Quick", speed: 1.35 }, standard: { n: 12, name: "Standard", speed: 1 }, deep: { n: 99, name: "Deep", speed: 0.85 } };
  var EFFECTS = ["marker", "circle", "brackets", "wave", "redact", "callout"];
  var LEGS = [38, 78, 112, 148];              // degrees from the heading, front to back
  var REACH = [160, 136, 128, 152];           // px at full scale
  var GROUP_A = [0, 3, 5, 6];                 // L1 R2 L3 R4 (legs: L1 R1 L2 R2 L3 R3 L4 R4)
  var MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';
  var DATA_ROOT = "../../../data/filings/";
  var REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var $ = function (id) { return document.getElementById(id); };
  var world = $("world"), stage = $("stage"), canvas = $("canvas"), ctx = canvas.getContext("2d");
  var logEl = $("log");

  // ---------- Profile (localStorage, wrapped) and the URL ----------
  function loadProfile() {
    var p = { t: "INTC", c: CATS.slice(), d: "standard" };
    try { var s = JSON.parse(localStorage.getItem("andra.crawler") || "null"); if (s) p = Object.assign(p, s); } catch (e) { /* private mode */ }
    var q = new URLSearchParams(location.search);
    if (q.get("t")) p.t = q.get("t").toUpperCase();
    if (q.get("c")) p.c = q.get("c").split(",").filter(function (c) { return CATS.indexOf(c) >= 0; });
    if (q.get("d") && DEPTH[q.get("d")]) p.d = q.get("d");
    if (!p.c.length) p.c = CATS.slice();
    return p;
  }
  function saveProfile(p) {
    try { localStorage.setItem("andra.crawler", JSON.stringify(p)); } catch (e) { /* private mode */ }
    var q = new URLSearchParams(location.search);
    q.set("t", p.t); q.set("c", p.c.join(",")); q.set("d", p.d);
    try { history.replaceState(null, "", "?" + q.toString()); } catch (e) { /* file: */ }
  }
  var profile = loadProfile();

  // ---------- Data ----------
  var index = { entities: [] };
  var MOCK = { ticker: "INTC", name: "Intel", kind: "company", filings: [{ form: "10-K", period: "2025-12-27", file: "MOCK" }] };
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function loadIndex() {
    return getJSON(DATA_ROOT + "index.json").catch(function () { return { entities: [] }; }).then(function (ix) {
      ix.entities = [MOCK].concat((ix.entities || []).filter(function (e) { return e.ticker !== "INTC"; }));
      index = ix;
    });
  }
  function loadFiling(t) {
    var e = index.entities.find(function (x) { return x.ticker === t; }) || MOCK;
    var f = e.filings[0];
    return (f.file === "MOCK" ? getJSON("intc-mock.json") : getJSON(DATA_ROOT + f.file)).then(function (d) { d._ent = e; return d; });
  }
  function shortName(e) { return (e.name || "").replace(/,? (Inc|Corp|Corporation|Co|LLC|L\.?P\.?|Ltd|plc|N\.V\.|SE|AG|Holdings?)\.?$/i, "").replace(/\s+/g, " "); }
  function mono(t) { return t.replace(/^F\d+$/, "13F").slice(0, 4); }

  // ---------- Pages as words ----------
  var W = null;           // words: {x,y,w,h,cat,el,scan}
  var sheets = [];        // {top,bottom,label,section}
  var doc = null, plan = [], wordsScanned = 0;
  function sectionName(k) { return k === "cover" ? "Cover" : k === "table" ? "Information table" : k ? "Item " + String(k).split(".").pop() : ""; }

  function buildPages(d) {
    world.innerHTML = "";
    var co = d.color || (d.ticker === "INTC" ? "#0068b5" : "");
    world.style.setProperty("--co", co || "#141414");
    var frag = document.createDocumentFragment(), prevN = 0;
    d.pages.forEach(function (p, pi) {
      if (prevN && p.n > prevN + 1) {
        var g = document.createElement("p"); g.className = "cr-gap";
        g.textContent = (p.n - prevN - 1) + (p.n - prevN - 1 === 1 ? " page" : " pages") + " without a finding";
        frag.appendChild(g);
      }
      prevN = p.n;
      var sh = document.createElement("article"); sh.className = "cr-sheet"; sh.dataset.p = pi;
      var sec = document.createElement("span"); sec.className = "cr-sheet__sec"; sec.textContent = d.form + " · " + sectionName(p.blocks[0] && p.blocks[0].s);
      var num = document.createElement("span"); num.className = "cr-sheet__n"; num.textContent = p.label;
      sh.appendChild(sec);
      p.blocks.forEach(function (b, bi) {
        var el = document.createElement("p");
        if (b.h) el.className = "h"; else if (b.r) el.className = "r";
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
      sh.appendChild(num);
      frag.appendChild(sh);
    });
    world.appendChild(frag);
  }

  function measure() {
    var base = world.getBoundingClientRect();
    var spans = world.querySelectorAll("span[data-k]");
    W = { x: new Float32Array(spans.length), y: new Float32Array(spans.length), w: new Float32Array(spans.length), h: new Float32Array(spans.length),
          cat: new Array(spans.length), key: {}, scan: new Float32Array(spans.length), grid: {} };
    for (var i = 0; i < spans.length; i++) {
      var r = spans[i].getBoundingClientRect();
      W.x[i] = r.left - base.left; W.y[i] = r.top - base.top; W.w[i] = r.width; W.h[i] = r.height;
      W.cat[i] = spans[i].dataset.c || "";
      W.key[spans[i].dataset.k] = i;
      W.scan[i] = -1;
      var gk = ((W.x[i] + W.w[i] / 2) >> 6) + ":" + ((W.y[i] + W.h[i] / 2) >> 6);
      (W.grid[gk] || (W.grid[gk] = [])).push(i);
    }
    sheets = Array.prototype.map.call(world.querySelectorAll(".cr-sheet"), function (el) {
      var r = el.getBoundingClientRect(), p = doc.pages[+el.dataset.p];
      return { top: r.top - base.top, bottom: r.bottom - base.top, left: r.left - base.left, right: r.right - base.left, label: p.label, section: p.blocks[0] ? p.blocks[0].s : "" };
    });
    W.height = world.scrollHeight;
  }
  function near(x, y, r, fn) {
    var x0 = (x - r) >> 6, x1 = (x + r) >> 6, y0 = (y - r) >> 6, y1 = (y + r) >> 6, r2 = r * r;
    for (var gx = x0; gx <= x1; gx++) for (var gy = y0; gy <= y1; gy++) {
      var cell = W.grid[gx + ":" + gy];
      if (!cell) continue;
      for (var k = 0; k < cell.length; k++) {
        var i = cell[k], dx = W.x[i] + W.w[i] / 2 - x, dy = W.y[i] + W.h[i] / 2 - y;
        if (dx * dx + dy * dy <= r2) fn(i, dx * dx + dy * dy);
      }
    }
  }
  function phraseRects(f) {
    // Per-line rectangles of the phrase's words, in world coordinates.
    var a = f.at, lines = [];
    for (var t = a[2]; t < a[3]; t++) {
      var i = W.key[a[0] + "." + a[1] + "." + t];
      if (i === undefined) continue;
      var L = lines[lines.length - 1];
      if (L && Math.abs(L.y - W.y[i]) < 4) { L.r = W.x[i] + W.w[i]; }
      else lines.push({ x: W.x[i], y: W.y[i], r: W.x[i] + W.w[i], h: W.h[i] });
    }
    lines.forEach(function (L) { L.w = L.r - L.x; });
    return lines;
  }

  // ---------- Panel, tabs, log ----------
  var found = [];
  function renderTabs(counts) {
    var tabs = $("tabs"); tabs.innerHTML = "";
    CATS.forEach(function (c) {
      var b = document.createElement("span");
      b.className = "cr-tab" + (profile.c.indexOf(c) >= 0 ? " on" : "");
      b.style.setProperty("--c", CAT_COL[c]);
      b.innerHTML = "<i></i>" + CAT_NAME[c] + " <b>" + (counts[c] || 0) + "</b>";
      tabs.appendChild(b);
    });
  }
  function updateTabs() {
    var counts = {}; found.forEach(function (f) { counts[f.category] = (counts[f.category] || 0) + 1; });
    renderTabs(counts);
  }
  function signClass(v) { return /^\+/.test(v) ? "up" : /^[−-]\d/.test(v) ? "dn" : ""; }
  function addRow(f) {
    found.push(f);
    var li = document.createElement("li");
    var v = document.createElement("span"); v.className = "v"; v.textContent = f.value;
    var sc = signClass(f.value);
    v.style.color = sc === "up" ? "var(--up-text)" : sc === "dn" ? "var(--down-text)" : CAT_COL[f.category];
    var l = document.createElement("span"); l.className = "l"; l.textContent = f.label;
    var w = document.createElement("span"); w.className = "w"; w.textContent = CAT_NAME[f.category].toUpperCase() + " · " + sectionName(f.section).toUpperCase() + ", P." + f.page;
    li.appendChild(v); li.appendChild(l); li.appendChild(w);
    var ol = $("found"); ol.insertBefore(li, ol.firstChild);
    while (ol.children.length > 3) ol.removeChild(ol.lastChild);
    $("stFound").textContent = found.length;
    updateTabs();
  }
  var logLines = [];
  function log(html) {
    logLines.push(html); if (logLines.length > 5) logLines.shift();
    logEl.innerHTML = logLines.join("\n");
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // ---------- Canvas ----------
  var DPR = Math.min(2, window.devicePixelRatio || 1), VW = 0, VH = 0, S = 1, panelH = 150;
  function resize() {
    VW = innerWidth; VH = innerHeight;
    canvas.width = Math.round(VW * DPR); canvas.height = Math.round(VH * DPR);
    panelH = $("panel").getBoundingClientRect().height;
    document.documentElement.style.setProperty("--panel-h", Math.round(panelH) + "px");
    S = Math.max(0.62, Math.min(1, (VW - 16) / 900));
  }

  // Camera: a soft spring that follows the spider.
  var cam = { y: 0, v: 0 };
  function camTarget() { return Math.max(0, Math.min(W.height - (VH - panelH), spider.y - (VH - panelH) * 0.48)); }
  function toScreen(x, y) { return [x + worldX, y + panelH - cam.y]; }
  var worldX = 0;

  // ---------- The spider ----------
  var spider = null;
  function makeSpider(x, y) {
    var legs = [];
    for (var i = 0; i < 8; i++) {
      var pair = i >> 1, side = i % 2 === 0 ? -1 : 1;
      legs.push({ pair: pair, side: side, ang: LEGS[pair] * Math.PI / 180, reach: REACH[pair], foot: null, from: null, to: null, t: 1, dur: 5, col: CAT_COL[CATS[(i + 2) % 6]], lift: 0 });
    }
    return { x: x, y: y, h: Math.PI / 2, v: 0, legs: legs, group: 0, gTick: 0, silk: 1, drop: 0 };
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
  var ripples = [], boxes = [], marks = [], confetti = [], waves = [], flights = [], live = null;
  function ripple(x, y, cat) { ripples.push({ x: x, y: y, t: 0, col: cat ? CAT_RGB[cat] : [150, 150, 150] }); }

  // ---------- The run ----------
  var state = "idle", stepIdx = 0, timer = 0, effectIdx = 0, startedAt = 0, curPage = 0;
  function choosePlan(d) {
    var all = d.findings.filter(function (f) { return profile.c.indexOf(f.category) >= 0; });
    var n = DEPTH[profile.d].n;
    if (all.length > n) {
      // Spread the choice over the document rather than taking the first n.
      var pick = [], step = all.length / n;
      for (var k = 0; k < n; k++) pick.push(all[Math.floor(k * step)]);
      all = pick;
    }
    return all;
  }
  function start() {
    found = []; $("found").innerHTML = ""; $("stFound").textContent = "0"; $("brief").hidden = true;
    logLines = []; logEl.innerHTML = "";
    ripples = []; boxes = []; marks = []; confetti = []; waves = []; flights = []; live = null;
    wordsScanned = 0; $("stWords").textContent = "0"; stepIdx = 0; effectIdx = 0;
    plan = choosePlan(doc); renderTabs({});
    cam.y = 0; cam.v = 0;
    var sh = sheets[plan.length ? plan[0].at[0] : 0] || sheets[0];
    if (!sh) return;
    var first = plan[0] ? phraseRects(plan[0])[0] : null;
    var lx = first ? Math.max(sh.left + 60, first.x - 40) : (sh.left + sh.right) / 2;
    var ly = first ? Math.min(first.y + 40, sh.top + (VH - panelH) * 0.5) : sh.top + 160;
    cam.y = Math.max(0, sh.top - 20);
    spider = makeSpider(lx, cam.y - 60);
    spider.dropTo = ly; spider.h = Math.PI / 2;
    spider.legs.forEach(function (L) { L.foot = legRest(spider, L); });
    state = REDUCED ? "brief" : "drop"; timer = 0; startedAt = performance.now();
    log("> drop · p." + sh.label + " · " + sectionName(sh.section).toLowerCase());
    if (REDUCED) showBrief();
  }

  function pageAt(y) {
    for (var i = 0; i < sheets.length; i++) if (y < sheets[i].bottom + 9) return i;
    return sheets.length - 1;
  }

  function update(dt, now) {
    if (!spider || state === "idle" || state === "brief") return;
    var sp = spider, speedK = DEPTH[profile.d].speed;
    timer += dt;

    if (state === "drop") {
      // Down a silk thread onto the first page, legs gathered.
      var k = Math.min(1, timer / 1.6), e = 1 - Math.pow(1 - k, 3);
      sp.y = (cam.y - 60) + (sp.dropTo - (cam.y - 60)) * e;
      sp.legs.forEach(function (L) { var r = legRest(sp, L); L.foot = [sp.x + (r[0] - sp.x) * (0.55 + 0.45 * e), sp.y + (r[1] - sp.y) * (0.55 + 0.45 * e) + (1 - e) * 10 * S]; });
      if (k >= 1) { state = "walk"; timer = 0; sp.legs.forEach(function (L) { var s = snapToWord(L.foot[0], L.foot[1]); L.foot = [s.x, s.y]; ripple(s.x, s.y, s.cat); }); }
    } else if (state === "walk") {
      sp.silk = Math.max(0, sp.silk - dt * 1.2);
      var f = plan[stepIdx];
      if (!f) { state = "done"; timer = 0; return; }
      var rs = phraseRects(f), L0 = rs[0];
      if (!L0) { stepIdx++; return; }
      if (!f._logged) {
        f._logged = true;
        var pi = f.at[0];
        if (pi !== curPage || stepIdx === 0) log("> seek p." + f.page + " · " + sectionName(f.section).toLowerCase());
        curPage = pi;
      }
      var tx = Math.max(L0.x + Math.min(L0.w, 140) * 0.5, sheets[f.at[0]].left + 40 * S), ty = L0.y + L0.h + 44 * S;
      var dx = tx - sp.x, dy = ty - sp.y, dist = Math.hypot(dx, dy);
      var want = Math.atan2(dy, dx);
      var far = dist > 600;
      var vmax = (far ? 1500 : 380) * speedK * (0.6 + 0.4 * S);
      sp.v += ((dist < 60 ? Math.max(90, vmax * dist / 60) : vmax) - sp.v) * Math.min(1, dt * 4);
      var dh = ((want - sp.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      sp.h += dh * Math.min(1, dt * (dist < 120 ? 12 : far ? 3 : 5));
      var wob = Math.sin(now / 260) * 0.22 * (far ? 0.2 : 1) * Math.min(1, dist / 220);
      var mv = Math.min(dist, sp.v * dt);
      sp.x += Math.cos(sp.h + wob) * mv; sp.y += Math.sin(sp.h + wob) * mv;
      var shp = sheets[pageAt(sp.y)]; if (shp) sp.x = Math.max(shp.left + 34 * S, Math.min(shp.right - 34 * S, sp.x));
      if (dist < 14) {
        // Face the phrase, then mark it.
        state = "mark"; timer = 0; sp.v = 0;
        f._fx = EFFECTS[effectIdx++ % EFFECTS.length];
        log('match "' + esc(f.phrase.length > 38 ? f.phrase.slice(0, 36) + "…" : f.phrase) + '"');
        live = { f: f, rects: rs, t: 0, fx: f._fx };
      }
    } else if (state === "mark") {
      var lr = live.rects, cx = (lr[0].x + lr[0].r) / 2, cy = lr[0].y + lr[0].h / 2;
      var want2 = Math.atan2(cy - sp.y, cx - sp.x), dh2 = ((want2 - sp.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      sp.h += dh2 * Math.min(1, dt * 4);
      live.t += dt / speedK;
      if (live.t >= 0.95 && !live.burst) {
        live.burst = true;
        var f2 = live.f, col = CAT_RGB[f2.category];
        marks.push({ f: f2, rects: lr, fx: live.fx, t0: now });
        waves.push({ x: cx, y: cy, t: 0, col: col });
        for (var c = 0; c < 26; c++) {
          var a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 160;
          confetti.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, t: 0, life: 0.9 + Math.random() * 0.6, sz: 2.5 + Math.random() * 2.5, col: CAT_COL[CATS[(Math.random() * 6) | 0]] });
        }
        // The value flies to its row in the panel.
        flights.push({ f: f2, x0: lr[0].x, y0: lr[0].y - 4, t: 0 });
      }
      if (live.t >= 0.95 + 0.6) { live = null; stepIdx++; state = "walk"; timer = 0; }
    } else if (state === "done") {
      if (timer > 1.2 && !flights.length) { state = "brief"; showBrief(); }
    }

    // Scan what lies near: keywords keep a box; other words flash grey.
    if ((now | 0) % 2 === 0 || true) {
      near(sp.x, sp.y, 170 * S, function (i) {
        if (W.scan[i] >= 0) return;
        W.scan[i] = now; wordsScanned++;
        if (W.cat[i]) boxes.push({ i: i, t0: now, keep: true });
        else boxes.push({ i: i, t0: now, keep: false });
      });
      $("stWords").textContent = wordsScanned.toLocaleString("en-US");
      var pg = pageAt(sp.y);
      $("stPage").textContent = sheets[pg] ? sheets[pg].label + " / " + doc.pages_total : "–";
    }

    // Gait: alternating tetrapod, the groups swap every four to six frames.
    var moving = state === "walk" && sp.v > 8;
    sp.gTick++;
    var stepFrames = sp.v > 500 ? 4 : sp.v > 200 ? 5 : 6;
    if (moving && sp.gTick >= stepFrames) {
      sp.gTick = 0; sp.group ^= 1;
      sp.legs.forEach(function (L, i) {
        var inA = GROUP_A.indexOf(i) >= 0;
        if ((sp.group === 0) !== inA) return;
        var r = legRest(sp, L), lead = Math.min(0.12, 40 / Math.max(sp.v, 1));
        var gx = r[0] + Math.cos(sp.h) * sp.v * lead * 0.9, gy = r[1] + Math.sin(sp.h) * sp.v * lead * 0.9;
        if (Math.hypot(L.foot[0] - gx, L.foot[1] - gy) < L.reach * S * 0.16) return;
        var s = snapToWord(gx, gy);
        L.from = L.foot.slice(); L.to = [s.x, s.y]; L.toCat = s.cat; L.t = 0; L.dur = stepFrames;
      });
    }
    sp.legs.forEach(function (L) {
      if (L.t < 1) {
        L.t = Math.min(1, L.t + 1 / L.dur);
        var e = L.t < 0.5 ? 2 * L.t * L.t : 1 - Math.pow(-2 * L.t + 2, 2) / 2;
        L.foot = [L.from[0] + (L.to[0] - L.from[0]) * e, L.from[1] + (L.to[1] - L.from[1]) * e];
        L.lift = Math.sin(Math.PI * L.t);
        if (L.t >= 1) { L.lift = 0; ripple(L.to[0], L.to[1], L.toCat); }
      } else if (!moving && state !== "drop") {
        // Standing: a foot left too far behind comes back.
        var r2 = legRest(sp, L);
        if (Math.hypot(L.foot[0] - r2[0], L.foot[1] - r2[1]) > L.reach * S * 0.55) { var s2 = snapToWord(r2[0], r2[1]); L.from = L.foot.slice(); L.to = [s2.x, s2.y]; L.toCat = s2.cat; L.t = 0; L.dur = 8; }
      }
    });

    // Camera
    var tgt = camTarget();
    cam.v += (tgt - cam.y) * 0.045 - cam.v * 0.28;
    cam.y += cam.v * Math.min(2, dt * 60);
    world.style.transform = "translate3d(0," + (-cam.y).toFixed(1) + "px,0)";
  }

  // ---------- Drawing ----------
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function draw(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    if (!spider || !W) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, panelH, VW, VH - panelH); ctx.clip();
    ctx.translate(worldX, panelH - cam.y);
    var top = cam.y - 40, bot = cam.y + VH - panelH + 40;

    // Word boxes
    for (var b = boxes.length - 1; b >= 0; b--) {
      var bx = boxes[b], i = bx.i, age = (now - bx.t0) / 1000;
      if (!bx.keep && age > 1.4) { boxes.splice(b, 1); continue; }
      if (W.y[i] < top || W.y[i] > bot) continue;
      var x = W.x[i] - 1.5, y = W.y[i] + 1, w = W.w[i] + 3, h = W.h[i] - 2;
      if (bx.keep) {
        var k = Math.min(1, age / 0.28), sc = k < 1 ? 0.6 + 0.55 * k - 0.15 * k * k * 2 * (k > 0.7 ? 1 : 0) : 1;
        sc = k < 1 ? 0.55 + 0.45 * (1 - Math.pow(1 - k, 3)) + Math.sin(k * Math.PI) * 0.12 : 1;
        var col = CAT_RGB[W.cat[i]], cxw = x + w / 2, cyw = y + h / 2;
        ctx.fillStyle = rgba(col, 0.2); ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 1;
        ctx.fillRect(cxw - w * sc / 2, cyw - h * sc / 2, w * sc, h * sc);
        ctx.strokeRect(cxw - w * sc / 2 + 0.5, cyw - h * sc / 2 + 0.5, w * sc - 1, h * sc - 1);
      } else {
        ctx.fillStyle = "rgba(60,64,68," + (0.13 * (1 - age / 1.4)).toFixed(3) + ")";
        ctx.fillRect(x, y, w, h);
      }
    }

    // Kept marks: the finding stays underlined with its pill above it.
    marks.forEach(function (m) {
      var col = CAT_RGB[m.f.category], r0 = m.rects[0];
      if (r0.y < top - 100 || r0.y > bot + 100) return;
      m.rects.forEach(function (r) { ctx.fillStyle = rgba(col, 0.16); ctx.fillRect(r.x - 2, r.y, r.w + 4, r.h); ctx.fillStyle = rgba(col, 0.95); ctx.fillRect(r.x - 2, r.y + r.h - 2, r.w + 4, 2); });
      pill(r0.x - 2, r0.y - 15, CAT_NAME[m.f.category].toUpperCase(), CAT_COL[m.f.category], 9);
    });

    // The effect in progress
    if (live) drawEffect(live, now);

    // Ripples where feet land
    for (var r = ripples.length - 1; r >= 0; r--) {
      var rp = ripples[r]; rp.t += 1 / 60;
      if (rp.t > 0.6) { ripples.splice(r, 1); continue; }
      ctx.strokeStyle = rgba(rp.col, 0.55 * (1 - rp.t / 0.6)); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(rp.x, rp.y, 3 + rp.t * 26 * S, 0, Math.PI * 2); ctx.stroke();
    }
    // Shock waves
    for (var q = waves.length - 1; q >= 0; q--) {
      var wv = waves[q]; wv.t += 1 / 60;
      if (wv.t > 0.85) { waves.splice(q, 1); continue; }
      var e = 1 - Math.pow(1 - wv.t / 0.85, 3);
      ctx.strokeStyle = rgba(wv.col, 0.8 * (1 - wv.t / 0.85)); ctx.lineWidth = 2.2 * (1 - e) + 0.5;
      ctx.beginPath(); ctx.arc(wv.x, wv.y, 10 + e * 130 * S, 0, Math.PI * 2); ctx.stroke();
    }
    // Confetti: small squares
    for (var c = confetti.length - 1; c >= 0; c--) {
      var p = confetti[c]; p.t += 1 / 60;
      if (p.t > p.life) { confetti.splice(c, 1); continue; }
      p.vy += 420 / 60; p.vx *= 0.985; p.x += p.vx / 60; p.y += p.vy / 60;
      ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 7); ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz); ctx.restore();
    }
    ctx.globalAlpha = 1;

    drawSpider(spider, now);
    ctx.restore();

    // Values flying to the panel (screen space, over the panel too)
    for (var fl = flights.length - 1; fl >= 0; fl--) {
      var F = flights[fl]; F.t += 1 / 60 / 0.9;
      var from = toScreen(F.x0, F.y0);
      var row = $("found").getBoundingClientRect();
      var to = [row.left + 4, row.top + 10];
      var k2 = Math.min(1, F.t), e2 = k2 < 0.5 ? 4 * k2 * k2 * k2 : 1 - Math.pow(-2 * k2 + 2, 3) / 2;
      var mx = (from[0] + to[0]) / 2 + 80, my = Math.min(from[1], to[1]) - 30;
      var px = (1 - e2) * (1 - e2) * from[0] + 2 * (1 - e2) * e2 * mx + e2 * e2 * to[0];
      var py = (1 - e2) * (1 - e2) * from[1] + 2 * (1 - e2) * e2 * my + e2 * e2 * to[1];
      var col2 = CAT_RGB[F.f.category];
      ctx.strokeStyle = rgba(col2, 0.55 * (1 - Math.max(0, k2 - 0.8) * 5)); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(from[0], from[1]);
      for (var s = 1; s <= 16; s++) { var u = e2 * s / 16; ctx.lineTo((1 - u) * (1 - u) * from[0] + 2 * (1 - u) * u * mx + u * u * to[0], (1 - u) * (1 - u) * from[1] + 2 * (1 - u) * u * my + u * u * to[1]); }
      ctx.stroke();
      label(px, py, F.f.value, CAT_COL[F.f.category]);
      if (F.t >= 1) {
        flights.splice(fl, 1); addRow(F.f);
        log("[OK] <b>" + esc(F.f.value) + "</b> -> " + CAT_NAME[F.f.category].toUpperCase());
      }
    }
  }

  function pill(x, y, text, col, size) {
    ctx.font = "600 " + size + "px Inter, sans-serif";
    var w = ctx.measureText(text).width + 10;
    ctx.fillStyle = col; ctx.fillRect(x, y, w, size + 4);
    ctx.fillStyle = "#000"; ctx.fillText(text, x + 5, y + size + 0.5);
    return w;
  }
  function label(x, y, text, col) {
    ctx.font = "600 12px " + MONO;
    var w = ctx.measureText(text).width + 10;
    ctx.fillStyle = "#000"; ctx.fillRect(x - 1, y - 12, w, 17);
    ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(x - 0.5, y - 11.5, w - 1, 16);
    ctx.fillStyle = col; ctx.fillText(text, x + 4, y + 1);
  }

  function drawEffect(L, now) {
    var f = L.f, col = CAT_RGB[f.category], hex = CAT_COL[f.category], rs = L.rects, k = Math.min(1, L.t / 0.9);
    var ek = 1 - Math.pow(1 - k, 3);
    var minX = Math.min.apply(null, rs.map(function (r) { return r.x; })), maxX = Math.max.apply(null, rs.map(function (r) { return r.r; }));
    var minY = rs[0].y, maxY = rs[rs.length - 1].y + rs[rs.length - 1].h;
    var total = rs.reduce(function (a, r) { return a + r.w; }, 0);
    if (L.fx === "marker") {
      var left = total * ek;
      rs.forEach(function (r) { var w = Math.max(0, Math.min(r.w + 4, left)); left -= r.w; ctx.fillStyle = rgba(col, 0.42); ctx.fillRect(r.x - 2, r.y + 1, w, r.h - 2); });
    } else if (L.fx === "circle") {
      var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, rx = (maxX - minX) / 2 + 14, ry = (maxY - minY) / 2 + 10;
      ctx.strokeStyle = hex; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.beginPath();
      var n = 64, end = Math.floor(n * 1.08 * ek);
      for (var s = 0; s <= end; s++) {
        var a = -2.4 + s / n * Math.PI * 2, j = 1 + Math.sin(s * 1.7 + f.phrase.length) * 0.035;
        var px = cx + Math.cos(a) * rx * j, py = cy + Math.sin(a) * ry * j + s * 0.06;
        s ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
    } else if (L.fx === "brackets") {
      var pad = 6 + (1 - ek) * 46, len = 9;
      ctx.strokeStyle = hex; ctx.lineWidth = 2; ctx.globalAlpha = Math.min(1, k * 3);
      [[minX - pad, minY - pad, 1, 1], [maxX + pad, minY - pad, -1, 1], [minX - pad, maxY + pad, 1, -1], [maxX + pad, maxY + pad, -1, -1]].forEach(function (c) {
        ctx.beginPath(); ctx.moveTo(c[0] + c[2] * len, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * len); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    } else if (L.fx === "wave") {
      var left2 = total * ek;
      ctx.strokeStyle = hex; ctx.lineWidth = 1.8;
      rs.forEach(function (r) {
        var w = Math.max(0, Math.min(r.w, left2)); left2 -= r.w; if (w <= 0) return;
        ctx.beginPath();
        for (var x = 0; x <= w; x += 2) { var y = r.y + r.h + 1 + Math.sin((x + now / 40) / 4) * 2; x ? ctx.lineTo(r.x + x, y) : ctx.moveTo(r.x + x, y); }
        ctx.stroke();
      });
    } else if (L.fx === "redact") {
      // A black bar that wipes away to show the phrase.
      var cover = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65;
      var left3 = total * (1 - cover);
      rs.forEach(function (r) {
        var gone = Math.max(0, Math.min(r.w + 4, left3)); left3 -= r.w;
        ctx.fillStyle = "#0b0b0b"; ctx.fillRect(r.x - 2 + gone, r.y, Math.max(0, r.w + 4 - gone), r.h);
      });
      if (k > 0.35) rs.forEach(function (r) { ctx.fillStyle = rgba(col, 0.25 * (k - 0.35) / 0.65); ctx.fillRect(r.x - 2, r.y, r.w + 4, r.h); });
    } else if (L.fx === "callout") {
      var ax = maxX + 30 * S + 30, ay = minY - 34, bx = maxX - 6, by = minY + 2;
      var hx = ax + (bx - ax) * ek, hy = ay + (by - ay) * ek;
      ctx.strokeStyle = hex; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hx, hy); ctx.stroke();
      var ang = Math.atan2(by - ay, bx - ax);
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(ang - 0.45) * 8, hy - Math.sin(ang - 0.45) * 8); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(ang + 0.45) * 8, hy - Math.sin(ang + 0.45) * 8); ctx.stroke();
      ctx.globalAlpha = Math.min(1, k * 2);
      pill(ax - 4, ay - 18, CAT_NAME[f.category].toUpperCase() + " · " + f.value, hex, 10);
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
    // The knee that points away from the body.
    var s1 = (k1[0] - outX) * (k1[0] - outX) + (k1[1] - outY) * (k1[1] - outY), s2 = (k2[0] - outX) * (k2[0] - outX) + (k2[1] - outY) * (k2[1] - outY);
    return s1 > s2 ? k1 : k2;
  }

  function drawSpider(sp, now) {
    var s = S, ch = Math.cos(sp.h), sh = Math.sin(sp.h);
    // Silk thread while it comes down
    if (sp.silk > 0) {
      ctx.strokeStyle = "rgba(120,120,120," + (0.7 * sp.silk) + ")"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sp.x, cam.y - 20); ctx.lineTo(sp.x, sp.y); ctx.stroke();
    }
    // Scan cone in front of the eyes, its colour turning slowly, a line sweeping side to side
    var ex = sp.x + ch * 18 * s, ey = sp.y + sh * 18 * s, ct = (now / 1000) / 1.6, ci = Math.floor(ct) % 6, cf = ct - Math.floor(ct);
    var ca = CAT_RGB[CATS[ci]], cb = CAT_RGB[CATS[(ci + 1) % 6]];
    var cc = [ca[0] + (cb[0] - ca[0]) * cf | 0, ca[1] + (cb[1] - ca[1]) * cf | 0, ca[2] + (cb[2] - ca[2]) * cf | 0];
    var R = 150 * s, spread = 0.42;
    var g = ctx.createRadialGradient(ex, ey, 4, ex, ey, R);
    g.addColorStop(0, rgba(cc, 0.26)); g.addColorStop(1, rgba(cc, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.arc(ex, ey, R, sp.h - spread, sp.h + spread); ctx.closePath(); ctx.fill();
    var sw = sp.h + Math.sin(now / 420) * spread;
    ctx.strokeStyle = rgba(cc, 0.75); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(sw) * R, ey + Math.sin(sw) * R); ctx.stroke();

    // Shadow, offset (9, 13)
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.save(); ctx.translate(sp.x + 9 * s, sp.y + 13 * s); ctx.rotate(sp.h);
    ctx.beginPath(); ctx.ellipse(-22 * s, 0, 19 * s, 14.5 * s, 0, 0, Math.PI * 2); ctx.ellipse(2 * s, 0, 12 * s, 9.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    sp.legs.forEach(function (L) { var f = L.foot; ctx.fillStyle = "rgba(0,0,0," + (0.12 * (1 - L.lift * 0.6)) + ")"; ctx.beginPath(); ctx.arc(f[0] + 9 * s * (1 + L.lift), f[1] + 13 * s * (1 + L.lift), 2.2 * s, 0, Math.PI * 2); ctx.fill(); });

    // Legs: three tapered segments, two-bone IK, knee out
    sp.legs.forEach(function (L) {
      var hp = legHip(sp, L), f = L.foot, l1 = L.reach * s * 0.42, l2 = L.reach * s * 0.6;
      var kn = ik(hp[0], hp[1], f[0], f[1], l1, l2, sp.x, sp.y, L.lift);
      // Tibia ends 70% of the way to the foot, bowed a little outward; the tarsus finishes it.
      var tx = kn[0] + (f[0] - kn[0]) * 0.7, ty = kn[1] + (f[1] - kn[1]) * 0.7;
      var nx = -(f[1] - kn[1]), ny = f[0] - kn[0], nd = Math.hypot(nx, ny) || 1, side = ((tx - sp.x) * nx + (ty - sp.y) * ny) > 0 ? 1 : -1;
      tx += nx / nd * 4 * s * side; ty += ny / nd * 4 * s * side;
      taper(hp[0], hp[1], kn[0], kn[1], 2.6 * s, 2.0 * s, "#1d1f21");
      taper(kn[0], kn[1], tx, ty, 2.0 * s, 1.3 * s, "#141516");
      taper(tx, ty, f[0], f[1], 1.2 * s, 0.35 * s, "#0d0e0f");
      // Hairs on the tibia
      ctx.strokeStyle = "rgba(40,42,44,0.85)"; ctx.lineWidth = 0.7;
      for (var hI = 1; hI <= 5; hI++) {
        var u = hI / 6, hx = kn[0] + (tx - kn[0]) * u, hy = kn[1] + (ty - kn[1]) * u, ang = Math.atan2(ty - kn[1], tx - kn[0]) + (hI % 2 ? 2.4 : -2.4);
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(ang) * 4 * s, hy + Math.sin(ang) * 4 * s); ctx.stroke();
      }
      // The knee: a ring of a category colour
      ctx.fillStyle = "#222426"; ctx.beginPath(); ctx.arc(kn[0], kn[1], 2.8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = L.col; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(kn[0], kn[1], 3.1 * s, 0, Math.PI * 2); ctx.stroke();
    });

    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h); ctx.scale(s, s);
    // Abdomen 38 x 29, behind
    var ga = ctx.createRadialGradient(-26, -6, 2, -22, 0, 22);
    ga.addColorStop(0, "#4a4e52"); ga.addColorStop(0.55, "#1a1b1d"); ga.addColorStop(1, "#030303");
    ctx.fillStyle = ga; ctx.beginPath(); ctx.ellipse(-22, 0, 19, 14.5, 0, 0, Math.PI * 2); ctx.fill();
    // Four chevrons: magenta, cyan, yellow, lime
    ["#FF2E88", "#17E0FF", "#FFD600", "#9BFF3A"].forEach(function (c, i) {
      var x = -12 - i * 6.5, w = 7 - i * 0.9;
      ctx.strokeStyle = c; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x - 3, -w); ctx.lineTo(x, 0); ctx.lineTo(x - 3, w); ctx.stroke();
    });
    ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.beginPath(); ctx.ellipse(-27, -6, 6, 3, -0.3, 0, Math.PI * 2); ctx.fill();
    // Pedipalps and chelicerae
    ctx.strokeStyle = "#1d1f21"; ctx.lineWidth = 2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(10, -5); ctx.quadraticCurveTo(17, -9, 21, -6); ctx.moveTo(10, 5); ctx.quadraticCurveTo(17, 9, 21, 6); ctx.stroke();
    ctx.fillStyle = "#0b0b0c"; ctx.beginPath(); ctx.ellipse(13, -2.6, 3.4, 2, 0.2, 0, Math.PI * 2); ctx.ellipse(13, 2.6, 3.4, 2, -0.2, 0, Math.PI * 2); ctx.fill();
    // Cephalothorax 24 x 19
    var gc = ctx.createRadialGradient(-2, -4, 1, 0, 0, 13);
    gc.addColorStop(0, "#55595d"); gc.addColorStop(0.6, "#1c1d1f"); gc.addColorStop(1, "#040404");
    ctx.fillStyle = gc; ctx.beginPath(); ctx.ellipse(0, 0, 12, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.28)"; ctx.beginPath(); ctx.ellipse(-3, -4, 3.6, 1.8, -0.2, 0, Math.PI * 2); ctx.fill();
    // Six red-orange eyes with a pulsing halo
    var pulse = 0.5 + 0.5 * Math.sin(now / 300);
    [[8, -3.2, 1.7], [8, 3.2, 1.7], [5.5, -5.4, 1.2], [5.5, 5.4, 1.2], [9.6, -1.1, 1.1], [9.6, 1.1, 1.1]].forEach(function (e) {
      ctx.fillStyle = "rgba(255,90,30," + (0.18 + 0.22 * pulse) + ")"; ctx.beginPath(); ctx.arc(e[0], e[1], e[2] + 1.8 + pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ff5a1f"; ctx.beginPath(); ctx.arc(e[0], e[1], e[2], 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,240,220,0.9)"; ctx.beginPath(); ctx.arc(e[0] - e[2] * 0.35, e[1] - e[2] * 0.35, e[2] * 0.35, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  // ---------- Brief (templates over the findings; no AI) ----------
  function fmtPeriod(p) { var d = new Date(p + "T12:00:00Z"); return isNaN(d) ? p : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); }
  function showBrief() {
    state = "brief";
    var d = doc, ent = d._ent || {}, fs = choosePlan(d);
    var by = {}; fs.forEach(function (f) { (by[f.category] = by[f.category] || []).push(f); });
    var name = shortName({ name: d.manager ? d.manager.manager : ent.name || d.name });
    $("briefKicker").textContent = name + " · Form " + d.form + " · period ended " + fmtPeriod(d.period);
    var subj = CATS.filter(function (c) { return by[c]; }).map(function (c) { return CAT_NAME[c] + " (" + by[c].length + ")"; });
    $("briefLede").textContent = fs.length + (fs.length === 1 ? " finding" : " findings") + " from the " + (d.kind === "fund" ? "holdings report" : "filing") +
      " in the subjects you chose, " + subj.join(", ") + ", in the order the " + (d.kind === "fund" ? "report" : "filing") + " gives them" +
      (DEPTH[profile.d].n < 99 ? " (" + DEPTH[profile.d].name.toLowerCase() + " read)." : ".");
    var body = $("briefBody"); body.innerHTML = "";
    CATS.forEach(function (c) {
      if (!by[c]) return;
      var sec = document.createElement("section"); sec.className = "cr-cat"; sec.style.setProperty("--c", CAT_COL[c]);
      sec.innerHTML = "<h2><i></i>" + CAT_NAME[c] + " <span>" + by[c].length + "</span></h2>";
      var list = document.createElement("div");
      by[c].forEach(function (f) {
        var card = document.createElement("article"); card.className = "cr-card";
        var sc = signClass(f.value);
        card.innerHTML = '<span class="v ' + sc + '">' + esc(f.value) + '</span><span class="l">' + esc(f.label) + "</span><q>" + esc(f.phrase) + "</q>" +
          '<span class="m"><button type="button" data-go="' + d.findings.indexOf(f) + '">' + esc(sectionName(f.section)) + ", p." + esc(f.page) + '</button><a href="' + esc(d.url) + '" target="_blank" rel="noopener">EDGAR ↗</a></span>';
        list.appendChild(card);
      });
      sec.appendChild(list); body.appendChild(sec);
    });
    $("briefSource").textContent = "Source: SEC EDGAR, accession " + d.accession + ", filed " + fmtPeriod(d.filed) + "." + (d.mock ? " " + d.mock : "");
    $("brief").hidden = false; $("brief").scrollTop = 0;
  }
  $("briefBody").addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]"); if (!b) return;
    var f = doc.findings[+b.dataset.go], r = phraseRects(f)[0];
    $("brief").hidden = true;
    if (r) { cam.y = Math.max(0, r.y - (VH - panelH) * 0.4); cam.v = 0; world.style.transform = "translate3d(0," + (-cam.y) + "px,0)"; spider.x = r.x - 30; spider.y = r.y + 40; }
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
      var f = e.filings[0];
      li.innerHTML = '<span class="lg">' + esc(mono(e.ticker)) + "</span><span>" + esc(shortName(e)) + "</span><span class=\"tk\">" + esc(f.form) + "</span>";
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
  function openSetup() { $("setup").hidden = false; renderList(""); renderChips(); $("q").value = ""; setTimeout(function () { $("q").focus(); }, 30); }
  $("q").addEventListener("input", function () { renderList(this.value); });
  $("q").addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, Math.min(shown.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1))); if (shown[sel]) profile.t = shown[sel].ticker; renderList(this.value); }
    if (e.key === "Enter" && shown[sel]) { profile.t = shown[sel].ticker; go(); }
  });
  $("go").addEventListener("click", go);
  $("coBtn").addEventListener("click", openSetup);
  $("btnSetup2").addEventListener("click", openSetup);
  $("btnReplay").addEventListener("click", function () { start(); });
  $("btnReplay2").addEventListener("click", function () { start(); });
  $("btnSkip").addEventListener("click", function () { flights.forEach(function (F) { addRow(F.f); }); flights = []; showBrief(); });
  function go() {
    $("setup").hidden = true; saveProfile(profile); open(profile.t);
  }

  function open(t) {
    state = "idle";
    loadFiling(t).then(function (d) {
      doc = d; d.findings.forEach(function (f) { delete f._logged; });
      var e = d._ent || {};
      $("coName").textContent = shortName({ name: d.manager ? d.manager.manager : e.name || d.name });
      $("coForm").textContent = d.form;
      $("coLogo").textContent = mono(d.ticker);
      buildPages(d);
      resize();
      return (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { measure(); start(); });
    }).catch(function (err) { log("! could not load the filing: " + esc(err.message)); });
  }

  // ---------- Loop ----------
  var last = performance.now(), fpsN = 0, fpsT = 0, fps = 60;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    fpsN++; fpsT += dt; if (fpsT > 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; window.__crawlerFps = fps; }
    update(dt, now); draw(now);
    requestAnimationFrame(frame);
  }
  addEventListener("resize", function () { if (!doc) return; resize(); measure(); });
  resize();
  loadIndex().then(function () {
    var q = new URLSearchParams(location.search);
    renderTabs({});
    if (q.get("t") || q.get("setup") === "0") { saveProfile(profile); open(profile.t); } else { open(profile.t); openSetup(); }
    requestAnimationFrame(frame);
  });
})();
