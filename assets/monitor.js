/* Andra Markets Portfolio monitor (portfolio-monitor/): the reader's own brokers as one portfolio, read only.
   Owner-approved mocks, 22 Dec 2026 (docs/proposals/portfolio-monitor.html and portfolio-brokers.html).

   Three ways in: Interactive Brokers, which the Edge Function "monitor" (supabase/functions/monitor) asks for a
   report; a broker's own download, read in this browser (assets/monitor-files.js); and by hand. The function keeps
   what is held; nothing of it is kept in this browser. Interactive Brokers sends its own values. The other
   holdings are worth the site's last close, or, where it has none, the last price in the file or the price paid.
   The past comes from the site's own daily returns (assets/lab-risk-<market>.js, the ones behind Your fund):
   today's holdings carried back at the weights they have now. A holding the site has no returns for is in the
   total and the table, never in the chart or the risk, and the foot of the page says so. */
(function () {
  "use strict";
  var root = document.querySelector("[data-pm]"), A = window.AndraLeague, R = window.AndraFiles;
  if (!root || !A || !R) return;
  var P = JSON.parse(document.getElementById("pm-data").textContent), BASE = root.getAttribute("data-base") || "../";
  var $ = function (s) { return root.querySelector(s); }, $$ = function (s) { return [].slice.call(root.querySelectorAll(s)); };
  var YEAR = 252, STALE = 10, MINUS = "−", MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  var by = {}, data = {}, parsed = {}, S = null, link = null, snap = null, books = [], H = [], T = [], M = [], F = {};
  var E = 0, first = 0, total = 0, cov = 0, hid = false, sel = -1, rng = YEAR, cur = null, sort = ["v", -1], split = "k", busy = false;
  P.companies.forEach(function (c) { by[c.s] = c; });
  var which = R.matcher(P.companies), IB = "Interactive Brokers";

  /* Words and figures --------------------------------------------------------- */

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function num(v, d) { return Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  var SIGN = { EUR: "€", USD: "$", GBP: "£", JPY: "¥" };
  function unit(u) { return SIGN[u] || u + " "; }
  function money(v, d, s) {
    var r = +v.toFixed(d || 0);
    return (r < 0 ? MINUS : s && r > 0 ? "+" : "") + unit(S.base) + (hid ? "••••" : num(r, d || 0));
  }
  function tone(v, t) { return v > 0 ? '<span class="up">' + t + "</span>" : v < 0 ? '<span class="dn">' + t + "</span>" : t; }
  function pc(v, d) {
    if (v == null || !isFinite(v)) return "";
    d = d == null ? 1 : d;
    var r = +v.toFixed(d);
    return tone(r, (r > 0 ? "+" : r < 0 ? MINUS : "") + num(r, d) + "%");
  }
  function share(v, d) { return (v < 0 ? MINUS : "") + num(v, d) + "%"; }
  function gained(v) { return v == null ? "" : tone(+v.toFixed(0), money(v, 0, true)); }
  function date(iso, year) { var p = iso.split("-"); return +p[2] + " " + MONTHS[+p[1] - 1] + (year ? " " + p[0] : ""); }

  /* The returns --------------------------------------------------------------- */

  function at(iso) { return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); }
  function axisDay(i) { return new Date(at(data.us.start) + (Math.floor(i / 5) * 7 + i % 5) * 864e5); }
  function axisIndex(iso) {
    var n = Math.round((at(iso) - at(data.us.start)) / 864e5);
    return n < 0 ? -1 : Math.floor(n / 7) * 5 + Math.min(n % 7, 4);
  }
  function load(key) {
    if (data[key]) return Promise.resolve();
    return new Promise(function (ok, no) {
      var sc = document.createElement("script");
      sc.src = BASE + "assets/" + P.files[key];
      sc.onload = function () { data[key] = (window.ANDRA_RISK || {})[key]; if (data[key]) ok(); else no(); };
      sc.onerror = no;
      document.head.appendChild(sc);
    });
  }
  function series(key, sym) {
    var k = key + ":" + sym;
    if (!parsed[k]) parsed[k] = ((data[key] && data[key].series[sym]) || "").split(",").map(function (x) { return x === "" ? NaN : +x; });
    return parsed[k];
  }
  function lastOf(a) { var i = a.length - 1; while (i >= 0 && isNaN(a[i])) i--; return i; }
  function firstOf(a) { var i = 0; while (i < a.length && isNaN(a[i])) i++; return i; }
  function step(a, i) { var v = a[i]; return v == null || isNaN(v) ? 0 : v; }
  // The move in basis points of one unit of currency u in the account's currency (the files hold units per dollar).
  function fx(u, i) {
    if (u === S.base) return 0;
    return (S.base === "USD" ? 0 : step(series("fx", S.base), i)) - (u === "USD" ? 0 : step(series("fx", u), i));
  }
  function hasRate(u) { return u === S.base || ((u === "USD" || firstOf(series("fx", u)) < series("fx", u).length) && (S.base === "USD" || firstOf(series("fx", S.base)) < series("fx", S.base).length)); }

  /* What is held, matched to the site's companies: IBKR's exchange to the ending of the site's symbol ------- */

  var ENDS = { NASDAQ: "", NYSE: "", AMEX: "", ARCA: "", BATS: "", IEX: "", AEB: ".AS", IBIS: ".DE", IBIS2: ".DE", FWB: ".DE", FWB2: ".DE", XETRA: ".DE", SBF: ".PA", BM: ".MC", BVME: ".MI",
               LSE: ".L", EBS: ".SW", VIRTX: ".SW", CPH: ".CO", SFB: ".ST", OSE: ".OL", HEX: ".HE", VSE: ".VI", BVL: ".LS", "ENEXT.BE": ".BR",
               WSE: ".WA", ISED: ".IR", TSEJ: ".T", SEHK: ".HK", KSE: ".KS", TWSE: ".TW", NSE: ".NS" };
  // Funds that follow an index the site draws, by ISIN: their past is the index's, in dollars.
  var FUNDS = { IE00B4L5Y983: "w", IE00BJ0KDQ92: "w", US4642863926: "w", IE00B5BMR087: "s", IE00B3XXRP09: "s", IE00BFMXXD54: "s", US78462F1030: "s", US4642872000: "s", US9229083632: "s" };
  // The same by symbol, for the brokers whose files carry no ISIN, and by name, to add one by hand.
  var TICKERS = { IWDA: "w", SWDA: "w", EUNL: "w", XDWD: "w", URTH: "w", CSPX: "s", SXR8: "s", VUSA: "s", VUAA: "s", SPY: "s", IVV: "s", VOO: "s" };
  var TRACKERS = [["iShares Core MSCI World", "IWDA", "IE00B4L5Y983"], ["Xtrackers MSCI World", "XDWD", "IE00BJ0KDQ92"], ["iShares Core S&P 500", "CSPX", "IE00B5BMR087"], ["Vanguard S&P 500, distributing", "VUSA", "IE00B3XXRP09"],
                  ["Vanguard S&P 500, accumulating", "VUAA", "IE00BFMXXD54"], ["SPDR S&P 500", "SPY", "US78462F1030"], ["iShares Core S&P 500, US", "IVV", "US4642872000"], ["Vanguard S&P 500, US", "VOO", "US9229083632"]];
  function index(p) { return FUNDS[p.i] || (!p.i && p.y != null && !p.a && TICKERS[p.s.replace(/\..*$/, "")]) || ""; }
  function follows(x) { return x === "w" ? P.world : P.bench; }
  var KINDS = { STK: "Other shares", OPT: "Options", FOP: "Options", WAR: "Warrants", FUT: "Futures", CFD: "CFDs", BOND: "Bonds", BILL: "Bonds", FUND: "Funds", CMDTY: "Metals", CRYPTO: "Crypto" };
  function match(p) {
    if (p.y != null) return by[p.y] || null;
    if (p.a && p.a !== "STK") return null;
    var end = ENDS[p.x];
    if (end == null) return null;
    var s = p.s.trim().replace(/[ .]/g, "-");
    if (end === ".HK") s = ("000" + s).slice(-4);
    var c = by[s + end] || (end === ".L" && by[s.replace(/-$/, "") + end]) || null;
    return c && c.u === (p.u === "GBX" || p.u === "GBp" ? "GBP" : p.u) ? c : null;
  }
  function title(s) { 
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().replace(/(^|[\s(\/&-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); })
      .replace(/\b(Msci|Etf|Ucits|Us|Usa|Usd|Eur|Gbp|Uk|Eu|Esg|Spdr|Ftse|Adr|Etc|Fi|Reit|S&p|Ii|Iii)\b/g, function (w) { return w.toUpperCase(); }).replace(/\bIshares\b/g, "iShares");
  }

  /* The brokers added up, in one currency: Interactive Brokers' own, else that of the first account. What has no
     price or no rate cannot be added up, and is named instead. */
  function short(s) { return s.replace(/\.[A-Z]+$/, ""); }
  function major(u) { return u === "GBX" || u === "GBp" ? "GBP" : u; }
  function to(v, u) {
    var a = P.rates[major(u)], b = P.rates[S.base];
    if (v == null) return null;
    if (major(u) === S.base) return u === S.base ? v : v / 100;
    return a && b ? v / (major(u) === u ? 1 : 100) / a * b : null;
  }
  // A tracker's price moves on with its index from the day it was known. The index is in dollars, the price in u.
  function onward(x, day, u) {
    var a = data.us && follows(x) ? series("us", follows(x)) : null, i, sum = 0;
    if (!a || !day || (major(u) !== "USD" && !P.files.fx)) return null;
    for (i = Math.max(0, axisIndex(day) + 1); i <= lastOf(a); i++) sum += step(a, i) + (major(u) === "USD" ? 0 : step(series("fx", major(u)), i));
    return Math.exp(sum / 1e4);
  }
  function gather() {
    if (!snap && !books.length) { S = null; return; }
    S = { base: snap ? snap.base : books[0].book.base, asof: snap && (!P.asof || snap.asof < P.asof) ? snap.asof : P.asof || new Date().toISOString().slice(0, 10), cash: snap ? snap.cash : 0, pos: [], left: [], still: [], moved: false };
    if (snap) snap.pos.forEach(function (p) { S.pos.push(Object.assign({}, p, { b: IB })); });
    books.forEach(function (k) {
      k.book.cash.forEach(function (c) { var v = to(c[1], c[0]); if (v == null) S.left.push(c[0] + " cash at " + k.n); else S.cash += v; });
      k.book.pos.forEach(function (p) {
        var c = by[p.y], own = c && c.p, x = own ? "" : index(p), f = x ? onward(x, p.on || p.d, p.u) : null, px = own ? c.p : p.p == null ? p.c : p.p, u = own ? c.u : p.u, name = c ? c.d || c.n : title(p.n || p.s || p.i);
        if (f) { px *= f; S.moved = true; }
        var v = px == null ? null : to(p.q * px, u), paid = p.c == null ? null : to(p.q * p.c, p.u);
        if (v == null) { S.left.push(name + " at " + k.n); return; }
        if (!own && !f) S.still.push(name);
        S.pos.push({ s: c ? short(c.s) : p.s || p.i, n: p.n || p.s, y: p.y || "", i: p.i, a: p.a || "STK", u: own ? u : p.u, x: "", q: p.q, p: px, v: v, c: paid, d: p.d, b: k.n });
      });
    });
  }
  function prepare() {
    F = {};
    // The same holding at two brokers is one line.
    var same = {}, rows = [];
    S.pos.forEach(function (p) {
      var c = match(p), k = c ? c.s : p.i || [p.a, p.s || p.n, p.x, p.u].join("|"), t = same[k];
      if (!t) { rows.push(same[k] = Object.assign({}, p, { at: [p.b] })); return; }
      if (t.at.indexOf(p.b) < 0) t.at.push(p.b);
      t.q += p.q; t.v += p.v; t.c = t.c == null || p.c == null ? null : t.c + p.c; t.d = t.d && p.d ? t.d < p.d ? t.d : p.d : null;
      if (t.p == null || t.u !== p.u) { t.p = p.p; t.u = p.u; }
    });
    H = rows.map(function (p) {
      var c = match(p), x = index(p), f = c ? { key: c.m, sym: c.s, u: c.u } : x ? { key: "us", sym: follows(x), u: "USD" } : null, isFund = !!x || p.a === "FUND";
      return { p: p, at: p.at, co: c, src: f && f.sym && P.files[f.key] ? f : null, n: c ? c.d || c.n : p.a === "STK" || p.a === "FUND" ? title(p.n || p.s) : p.n || p.s, t: p.s, u: p.u, px: p.p, q: p.q, v: p.v, c: p.c,
               d: p.d, k: c ? c.k || "Other" : isFund ? "Funds" : KINDS[p.a] || "Other", l: c ? c.c : isFund ? "Funds" : "Not known",
               gain: p.c == null || !p.c ? null : p.v - p.c, r: c && P.reports[c.s] || null };
    });
    var keys = {};
    H.forEach(function (h) { if (h.src) keys[h.src.key] = 1; });
    return Promise.all(Object.keys(keys).filter(function (k) { return P.files[k]; }).map(load));
  }

  // Every holding's value back through time from what it is worth now, then the whole of them.
  function compute() {
    total = H.reduce(function (s, h) { return s + h.v; }, S.cash);
    // The MSCI World can come a day after the US close: the days run to the S&P 500's last.
    var bench = data.us ? series("us", P.world || P.bench) : [], end = data.us ? lastOf(series("us", P.bench)) : 0, ok = data.us && end > YEAR && end - lastOf(bench) <= STALE;
    E = ok ? Math.min(axisIndex(S.asof), end) : 0;
    first = 0; cov = 0; T = []; M = [1];
    H.forEach(function (h) {
      h.w = total ? h.v / total * 100 : 0; h.s = h.gain == null ? null : h.gain / Math.abs(h.c) * 100; h.rk = null; h.day = null; h.dayE = 0; h.a = null;
      var a = ok && h.src && h.v && hasRate(h.src.u) ? series(h.src.key, h.src.sym) : null;
      if (!a || E - Math.min(lastOf(a), E) > STALE || firstOf(a) > E - YEAR) return;
      cov += Math.abs(h.v); first = Math.max(first, firstOf(a));
      var last = Math.min(E, lastOf(a)), v = h.v;
      while (isNaN(a[last])) last--;
      if (E - last > STALE) { cov -= Math.abs(h.v); return; }
      h.a = new Array(E + 1);
      for (var i = E; i >= 0; i--) { h.a[i] = v; v /= Math.exp((step(a, i) + fx(h.src.u, i)) / 1e4); }
      h.day = h.co ? (Math.exp(a[last] / 1e4) - 1) * 100 : null;
      h.dayE = h.v - h.v / Math.exp((a[last] + fx(h.src.u, last)) / 1e4);
      h.bi = h.d ? axisIndex(h.d) : -1;
    });
    F.on = ok && cov > 0;
    if (!F.on) return;
    var held = H.filter(function (h) { return h.a; }), i;
    for (i = 0; i <= E; i++) {
      T.push(held.reduce(function (s, h) { return s + h.a[i]; }, S.cash));
      if (i) M.push(M[i - 1] * Math.exp((step(bench, i) + fx("USD", i)) / 1e4));
    }
    // Shorts or borrowed cash can take the sum of the past through zero, where a return means nothing.
    if (T.slice(first).some(function (v) { return v <= 0; })) { F.on = false; return; }
    /* five-day moves, because Europe and New York close at different hours */
    var moves = function (a) { var o = []; for (var j = E - YEAR + 5; j <= E; j++) o.push(a[j] / a[j - 5] - 1); return o; };
    var mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
    var co = function (a, b) { var x = mean(a), y = mean(b), s = 0; a.forEach(function (v, j) { s += (v - x) * (b[j] - y); }); return s / (a.length - 1); };
    var rp = moves(T), rm = moves(M), vp = co(rp, rp), vm = co(rm, rm);
    held.forEach(function (h) { h.rk = vp ? h.a[E] / T[E] * co(moves(h.a), rp) / vp * 100 : 0; });
    F.vol = Math.sqrt(vp * 252 / 5) * 100; F.mvol = Math.sqrt(vm * 252 / 5) * 100; F.beta = vm ? co(rp, rm) / vm : null;
    F.day = held.reduce(function (s, h) { return s + h.dayE; }, 0); F.dayP = F.day / (T[E] - F.day) * 100;
    F.y = (T[E] / T[E - YEAR] - 1) * 100; F.my = (M[E] / M[E - YEAR] - 1) * 100; F.fall = Math.min.apply(0, falls(T.slice(E - YEAR)));
  }
  function falls(a) { var m = 0; return a.map(function (v) { m = Math.max(m, v); return (v / m - 1) * 100; }); }

  /* The head and its figures --------------------------------------------------- */

  function figures() {
    var priced = H.filter(function (h) { return h.gain != null; }), g = priced.reduce(function (s, h) { return s + h.gain; }, 0), c = priced.reduce(function (s, h) { return s + Math.abs(h.c); }, 0);
    var none = '<span class="m">No figure</span>';
    $("#kpi").innerHTML = [
      ["Value", money(total, 2), money(S.cash, 0) + " in cash"],
      ["Last close", F.on ? pc(F.dayP, 2) : none, F.on ? money(F.day, 0, true) : ""],
      ["Gain since bought", c ? pc(g / c * 100) : none, c ? money(g, 0, true) : ""],
      ["Last 12 months", F.on ? pc(F.y) : none, F.on ? "MSCI World " + pc(F.my) : ""],
      ["Volatility", F.on ? num(F.vol, 1) + "%" : none, F.on ? "MSCI World " + num(F.mvol, 1) + "%" : ""],
      ["Beta", F.on && F.beta != null ? (F.beta < 0 ? MINUS : "") + num(F.beta, 2) : none, "to the MSCI World"],
      ["Deepest fall", F.on ? pc(F.fall) : none, "in 12 months"]
    ].map(function (k) { return "<div><dt>" + k[0] + "</dt><dd>" + k[1] + "<small>" + k[2] + "</small></dd></div>"; }).join("");
  }

  /* The chart: the line, and under it how far it stands from its high ------------ */

  function chart() {
    var el = $("#plot"), W = el.clientWidth, Ht = el.clientHeight;
    if (!W) return;
    var h = H[sel];
    if (!F.on || (h && !h.a)) {
      $("#key").innerHTML = "";
      el.innerHTML = '<p class="empty">' + (h ? "Andra Markets has no price history for this holding." : "The chart needs at least one holding that Andra Markets has prices for.") + "</p>";
      return;
    }
    var s0 = Math.max(h ? firstOf(series(h.src.key, h.src.sym)) : first, E - rng), a = (h ? h.a : T).slice(s0, E + 1), b = M.slice(s0, E + 1), n = a.length - 1;
    var p = a.map(function (v) { return (v / a[0] - 1) * 100; }), q = b.map(function (v) { return (v / b[0] - 1) * 100; }), dr = falls(a.map(Math.abs));
    var xl = W < 700 ? 16 : 24, xr = W - 56, y0 = 14, y1 = Ht - 92, z0 = Ht - 72, z1 = Ht - 26, all = p.concat(q), lo = Math.min.apply(0, all), hi = Math.max.apply(0, all), pad = (hi - lo) * 0.06 || 1;
    lo -= pad; hi += pad;
    var X = function (i) { return xl + (xr - xl) * i / n; }, Y = function (v) { return y1 - (y1 - y0) * (v - lo) / (hi - lo); };
    var low = Math.min(-1, Math.min.apply(0, dr)), Z = function (v) { return z0 + (z1 - z0) * v / low; };
    // What was paid, on the same scale; the price then and the price now differ by the gain.
    var paid = h && h.s != null && h.v > 0 ? ((h.a[E] / (1 + h.s / 100)) / a[0] - 1) * 100 : null, shown = paid != null && paid > lo && paid < hi;
    var gap = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].filter(function (x) { return (hi - lo) / x <= 6; })[0] || 5000, s = "", v, i;
    for (v = Math.ceil(lo / gap) * gap; v <= hi; v += gap) {
      v = +v.toFixed(2);
      s += '<line x1="' + xl + '" x2="' + xr + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="' + (v ? "#15181a" : "#3a3f43") + '"/><text x="' + (xr + 9) + '" y="' + (Y(v) + 4) + '">' + (v > 0 ? "+" : v < 0 ? MINUS : "") + Math.abs(v) + "%</text>";
    }
    var lastX = -99, was = -1, near = rng <= 66;
    for (i = 0; i <= n; i++) {
      var d = axisDay(s0 + i), k = near ? Math.floor((d.getTime() / 864e5 + 3) / 7) : d.getUTCMonth();
      if (k === was) continue;
      if (was !== -1 && X(i) - lastX > (W < 700 ? 62 : 78) && X(i) < xr - 24 && X(i) > xl + 16) {
        s += '<line x1="' + X(i) + '" x2="' + X(i) + '" y1="' + y0 + '" y2="' + z1 + '" stroke="#101214"/><text x="' + X(i) + '" y="' + (Ht - 8) + '" text-anchor="middle">' + (near ? d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] : d.getUTCMonth() ? MONTHS[d.getUTCMonth()] : d.getUTCFullYear()) + "</text>";
        lastX = X(i);
      }
      was = k;
    }
    var line = function (r, f) { return r.map(function (x, j) { return (j ? "L" : "M") + X(j).toFixed(1) + " " + f(x).toFixed(1); }).join(""); };
    s += '<path d="' + line(dr, Z) + "L" + X(n) + " " + z0 + "L" + xl + " " + z0 + 'Z" fill="rgba(255,75,82,.2)"/><path d="' + line(dr, Z) + '" fill="none" stroke="#ff4b52"/><line x1="' + xl + '" x2="' + xr + '" y1="' + z0 + '" y2="' + z0 + '" stroke="#2f3438"/><text x="' + (xr + 9) + '" y="' + (z1 + 3) + '">' + MINUS + Math.abs(low).toFixed(0) + '%</text><text x="' + xl + '" y="' + z1 + '">From its high</text>';
    s += '<path d="' + line(p, Y) + "L" + X(n) + " " + y1 + "L" + xl + " " + y1 + 'Z" fill="rgba(242,243,243,.05)"/><path d="' + line(q, Y) + '" fill="none" stroke="#4da3ff" stroke-width="1.4"/><path d="' + line(p, Y) + '" fill="none" stroke="#f2f3f3" stroke-width="1.8" stroke-linejoin="round"/>';
    if (shown) s += '<line x1="' + xl + '" x2="' + xr + '" y1="' + Y(paid) + '" y2="' + Y(paid) + '" stroke="#a3a8aa" stroke-dasharray="4 4"/>';
    if (h && h.bi > s0 && h.bi <= E) s += '<circle cx="' + X(h.bi - s0) + '" cy="' + Y(p[h.bi - s0]) + '" r="4.5" fill="#07080a" stroke="#f2f3f3" stroke-width="1.6"/>';
    var c = cur == null ? n : Math.max(0, Math.min(n, Math.round((cur - xl) / (xr - xl) * n)));
    if (cur != null) s += '<line x1="' + X(c) + '" x2="' + X(c) + '" y1="' + y0 + '" y2="' + z1 + '" stroke="#5a6064"/><circle cx="' + X(c) + '" cy="' + Y(q[c]) + '" r="3" fill="#4da3ff"/>';
    s += '<circle cx="' + X(c) + '" cy="' + Y(p[c]) + '" r="3.5" fill="#fff"/>';
    el.innerHTML = '<svg role="img" aria-label="Return over the range chosen, against the MSCI World">' + s + "</svg>";
    var on = axisDay(s0 + c);
    $("#key").innerHTML = "<span>" + date(on.toISOString().slice(0, 10), true) + "</span><span><i></i>" + (h ? esc(h.t) : "Portfolio") + " " + pc(p[c]) + '</span><span><i class="b"></i>MSCI World ' + pc(q[c]) + "</span>" + (shown ? '<span><i class="c"></i>What you paid</span>' : "");
  }
  function pick(i) {
    sel = i; cur = null;
    var h = H[i];
    $("#ct").innerHTML = h ? (h.co && h.co.g ? logo(h) : "") + "<h2>" + esc(h.n) + "</h2>" : "<h2>Return</h2>";
    $("#pos").hidden = !h;
    if (h) {
      var cell = function (k, v) { return "<span>" + k + "<b>" + v + "</b></span>"; };
      $("#pos").innerHTML = (h.px == null ? "" : cell("Price", esc(unit(h.u)) + num(h.px, 2))) + cell("Quantity", (h.q < 0 ? MINUS : "") + (hid ? "••••" : num(h.q, h.q % 1 ? 4 : 0))) + (h.d ? cell("First bought", date(h.d, true)) : "") +
        (h.c == null ? "" : cell("Paid", money(h.c))) + cell("Worth", money(h.v)) + (sources().length > 1 ? cell("At", esc(h.at.join(", "))) : "") + (h.gain == null ? "" : cell("Gain", gained(h.gain))) + (h.co ? '<a class="lnk" href="' + BASE + "companies/" + esc(slug(h.co.s)) + '/">Company page</a>' : "") + '<button type="button" class="lnk" data-all>Whole portfolio</button>';
    }
    $$("#tb tr").forEach(function (r) { r.classList.toggle("on", r.hasAttribute("data-i") && +r.getAttribute("data-i") === i); });
    chart();
  }

  /* Logos: the company pages' own. One on a solid ground has the ground cut away; every one is shown in white. */

  var cut = {};
  function slug(s) { var f = s.toLowerCase().replace(/[.&]/g, "-"); return f === "go" || f === "live" ? f + "-us" : f; }
  function logo(h) {
    var c = h.co;
    if (!c || !c.g || cut[c.s] === "") return '<span class="logo"></span>';
    return '<img class="logo' + (cut[c.s] ? "" : " raw") + '" data-lg="' + esc(c.s) + '" src="' + (cut[c.s] || BASE + "companies/" + esc(slug(c.s)) + "/logo." + c.g) + '" alt="">';
  }
  root.addEventListener("load", function (e) {
    var im = e.target, s = im.getAttribute && im.getAttribute("data-lg");
    if (!s || cut[s] != null) return;
    try {
      var nw = im.naturalWidth || 80, nh = im.naturalHeight || 80, f = Math.min(3, 190 / Math.max(nw, nh)), W = Math.max(1, Math.round(nw * f)), Ht = Math.max(1, Math.round(nh * f)), cv = document.createElement("canvas");
      cv.width = W; cv.height = Ht;
      var g = cv.getContext("2d"); g.drawImage(im, 0, 0, W, Ht);
      var D = g.getImageData(0, 0, W, Ht), d = D.data, solid = [0, W - 1, (Ht - 1) * W, Ht * W - 1].filter(function (j) { return d[j * 4 + 3] > 200; }).length >= 3;
      var r = d[0], gr = d[1], b = d[2], top = 1, i, x0 = W, y0 = Ht, x1 = -1, y1 = -1;
      // How far each point is from the ground becomes how much white it is given.
      if (solid) for (i = 0; i < d.length; i += 4) { d[i + 3] = Math.min(255, (Math.abs(d[i] - r) + Math.abs(d[i + 1] - gr) + Math.abs(d[i + 2] - b)) / 3) * d[i + 3] / 255; top = Math.max(top, d[i + 3]); }
      for (i = 0; i < d.length; i += 4) {
        if (solid) d[i + 3] = Math.min(255, d[i + 3] * 255 / (top * 0.75));
        d[i] = d[i + 1] = d[i + 2] = 255;
        if (d[i + 3] > 40) { var x = i / 4 % W, y = (i / 4 - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      }
      if (x1 < x0) throw 0;
      g.putImageData(D, 0, 0);
      var o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
      o.getContext("2d").drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
      cut[s] = o.toDataURL("image/png");
    } catch (err) { cut[s] = ""; }
    $$("img[data-lg]").forEach(function (t) { if (t.getAttribute("data-lg") !== s) return; if (cut[s]) { t.src = cut[s]; t.classList.remove("raw"); } else t.removeAttribute("src"); });
  }, true);
  root.addEventListener("error", function (e) { var s = e.target.getAttribute && e.target.getAttribute("data-lg"); if (s) { cut[s] = ""; e.target.outerHTML = '<span class="logo"></span>'; } }, true);

  /* The holdings ----------------------------------------------------------------- */

  var COLS = [["n", "Holding", ""], ["w", "Weight", ""], ["px", "Price", "c-p"], ["day", "Last close", ""], ["sp", "3 months", "c-s"], ["v", "Value", "c-v"], ["gain", "Gain", "c-g"], ["s", "Since bought", ""], ["r", "Reports", "c-n"]];
  function spark(h) {
    if (!h.a) return "";
    var a = h.a.slice(-64).map(Math.abs), lo = Math.min.apply(0, a), hi = Math.max.apply(0, a), n = a.length - 1;
    return '<svg width="84" height="20" aria-hidden="true"><path fill="none" stroke="' + (a[n] >= a[0] ? "#1fd27a" : "#ff4b52") + '" stroke-width="1.2" d="' + a.map(function (v, i) { return (i ? "L" : "M") + (1 + i / n * 82).toFixed(1) + " " + (18 - 16 * (v - lo) / (hi - lo || 1)).toFixed(1); }).join("") + '"/></svg>';
  }
  function table() {
    var k = sort[0], cash = total ? S.cash / total * 100 : 0, mx = Math.max.apply(0, H.map(function (h) { return Math.abs(h.w); }).concat(Math.abs(cash), 0.01));
    var val = function (h) { return k === "r" ? h.r && h.r[0] : k === "sp" ? h.a && h.a[E] / h.a[Math.max(0, E - 63)] : k === "n" ? h.n.toLowerCase() : h[k]; };
    var bar = function (w) { return share(w, 1) + '<span class="wb"><i style="width:' + Math.abs(w) / mx * 100 + '%"></i></span>'; };
    $("#hd").innerHTML = COLS.map(function (c) { return '<th scope="col" class="' + c[2] + '"' + (c[0] === k ? ' aria-sort="' + (sort[1] < 0 ? "descending" : "ascending") + '"' : "") + '><button type="button" data-k="' + c[0] + '">' + c[1] + "</button></th>"; }).join("");
    var o = H.map(function (h, i) { return i; }).sort(function (a, b) {
      var x = val(H[a]), y = val(H[b]);
      if (x == null || y == null) return (x == null) - (y == null);   // what has no figure goes last either way
      return (x < y ? -1 : x > y ? 1 : 0) * sort[1];
    });
    $("#tb").innerHTML = o.map(function (i) {
      var h = H[i];
      return '<tr data-i="' + i + '"' + (i === sel ? ' class="on"' : "") + '><td><button type="button" class="nm">' + logo(h) + "<span>" + esc(h.n) + " <em>" + esc(h.t) + "</em></span></button></td><td>" + bar(h.w) + '</td><td class="c-p">' + (h.px == null ? "" : esc(unit(h.u)) + num(h.px, 2)) + "</td><td>" + pc(h.day, 2) + '</td><td class="c-s">' + spark(h) + '</td><td class="c-v">' + money(h.v) + '</td><td class="c-g">' + gained(h.gain) + "</td><td>" + pc(h.s) + '</td><td class="c-n">' + (h.r ? date(h.r[0]) + (h.r[1] ? ' <span class="m">exp.</span>' : "") : "") + "</td></tr>";
    }).join("") + '<tr><td><span class="nm"><span class="logo"></span><span>Cash <em>' + esc(S.base) + "</em></span></span></td><td>" + bar(cash) + '</td><td class="c-p"></td><td></td><td class="c-s"></td><td class="c-v">' + money(S.cash) + '</td><td class="c-g"></td><td></td><td class="c-n"></td></tr>';
  }

  /* The side ----------------------------------------------------------------------- */

  var MONEY = { EUR: "Euro", USD: "US dollar", GBP: "British pound", CHF: "Swiss franc", DKK: "Danish krone", SEK: "Swedish krona", NOK: "Norwegian krone", JPY: "Japanese yen", HKD: "Hong Kong dollar", PLN: "Polish zloty" };
  function allocation() {
    var o = {};
    H.forEach(function (h) { var k = split === "u" ? h.u : h[split]; o[k] = (o[k] || 0) + h.w; });
    var c = split === "u" ? S.base : "Cash";
    if (S.cash) o[c] = (o[c] || 0) + S.cash / total * 100;
    var a = Object.keys(o).map(function (k) { return [split === "u" && MONEY[k] || k, o[k]]; }).sort(function (x, y) { return y[1] - x[1]; });
    if (a.length > 9) { var rest = a.splice(8); a.push(["The rest", rest.reduce(function (s, x) { return s + x[1]; }, 0)]); }
    var mx = Math.max.apply(0, a.map(function (x) { return Math.abs(x[1]); }).concat(0.01));
    $("#ab").innerHTML = a.map(function (x) { return "<li><span>" + esc(x[0]) + '</span><i><b style="width:' + Math.abs(x[1]) / mx * 100 + '%"></b></i><span class="r">' + share(x[1], 1) + "</span></li>"; }).join("");
  }
  function side() {
    var a = H.filter(function (h) { return h.rk != null; }).sort(function (x, y) { return y.rk - x.rk; }).slice(0, 6), mx = Math.max.apply(0, a.map(function (h) { return Math.max(Math.abs(h.rk), Math.abs(h.w)); }).concat(0.01));
    $("#rb").innerHTML = F.on ? a.map(function (h) {
      return '<li><span title="' + esc(h.n) + '">' + esc(h.n.replace(/^iShares (Core )?/, "")) + '</span><span><i class="w"><b style="width:' + Math.abs(h.w) / mx * 100 + '%"></b></i><i><b style="width:' + Math.max(0, h.rk) / mx * 100 + '%"></b></i></span><span class="r"><em>' + share(h.w, 0) + "</em> &nbsp;" + share(+h.rk.toFixed(0), 0) + "</span></li>";
    }).join("") : '<li class="m" style="display:block">No figure yet.</li>';
    var ev = H.filter(function (h) { return h.r; }).sort(function (x, y) { return x.r[0] < y.r[0] ? -1 : 1; }).slice(0, 6);
    $("#ev").innerHTML = ev.map(function (h) { return "<li><span>" + date(h.r[0]) + "</span><p>" + esc(h.n) + (h.r[1] ? ' <span class="m">expected</span>' : "") + "</p><span>" + share(h.w, 1) + "</span></li>"; }).join("") || '<li class="m" style="display:block">None in the calendar, which looks five weeks ahead.</li>';
    var names = H.filter(function (h) { return h.co; }).map(function (h) { return { h: h, re: h.n.length > 2 ? new RegExp("(^|[^A-Za-z0-9])" + h.n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^A-Za-z0-9])") : null }; });
    var docs = [];
    P.docs.some(function (d) {
      var m = names.filter(function (x) { return d.x ? d.x === x.h.co.s : x.re && x.re.test(d.t + " " + d.s); });
      if (m.length) docs.push("<li><span>" + date(d.d) + '</span><p><a href="' + BASE + esc(d.u) + '">' + esc(d.t) + '</a></p><span class="m">' + esc(m.length > 1 ? m.length + " holdings" : m[0].h.t) + "</span></li>");
      return docs.length === 5;
    });
    $("#nw").innerHTML = docs.join("") || '<li class="m" style="display:block">Nothing yet.</li>';
  }

  /* Drawing it, and what the foot has to admit ---------------------------------------- */

  function draw() { figures(); table(); pick(sel); }
  function foot() {
    var out = H.filter(function (h) { return !h.a && h.v; }), held = H.reduce(function (s, h) { return s + Math.abs(h.v); }, 0), t = [];
    if (snap) t.push("Holdings, prices and what you paid come from Interactive Brokers at the close of " + date(snap.asof, true) + ".");
    if (bookOf(SIM)) t.push("The simulated broker is not a real account: its holdings are invented, and its prices are Andra Markets' closes" + (P.asof ? ", the last of " + date(P.asof, true) : "") + ".");
    if (books.some(function (k) { return k.n !== SIM; })) t.push((snap ? "The other brokers' holdings are as you last gave them, at" : "Holdings are as you last gave them, at") + " Andra Markets' last close" + (P.asof ? ", " + date(P.asof, true) : "") + ".");
    if (S.still.length) t.push("There is no daily price here for " + few(S.still) + ", kept at the last price you gave.");
    if (S.moved) t.push("A fund that follows the MSCI World or the S&P 500 has its price estimated from its index since the day of your file or purchase.");
    if (S.left.length) t.push("Not in the total, for want of a price or an exchange rate: " + few(S.left) + ".");
    t.push("Amounts are in " + S.base + ", and what you paid is at today's exchange rate, so gains leave out currency moves.");
    if (H.some(function (h) { return h.gain == null && h.v; }) && H.some(function (h) { return h.gain != null; })) t.push("The gain since bought counts only the holdings with what you paid.");
    if (F.on) t.push("Return, volatility, beta and risk are today's holdings carried back over the last 12 months, from Andra Markets' own prices to " + date(axisDay(E).toISOString().slice(0, 10), true) + "; the last three use five-day moves. They leave out dividends and what you bought or sold on the way.");
    if (out.length && held) t.push("They cover " + num(Math.min(99, Math.floor(cov / held * 100)), 0) + "% of what you hold: there is no price history here for " + few(out.map(function (h) { return h.n; })) + ".");
    if (H.some(function (h) { return h.src && !h.co && h.a; })) t.push("A fund that follows the MSCI World or the S&P 500 is shown with its index's past.");
    t.push("For information only. Not investment advice.");
    $("#note").textContent = t.join(" ");
  }
  function few(a) { return a.slice(0, 6).join(", ") + (a.length > 6 ? " and " + (a.length - 6) + " more" : ""); }
  function sources() { return (link ? [IB] : []).concat(books.map(function (k) { return k.n; })); }
  function names() { var a = sources(); return a.length > 3 ? a.length + " brokers" : a.join(", ").replace(/, ([^,]*)$/, " and $1"); }
  var WHY = {
    expired: "Your Interactive Brokers token has expired. Make a new one and connect again.", token: "Interactive Brokers does not accept that token or that Query ID. Check both.",
    ip: "The token is limited to one IP address. Make one with that field left blank.", query: "Interactive Brokers does not find that query. Check its Query ID.",
    account: "Interactive Brokers says the account is not active.", none: "Interactive Brokers has no report for that day yet. Try again later.",
    busy: "Interactive Brokers has not answered in time. Try again in a minute.", bases: "The query joins accounts with different base currencies. Choose one account in it.",
    report: "The query lacks something this page needs. Add it in Interactive Brokers and update."
  };
  function bar(text) {
    var asks = link && /^(expired|token|ip|query|account|bases|report)$/.test(link.problem || "");
    var when = link && link.read ? new Date(link.read) : null, p = function (n) { return (n < 10 ? "0" : "") + n; };
    $("#st").textContent = text || (link && link.problem ? WHY[link.problem] || WHY.busy : books.length ? names() + "." + (P.asof ? " Prices at the close of " + date(P.asof) + "." : "") : when ? "Interactive Brokers, read only. Updated " + when.getDate() + " " + MONTHS[when.getMonth()] + " at " + p(when.getHours()) + ":" + p(when.getMinutes()) + "." : "");
    $("#re").hidden = !asks || busy; $("#up").hidden = !link || asks || busy;
  }
  function gate(head, text, act, href) {
    $("#gate").hidden = false; $("#app").hidden = true; $("#note").hidden = true;
    $("#gate").innerHTML = "<h1>" + head + "</h1><p>" + text + "</p>" + (act ? href ? '<a class="pbtn" href="' + href + '">' + act + "</a>" : '<button type="button" class="pbtn" data-go>' + act + "</button>" : "");
  }
  // One answer of the function: what is kept, or why there is nothing.
  function take(j) {
    if (j.error) return j.error;
    link = j.link; snap = j.snap; books = j.books || [];
    if (!link && !books.length) { S = null; H = []; gate("Portfolio monitor", "Your brokers beside Andra Markets' data: how your portfolio has done, where its risk is and what reports next. It reads your holdings and can do nothing else.", "Add a broker"); return ""; }
    if (!snap && !books.length) {
      S = null;
      gate("Portfolio monitor", esc((WHY[link.problem] || WHY.busy) + (j.missing ? " Missing: " + j.missing.join("; ") + "." : "")), "Try again");
      $("[data-go]").setAttribute("data-again", "");
      $("#gate").insertAdjacentHTML("beforeend", ' &nbsp; <button type="button" class="lnk" data-manage>Your brokers</button>');
      return "";
    }
    sel = -1;
    var paint = function () {
      compute();
      $("#gate").hidden = true; $("#app").hidden = false; $("#note").hidden = false;
      bar(); allocation(); side(); draw(); foot();
    };
    var need = ["us", "fx"].filter(function (k) { return P.files[k]; }).map(load), go = function () { gather(); prepare().then(paint, paint); };
    S = S || { base: "EUR" };   // until gather() says
    Promise.all(need).then(go, go);
    return "";
  }
  function refuse(e) {
    if (e === "signin") gate("Portfolio monitor", "Sign in to see your portfolio.", "Sign in", BASE + "account/");
    else if (e === "closed") gate("Portfolio monitor", "The portfolio monitor is not open yet.");
    else { gate("Portfolio monitor", e === "offline" ? "No connection. Check yours and try again." : "The portfolio did not load.", "Try again"); $("[data-go]").setAttribute("data-again", "state"); }
  }
  function refresh() {
    if (busy) return;
    busy = true;
    if (S) bar("Asking Interactive Brokers for a new report."); else { var b = $("[data-go]"); if (b) { b.disabled = true; b.textContent = "Asking Interactive Brokers"; } }
    A.fn("monitor", { action: "refresh" }).then(function (j) {
      busy = false;
      var e = take(j);
      if (e) { if (S && e !== "signin") bar(WHY.busy); else refuse(e); }
    });
  }
  function start() {
    A.fn("monitor", { action: "state" }).then(function (j) {
      var e = take(j);
      if (e) { refuse(e); return; }
      // IBKR writes the day's report overnight: ask again once the last one is some hours old.
      if (link && snap && !link.problem && Date.now() - Date.parse(link.read) > 6 * 36e5) refresh();
      else if (link && snap && /^(busy|none)$/.test(link.problem || "") && Date.now() - Date.parse(link.tried) > 36e5) refresh();
    });
  }

  /* The brokers ---------------------------------------------------------------------------- */

  var dg = $("#dg"), CLOSE = '<button type="button" class="x" data-x>Close</button>';
  function show(h) { $("#db").innerHTML = CLOSE + h; if (!dg.open) dg.showModal(); var t = $("#dt"); t.tabIndex = -1; t.focus(); }
  function connect() {
    now = IB;
    show('<h2 id="dt">Interactive Brokers</h2><p>Interactive Brokers sends Andra Markets a report you define, once you give it a token. The token fetches that report and nothing else.</p>' +
      '<table class="pt"><tbody><tr><td>Holdings, cash and what you paid</td><td>Read</td></tr><tr><td>Orders and transfers</td><td>No access</td></tr><tr><td>Your broker password</td><td>Never asked</td></tr></tbody></table>' +
      '<details><summary>How to get the two numbers</summary><ol class="steps"><li>In Client Portal open <b>Performance &amp; Reports</b>, then <b>Flex Queries</b>.</li><li>Create an <b>Activity Flex Query</b>. Format <b>XML</b>, period <b>Last Business Day</b>, date format <b>yyyyMMdd</b>.</li><li>Add three sections with every field: <b>Account Information</b>, <b>Cash Report</b> and <b>Open Positions</b>. In Open Positions choose <b>Summary</b> and <b>Lot</b>.</li><li>Save it and copy its <b>Query ID</b>.</li><li>On the same page open <b>Flex Web Service Configuration</b>, switch it on and generate a <b>token</b> with the longest life offered. Leave the IP address blank.</li></ol></details>' +
      '<form id="cf"><label class="fl">Token<input id="tk" type="password" autocomplete="off" spellcheck="false" required></label><label class="fl">Query ID<input id="qi" inputmode="numeric" autocomplete="off" required></label>' +
      '<label class="agree"><input type="checkbox" id="ok"><span>Andra Markets may keep these holdings, and the token encrypted, to show them to me. I can delete both at any time.</span></label>' +
      '<div class="ac" style="margin:0"><button class="pbtn" id="go" disabled>Connect</button><button type="button" class="lnk" data-c>Another broker</button></div><p class="err" id="er" role="alert"></p></form>');
    $("#ok").onchange = function () { $("#go").disabled = !this.checked; };
    $("#cf").onsubmit = function (e) {
      e.preventDefault();
      if (busy) return;
      var t = $("#tk").value.trim(), q = $("#qi").value.trim(), er = $("#er"), go = $("#go");
      busy = true; go.disabled = true; er.textContent = "Interactive Brokers is writing the report. It can take half a minute.";
      A.fn("monitor", { action: "connect", token: t, query: q }).then(function (j) {
        busy = false;
        if (!j.error) { take(j); manage(); return; }
        if (!er.isConnected) return;
        go.disabled = false; er.textContent = j.error === "signin" ? "Your session has ended. Sign in again." : WHY[j.error] || "It did not work. Try again in a minute.";
      });
    };
  }
  // Every broker with a way in of its own, and how its download is found there. "all" is every movement, not positions.
  var HAND = ["eToro", "ING", "MyInvestor", "Renta 4"], OTHER = "By hand", SIM = "Simulated broker", now = "", kept = null;
  var FILES = {
    "DEGIRO": ["", "Open <b>Portfolio</b> on DEGIRO's website.", "Choose <b>Export</b>, then <b>CSV</b>."],
    "Revolut": ["all", "In the app open <b>Invest</b>, then <b>More</b> and <b>Documents</b>.", "Choose <b>Account statement</b>, the <b>Excel</b> format and every date since you opened it."],
    "Scalable Capital": ["all", "Open <b>Transactions</b> on Scalable Capital's website.", "Choose <b>Export CSV</b> with every date since you opened the account."],
    "Trade Republic": ["all", "In the app open your <b>Profile</b>, then <b>Account Statements</b>.", "Choose <b>Transaction Export</b> with every date since you opened the account."],
    "Trading 212": ["all", "Open <b>Menu</b>, then <b>History</b>.", "Choose the <b>export</b> icon and every date since you opened the account."],
    "XTB": ["all", "Open <b>Account History</b> on XTB's website.", "Choose <b>Cash Operations</b>, every date since you opened the account, and <b>Export</b>."]
  };
  function bookOf(n) { return books.filter(function (k) { return k.n === n; })[0] || null; }
  function dated(iso) { var d = new Date(iso); return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(); }
  function choose() {
    show('<h2 id="dt">Add a broker</h2><p>Add as many as you have. They are shown as one portfolio.</p><input type="search" id="fd" placeholder="Find your broker" aria-label="Find your broker" autocomplete="off"><ul class="bk" id="bk"></ul>');
    var fill = function () {
      var q = $("#fd").value.trim().toLowerCase(), any = false;
      var part = function (t, a) {
        a = a.filter(function (b) { return b.toLowerCase().indexOf(q) >= 0; });
        if (a.length) any = true;
        return a.length ? '<li class="hd">' + t + "</li>" + a.map(function (b) { return '<li><button type="button" data-b="' + esc(b) + '">' + esc(b) + (sources().indexOf(b) >= 0 ? "<span>Added</span>" : "") + "</button></li>"; }).join("") : "";
      };
      var h = part("To try it, without an account", [SIM]) + part("Updates itself", [IB]) + part("From a file you download there", Object.keys(FILES)) + part("By hand", HAND);
      $("#bk").innerHTML = h + '<li><button type="button" data-b="' + OTHER + '">' + (any ? "Another broker" : "Add it by hand") + "</button></li>";
    };
    $("#fd").oninput = fill; fill();
  }
  function open(b) { now = b; if (b === IB) connect(); else if (b === SIM) pretend(); else if (FILES[b]) file(); else hand(); }

  /* A made-up account, to try the monitor with: symbol, euros put in and days ago. What was paid is the real close
     of that day, taken back from the last one with the site's own returns. */
  var MADE = [["MSFT", 6000, 760], ["NVDA", 3000, 640], ["ITX.MC", 4500, 700], ["SAN.MC", 3000, 520], ["ASML.AS", 5000, 410], ["JPM", 3500, 590], ["LLY", 3000, 300],
              ["TTE.PA", 2500, 460], ["KO", 2500, 820], ["MC.PA", 3000, 240], ["SHEL.L", 2500, 350], ["NOVO-B.CO", 2000, 180]];
  function made() {
    var pos = [];
    MADE.forEach(function (m) {
      var c = by[m[0]], a = c && c.p && data[c.m] ? series(c.m, c.s) : null, rate = c && P.rates[c.u], d = new Date(at(P.asof) - m[2] * 864e5), sum = 0, i;
      if (!a || !rate || !P.rates.EUR) return;
      if (d.getUTCDay() % 6 === 0) d = new Date(+d - (d.getUTCDay() ? 1 : 2) * 864e5);
      d = d.toISOString().slice(0, 10); i = axisIndex(d);
      if (i < 0 || firstOf(a) > i) return;
      while (++i <= lastOf(a)) sum += step(a, i);
      var paid = c.p / Math.exp(sum / 1e4);
      pos.push({ i: c.i || "", s: c.s, n: c.d || c.n, y: c.s, a: "", u: c.u, q: Math.max(1, Math.round(m[1] / P.rates.EUR * rate / paid)), p: null, on: null, c: +paid.toFixed(4), d: d });
    });
    return pos.length ? { base: "EUR", asof: null, cash: [["EUR", 2240]], pos: pos } : null;
  }
  function pretend() {
    show('<h2 id="dt">' + SIM + '</h2><p>A made-up account, to try the monitor without a broker. Its holdings are invented. Its prices are the real closes, so it moves with the market every day.</p><div class="ac"><button type="button" class="pbtn" id="go">Connect</button><button type="button" class="lnk" data-c>Another broker</button></div><p class="err" id="er" role="alert"></p>');
    $("#go").onclick = function () {
      var go = this, er = $("#er"), keys = { us: 1, fx: 1 };
      if (busy) return;
      busy = true; go.disabled = true;
      MADE.forEach(function (m) { if (by[m[0]]) keys[by[m[0]].m] = 1; });
      Promise.all(Object.keys(keys).filter(function (k) { return P.files[k]; }).map(load)).then(function () {
        var b = made();
        return b ? A.fn("monitor", { action: "save", broker: SIM, kind: "file", book: b }) : { error: "prices" };
      }).catch(function () { return { error: "prices" }; }).then(function (j) {
        busy = false;
        if (!j.error) { take(j); dg.close(); return; }
        go.disabled = false; er.textContent = j.error === "signin" ? "Your session has ended. Sign in again." : j.error === "prices" ? "The prices could not be read. Try again in a minute." : "It was not connected. Try again in a minute.";
      });
    };
  }

  function file() {
    var f = FILES[now];
    show('<h2 id="dt">' + esc(now) + "</h2><p>" + (f[0] ? "Its file lists every purchase and sale. Your holdings are worked out from them." : "Its file lists what you hold.") + '</p><ol class="steps">' + f.slice(1).map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ol>" +
      '<input type="file" id="fi" class="vh" tabindex="-1" aria-hidden="true" accept=".csv,.txt,.xlsx,.xls"' + (f[0] ? " multiple" : "") + '><button type="button" class="fz" id="fz">Choose the file<span>or drop it here</span></button><p class="err" id="er" role="alert"></p>' +
      '<p class="sm">' + (f[0] ? "If it comes in several files, choose them all at once. They are" : "The file is") + ' read in your browser and stay' + (f[0] ? "" : "s") + ' there. Only the holdings are kept, once you have checked them.</p><div class="ac"><button type="button" class="lnk" data-c>Another broker</button><button type="button" class="lnk" data-hand>Add by hand</button></div>');
    var z = $("#fz"), i = $("#fi");
    z.onclick = function () { i.click(); };
    i.onchange = function () { pour(i.files); i.value = ""; };
    z.ondragover = function (e) { e.preventDefault(); z.classList.add("o"); };
    z.ondragleave = function () { z.classList.remove("o"); };
    z.ondrop = function (e) { e.preventDefault(); z.classList.remove("o"); pour(e.dataTransfer.files); };
  }
  function pour(list) {
    var er = $("#er"), b = now, all = [].slice.call(list || []);
    if (!all.length) return;
    if (all.length > 20 || all.some(function (f) { return f.size > 2e7; })) { er.textContent = "That is too large for a broker's export. Choose the file it names above."; return; }
    er.textContent = "Reading it.";
    Promise.all(all.map(function (f) { return f.arrayBuffer().then(function (x) { var d = new Date(f.lastModified); return { name: f.name, day: new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), bytes: new Uint8Array(x) }; }); }))
      .then(function (x) { return R.read(x, b); }).catch(function () { return { error: "unknown" }; }).then(function (r) {
        if (!er.isConnected) return;
        if (r.book) { review(r.book); return; }
        er.textContent = r.error === "other" ? "This looks like " + r.other + "'s file. Go back and choose " + r.other + "." : r.error === "pdf" ? "That is a PDF. Choose the CSV or Excel format." : r.error === "xls" ? "That is an old Excel format. Save it as .xlsx or CSV and choose it again."
          : r.error === "empty" ? "That file has no holdings in it." : "That is not the file described above. Check the steps, or add your holdings by hand.";
      });
  }

  /* The table of holdings, the same after a file and by hand: what is kept is what is written in it. */
  function sym(u) { return esc((SIGN[u] || u) + ""); }
  function plainNum(v, d) { return v == null ? "" : String(+v.toFixed(d)); }
  function remark(p) {
    var c = by[p.y], t = [];
    if (p.o === 2) t.push("The file sells more than it buys. Write what you hold, or leave it blank to leave it out.");
    else if (p.o) t.push("The file has a movement that could not be read. Check the quantity.");
    if (!(c && c.p) && !(index(p) && (p.on || p.d))) t.push(p.p != null ? "No daily price here. It stays at the price in the file." : "No daily price here. It stays at what you paid.");
    return t.join(" ");
  }
  function rows() {
    $("#rv").innerHTML = kept.pos.map(function (p, i) {
      var c = by[p.y], n = c ? c.d || c.n : title(p.n || p.s || p.i), m = remark(p);
      return "<tr><td>" + esc(n) + "<small>" + esc([c ? short(c.s) : p.s || p.i, m].filter(Boolean).join(". ")) + "</small>" + (kept.hand ? '<button type="button" class="lnk rm" data-rm="' + i + '">Remove</button>' : "") + '</td><td><input data-q="' + i + '" inputmode="decimal" autocomplete="off" aria-label="Quantity of ' + esc(n) + '" value="' + plainNum(p.q, 8) + '"></td><td><input data-p="' + i + '" inputmode="decimal" autocomplete="off" aria-label="Paid for each share of ' + esc(n) + ", in " + esc(p.u) + '" placeholder="' + sym(p.u) + '" value="' + plainNum(p.c, 4) + '"></td></tr>';
    }).join("") + kept.cash.map(function (c, i) { return "<tr><td>Cash<small>" + esc(c[0]) + '</small></td><td></td><td><input data-cash="' + i + '" inputmode="decimal" autocomplete="off" aria-label="Cash in ' + esc(c[0]) + '" placeholder="' + sym(c[0]) + '" value="' + plainNum(c[1], 2) + '"></td></tr>'; }).join("");
  }
  // What is written, into the book; or the field that is wrong.
  function written() {
    var bad = null, get = function (sel, neg) { var e = $(sel), v = R.typed(e.value); if (!bad && (v !== v || (v < 0 && !neg))) bad = e; return v; };
    kept.pos.forEach(function (p, i) { p.q = get('[data-q="' + i + '"]', true); p.c = get('[data-p="' + i + '"]'); });
    kept.cash.forEach(function (c, i) { c[1] = get('[data-cash="' + i + '"]', true); });
    return bad;
  }
  function keep() {
    var er = $("#er"), go = $("#go"), bad = written(), hand = kept.hand;
    if (bad) { er.textContent = "Write the figure without thousands separators, such as 1234.5."; bad.focus(); return; }
    var pos = kept.pos.filter(function (p) { return p.q; }), cash = kept.cash.filter(function (c) { return c[1]; });
    if (hand && pos.some(function (p) { return p.c == null && p.p == null && !(by[p.y] && by[p.y].p); })) { er.textContent = "A holding with no daily price here needs what you paid."; return; }
    if (!pos.length && !cash.length) { er.textContent = "There is nothing to keep yet."; return; }
    if (busy) return;
    busy = true; go.disabled = true; er.textContent = "";
    A.fn("monitor", { action: "save", broker: now, kind: hand ? "hand" : "file", book: { base: kept.base, asof: kept.asof, cash: cash, pos: pos } }).then(function (j) {
      busy = false;
      if (!j.error) { take(j); manage(); return; }
      if (!er.isConnected) return;
      go.disabled = false; er.textContent = j.error === "signin" ? "Your session has ended. Sign in again." : j.error === "many" ? "Twenty brokers is the most." : "It was not kept. Try again in a minute.";
    });
  }
  function review(b) {
    var had = bookOf(now), blank = b.pos.some(function (p) { return p.c == null; });
    kept = b; kept.hand = false;
    if (!b.cash.length) b.cash = [[b.base, null]];
    b.pos.forEach(function (p) {
      var c = which(p, now);
      p.y = c ? c.s : "";
      // What was written last time for the same holding, if its quantity has not changed.
      var old = had && p.c == null && had.book.pos.filter(function (o) { return (o.i || o.s) === (p.i || p.s) && o.u === p.u && Math.abs(o.q - p.q) < 1e-6; })[0];
      if (old) { p.c = old.c; p.d = p.d || old.d; }
    });
    b.pos.sort(function (x, y) { return (y.o || 0) - (x.o || 0) || Math.abs(y.q * y.p) - Math.abs(x.q * x.p); });
    show('<h2 id="dt">Is this right?</h2><p>' + (!FILES[now][0] ? "DEGIRO's file leaves out what you paid. Add it to see your gains, or leave it blank." : "Worked out from every movement in " + esc(now) + "'s file. Correct whatever is not right" + (blank ? ", and add what you paid where it is blank." : ".")) + '</p><table class="rv"><thead><tr><th>Holding</th><th>Quantity</th><th>Paid a share</th></tr></thead><tbody id="rv" translate="no"></tbody></table><p class="err" id="er" role="alert"></p><div class="ac"><button type="button" class="pbtn" id="go">Add to the portfolio</button><button type="button" class="lnk" data-file>Another file</button></div>');
    rows(); $("#go").onclick = keep;
  }
  function hand() {
    var had = bookOf(now), pickd = null;
    kept = had ? JSON.parse(JSON.stringify(had.book)) : { base: S && S.base || "EUR", asof: null, cash: [], pos: [] };
    kept.hand = true; kept.asof = null;
    if (!kept.cash.length) kept.cash = [[kept.base, null]];
    show('<h2 id="dt">' + (now === OTHER ? "Add by hand" : esc(now)) + '</h2><p>Prices follow the market by themselves. Purchases and sales are yours to keep up to date.</p><form class="hf" id="hf"><label class="w">Company, fund or ISIN<input id="hn" autocomplete="off" spellcheck="false" placeholder="Search" role="combobox" aria-expanded="false" aria-controls="sg" aria-autocomplete="list"><span class="sg" id="sg" hidden></span></label>' +
      '<label>Quantity<input id="hq" inputmode="decimal" autocomplete="off"></label><label><span id="hu">Paid a share</span><input id="hp" inputmode="decimal" autocomplete="off"></label><label>Bought on<input id="hd2" type="date" min="1970-01-01" max="' + new Date().toISOString().slice(0, 10) + '"></label><div class="w"><button class="lnk" id="ha">Add it to the list</button></div></form>' +
      '<table class="rv"><tbody id="rv" translate="no"></tbody></table><p class="err" id="er" role="alert"></p><div class="ac"><button type="button" class="pbtn" id="go">Save</button><button type="button" class="lnk" data-c>Another broker</button></div>');
    rows();
    var n = $("#hn"), g = $("#sg"), er = $("#er"), found = [];
    var set = function (x) { pickd = x; $("#hu").textContent = "Paid a share" + (x ? " (" + (SIGN[x.u] || x.u) + ")" : ""); };
    var shut = function () { g.hidden = true; n.setAttribute("aria-expanded", "false"); };
    var free = function (t) { var isin = R.ISIN.test(t.toUpperCase()) ? t.toUpperCase() : ""; return { n: isin || t, s: "", i: isin, y: "", u: kept.base, t: "Not in the list" }; };
    n.oninput = function () {
      var t = n.value.trim(), q = t.toLowerCase(), rank = function (x) { var s = x.t.toLowerCase(), m = x.n.toLowerCase(); return s === q || (x.i && x.i.toLowerCase() === q) ? 0 : m.indexOf(q) === 0 ? 1 : s.indexOf(q) === 0 ? 2 : m.indexOf(q) > 0 ? 3 : 9; };
      set(null);
      if (!q) { found = []; shut(); return; }
      found = TRACKERS.map(function (f) { return { n: f[0], t: f[1], s: f[1], i: f[2], y: "", u: f[2].slice(0, 2) === "US" ? "USD" : "EUR" }; }).concat(P.companies.map(function (c) { return { n: c.d || c.n, t: short(c.s), s: c.s, i: c.i || "", y: c.s, u: c.u }; }))
        .map(function (x) { return [rank(x), x]; }).filter(function (x) { return x[0] < 9; }).sort(function (a, b) { return a[0] - b[0] || a[1].n.length - b[1].n.length; }).slice(0, 5).map(function (x) { return x[1]; }).concat(q.length > 1 ? [free(t)] : []);
      g.innerHTML = found.map(function (x, i) { return '<button type="button" data-n="' + i + '">' + esc(x.n) + "<span>" + esc(x.t) + "</span></button>"; }).join("");
      g.hidden = !found.length; n.setAttribute("aria-expanded", String(!g.hidden));
    };
    var take1 = function (x) { set(x); n.value = x.n; shut(); $("#hq").focus(); };
    n.onkeydown = function (e) { if (e.key === "ArrowDown" && !g.hidden) { e.preventDefault(); g.firstChild.focus(); } else if (e.key === "Enter" && !g.hidden) { e.preventDefault(); take1(found[0]); } else if (e.key === "Escape" && !g.hidden) { e.preventDefault(); shut(); } };
    g.onkeydown = function (e) { var o = e.key === "ArrowDown" ? "nextElementSibling" : e.key === "ArrowUp" ? "previousElementSibling" : ""; if (o) { e.preventDefault(); (document.activeElement[o] || n).focus(); } };
    g.onclick = function (e) { var b = e.target.closest("[data-n]"); if (b) { e.preventDefault(); take1(found[+b.getAttribute("data-n")]); } };
    $("#hf").onsubmit = function (e) {
      e.preventDefault();
      var x = pickd, q = R.typed($("#hq").value), c = R.typed($("#hp").value), d = $("#hd2").value || null;
      er.textContent = "";
      if (!x) { er.textContent = "Search for the holding and choose it."; n.focus(); return; }
      if (!q) { er.textContent = "Write how many you hold, without thousands separators."; $("#hq").focus(); return; }
      if (c !== c || c < 0) { er.textContent = "Write the figure without thousands separators, such as 1234.5."; $("#hp").focus(); return; }
      if (c == null && !(by[x.y] && by[x.y].p)) { er.textContent = "There is no daily price here for it. Write what you paid."; $("#hp").focus(); return; }
      if (written()) { er.textContent = "One of the figures below is not right. Correct it first."; return; }
      kept.pos.unshift({ i: x.i, s: x.s, n: x.n, y: x.y, a: "", u: x.u, q: q, p: null, on: null, c: c, d: d });
      rows(); $("#hf").reset(); set(null); n.focus();
    };
    $("#rv").onclick = function (e) { var b = e.target.closest("[data-rm]"); if (b) { written(); kept.pos.splice(+b.getAttribute("data-rm"), 1); rows(); n.focus(); } };
    $("#go").onclick = function () { if (n.value.trim() || $("#hq").value.trim()) { er.textContent = "Add the holding above to the list first, or clear it."; n.focus(); return; } keep(); };
  }

  function manage() {
    if (!sources().length) { choose(); return; }
    var list = (link ? [[IB, link.problem ? WHY[link.problem] || WHY.busy : link.read ? "Updates itself. Read " + dated(link.read) : "Updates itself", "New token"]] : []).concat(books.map(function (k) {
      if (k.n === SIM) return [k.n, "Made up, at real prices. Moves with every close", "Start again"];
      return [k.n, k.kind === "file" ? "From your file" + (k.book.asof ? " of " + date(k.book.asof, true) : "") : "By hand. Changed on " + dated(k.on), k.kind === "file" ? "New file" : "Edit"];
    }));
    show('<h2 id="dt">Your brokers</h2><p>Read only. Nothing here can buy, sell or move money.</p><ul class="cx">' + list.map(function (x) {
      return "<li><div><b>" + esc(x[0]) + "</b><span>" + esc(x[1]) + '</span></div><p><button type="button" class="lnk" data-ed="' + esc(x[0]) + '">' + x[2] + '</button><button type="button" class="lnk" data-del="' + esc(x[0]) + '">Delete</button></p></li>';
    }).join("") + '</ul><div class="ac"><button type="button" class="pbtn" data-c>Add a broker</button></div>');
  }
  function drop(b) {
    show('<h2 id="dt">Delete ' + esc(b) + "?</h2><p>" + (b === IB ? "The token and every holding read with it are" : "Every holding read from it is") + ' deleted for good.' + (sources().length > 1 ? " The rest of the portfolio stays." : " Your Andra Markets account stays.") + '</p><div class="ac"><button type="button" class="pbtn" id="dy">Delete</button><button type="button" class="lnk" data-manage>Keep it</button></div><p class="err" id="er" role="alert"></p>');
    $("#dy").onclick = function () {
      var t = this; t.disabled = true;
      A.fn("monitor", b === IB ? { action: "disconnect" } : { action: "delete", broker: b }).then(function (j) {
        if (j.error) { t.disabled = false; $("#er").textContent = "It was not deleted. Try again."; return; }
        take(j); if (sources().length) manage(); else dg.close();
      });
    };
  }

  /* What the reader does ----------------------------------------------------------------------- */

  function seg(id, o, v, fn) {
    $(id).innerHTML = o.map(function (x) { return '<button type="button" data-v="' + x[1] + '" aria-pressed="' + (x[1] === v) + '">' + x[0] + "</button>"; }).join("");
    $(id).onclick = function (e) { var b = e.target.closest("button"); if (!b) return; $$(id + " button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); }); fn(b.getAttribute("data-v")); };
  }
  seg("#rg", [["1M", 21], ["3M", 63], ["6M", 126], ["1Y", YEAR], ["3Y", 756]], YEAR, function (v) { rng = +v; cur = null; chart(); });
  seg("#al", [["Sector", "k"], ["Country", "l"], ["Currency", "u"]], "k", function (v) { split = v; allocation(); });
  $("#hd").onclick = function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var k = b.getAttribute("data-k");
    sort = [k, sort[0] === k ? -sort[1] : k === "n" || k === "r" ? 1 : -1];
    table(); $('#hd [data-k="' + k + '"]').focus();
  };
  $("#tb").onclick = function (e) { var r = e.target.closest("tr[data-i]"); if (r) { var i = +r.getAttribute("data-i"); pick(i === sel ? -1 : i); } };
  $("#pos").onclick = function (e) { if (e.target.closest("[data-all]")) pick(-1); };
  $("#plot").onpointermove = function (e) { cur = e.clientX - this.getBoundingClientRect().left; chart(); };
  $("#plot").onpointerleave = function () { cur = null; chart(); };
  $("#hide").onclick = function () { hid = !hid; this.textContent = hid ? "Show amounts" : "Hide amounts"; draw(); };
  $("#cn").onclick = manage; $("#re").onclick = connect; $("#up").onclick = refresh;
  $("#gate").onclick = function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-manage")) manage();
    else if (b.getAttribute("data-again") === "state") start();
    else if (b.hasAttribute("data-again")) refresh();
    else choose();
  };
  dg.onclick = function (e) {
    var t = e.target, b;
    if (t.closest("[data-x]")) dg.close(); else if (t.closest("[data-c]")) choose(); else if (t.closest("[data-manage]")) manage(); else if (t.closest("[data-file]")) file(); else if (t.closest("[data-hand]")) hand();
    else if (b = t.closest("[data-b]")) open(b.getAttribute("data-b"));
    else if (b = t.closest("[data-del]")) drop(b.getAttribute("data-del"));
    else if (b = t.closest("[data-ed]")) { now = b.getAttribute("data-ed"); var k = bookOf(now); if (k && k.kind === "hand") hand(); else open(now); }
  };
  window.addEventListener("resize", function () { if (S && !$("#app").hidden) chart(); });

  if (!A.signed()) refuse("signin"); else start();
})();
