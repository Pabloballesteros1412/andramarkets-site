/* Your watchlist (watchlist/; owner-approved mock, 20 Dec 2026: docs/proposals/watchlist.html; tools/page_watchlist.py).

   The rows are kept in the reader's account (the table watchlist, docs/watchlist.sql, through assets/league-api.js):
   kind "co" with a company's symbol, kind "ind" with an indicator's id. What they can be is in assets/watchlist-data.js
   (window.ANDRA_WL), written by the build: the companies with their latest close, and the dashboards' series.

   A company's prices are rebuilt from its daily returns (log returns in basis points on a shared weekday axis, split
   over the small files assets/wl-p-<n>.js, so only the reader's own are downloaded) and that close. The line of light holds the reader's companies in equal parts from the first
   day of the period, each in its own currency, against the S&P 500 dotted; the tables give each row its last 30
   sessions, its close or level, and its moves over the day, a month and the year to date, in green or red with the
   sign (DESIGN.md, The Rise and Fall Rule). */
(function () {
  "use strict";
  var root = document.querySelector("main.wl"), L = window.AndraLeague;
  if (!root || !L) return;
  var MINUS = "\u2212", MAX = 50;
  var $ = function (s) { return root.querySelector(s); };
  var view = function (k) { return root.querySelector('[data-wl="' + k + '"]'); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function show(k) { ["out", "wait", "in"].forEach(function (x) { view(x).hidden = x !== k; }); }

  if (!L.ready || !L.signed()) { show("out"); return; }
  var dataSrc = root.getAttribute("data-wl-data"), ASSETS = root.getAttribute("data-base") + "assets/";
  if (!dataSrc) { view("wait").textContent = "Your watchlist opens once the latest closes are in. Try again later."; return; }

  // Scripts of the site's own (the page's policy allows nothing else), loaded once each.
  var loading = {};
  function load(src) {
    return loading[src] || (loading[src] = new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { delete loading[src]; no(new Error("load")); };
      document.head.appendChild(s);
    }));
  }

  var W, CO = {}, IND = {}, AX = [], rows = [], filt = "all", note = $(".wl-note");

  // ---- the companies' prices, from their returns and their latest close ----------------------------------------
  function axis(start, end) {
    var a = [], d = new Date(start + "T00:00:00Z"), e = new Date(end + "T00:00:00Z");
    while (d <= e) { var w = d.getUTCDay(); if (w > 0 && w < 6) a.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
    return a;
  }
  // {p: prices on the axis, t: whether the market traded that day, first: the first day with a price}
  function prices(csv, last) {
    var r = String(csv || "").split(","), n = AX.length, cum = new Array(n), t = new Array(n), c = 0, first = -1, i;
    for (i = 0; i < n; i++) {
      var x = r[i];
      if (x !== undefined && x !== "") { c += +x; t[i] = true; if (first < 0) first = i - 1; } else t[i] = false;
      cum[i] = c;
    }
    if (first < 0) first = 0;
    var p = cum.map(function (v) { return last * Math.exp((v - c) / 1e4); });
    return { p: p, t: t, first: Math.max(0, first) };
  }
  function series(sym) {
    var c = CO[sym], part = (window.ANDRA_WLP || {})[sym];
    if (!c || part === undefined) return null;
    return c.ser || (c.ser = prices(part, c.l));
  }
  var BENCH = null; // the S&P 500, rebased: only its moves are drawn
  function need(ref) { return load(ASSETS + "wl-p-" + CO[ref].f + ".js?v=" + W.v); }
  // the index of the last day on or before an ISO date, among those that pass ok(i)
  function before(dates, iso, ok) { for (var i = dates.length - 1; i >= 0; i--) if (dates[i] <= iso && (!ok || ok(i))) return i; return -1; }
  function monthBack(iso) {
    var d = new Date(iso + "T00:00:00Z"), day = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
    var dim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, dim)); return d.toISOString().slice(0, 10);
  }
  function yearEnd(iso) { return (+iso.slice(0, 4) - 1) + "-12-31"; }

  // What a row shows: {lvl, d, m, y, sp: [30 values], on: date of the level}
  function figures(it) {
    if (it.k === "co") {
      var s = series(it.id); if (!s) return null;
      var k = before(AX, W.asof, function (i) { return s.t[i]; }); if (k < 0) return null;
      var j = -1; for (var i = k - 1; i >= 0; i--) if (s.t[i]) { j = i; break; }
      var pm = before(AX, monthBack(AX[k]), function (i) { return i >= s.first; }), py = before(AX, yearEnd(AX[k]), function (i) { return i >= s.first; });
      var sp = []; for (i = k; i >= 0 && sp.length < 31; i--) if (s.t[i] || i === s.first) sp.unshift(s.p[i]);
      return { lvl: s.p[k], d: j >= 0 ? (s.p[k] / s.p[j] - 1) * 100 : null, m: pm >= 0 ? (s.p[k] / s.p[pm] - 1) * 100 : null,
               y: py >= 0 ? (s.p[k] / s.p[py] - 1) * 100 : null, sp: sp, on: AX[k] };
    }
    var c = IND[it.id]; if (!c) return null;
    if (!c.ok) { c.ok = []; c.v.forEach(function (v, i) { if (v != null) c.ok.push(i); }); }
    var ok = c.ok; if (ok.length < 2) return null;
    var a = ok[ok.length - 1], b = ok[ok.length - 2], last = c.v[a], dates = W.days[c.dk];
    var has = function (i) { return c.v[i] != null; };
    var move = function (from) { return from < 0 ? null : c.u === "pct" ? (last / c.v[from] - 1) * 100 : c.u === "bp" ? (last - c.v[from]) * 100 : last - c.v[from]; };
    return { lvl: last, d: move(b), m: c.u === "pt" ? null : move(before(dates, monthBack(dates[a]), has)), y: move(before(dates, yearEnd(dates[a]), has)),
             sp: ok.slice(-31).map(function (i) { return c.v[i]; }), on: dates[a], prev: dates[b] };
  }

  // ---- writing figures ------------------------------------------------------------------------------------------
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function mon(iso) { return MON[+iso.slice(5, 7) - 1]; }
  function num(v, dp) { return v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  var money = {};
  function close(c, v) {
    var dp = v >= 1000 ? 1 : 2, f = money[c.u + dp];
    if (f === undefined) {
      try { f = new Intl.NumberFormat("en-US", { style: "currency", currency: c.u, currencyDisplay: "narrowSymbol", minimumFractionDigits: dp, maximumFractionDigits: dp }); }
      catch (e) { f = null; }
      money[c.u + dp] = f;
    }
    return f ? f.format(v) : c.u + " " + num(v, dp);
  }
  function mv(v, u) {
    if (v == null || !isFinite(v)) return '<span class="wl-on" data-i18n-run>\u2013</span>';
    var a = Math.abs(v), t = u === "pct" ? a.toFixed(2) + "%" : u === "bp" ? Math.round(a) + "bp" : a.toFixed(1) + " pt";
    if (/^0(\.0+)?(%|bp| pt)$/.test(t)) return t;
    return '<span class="mv mv--' + (v > 0 ? "up" : "down") + '">' + (v > 0 ? "+" : MINUS) + t + "</span>";
  }
  // the last 30 sessions as a small line of light, its last close a point
  function spark(p) {
    if (!p || p.length < 2) return "";
    var lo = Math.min.apply(null, p), hi = Math.max.apply(null, p), h = hi - lo || 1, n = p.length - 1;
    var pts = p.map(function (v, i) { return [(2 + i / n * 88).toFixed(1), (24 - (v - lo) / h * 20).toFixed(1)]; });
    var d = pts.map(function (q, i) { return (i ? "L" : "M") + q[0] + " " + q[1]; }).join(" "), e = pts[n];
    return '<svg viewBox="0 0 96 28" aria-hidden="true"><path class="wl-sp__g" d="' + d + '"/><path class="wl-sp__l" d="' + d + '"/><circle class="wl-sp__h" cx="' + e[0] + '" cy="' + e[1] + '" r="5"/><circle class="wl-sp__p" cx="' + e[0] + '" cy="' + e[1] + '" r="1.8"/></svg>';
  }
  function tick(s) { return s.split(".")[0]; }
  // a company's name is never translated (assets/i18n.js); an indicator's is
  function nm(it) { return it.k === "co" ? '<span translate="no">' + esc(it.n) + "</span>" : "<span data-i18n-run>" + esc(it.n) + "</span>"; }
  function item(r) {
    var c = (r.kind === "co" ? CO : IND)[r.ref];
    // a row the site no longer covers keeps its place, by its symbol, so the reader can remove it
    return { k: r.kind, id: r.ref, n: c ? c.n : r.ref.replace(/^\w+:/, ""), c: c || { gone: true } };
  }
  function rowHtml(it) {
    var f = figures(it), c = it.c;
    var x = '<td class="num wl-x"><button type="button" class="wl-rm" data-rm="' + esc(it.k + "|" + it.id) + '"><span data-i18n-run>Remove</span> <span class="visually-hidden">' + nm(it) + '</span></button></td>';
    var first = '<td class="co-tab__name">' + (c.h ? '<a href="../' + esc(c.h) + '">' + nm(it) + "</a>" : "<b class=\"wl-nm\">" + nm(it) + "</b>") + (it.k === "co" && !c.gone ? '<span class="wl-tk" translate="no">' + esc(tick(it.id)) + "</span>" : "") + "</td>";
    var second = '<td class="co-tab__sec wl-c1">' + esc((it.k === "co" ? c.k : c.src) || "") + "</td>";
    if (!f) return "<tr>" + first + second + '<td class="num wl-c2"></td><td class="num"><span class="wl-on" data-i18n-run>' + (c.gone ? "No longer covered" : "No close yet") + '</span></td><td class="num"></td><td class="num wl-c3"></td><td class="num wl-c4"></td>' + x + "</tr>";
    var u = it.k === "co" ? "pct" : c.u, lvl, day;
    if (it.k === "co") lvl = close(c, f.lvl);
    else lvl = num(f.lvl, c.dp) + (c.lv || "") + (c.mo ? '<span class="wl-on" data-i18n-run>' + mon(f.on) + "</span>" : "");
    day = c.mo ? mv(f.d, "pt") + '<span class="wl-on" data-i18n-run>on ' + mon(f.prev) + "</span>" : mv(f.d, u);
    return "<tr>" + first + second + '<td class="num wl-c2 wl-sp">' + spark(f.sp) + '</td><td class="num">' + lvl + '</td><td class="num">' + day +
      '</td><td class="num wl-c3">' + mv(f.m, u) + '</td><td class="num wl-c4">' + mv(f.y, u) + "</td>" + x + "</tr>";
  }
  function items() { return rows.map(item); }

  function draw() {
    var its = items(), cos = its.filter(function (x) { return x.k === "co" && series(x.id); });
    ["co", "ind"].forEach(function (k) {
      var rs = its.filter(function (x) { return x.k === k; });
      root.querySelector('[data-body="' + k + '"]').innerHTML = rs.map(rowHtml).join("");
      root.querySelector('[data-part="' + k + '"]').hidden = !rs.length || (filt !== "all" && filt !== k);
    });
    ["all", "co", "ind"].forEach(function (k) {
      root.querySelector('[data-c="' + k + '"]').textContent = its.filter(function (x) { return k === "all" || x.k === k; }).length;
    });
    $(".wl-show").hidden = !its.length;
    var empty = view("empty");
    empty.hidden = !!cos.length;
    empty.textContent = its.length ? "Add a company and your companies are drawn here as one line of light, against the S&P 500."
      : "Nothing here yet. Add a company or an indicator: your companies are drawn here as one line of light, against the S&P 500.";
    $(".wl-sky").hidden = !cos.length;
    sky();
  }

  // ---- the reader's rows ---------------------------------------------------------------------------------------
  function fail(e) {
    note.textContent = e === "signin" ? "Your session has ended. Sign in again to change your watchlist."
      : /full/.test(e || "") ? "Your watchlist is full: it holds up to " + MAX + ". Remove one to add another."
      : e === "offline" ? "You seem to be offline. Try again in a moment." : "That did not work. Try again in a moment.";
  }
  function has(kind, ref) { return rows.some(function (r) { return r.kind === kind && r.ref === ref; }); }
  function add(kind, ref) {
    var it = item({ kind: kind, ref: ref });
    if (has(kind, ref)) { note.innerHTML = nm(it) + " is already in your watchlist."; return; }
    if (rows.length >= MAX) return fail("full");
    // in the list at once; taken out again if the account refuses it
    var r = { kind: kind, ref: ref }; rows.push(r);
    note.innerHTML = "Adding " + nm(it) + "…";
    r.saved = L.rest("POST", "watchlist", { kind: kind, ref: ref }).then(function (a) {
      var there = !a.ok && /duplicate|unique/i.test(a.error || ""); // added in another tab
      if (a.ok || there) { if (a.data && a.data[0]) r.id = a.data[0].id; note.innerHTML = nm(it) + " added."; return; }
      rows = rows.filter(function (x) { return x !== r; }); draw(); fail(a.error);
    });
    (kind === "co" ? need(ref) : Promise.resolve()).then(draw, draw);
  }
  function remove(key) {
    var cutAt = key.indexOf("|"), kind = key.slice(0, cutAt), ref = key.slice(cutAt + 1);
    var r = rows.filter(function (x) { return x.kind === kind && x.ref === ref; })[0]; if (!r) return;
    var it = item(r), at = rows.indexOf(r);
    rows.splice(at, 1); draw();
    var left = root.querySelectorAll(".wl-rm"); (left[Math.min(at, left.length - 1)] || inp).focus({ preventScroll: true });
    Promise.resolve(r.saved).then(function () {
      return L.rest("DELETE", "watchlist?kind=eq." + kind + "&ref=eq." + encodeURIComponent(ref));
    }).then(function (a) {
      if (!a.ok) { if (!has(kind, ref)) rows.splice(at, 0, r); draw(); return fail(a.error); }
      note.innerHTML = nm(it) + ' removed. <button type="button" class="wl-undo">Undo</button>';
      note.querySelector(".wl-undo").addEventListener("click", function () { add(kind, ref); inp.focus({ preventScroll: true }); });
    });
  }
  root.addEventListener("click", function (e) {
    var b = e.target.closest("[data-rm]"); if (b) remove(b.getAttribute("data-rm"));
  });
  $(".wl-show").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; filt = b.getAttribute("data-f");
    [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); draw();
  });

  // ---- adding: the field and its list ----------------------------------------------------------------------------
  var inp = $(".wl-add input"), res = $(".wl-res"), hits = [], sel = 0, ALL = [];
  $(".wl-add").addEventListener("submit", function (e) { e.preventDefault(); if (!res.hidden) pick(sel); });
  function score(c, q) {
    var s = (c.t || "").toLowerCase(), n = c.n.toLowerCase();
    if (s === q || c.id.toLowerCase() === q || c.k === "ind" && n === q) return 0;
    if (s.indexOf(q) === 0) return 1;
    if (n.indexOf(q) === 0) return 2;
    if ((" " + n).indexOf(" " + q) > -1) return 3;
    return (n + " " + c.id.toLowerCase() + " " + (c.g || "").toLowerCase()).indexOf(q) > -1 ? 4 : -1;
  }
  function open() {
    var q = inp.value.trim().toLowerCase();
    if (!q) { res.hidden = true; inp.setAttribute("aria-expanded", "false"); return; }
    var co = [], ind = [];
    ALL.forEach(function (c) { var s = score(c, q); if (s >= 0) (c.k === "co" ? co : ind).push([s, c]); });
    var by = function (a, b) { return a[0] - b[0] || a[1].n.localeCompare(b[1].n); };
    co.sort(by); ind.sort(by);
    var nInd = Math.min(ind.length, co.length ? 3 : 8);
    // the indicators first when one answers the words better: "gold" is the metal before a company named after it
    co = co.slice(0, 8 - nInd); ind = ind.slice(0, nInd);
    hits = (ind.length && co.length && ind[0][0] < co[0][0] ? ind.concat(co) : co.concat(ind)).map(function (x) { return x[1]; }); sel = 0;
    var h = "", last = "";
    hits.forEach(function (c, i) {
      var g = c.k === "co" ? "Companies" : "Indicators";
      if (g !== last) { h += '<li class="grp" role="presentation">' + g + "</li>"; last = g; }
      var inList = rows.some(function (r) { return r.kind === c.k && r.ref === c.id; });
      h += '<li role="option" id="wl-o' + i + '" data-i="' + i + '" aria-selected="' + (i === sel) + '"><b>' + esc(c.t || "") + "</b>" + nm(c) + (inList ? "<em data-i18n-run>In your watchlist</em>" : c.k === "ind" ? "<em data-i18n-run>" + esc(c.g) + "</em>" : "") + "</li>";
    });
    res.innerHTML = h || '<li class="grp" role="presentation">No company or indicator by that name.</li>';
    res.hidden = false; inp.setAttribute("aria-expanded", "true");
    inp.setAttribute("aria-activedescendant", hits.length ? "wl-o0" : "");
  }
  function pick(i) {
    var c = hits[i]; if (!c) return;
    inp.value = ""; open(); add(c.k, c.id);
  }
  inp.addEventListener("input", open);
  inp.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { inp.value = ""; open(); return; }
    if (res.hidden || !hits.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); sel = Math.max(0, Math.min(hits.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      [].forEach.call(res.querySelectorAll("[data-i]"), function (li) { li.setAttribute("aria-selected", String(+li.getAttribute("data-i") === sel)); });
      inp.setAttribute("aria-activedescendant", "wl-o" + sel);
    }
  });
  res.addEventListener("click", function (e) { var li = e.target.closest("[data-i]"); if (li) pick(+li.getAttribute("data-i")); });
  document.addEventListener("click", function (e) { if (!e.target.closest(".wl-add, .wl-res")) { res.hidden = true; inp.setAttribute("aria-expanded", "false"); } });

  // ---- the line of light: the companies held in equal parts, rebased, against the S&P 500 -----------------------
  var cv = $(".wl-cv"), ctx = cv.getContext("2d"), N = 126,
      still = matchMedia("(prefers-reduced-motion: reduce)").matches, grow = still ? 1 : 0, t0 = 0, hover = -1, raf = 0, CW = 0, H = 0, R = 1;
  var read = $(".wl-read"), read2 = $(".wl-read2");
  function day(i, long) {
    var d = AX[i], w = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(d + "T00:00:00Z").getUTCDay()];
    return (long ? w + ", " : "") + +d.slice(8) + " " + mon(d) + " " + d.slice(0, 4);
  }
  $(".wl-range").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; N = +b.getAttribute("data-n");
    [].forEach.call(this.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); hover = -1; start();
  });
  function line() {
    var cos = items().filter(function (x) { return x.k === "co"; }).map(function (x) { return { n: x.n, s: series(x.id) }; }).filter(function (x) { return x.s; });
    var b = BENCH, end = b ? before(AX, W.asof, function (i) { return b.t[i]; }) : -1, from = Math.max(0, end - N), a = [], s = [], i, j;
    if (!cos.length || !b || end < 1) return { n: 0 };
    for (i = from; i <= end; i++) {
      var v = 0; for (j = 0; j < cos.length; j++) v += cos[j].s.p[i] / cos[j].s.p[from];
      a.push((v / cos.length - 1) * 100); s.push((b.p[i] / b.p[from] - 1) * 100);
    }
    return { a: a, s: s, n: cos.length, one: cos.length === 1 ? cos[0].n : "", from: from, end: end };
  }
  function fmt(v) { var t = Math.abs(v).toFixed(1) + "%"; return t === "0.0%" ? t : (v > 0 ? "+" : MINUS) + t; }
  // the canvas's own ink for a figure: green or red with its sign, plain when it rounds to nothing
  function hue(v, a) { var t = fmt(v); return t === "0.0%" ? "#f2f3f3" : v > 0 ? "rgba(31,210,122," + a + ")" : "rgba(255,75,82," + a + ")"; }
  function mvs(v) { var t = fmt(v); return /^[+\u2212]/.test(t) ? '<span class="mv mv--' + (v > 0 ? "up" : "down") + '" data-i18n-run>' + t + "</span>" : '<span class="mv" data-i18n-run>' + t + "</span>"; }
  // a smooth path through the points (Catmull-Rom as cubic Béziers)
  function path(c, P) {
    c.beginPath(); c.moveTo(P[0][0], P[0][1]);
    for (var i = 0; i < P.length - 1; i++) {
      var p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
  }
  var D = { n: 0 }, PA, PS, X, padR = 150, padL = 40, top = 26, bot = 34;
  function layout() {
    PA = null;
    if (!W || $(".wl-sky").hidden) return;
    R = Math.min(devicePixelRatio || 1, 2); CW = cv.clientWidth; H = cv.clientHeight; padR = CW < 640 ? 96 : 150;
    cv.width = Math.round(CW * R); cv.height = Math.round(H * R);
    D = line(); if (!D.n) return;
    var all = D.a.concat(D.s), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo) * .14 || 1;
    lo -= pad; hi += pad;
    X = function (i) { return padL + i / (D.a.length - 1) * (CW - padL - padR); };
    var Y = function (v) { return top + (1 - (v - lo) / (hi - lo)) * (H - top - bot); };
    hover = -1;
    PA = D.a.map(function (v, i) { return [X(i), Y(v)]; }); PS = D.s.map(function (v, i) { return [X(i), Y(v)]; });
    cv.setAttribute("aria-label", (D.one || "Your " + D.n + " companies, held in equal parts,") + " " + fmt(D.a[D.a.length - 1]) + " from " + day(D.from) + " to " + day(D.end) + ", against the S&P 500, " + fmt(D.s[D.s.length - 1]) + ".");
    read2.textContent = "Closes to " + day(D.end);
    paint();
  }
  // What does not move is drawn once, on a canvas of its own: the veil, the S&P 500 and the line with its glow. The
  // glow is the shadow of a line drawn off the canvas: Safari has no blur filter for a canvas, and every browser has this.
  var ART = document.createElement("canvas");
  function paint() {
    ART.width = cv.width; ART.height = cv.height;
    var c = ART.getContext("2d"), x0 = PA[0][0], x1 = PA[PA.length - 1][0], ys = PA.map(function (q) { return q[1]; });
    c.setTransform(R, 0, 0, R, 0, 0); c.lineJoin = c.lineCap = "round";
    // the faint ground under the line, fading down, in from the left and out at the head, so it has no edge
    path(c, PA); c.lineTo(x1, H - bot); c.lineTo(x0, H - bot); c.closePath();
    var gv = c.createLinearGradient(0, Math.min.apply(null, ys), 0, Math.max.apply(null, ys) + 70);
    gv.addColorStop(0, "rgba(150,190,255,.09)"); gv.addColorStop(.55, "rgba(150,190,255,.03)"); gv.addColorStop(1, "rgba(150,190,255,0)");
    c.fillStyle = gv; c.fill();
    c.globalCompositeOperation = "destination-out";
    var gx = c.createLinearGradient(x0, 0, x1, 0); gx.addColorStop(0, "#000"); gx.addColorStop(.35, "rgba(0,0,0,0)"); gx.addColorStop(.85, "rgba(0,0,0,0)"); gx.addColorStop(1, "#000");
    c.fillStyle = gx; c.fillRect(0, 0, CW, H);
    c.globalCompositeOperation = "source-over";
    // the S&P 500: a quiet dotted line, no glow
    c.lineWidth = 1.1; c.setLineDash([1.5, 4]); c.strokeStyle = "rgba(163,168,170,.62)"; path(c, PS); c.stroke(); c.setLineDash([]);
    // the line: light added in layers, a wide soft glow, a near glow and a bright core, brighter towards the head
    c.globalCompositeOperation = "lighter";
    var away = CW * 2;
    [[26, 18, "rgb(110,160,255)", .22], [9, 6, "rgb(150,190,255)", .5], [3.2, 1.6, "rgb(210,226,255)", .85]].forEach(function (g) {
      var a = c.createLinearGradient(x0, 0, x1, 0);
      a.addColorStop(0, "rgba(0,0,0," + g[3] * .25 + ")"); a.addColorStop(.7, "rgba(0,0,0," + g[3] * .7 + ")"); a.addColorStop(1, "rgba(0,0,0," + g[3] + ")");
      c.save(); c.translate(-away, 0); c.shadowColor = g[2]; c.shadowBlur = g[1] * 2 * R; c.shadowOffsetX = away * R;
      c.lineWidth = g[0]; c.strokeStyle = a; path(c, PA); c.stroke(); c.restore();
    });
    var core = c.createLinearGradient(x0, 0, x1, 0); core.addColorStop(0, "rgba(255,255,255,.45)"); core.addColorStop(1, "#fff");
    c.lineWidth = 1.6; c.strokeStyle = core; path(c, PA); c.stroke();
  }
  // dust that hangs off the line, more of it near the head; fixed per period so it does not jump
  var DUST = {};
  function dust(n, f) {
    var key = n + ":" + N;
    if (!DUST[key]) {
      var x = 17 + N, r = function () { x = (x * 9301 + 49297) % 233280; return x / 233280; }, out = [];
      for (var i = 0; i < n * 2.4; i++) { var k = Math.pow(r(), .55) * (n - 1); out.push([k, (r() - .5) * 2, r(), r() * 6.28, .4 + r() * 1.1]); }
      DUST[key] = out;
    }
    return DUST[key].filter(function (d) { return d[0] <= f; });
  }
  var said = "";
  function say(h) { if (h !== said) read.innerHTML = said = h; }
  function frame(t) {
    raf = 0; if (!PA) return;
    if (!t0) t0 = t;
    if (!still && grow < 1) grow = Math.min(1, (t - t0) / 1700);
    var e = 1 - Math.pow(1 - grow, 3), f = e * (PA.length - 1);
    ctx.setTransform(R, 0, 0, R, 0, 0); ctx.clearRect(0, 0, CW, H);
    var f0 = Math.floor(f), f1 = Math.min(PA.length - 1, Math.ceil(f)), hx = X(f), hy = PA[f0][1] + (PA[f1][1] - PA[f0][1]) * (f - f0);
    // the lines, drawn once (paint) and shown up to the head
    ctx.save(); if (grow < 1) { ctx.beginPath(); ctx.rect(0, 0, hx + .5, H); ctx.clip(); } ctx.drawImage(ART, 0, 0, CW, H); ctx.restore();

    // the dust, twinkling slowly
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    dust(PA.length, f).forEach(function (d) {
      var i = Math.floor(d[0]), fr = d[0] - i, j = Math.min(PA.length - 1, i + 1), x = PA[i][0] + (PA[j][0] - PA[i][0]) * fr, y = PA[i][1] + (PA[j][1] - PA[i][1]) * fr;
      var near = Math.max(0, 1 - (f - d[0]) / (PA.length * .5)), tw = still ? .7 : .55 + .45 * Math.sin(t / 900 + d[3]);
      ctx.fillStyle = "rgba(215,230,255," + ((.12 + .5 * near) * tw * d[2]).toFixed(3) + ")";
      var dr = still ? 0 : Math.sin(t / 1700 + d[3] * 2) * (2 + 4 * d[2]);
      ctx.beginPath(); ctx.arc(x + d[1] * 3 + dr * .6, y + d[1] * (8 + 22 * d[2]) + dr, d[4] * (.5 + near * .6), 0, 6.283); ctx.fill();
    });
    ctx.restore();

    // a pulse of light that runs along the line to the head, every seven seconds
    if (!still && grow === 1) {
      var q = (((t - t0 - 1700) / 1000) % 7) / 5.2;
      if (q >= 0 && q <= 1) {
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        var ease = q < .5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2, pos = ease * (PA.length - 1), fade = Math.min(1, q * 8, (1 - q) * 6);
        for (var k = 0; k < 26; k++) {
          var at2 = pos - k * (PA.length / 160); if (at2 < 0) break;
          var i0 = Math.floor(at2), i1 = Math.min(PA.length - 1, i0 + 1), fr2 = at2 - i0;
          var px2 = PA[i0][0] + (PA[i1][0] - PA[i0][0]) * fr2, py2 = PA[i0][1] + (PA[i1][1] - PA[i0][1]) * fr2;
          var a2 = fade * Math.pow(1 - k / 26, 2), rad = k ? 10 * (1 - k / 30) : 22;
          var pg = ctx.createRadialGradient(px2, py2, 0, px2, py2, rad);
          pg.addColorStop(0, "rgba(255,255,255," + (k ? .22 * a2 : .85 * a2).toFixed(3) + ")"); pg.addColorStop(.3, "rgba(190,215,255," + (.18 * a2).toFixed(3) + ")"); pg.addColorStop(1, "rgba(150,190,255,0)");
          ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px2, py2, rad, 0, 6.283); ctx.fill();
        }
        ctx.restore();
      }
    }

    // the head: a point of light with the horizon's halo and a four-ray glint, breathing a little
    var br = still ? 1.1 : 1 + .12 * Math.sin(t / 445);
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    var h = ctx.createRadialGradient(hx, hy, 0, hx, hy, 46 * br); h.addColorStop(0, "rgba(255,255,255,.9)"); h.addColorStop(.08, "rgba(225,236,255,.55)"); h.addColorStop(.35, "rgba(150,190,255,.14)"); h.addColorStop(1, "rgba(150,190,255,0)");
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(hx, hy, 46 * br, 0, 6.283); ctx.fill();
    // four rays, the one towards the figure short so it never crosses it
    [[-1, 0, 70], [1, 0, 16], [0, -1, 34], [0, 1, 34]].forEach(function (a) {
      var Ln = a[2] * br, g = ctx.createLinearGradient(hx, hy, hx + a[0] * Ln, hy + a[1] * Ln);
      g.addColorStop(0, "rgba(240,246,255,.75)"); g.addColorStop(1, "rgba(200,220,255,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + a[0] * Ln, hy + a[1] * Ln); ctx.stroke();
    });
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(hx, hy, 2.1, 0, 6.283); ctx.fill();
    ctx.restore();

    var ya = D.a[D.a.length - 1], yb = D.s[D.s.length - 1];
    if (grow === 1) {
      // the names at the ends, the figure in red or green with its sign
      var la = PA[PA.length - 1][1], ls = PS[PS.length - 1][1]; if (Math.abs(la - ls) < 34) { if (la <= ls) ls = la + 34; else la = ls + 34; }
      la = Math.max(24, Math.min(H - bot - 16, la)); ls = Math.max(24, Math.min(H - bot - 16, ls));
      var lx = CW - padR + 22;
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
      ctx.font = "300 12px Inter, sans-serif"; ctx.fillStyle = "#a3a8aa"; ctx.fillText(CW < 640 ? "Yours" : D.n === 1 ? "Your company" : "Your companies", lx, la - 9);
      ctx.font = "300 20px Inter, sans-serif"; ctx.fillStyle = hue(ya, 1); ctx.fillText(fmt(ya), lx, la + 13);
      ctx.font = "300 12px Inter, sans-serif"; ctx.fillStyle = "#74797c"; ctx.fillText("S&P 500", lx, ls - 7);
      ctx.font = "300 14px Inter, sans-serif"; ctx.fillStyle = hue(yb, .85); ctx.fillText(fmt(yb), lx, ls + 11);
      // the first and last dates
      ctx.font = "300 12px Inter, sans-serif"; ctx.fillStyle = "#74797c"; ctx.fillText(day(D.from), PA[0][0], H - 10);
      ctx.textAlign = "right"; ctx.fillText(day(D.end), PA[PA.length - 1][0], H - 10); ctx.textAlign = "left";
      // the point under the pointer
      if (hover >= 0) {
        var px = PA[hover][0];
        var gl = ctx.createLinearGradient(0, top, 0, H - bot); gl.addColorStop(0, "rgba(242,243,243,0)"); gl.addColorStop(.5, "rgba(242,243,243,.28)"); gl.addColorStop(1, "rgba(242,243,243,0)");
        ctx.strokeStyle = gl; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px + .5, top); ctx.lineTo(px + .5, H - bot); ctx.stroke();
        ctx.fillStyle = "#000"; ctx.strokeStyle = "#a3a8aa"; ctx.beginPath(); ctx.arc(px, PS[hover][1], 3, 0, 6.283); ctx.fill(); ctx.stroke();
        var hg = ctx.createRadialGradient(px, PA[hover][1], 0, px, PA[hover][1], 14); hg.addColorStop(0, "rgba(220,232,255,.6)"); hg.addColorStop(1, "rgba(150,190,255,0)");
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(px, PA[hover][1], 14, 0, 6.283); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px, PA[hover][1], 3, 0, 6.283); ctx.fill();
        say(day(D.from + hover, true) + " \u00b7 " + (D.one ? nm({ k: "co", n: D.one }) : "your companies") + " " + mvs(D.a[hover]) + " \u00b7 the S&amp;P 500 " + mvs(D.s[hover]));
      } else {
        say((D.one ? nm({ k: "co", n: D.one }) : "Your " + D.n + " companies, held in equal parts,") + " " + mvs(ya) + " over " + { 22: "a month", 66: "three months", 126: "six months", 252: "a year" }[N] + " \u00b7 the S&amp;P 500 " + mvs(yb));
      }
    }
    if (!still && seen) raf = requestAnimationFrame(frame);
  }
  function start() { layout(); t0 = 0; grow = still ? 1 : 0; if (still) frame(performance.now()); else if (!raf && seen) raf = requestAnimationFrame(frame); }
  function at(e) { var r = cv.getBoundingClientRect(), x = e.clientX - r.left; return Math.max(0, Math.min(PA.length - 1, Math.round((x - padL) / (CW - padL - padR) * (PA.length - 1)))); }
  cv.addEventListener("pointermove", function (e) { if (grow < 1 || !PA) return; hover = at(e); if (still) frame(performance.now()); });
  cv.addEventListener("pointerleave", function () { hover = -1; if (still) frame(performance.now()); });
  cv.tabIndex = 0;
  cv.addEventListener("keydown", function (e) {
    if (!PA) return; var k = e.key;
    if (k === "ArrowLeft" || k === "ArrowRight") { e.preventDefault(); hover = hover < 0 ? PA.length - 1 : Math.max(0, Math.min(PA.length - 1, hover + (k === "ArrowRight" ? 1 : -1))); }
    else if (k === "Home") hover = 0; else if (k === "End") hover = PA.length - 1; else if (k === "Escape") hover = -1; else return;
    if (still) frame(performance.now());
  });
  cv.addEventListener("blur", function () { hover = -1; if (still) frame(performance.now()); });
  var seen = true;
  if ("IntersectionObserver" in window) new IntersectionObserver(function (en) {
    seen = en[0].isIntersecting;
    if (seen && !raf && !still) raf = requestAnimationFrame(frame);
    if (!seen && raf) { cancelAnimationFrame(raf); raf = 0; }
  }).observe(cv);
  var rz = 0;
  addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { layout(); if (still) frame(performance.now()); }, 120); });
  function sky() { var had = !!PA; layout(); if (still || had && !seen) frame(performance.now()); else if (!had) start(); }

  // ---- opening ----------------------------------------------------------------------------------------------------
  Promise.all([L.rest("GET", "watchlist?select=id,kind,ref&order=created_at.asc&limit=" + MAX), load(ASSETS + dataSrc)]).then(function (a) {
    var got = a[0];
    if (!got.ok && got.error === "signin") { show("out"); return; }
    if (!got.ok) { view("wait").textContent = /relation|does not exist|schema cache/.test(got.error || "") ? "Your watchlist is not open yet. Try again later." : "Your watchlist could not be opened. Try again in a moment."; return; }
    W = window.ANDRA_WL;
    AX = axis(W.start, W.asof);
    BENCH = prices(W.bench, 1);
    W.companies.forEach(function (c) { CO[c.s] = c; ALL.push({ k: "co", id: c.s, n: c.n, t: tick(c.s) }); });
    W.ind.forEach(function (c) { IND[c.id] = c; ALL.push({ k: "ind", id: c.id, n: c.n, g: c.g }); });
    rows = got.data || [];
    return Promise.all(rows.filter(function (r) { return r.kind === "co" && CO[r.ref]; }).map(function (r) { return need(r.ref).catch(function () { return null; }); })).then(function () {
      show("in");
      draw();
    });
  }, function () { view("wait").textContent = "Your watchlist could not be opened. Try again in a moment."; });
})();
