/* Andra Markets forum: the chart maker (owner-approved mock, 6 Dec 2026: docs/proposals/forum-chart-maker.html).
   A reader picks a market of the terminal or a company the site follows, a stretch of days, candles or a line and
   the terminal's indicators, draws on it (pen, trend line, horizontal line, arrow, rectangle, text, in five colours
   none of which is near the rise green or the fall red) and sends it to the chat. What is sent is the recipe, never a
   picture: the market, the first and last day, the indicators and every stroke in days and prices. Each reader's
   browser draws it again from the site's own daily prices (assets/simdata-ohlc-<market>.js, the terminal's, and
   assets/lab-risk-<market>.js, the companies' returns, with their latest close from the page's config).
   docs/forum.sql checks the recipe (forum_chart) before it is kept. assets/forum.js calls window.AndraChart. */
(function () {
  "use strict";
  var CFG = {};
  try { CFG = JSON.parse(document.getElementById("fm-config").textContent).charts || {}; } catch (e) { /* none */ }
  var root = document.querySelector("main.fm"), BASE = root ? root.getAttribute("data-base") || "../" : "../";
  var MK = CFG.markets || [], CO = CFG.companies || [], FILES = CFG.files || {};
  var PEN = ["#f2f3f3", "#e8d45c", "#5aa9ff", "#b48cff", "#4fd1d9"], PEN_N = ["White", "Yellow", "Blue", "Violet", "Cyan"];
  var UP = "#16a354", DN = "#d6303a"; // the terminal's candles (DESIGN.md, Forum)
  var IND1 = [["sma20", "SMA 20", "#5aa9ff"], ["sma50", "SMA 50", "#e8d45c"], ["sma200", "SMA 200", "#b48cff"], ["ema21", "EMA 21", "#4fd1d9"], ["boll", "Bollinger", "#9aa8ff"]];
  var IND2 = [["vol", "Volume", "#a3a8aa"], ["rsi", "RSI", "#5aa9ff"], ["macd", "MACD", "#e8d45c"]];
  var RANGES = [["1M", 21], ["3M", 63], ["6M", 126], ["1Y", 252], ["5Y", 1260]];
  var FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
  var MAX_BYTES = 23000;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function item(k) {
    k = String(k || "");
    var id = k.slice(2), i;
    if (k.indexOf("m:") === 0) { for (i = 0; i < MK.length; i++) if (MK[i].k === id) return { m: MK[i], name: MK[i].n, kind: MK[i].g, dp: MK[i].dp }; }
    if (k.indexOf("c:") === 0) { for (i = 0; i < CO.length; i++) if (CO[i].s === id) return { c: CO[i], name: CO[i].n, kind: CO[i].s, dp: 2 }; }
    return null;
  }

  // ---------------------------------------------------------------- the site's prices
  var DATA = {}, WAIT = {}, SRC = {};
  function loadOnce(src, cb) {
    if (SRC[src] === true) return cb(true);
    if (SRC[src]) return SRC[src].push(cb);
    SRC[src] = [cb];
    var sc = document.createElement("script");
    sc.src = src;
    sc.onload = function () { var w = SRC[src]; SRC[src] = true; w.forEach(function (f) { f(true); }); };
    sc.onerror = function () { var w = SRC[src]; delete SRC[src]; w.forEach(function (f) { f(false); }); };
    document.head.appendChild(sc);
  }
  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  // a terminal market: closes as integers, open, high and low as their distance from the close (terminal.js unpack)
  function unpackM(d) {
    var c = d.c.split(","), o = d.o.split(","), h = d.h.split(","), l = d.l.split(","), v = d.v.split(","), n = c.length;
    var D = { n: n, t: [], o: [], h: [], l: [], c: [], v: [], ohlc: true, vol: false, cache: {} }, t = Date.parse(d.first + "T00:00:00Z");
    for (var i = 0; i < n; i++) {
      if (i) t += parseInt(d.gaps.charAt(i - 1), 36) * 864e5;
      var ci = +c[i];
      D.t.push(iso(t)); D.c.push(ci / d.scale); D.o.push((ci + +o[i]) / d.scale); D.h.push((ci + +h[i]) / d.scale); D.l.push((ci + +l[i]) / d.scale);
      D.v.push(+v[i] * d.vscale); if (+v[i] > 0) D.vol = true;
    }
    return D;
  }
  // a company: daily log returns in basis points on a weekday axis, empty where it did not trade, rebuilt
  // into closes backwards from the latest close
  function unpackC(d, sym, last) {
    var raw = ((d && d.series && d.series[sym]) || "").split(","), t0 = Date.parse(d.start + "T00:00:00Z"), t = [], r = [];
    for (var i = 0; i < raw.length; i++) {
      if (raw[i] === "") continue;
      t.push(iso(t0 + (Math.floor(i / 5) * 7 + i % 5) * 864e5)); r.push(+raw[i]);
    }
    var n = t.length, c = new Array(n);
    if (!n || !(last > 0)) return null;
    c[n - 1] = last;
    for (var j = n - 1; j > 0; j--) c[j - 1] = c[j] / Math.exp(r[j] / 1e4);
    return { n: n, t: t, o: c, h: c, l: c, c: c, v: null, ohlc: false, vol: false, cache: {} };
  }
  function get(k, cb) {
    if (DATA[k] !== undefined) return cb(DATA[k]);
    if (WAIT[k]) return WAIT[k].push(cb);
    WAIT[k] = [cb];
    function done(D) { DATA[k] = D || null; var w = WAIT[k]; delete WAIT[k]; w.forEach(function (f) { f(DATA[k]); }); }
    var it = item(k);
    if (!it) return done(null);
    if (it.m) {
      var name = it.m.set, have = function () { return window.ANDRA_SIMDATA && window.ANDRA_SIMDATA[name]; };
      if (have()) return done(unpackM(have()));
      loadOnce(BASE + "assets/" + it.m.file, function (ok) { if (!ok || !have()) { delete DATA[k]; var w = WAIT[k]; delete WAIT[k]; w.forEach(function (f) { f(null); }); return; } done(unpackM(have())); });
    } else {
      var mk = it.c.m, haveC = function () { return window.ANDRA_RISK && window.ANDRA_RISK[mk]; };
      if (haveC()) return done(unpackC(haveC(), it.c.s, it.c.l));
      if (!FILES[mk]) return done(null);
      loadOnce(BASE + "assets/" + FILES[mk], function (ok) { if (!ok || !haveC()) { delete DATA[k]; var w = WAIT[k]; delete WAIT[k]; w.forEach(function (f) { f(null); }); return; } done(unpackC(haveC(), it.c.s, it.c.l)); });
    }
  }

  // ---------------------------------------------------------------- indicators, on the whole history
  function sma(a, n) { var o = [], s = 0; for (var i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; o.push(i >= n - 1 ? s / n : null); } return o; }
  function ema(a, n) { var k = 2 / (n + 1), o = [], e = null; for (var i = 0; i < a.length; i++) { e = e == null ? a[i] : a[i] * k + e * (1 - k); o.push(e); } return o; }
  function boll(a) {
    var m = sma(a, 20), u = [], d = [];
    for (var i = 0; i < a.length; i++) {
      if (m[i] == null) { u.push(null); d.push(null); continue; }
      var t = 0; for (var j = i - 19; j <= i; j++) t += (a[j] - m[i]) * (a[j] - m[i]);
      var sd = Math.sqrt(t / 20); u.push(m[i] + 2 * sd); d.push(m[i] - 2 * sd);
    }
    return [u, m, d];
  }
  function rsi(a) {
    var o = [null], g = 0, l = 0;
    for (var i = 1; i < a.length; i++) {
      var x = a[i] - a[i - 1], u = Math.max(x, 0), w = Math.max(-x, 0);
      if (i <= 14) { g += u / 14; l += w / 14; } else { g = (g * 13 + u) / 14; l = (l * 13 + w) / 14; }
      o.push(i >= 14 ? (l === 0 ? 100 : 100 - 100 / (1 + g / l)) : null);
    }
    return o;
  }
  function macd(a) { var e1 = ema(a, 12), e2 = ema(a, 26), m = e1.map(function (v, i) { return v - e2[i]; }), s = ema(m, 9); return [m, s, m.map(function (v, i) { return v - s[i]; })]; }
  function calc(D, k) {
    if (D.cache[k]) return D.cache[k];
    var c = D.c, r = { sma20: function () { return sma(c, 20); }, sma50: function () { return sma(c, 50); }, sma200: function () { return sma(c, 200); },
      ema21: function () { return ema(c, 21); }, boll: function () { return boll(c); }, rsi: function () { return rsi(c); }, macd: function () { return macd(c); } }[k]();
    return (D.cache[k] = r);
  }

  // ---------------------------------------------------------------- dates and words
  function first(D, day) { var lo = 0, hi = D.n; while (lo < hi) { var m = (lo + hi) >> 1; if (D.t[m] < day) lo = m + 1; else hi = m; } return lo; }
  function lastOn(D, day) { var lo = 0, hi = D.n; while (lo < hi) { var m = (lo + hi) >> 1; if (D.t[m] <= day) lo = m + 1; else hi = m; } return lo - 1; }
  function dayText(s, year) { return new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: year ? "numeric" : undefined, timeZone: "UTC" }); }
  function title(k, f, t) {
    var it = item(k), name = it ? it.name : String(k || "").slice(2);
    return name + " · " + dayText(f, f.slice(0, 4) !== t.slice(0, 4)) + " to " + dayText(t, true);
  }
  function fmtP(v, dp) { var a = Math.abs(v); return a >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : v.toFixed(a >= 10 ? 2 : Math.max(dp || 2, 3)); }

  // ---------------------------------------------------------------- drawing one chart on a canvas
  // view: {k, D, i0, i1, y, i, s, d (points as [bar index in D, price])}
  function line(g, a, from, end, X, Y, col, w) {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath(); var st = false;
    for (var i = from; i <= end; i++) { if (a[i] == null) continue; if (st) g.lineTo(X(i), Y(a[i])); else g.moveTo(X(i), Y(a[i])); st = true; }
    g.stroke();
  }
  function render(cv, v, opt) {
    opt = opt || {};
    var dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return null;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.fillStyle = "#050607"; g.fillRect(0, 0, W, H);
    var D = v.D, from = v.i0, end = v.i1, it = item(v.k), dp = it ? it.dp : 2;
    var subs = v.s.filter(function (s) { return s !== "vol" || D.vol; }), small = W < 420;
    var subH = subs.length ? Math.min(90, H * (small ? 0.15 : 0.16)) : 0, padR = small ? 50 : 60, padB = 22, padT = opt.title ? 30 : 10;
    var mainH = H - padT - padB - subs.length * subH, pw = W - padR;
    var lo = Infinity, hi = -Infinity;
    for (var i = from; i <= end; i++) { lo = Math.min(lo, D.l[i]); hi = Math.max(hi, D.h[i]); }
    if (v.i.indexOf("boll") >= 0) { var bb = calc(D, "boll"); for (i = from; i <= end; i++) { if (bb[0][i] != null) { hi = Math.max(hi, bb[0][i]); lo = Math.min(lo, bb[2][i]); } } }
    if (hi === lo) { hi += 1; lo -= 1; }
    var pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    var N = end - from + 1, bw = pw / N;
    var X = function (i) { return (i - from + 0.5) * bw; }, Y = function (p) { return padT + (hi - p) / (hi - lo) * mainH; };
    g.font = "11px " + FONT; g.textBaseline = "middle"; g.textAlign = "left";
    var tagY = Y(D.c[end]);
    for (var k = 0; k <= 4; k++) {
      var p = lo + (hi - lo) * k / 4, y = Y(p);
      if (Math.abs(y - tagY) < 16) { g.strokeStyle = "rgba(242,243,243,.07)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); continue; }
      g.strokeStyle = "rgba(242,243,243,.07)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke();
      g.fillStyle = "#8b9093"; g.fillText(fmtP(p, dp), pw + 6, y);
    }
    // dates along the foot
    g.fillStyle = "#8b9093"; g.textAlign = "center";
    var step = Math.ceil(N / Math.max(2, Math.min(6, Math.floor(pw / 95))));
    for (i = from + Math.floor(step / 2); i <= end; i += step) {
      var s = D.t[i], long = N > 300;
      g.fillText(new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", long ? { month: "short", year: "2-digit", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" }), X(i), H - padB / 2);
    }
    g.textAlign = "left";
    g.save(); g.beginPath(); g.rect(0, padT, pw, mainH); g.clip();
    if (v.i.indexOf("boll") >= 0) {
      var b = calc(D, "boll"), st = false;
      g.fillStyle = "rgba(154,168,255,.07)"; g.beginPath();
      for (i = from; i <= end; i++) { if (b[0][i] == null) continue; if (st) g.lineTo(X(i), Y(b[0][i])); else g.moveTo(X(i), Y(b[0][i])); st = true; }
      for (i = end; i >= from; i--) if (b[2][i] != null) g.lineTo(X(i), Y(b[2][i]));
      g.fill(); line(g, b[0], from, end, X, Y, "#9aa8ff", 1); line(g, b[2], from, end, X, Y, "#9aa8ff", 1);
    }
    if (v.y === "l" || !D.ohlc) line(g, D.c, from, end, X, Y, "#f2f3f3", 1.6);
    else {
      var cw = Math.max(1, bw * 0.7);
      for (i = from; i <= end; i++) {
        var up = D.c[i] >= D.o[i], x = X(i);
        g.strokeStyle = g.fillStyle = up ? UP : DN; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, Y(D.h[i])); g.lineTo(x, Y(D.l[i])); g.stroke();
        var y1 = Y(Math.max(D.o[i], D.c[i])), y2 = Y(Math.min(D.o[i], D.c[i]));
        g.fillRect(x - cw / 2, y1, cw, Math.max(1, y2 - y1));
      }
    }
    IND1.forEach(function (x) { if (x[0] !== "boll" && v.i.indexOf(x[0]) >= 0) line(g, calc(D, x[0]), from, end, X, Y, x[2], 1.4); });
    var all = v.d.slice(); if (opt.draft) all.push(opt.draft);
    all.forEach(function (d) {
      var col = PEN[d.c] || PEN[0], P = d.p.map(function (q) { return [X(q[0]), Y(q[1])]; });
      g.strokeStyle = g.fillStyle = col; g.lineWidth = d.t === "pen" ? 2.4 : 1.8; g.lineCap = g.lineJoin = "round";
      if (d.t === "pen") { g.beginPath(); P.forEach(function (q, j) { if (j) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); if (P.length === 1) g.lineTo(P[0][0] + 0.1, P[0][1]); g.stroke(); }
      else if (d.t === "hline") { g.beginPath(); g.moveTo(0, P[0][1]); g.lineTo(pw, P[0][1]); g.stroke(); g.font = "11px " + FONT; g.fillText(fmtP(d.p[0][1], dp), 4, P[0][1] - 8); }
      else if (d.t === "line" && P[1]) { g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.lineTo(P[1][0], P[1][1]); g.stroke(); }
      else if (d.t === "arrow" && P[1]) {
        g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.lineTo(P[1][0], P[1][1]); g.stroke();
        var a = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]);
        g.beginPath(); g.moveTo(P[1][0], P[1][1]); g.lineTo(P[1][0] - 12 * Math.cos(a - 0.45), P[1][1] - 12 * Math.sin(a - 0.45));
        g.lineTo(P[1][0] - 12 * Math.cos(a + 0.45), P[1][1] - 12 * Math.sin(a + 0.45)); g.closePath(); g.fill();
      }
      else if (d.t === "rect" && P[1]) {
        g.globalAlpha = 0.12; g.fillRect(P[0][0], P[0][1], P[1][0] - P[0][0], P[1][1] - P[0][1]); g.globalAlpha = 1;
        g.strokeRect(P[0][0], P[0][1], P[1][0] - P[0][0], P[1][1] - P[0][1]);
      }
      else if (d.t === "text") { g.font = "600 14px " + FONT; g.fillText(d.s, P[0][0], P[0][1]); }
    });
    g.restore();
    // the last close of the stretch
    var last = D.c[end], ly = Math.max(padT + 9, Math.min(padT + mainH - 9, Y(last)));
    g.fillStyle = "#f2f3f3"; g.fillRect(pw + 2, ly - 9, padR - 4, 18); g.fillStyle = "#000"; g.font = "11px " + FONT; g.fillText(fmtP(last, dp), pw + 6, ly);
    // the panes below
    var y0 = padT + mainH;
    subs.forEach(function (s) {
      var top = y0 + 6, h = subH - 12;
      g.strokeStyle = "rgba(242,243,243,.10)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y0); g.lineTo(W, y0); g.stroke();
      g.save(); g.beginPath(); g.rect(0, y0, pw, subH); g.clip();
      var cw2 = Math.max(1, bw * 0.7), mx = 0, j;
      if (s === "vol") {
        for (j = from; j <= end; j++) mx = Math.max(mx, D.v[j]);
        g.globalAlpha = 0.45;
        for (j = from; j <= end; j++) { var hh = mx ? D.v[j] / mx * h : 0; g.fillStyle = D.c[j] >= D.o[j] ? UP : DN; g.fillRect(X(j) - cw2 / 2, top + h - hh, cw2, hh); }
        g.globalAlpha = 1;
      }
      if (s === "rsi") {
        [30, 70].forEach(function (lv) { g.strokeStyle = "rgba(242,243,243,.14)"; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, top + h * (1 - lv / 100)); g.lineTo(pw, top + h * (1 - lv / 100)); g.stroke(); g.setLineDash([]); });
        line(g, calc(D, "rsi"), from, end, X, function (q) { return top + h * (1 - q / 100); }, "#5aa9ff", 1.3);
      }
      if (s === "macd") {
        var m = calc(D, "macd");
        for (j = from; j <= end; j++) mx = Math.max(mx, Math.abs(m[0][j]), Math.abs(m[2][j]));
        mx = mx || 1;
        var YY = function (q) { return top + h / 2 - q / mx * h / 2; };
        g.globalAlpha = 0.5;
        for (j = from; j <= end; j++) { g.fillStyle = m[2][j] >= 0 ? UP : DN; g.fillRect(X(j) - cw2 / 2, Math.min(YY(0), YY(m[2][j])), cw2, Math.abs(YY(m[2][j]) - YY(0))); }
        g.globalAlpha = 1;
        line(g, m[0], from, end, X, YY, "#e8d45c", 1.2); line(g, m[1], from, end, X, YY, "#b48cff", 1.2);
      }
      g.restore();
      g.fillStyle = "#8b9093"; g.font = "11px " + FONT; g.fillText(IND2.filter(function (x) { return x[0] === s; })[0][1], 6, top + 6);
      y0 += subH;
    });
    if (opt.title) { g.fillStyle = "#f2f3f3"; g.font = "600 13px " + FONT; g.fillText(opt.title, 10, 15); }
    return { from: from, end: end, bw: bw, pw: pw, padT: padT, mainH: mainH, lo: lo, hi: hi };
  }
  function note(cv, text) {
    var dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#050607"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#8b9093"; g.font = "13px " + FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, W / 2, H / 2);
  }
  // a recipe as it came from the chat, made ready to draw: null while its prices load, false if they cannot be had
  function viewOf(sp, D) {
    if (!D) return false;
    var i0 = first(D, sp.f), i1 = lastOn(D, sp.t);
    if (D.t[0] > sp.f || i0 >= D.n || i1 < i0) return false;
    return { k: sp.k, D: D, i0: i0, i1: i1, y: sp.y, i: sp.i || [], s: sp.s || [],
             d: (sp.d || []).map(function (d) { return { t: d.t, c: d.c, s: d.s, p: d.p.map(function (q) { return [q[0] + i0, q[1]]; }) }; }) };
  }
  function paint(cv, sp, opt) {
    get(sp.k, function (D) {
      if (!cv.isConnected) return;
      var v = viewOf(sp, D);
      if (!v) { note(cv, D === null && item(sp.k) ? "The prices did not load." : "This chart's days are no longer in the site's prices."); return; }
      render(cv, v, { title: title(sp.k, sp.f, sp.t), big: opt && opt.big });
    });
    if (DATA[sp.k] === undefined) note(cv, "Loading the chart…");
  }

  // ---------------------------------------------------------------- the maker
  var ICONS = {
    move: '<path d="M168 208a8 8 0 0 1-8 8H96a8 8 0 0 1 0-16h64a8 8 0 0 1 8 8ZM213.66 45.66l-52 52a8 8 0 0 1-11.32-11.32l52-52a8 8 0 0 1 11.32 11.32ZM52 69.66 42.34 60a8 8 0 0 1 11.32-11.32L63.31 58.3 96 25.66a8 8 0 0 1 11.32 11.31L74.68 69.66a16 16 0 0 1-22.63 0ZM205.66 194.34l-52-52a8 8 0 0 0-11.32 11.32l52 52a8 8 0 0 0 11.32-11.32Z"/>',
    pen: '<path d="M227.31 73.37 182.63 28.68a16 16 0 0 0-22.63 0L36.69 152A15.86 15.86 0 0 0 32 163.31V208a16 16 0 0 0 16 16h44.69a15.86 15.86 0 0 0 11.31-4.69L227.31 96a16 16 0 0 0 0-22.63ZM92.69 208H48v-44.69l88-88L180.69 120ZM192 108.68 147.31 64l24-24L216 84.68Z"/>',
    line: '<path d="M213.66 53.66 53.66 213.66a8 8 0 0 1-11.32-11.32l160-160a8 8 0 0 1 11.32 11.32Z"/><circle cx="48" cy="208" r="16"/><circle cx="208" cy="48" r="16"/>',
    hline: '<path d="M224 128a8 8 0 0 1-8 8H40a8 8 0 0 1 0-16h176a8 8 0 0 1 8 8Z"/>',
    arrow: '<path d="M200 64v104a8 8 0 0 1-16 0V83.31L69.66 197.66a8 8 0 0 1-11.32-11.32L172.69 72H88a8 8 0 0 1 0-16h104a8 8 0 0 1 8 8Z"/>',
    rect: '<path d="M208 40H48a16 16 0 0 0-16 16v144a16 16 0 0 0 16 16h160a16 16 0 0 0 16-16V56a16 16 0 0 0-16-16Zm0 160H48V56h160v144Z"/>',
    text: '<path d="M208 56v32a8 8 0 0 1-16 0V64h-56v128h24a8 8 0 0 1 0 16H96a8 8 0 0 1 0-16h24V64H64v24a8 8 0 0 1-16 0V56a8 8 0 0 1 8-8h144a8 8 0 0 1 8 8Z"/>',
    undo: '<path d="M224 128a96 96 0 0 1-94.71 96H128a95.38 95.38 0 0 1-65.9-26.2 8 8 0 0 1 11-11.63 80 80 0 1 0-1.67-114.78L52.74 88H80a8 8 0 0 1 0 16H32a8 8 0 0 1-8-8V48a8 8 0 0 1 16 0v29.48l20.28-19.82A96 96 0 0 1 224 128Z"/>',
    clear: '<path d="M216 48h-40v-8a24 24 0 0 0-24-24h-48a24 24 0 0 0-24 24v8H40a8 8 0 0 0 0 16h8v144a16 16 0 0 0 16 16h128a16 16 0 0 0 16-16V64h8a8 8 0 0 0 0-16ZM96 40a8 8 0 0 1 8-8h48a8 8 0 0 1 8 8v8H96Zm96 168H64V64h128Z"/>'
  };
  var TOOLS = [["move", "Move: drag to scroll, wheel to zoom"], ["pen", "Pen"], ["line", "Trend line"], ["hline", "Horizontal line"], ["arrow", "Arrow"], ["rect", "Rectangle"], ["text", "Text"]];
  function svg(k) { return '<svg viewBox="0 0 256 256" aria-hidden="true" fill="currentColor">' + ICONS[k] + "</svg>"; }
  var M = null, V = null, tool = "move", color = 0, draft = null, drag = null, geo = null, onSend = null, sending = false;

  function build() {
    if (M) return;
    M = document.createElement("dialog"); M.className = "cm"; M.setAttribute("aria-labelledby", "cm-h");
    M.innerHTML = '<div class="cm-win">' +
      '<header class="cm-head"><h2 id="cm-h">Make a chart</h2><p data-c="sub"></p><button type="button" class="cm-x" data-c="close" aria-label="Close">×</button></header>' +
      '<div class="cm-tools" role="toolbar" aria-label="Draw" aria-orientation="vertical">' +
      TOOLS.map(function (t) { return '<button type="button" data-tool="' + t[0] + '" aria-pressed="' + (t[0] === "move") + '" aria-label="' + t[1] + '" title="' + t[1] + '">' + svg(t[0]) + "</button>"; }).join("") +
      "<hr>" + PEN.map(function (c, i) { return '<button type="button" class="cm-sw" data-color="' + i + '" style="background:' + c + '" aria-pressed="' + (i === 0) + '" aria-label="' + PEN_N[i] + '" title="' + PEN_N[i] + '"></button>'; }).join("") +
      '<hr><button type="button" data-c="undo" aria-label="Undo" title="Undo">' + svg("undo") + '</button><button type="button" data-c="clear" aria-label="Clear the drawings" title="Clear the drawings">' + svg("clear") + "</button></div>" +
      '<div class="cm-stage"><canvas data-c="cv" role="img" aria-label="Chart"></canvas><p class="cm-wait" data-c="wait">Loading the prices…</p></div>' +
      '<aside class="cm-side"><h3>Market</h3><input class="cm-find" data-c="find" type="search" placeholder="S&amp;P 500, Apple, gold…" aria-label="Find a market or company" autocomplete="off"><div class="cm-list" data-c="list"></div>' +
      '<h3>Range</h3><div class="cm-chips" data-c="range"></div><h3>Chart</h3><div class="cm-chips" data-c="type"></div>' +
      '<h3>On the price</h3><div class="cm-chips" data-c="ind1"></div><h3>Below the chart <small>(two at most)</small></h3><div class="cm-chips" data-c="ind2"></div></aside>' +
      '<footer class="cm-foot"><input data-c="msg" maxlength="1000" placeholder="Add a message (optional)" aria-label="Message"><button type="button" class="cm-send" data-c="send">Send to the chat</button></footer>' +
      '<p class="cm-say" data-c="say" role="status"></p></div>';
    document.body.appendChild(M);
    var Q = function (k) { return M.querySelector('[data-c="' + k + '"]'); };
    M.Q = Q;
    var cv = Q("cv");
    Q("close").addEventListener("click", function () { M.close(); });
    M.addEventListener("click", function (e) { if (e.target === M) M.close(); });
    M.addEventListener("close", function () { draft = null; drag = null; dropText(); });
    Q("find").addEventListener("input", list);
    Q("find").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); var b = Q("list").querySelector("button"); if (b) b.click(); } });
    Q("list").addEventListener("click", function (e) { var b = e.target.closest("button[data-k]"); if (b) pick(b.getAttribute("data-k")); });
    Q("range").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || !V) return;
      var n = +b.getAttribute("data-n"); V.i1 = V.D.n - 1; V.i0 = Math.max(0, V.i1 - n + 1); V.range = b.getAttribute("data-k"); side(); draw();
    });
    Q("type").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b || !V || b.disabled) return; V.y = b.getAttribute("data-k"); side(); draw(); });
    Q("ind1").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b || !V) return; tog(V.i, b.getAttribute("data-k")); side(); draw(); });
    Q("ind2").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || !V || b.disabled) return;
      tog(V.s, b.getAttribute("data-k")); if (V.s.length > 2) V.s.shift(); side(); draw();
    });
    M.querySelector(".cm-tools").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-tool")) {
        tool = b.getAttribute("data-tool");
        M.querySelectorAll("[data-tool]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        cv.style.cursor = tool === "move" ? "grab" : "crosshair";
      }
      if (b.hasAttribute("data-color")) {
        color = +b.getAttribute("data-color");
        M.querySelectorAll("[data-color]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      }
      if (b.getAttribute("data-c") === "undo" && V) { V.d.pop(); draw(); }
      if (b.getAttribute("data-c") === "clear" && V && V.d.length) {
        if (!b.classList.contains("is-sure")) { b.classList.add("is-sure"); say("Choose again to clear every drawing."); setTimeout(function () { b.classList.remove("is-sure"); }, 3000); return; }
        b.classList.remove("is-sure"); V.d = []; draw();
      }
    });
    Q("send").addEventListener("click", send);
    Q("msg").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); send(); } });

    // drawing and moving with a mouse, a pen or a finger
    function at(e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      return [geo.from + x / geo.bw - 0.5, geo.hi - (y - geo.padT) / geo.mainH * (geo.hi - geo.lo), x, y];
    }
    cv.addEventListener("pointerdown", function (e) {
      if (!geo || !V) return;
      e.preventDefault();
      var p = at(e);
      if (tool === "move") { drag = { x: p[2], i0: V.i0, i1: V.i1 }; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; return; }
      if (V.d.length >= 80) { say("That is 80 drawings, the most a chart can carry. Undo one to draw more."); return; }
      if (tool === "text") { pendText = p; return; }
      if (tool === "hline") { V.d.push({ t: "hline", c: color, p: [[p[0], p[1]]] }); draw(); return; }
      cv.setPointerCapture(e.pointerId);
      draft = { t: tool, c: color, p: [[p[0], p[1]]] };
      if (tool !== "pen") draft.p.push([p[0], p[1]]);
      draft.last = [p[2], p[3]];
    });
    cv.addEventListener("pointermove", function (e) {
      if (!geo || !V) return;
      if (drag) {
        var p = at(e), sh = Math.round((drag.x - p[2]) / geo.bw), n = drag.i1 - drag.i0;
        var i1 = Math.max(n, Math.min(V.D.n - 1, drag.i1 + sh));
        if (i1 !== V.i1) { V.i1 = i1; V.i0 = i1 - n; V.range = null; draw(); }
        return;
      }
      if (!draft) return;
      var q = at(e);
      if (draft.t === "pen") {
        if (Math.abs(q[2] - draft.last[0]) + Math.abs(q[3] - draft.last[1]) < 3 || draft.p.length >= 600) return;
        draft.p.push([q[0], q[1]]); draft.last = [q[2], q[3]];
      } else draft.p[1] = [q[0], q[1]];
      draw();
    });
    function up() {
      if (pendText) { var pt = pendText; pendText = null; textAt(pt); return; }
      if (drag) { drag = null; cv.style.cursor = tool === "move" ? "grab" : "crosshair"; side(); return; }
      if (!draft) return;
      var d = draft; draft = null; delete d.last;
      if (d.t === "pen" || Math.abs(d.p[0][0] - d.p[1][0]) > 0.3 || Math.abs(d.p[0][1] - d.p[1][1]) > 0) V.d.push(d);
      draw();
    }
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", function (e) {
      if (!V) return;
      e.preventDefault();
      var n = V.i1 - V.i0 + 1; n = Math.max(15, Math.min(V.D.n, Math.round(n * (e.deltaY > 0 ? 1.15 : 0.87))));
      V.i0 = Math.max(0, V.i1 - n + 1); V.range = null; side(); draw();
    }, { passive: false });
    window.addEventListener("resize", function () { if (M.open) draw(); });
  }
  function tog(arr, k) { var i = arr.indexOf(k); if (i >= 0) arr.splice(i, 1); else arr.push(k); }
  var sayTimer;
  function say(t) { var el = M.Q("say"); el.textContent = t; clearTimeout(sayTimer); sayTimer = setTimeout(function () { el.textContent = ""; }, 5000); }
  var txt = null, pendText = null;
  function dropText() { if (txt) { txt.remove(); txt = null; } }
  function textAt(p) {
    dropText();
    var at0 = [p[0], p[1]];
    txt = document.createElement("input"); txt.className = "cm-txt"; txt.maxLength = 60; txt.setAttribute("aria-label", "Text on the chart");
    txt.style.left = Math.max(0, p[2] - 4) + "px"; txt.style.top = Math.max(0, p[3] - 16) + "px"; txt.style.color = PEN[color];
    M.querySelector(".cm-stage").appendChild(txt);
    var col = color, done = false;
    function commit() {
      if (done) return; done = true;
      var s = txt ? txt.value.trim() : ""; dropText();
      if (s && V) { V.d.push({ t: "text", c: col, p: [at0], s: s }); draw(); }
    }
    txt.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); commit(); } if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done = true; dropText(); } });
    txt.addEventListener("blur", commit);
    txt.focus();
  }
  function chips(el, items, on, multi, off) {
    el.innerHTML = items.map(function (x) {
      var pressed = multi ? on.indexOf(x[0]) >= 0 : on === x[0], dis = off && off(x[0]);
      return '<button type="button" data-k="' + x[0] + '"' + (typeof x[1] === "number" ? ' data-n="' + x[1] + '"' : "") + ' aria-pressed="' + pressed + '"' + (dis ? " disabled" : "") + ">" +
        (typeof x[2] === "string" ? '<i style="background:' + x[2] + '"></i>' : "") + (typeof x[1] === "number" ? x[0] : x[1]) + "</button>";
    }).join("");
  }
  function side() {
    if (!V) return;
    chips(M.Q("range"), RANGES.filter(function (r, i) { return i === 0 || r[1] <= V.D.n * 1.25; }), V.range);
    chips(M.Q("type"), [["c", "Candles"], ["l", "Line"]], V.D.ohlc ? V.y : "l", false, function (k) { return k === "c" && !V.D.ohlc; });
    chips(M.Q("ind1"), IND1, V.i, true);
    chips(M.Q("ind2"), IND2, V.s, true, function (k) { return k === "vol" && !V.D.vol; });
    M.Q("sub").textContent = title(V.k, V.D.t[V.i0], V.D.t[V.i1]);
    list();
  }
  function list() {
    var q = M.Q("find").value.toLowerCase().trim(), words = q.split(/\s+/).filter(Boolean), out = [];
    var all = MK.map(function (m) { return ["m:" + m.k, m.n, m.g]; }).concat(CO.map(function (c) { return ["c:" + c.s, c.n, c.s]; }));
    for (var i = 0; i < all.length && out.length < 60; i++) {
      var hay = (all[i][1] + " " + all[i][2]).toLowerCase();
      if (words.every(function (w) { return hay.indexOf(w) >= 0; })) out.push(all[i]);
    }
    M.Q("list").innerHTML = out.length ? out.map(function (x) {
      return '<button type="button" data-k="' + esc(x[0]) + '" aria-pressed="' + (!!V && V.k === x[0]) + '">' + esc(x[1]) + "<span>" + esc(x[2]) + "</span></button>";
    }).join("") : '<p class="cm-none">Nothing matches.</p>';
  }
  function draw() {
    var cv = M.Q("cv");
    if (!V) return;
    geo = render(cv, V, { draft: draft });
    cv.setAttribute("aria-label", title(V.k, V.D.t[V.i0], V.D.t[V.i1]));
    if (!draft && !drag) M.Q("sub").textContent = title(V.k, V.D.t[V.i0], V.D.t[V.i1]);
  }
  function pick(k, from) {
    M.Q("wait").hidden = false; M.Q("wait").textContent = "Loading the prices…";
    var keep = V ? { y: V.y, i: V.i, s: V.s } : { y: "c", i: ["sma50"], s: ["vol"] };
    get(k, function (D) {
      if (!D) { M.Q("wait").textContent = "The prices did not load. Try again or pick another."; return; }
      M.Q("wait").hidden = true;
      if (from) { V = viewOf(from, D); if (!V) { say("This chart's days are no longer in the site's prices: here are the latest."); from = null; } }
      if (!from) {
        var i1 = D.n - 1;
        V = { k: k, D: D, i0: Math.max(0, i1 - 125), i1: i1, y: keep.y, i: keep.i.slice(), s: keep.s.slice(), d: [], range: "6M" };
      }
      if (!D.ohlc) V.y = "l";
      V.s = V.s.filter(function (s) { return s !== "vol" || D.vol; });
      side(); requestAnimationFrame(draw);
    });
  }
  function round(x, n) { var f = Math.pow(10, n); return Math.round(x * f) / f; }
  function sig(x) { return x === 0 ? 0 : +x.toPrecision(7); }
  function recipe() {
    var i0 = V.i0;
    return { v: 1, k: V.k, f: V.D.t[V.i0], t: V.D.t[V.i1], y: V.D.ohlc ? V.y : "l", i: V.i.slice(), s: V.s.slice(),
      d: V.d.map(function (d) {
        var o = { t: d.t, c: d.c, p: d.p.map(function (q) { return [round(q[0] - i0, 2), sig(q[1])]; }) };
        if (d.t === "text") o.s = d.s;
        return o;
      }) };
  }
  function send() {
    if (!V || sending || !onSend) return;
    var sp = recipe();
    if (JSON.stringify(sp).length > MAX_BYTES) { say("There is too much drawing to send. Undo a few strokes."); return; }
    sending = true; M.Q("send").disabled = true;
    onSend(sp, M.Q("msg").value.trim(), function (ok, why) {
      sending = false; M.Q("send").disabled = false;
      if (ok) { M.Q("msg").value = ""; V.d = []; M.close(); } else say(why || "That did not go through. Try again.");
    });
  }
  function open(from, cb) {
    build();
    onSend = cb;
    dropText(); draft = null; drag = null;
    M.Q("find").value = ""; M.Q("say").textContent = "";
    if (M.showModal) M.showModal(); else M.setAttribute("open", "");
    if (from) pick(from.k, from);
    else if (V) { side(); requestAnimationFrame(draw); }
    else pick(MK.length ? "m:" + MK[0].k : CO.length ? "c:" + CO[0].s : "");
  }

  // ---------------------------------------------------------------- a chart from the chat, big
  var BIG = null;
  function big(sp, remix) {
    if (!BIG) {
      BIG = document.createElement("dialog"); BIG.className = "cm-big"; BIG.setAttribute("aria-label", "Chart");
      BIG.innerHTML = '<canvas role="img"></canvas><div class="cm-big__bar"><button type="button" data-b="remix">Open in the chart maker</button><button type="button" data-b="close">Close</button></div>';
      document.body.appendChild(BIG);
      BIG.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (e.target === BIG || (b && b.getAttribute("data-b") === "close")) BIG.close();
        else if (b && b.getAttribute("data-b") === "remix") { BIG.close(); if (BIG.remix) BIG.remix(); }
      });
      window.addEventListener("resize", function () { if (BIG.open && BIG.sp) paint(BIG.querySelector("canvas"), BIG.sp, { big: true }); });
    }
    BIG.sp = sp; BIG.remix = remix;
    BIG.querySelector('[data-b="remix"]').hidden = !remix;
    var cv = BIG.querySelector("canvas");
    cv.setAttribute("aria-label", title(sp.k, sp.f, sp.t));
    if (BIG.showModal) BIG.showModal(); else BIG.setAttribute("open", "");
    requestAnimationFrame(function () { paint(cv, sp, { big: true }); });
  }

  window.AndraChart = {
    ok: MK.length + CO.length > 0,
    open: open,
    paint: paint,
    big: big,
    title: function (sp) { return title(sp.k, sp.f, sp.t); }
  };
})();
