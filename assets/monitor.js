/* Andra Markets Portfolio monitor (portfolio-monitor/): the reader's own broker accounts, read only.
   Owner-approved mock, 22 Dec 2026 (docs/proposals/portfolio-monitor.html).

   What is held comes from the Edge Function "monitor" (supabase/functions/monitor), which asks each broker
   and adds them up; nothing of it is kept in this browser. The past comes from the site's own daily returns
   (assets/lab-risk-<market>.js, the ones behind Your fund): today's holdings carried back at the weights they
   have now. A holding the site has no returns for is in the total and the table, never in the chart or the risk,
   and the foot of the page says so. */
(function () {
  "use strict";
  var root = document.querySelector("[data-pm]"), A = window.AndraLeague;
  if (!root || !A) return;
  var P = JSON.parse(document.getElementById("pm-data").textContent), BASE = root.getAttribute("data-base") || "../";
  var $ = function (s) { return root.querySelector(s); }, $$ = function (s) { return [].slice.call(root.querySelectorAll(s)); };
  var YEAR = 252, STALE = 10, MINUS = "−", MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  var by = {}, data = {}, parsed = {}, S = null, links = [], brokers = null, H = [], T = [], M = [], F = {};
  var E = 0, first = 0, total = 0, cov = 0, hid = false, sel = -1, rng = YEAR, cur = null, sort = ["v", -1], split = "k", busy = false, polls = 0;
  P.companies.forEach(function (c) { by[c.s] = c; });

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

  /* What is held, matched to the site's companies: the exchange (Interactive Brokers' name for it, or the MIC
     code the other brokers come with) to the ending of the site's symbol ------- */

  var ENDS = { NASDAQ: "", NYSE: "", AMEX: "", ARCA: "", BATS: "", IEX: "", AEB: ".AS", IBIS: ".DE", IBIS2: ".DE", FWB: ".DE", FWB2: ".DE", XETRA: ".DE", SBF: ".PA", BM: ".MC", BVME: ".MI",
               LSE: ".L", EBS: ".SW", VIRTX: ".SW", CPH: ".CO", SFB: ".ST", OSE: ".OL", HEX: ".HE", VSE: ".VI", BVL: ".LS", "ENEXT.BE": ".BR",
               WSE: ".WA", ISED: ".IR", TSEJ: ".T", SEHK: ".HK", KSE: ".KS", TWSE: ".TW", NSE: ".NS",
               XNAS: "", XNGS: "", XNMS: "", XNCM: "", XNYS: "", ARCX: "", XASE: "", XAMS: ".AS", XETR: ".DE", XFRA: ".DE", XPAR: ".PA", XMAD: ".MC", XMIL: ".MI", MTAA: ".MI", XLON: ".L",
               XSWX: ".SW", XVTX: ".SW", XCSE: ".CO", XSTO: ".ST", XOSL: ".OL", XHEL: ".HE", XWBO: ".VI", XLIS: ".LS", XBRU: ".BR", XWAR: ".WA", XDUB: ".IR", XMSM: ".IR", XTKS: ".T", XHKG: ".HK",
               XKRX: ".KS", XTAI: ".TW", XNSE: ".NS" };
  // Funds that follow an index the site draws, by ISIN: their past is the index's, in dollars.
  var FUNDS = { IE00B4L5Y983: "w", IE00BJ0KDQ92: "w", US4642863926: "w", IE00B5BMR087: "s", IE00B3XXRP09: "s", IE00BFMXXD54: "s", US78462F1030: "s", US4642872000: "s", US9229083632: "s" };
  // The same by symbol, for the brokers that send no ISIN; only for what they say is an ETF.
  var TICKERS = { IWDA: "w", SWDA: "w", EUNL: "w", URTH: "w", CSPX: "s", SXR8: "s", VUSA: "s", VUAA: "s", VUSD: "s", SPY: "s", IVV: "s", VOO: "s" };
  var KINDS = { STK: "Other shares", OPT: "Options", FOP: "Options", WAR: "Warrants", FUT: "Futures", CFD: "CFDs", BOND: "Bonds", BILL: "Bonds", FUND: "Funds", CMDTY: "Metals", CRYPTO: "Crypto" };
  function match(p) {
    if (p.a && p.a !== "STK") return null;
    var cash = p.u === "GBX" || p.u === "GBp" ? "GBP" : p.u, end = ENDS[p.x];
    if (p.e) return null;
    if (end == null) { var w = !p.x && by[p.y]; return w && w.u === cash ? w : null; }
    var s = p.s.trim().replace(/[ .]/g, "-");
    if (end === ".HK") s = ("000" + s).slice(-4);
    var c = by[s + end] || (end === ".L" && by[s.replace(/-$/, "") + end]) || null;
    return c && c.u === cash ? c : null;
  }
  function title(s) { 
    if (s !== s.toUpperCase()) return s;
    return s.toLowerCase().replace(/(^|[\s(\/&-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); })
      .replace(/\b(Msci|Etf|Ucits|Us|Usa|Usd|Eur|Gbp|Uk|Eu|Esg|Spdr|Ftse|Adr|Reit|S&p|Ii|Iii)\b/g, function (w) { return w.toUpperCase(); }).replace(/\bIshares\b/g, "iShares");
  }

  function prepare() {
    F = {};
    var index = function (p) { return FUNDS[p.i] || (p.e && TICKERS[p.s.replace(/\..*$/, "")]) || ""; };
    // The same holding at two brokers is one line.
    var same = {}, rows = [];
    S.pos.forEach(function (p) {
      var c = match(p), k = c ? c.s : [p.a, p.s, ENDS[p.x] == null ? p.x : ENDS[p.x], p.u].join("|"), t = same[k];
      if (!t) { rows.push(same[k] = Object.assign({}, p, { at: [p.b] })); return; }
      if (t.at.indexOf(p.b) < 0) t.at.push(p.b);
      t.q += p.q; t.v += p.v; t.c = t.c == null || p.c == null ? null : t.c + p.c; t.d = t.d && p.d ? t.d < p.d ? t.d : p.d : null; if (t.p == null) t.p = p.p;
    });
    H = rows.map(function (p) {
      var c = match(p), x = index(p), f = c ? { key: c.m, sym: c.s, u: c.u } : x ? { key: "us", sym: x === "w" ? P.world : P.bench, u: "USD" } : null, isFund = !!x || !!p.e || p.a === "FUND";
      return { p: p, at: p.at, co: c, src: f && f.sym && P.files[f.key] ? f : null, n: c ? c.d || c.n : p.a === "STK" || p.a === "FUND" ? title(p.n || p.s) : p.n || p.s, t: p.s, u: p.u, px: p.p, q: p.q, v: p.v, c: p.c,
               d: p.d, k: c ? c.k || "Other" : isFund ? "Funds" : KINDS[p.a] || "Other", l: c ? c.c : isFund ? "Funds" : "Not known",
               gain: p.c == null || !p.c ? null : p.v - p.c, r: c && P.reports[c.s] || null };
    });
    var keys = { us: 1, fx: 1 };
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
        (h.c == null ? "" : cell("Paid", money(h.c))) + cell("Worth", money(h.v)) + (links.length > 1 ? cell("At", esc(h.at.join(", "))) : "") + (h.gain == null ? "" : cell("Gain", gained(h.gain))) + (h.co ? '<a class="lnk" href="' + BASE + "companies/" + esc(slug(h.co.s)) + '/">Company page</a>' : "") + '<button type="button" class="lnk" data-all>Whole portfolio</button>';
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
    t.push("Holdings, prices and what you paid come from " + names() + " as of " + date(S.asof, true) + ". Amounts are in " + S.base + ", and what you paid is at today's exchange rate, so gains leave out currency moves.");
    if (F.on) t.push("Return, volatility, beta and risk are today's holdings carried back over the last 12 months, from Andra Markets' own prices to " + date(axisDay(E).toISOString().slice(0, 10), true) + "; the last three use five-day moves. They leave out dividends and what you bought or sold on the way.");
    if (S.left && S.left.length) t.push("Not in the total, for want of a price or an exchange rate: " + S.left.slice(0, 6).join(", ") + (S.left.length > 6 ? " and " + (S.left.length - 6) + " more" : "") + ".");
    if (out.length && held) t.push("They cover " + num(Math.min(99, Math.floor(cov / held * 100)), 0) + "% of what you hold: there is no price history here for " + out.slice(0, 6).map(function (h) { return h.n; }).join(", ") + (out.length > 6 ? " and " + (out.length - 6) + " more" : "") + ".");
    if (H.some(function (h) { return h.src && !h.co && h.a; })) t.push("A fund that follows the MSCI World or the S&P 500 is shown with its index's past.");
    t.push("For information only. Not investment advice.");
    $("#note").textContent = t.join(" ");
  }
  function names() { var a = links.map(function (l) { return l.n; }).filter(function (n, i, o) { return o.indexOf(n) === i; }); return a.length > 3 ? a.length + " brokers" : a.join(", ").replace(/, ([^,]*)$/, " and $1"); }
  // Interactive Brokers' own reasons, and those of the brokers reached through SnapTrade.
  var WHY = {
    expired: "Your Interactive Brokers token has expired. Make a new one and connect again.", token: "Interactive Brokers does not accept that token or that Query ID. Check both.",
    ip: "The token is limited to one IP address. Make one with that field left blank.", query: "Interactive Brokers does not find that query. Check its Query ID.",
    account: "Interactive Brokers says the account is not active.", none: "Interactive Brokers has no report for that day yet. Try again later.",
    busy: "Interactive Brokers has not answered in time. Try again in a minute.", bases: "The query joins accounts with different base currencies. Choose one account in it.",
    report: "The query lacks something this page needs. Add it in Interactive Brokers and update."
  };
  var THEIRS = { expired: " asks you to sign in again.", first: " is being read for the first time. It can take a few minutes.", empty: " has no open investment account to show.", busy: " has not answered in time. Try again in a minute." };
  function why(l) { return l.id === "ibkr" ? WHY[l.problem] || WHY.busy : l.n + (THEIRS[l.problem] || THEIRS.busy); }
  function asks(l) { return l.id === "ibkr" ? /^(expired|token|ip|query|account|bases|report)$/.test(l.problem || "") : l.problem === "expired"; }
  function broken() { return links.filter(asks)[0] || links.filter(function (l) { return l.problem; })[0] || null; }
  function bar(text) {
    var bad = broken(), read = links.map(function (l) { return l.read; }).filter(Boolean).sort()[0], when = read ? new Date(read) : null, p = function (n) { return (n < 10 ? "0" : "") + n; };
    $("#st").textContent = text || (bad ? why(bad) : when ? names() + ", read only. Updated " + when.getDate() + " " + MONTHS[when.getMonth()] + " at " + p(when.getHours()) + ":" + p(when.getMinutes()) + "." : "");
    $("#re").hidden = !bad || !asks(bad) || busy; $("#up").hidden = busy || !links.some(function (l) { return !asks(l); });
  }
  function gate(head, text, act, href) {
    $("#gate").hidden = false; $("#app").hidden = true; $("#note").hidden = true;
    $("#gate").innerHTML = "<h1>" + head + "</h1><p>" + text + "</p>" + (act ? href ? '<a class="pbtn" href="' + href + '">' + act + "</a>" : '<button type="button" class="pbtn" data-go>' + act + "</button>" : "");
  }
  // One answer of the function: what is kept, or why there is nothing.
  function take(j) {
    if (j.error) return j.error;
    links = j.links || []; S = j.snap;
    if (!links.length) { H = []; gate("Portfolio monitor", "Your broker accounts beside Andra Markets' data: how they have done, where their risk is and what reports next. It reads your holdings and can do nothing else.", "Connect a broker"); return ""; }
    if (!S) {
      var bad = broken(), again = bad && asks(bad);
      gate("Portfolio monitor", esc(j.rates === false ? "Today's exchange rates did not load. Try again in a minute." : (bad ? why(bad) : "Your holdings have not been read yet.") + (j.missing ? " Missing: " + j.missing.join("; ") + "." : "")), again && bad.id !== "ibkr" ? "Connect again" : "Try again");
      $("[data-go]").setAttribute(again && bad.id !== "ibkr" ? "data-fix" : "data-again", "");
      $("#gate").insertAdjacentHTML("beforeend", ' &nbsp; <button type="button" class="lnk" data-manage>Connections</button>');
      return "";
    }
    sel = -1;
    var paint = function () {
      compute();
      $("#gate").hidden = true; $("#app").hidden = false; $("#note").hidden = false;
      bar(); allocation(); side(); draw(); foot();
    };
    prepare().then(paint, paint);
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
    if (S) bar("Asking " + names() + "."); else { var b = $("[data-go]"); if (b) { b.disabled = true; b.textContent = "Asking"; } }
    A.fn("monitor", { action: "refresh" }).then(function (j) {
      busy = false;
      var e = take(j);
      // A broker being read for the first time is asked again on its own, five times at most.
      if (!e && links.some(function (l) { return l.problem === "first"; }) && polls++ < 5) setTimeout(refresh, 65e3);
      if (e) { if (S && e !== "signin") bar("The update did not work. Try again in a minute."); else refuse(e); }
    });
  }
  function start() {
    // Back from SnapTrade: its answer is in the address, which is cleaned.
    var back = new URLSearchParams(location.search).get("status");
    if (back) history.replaceState(null, "", location.pathname);
    A.fn("monitor", { action: "state" }).then(function (j) {
      var e = take(j);
      if (e) { refuse(e); return; }
      if (back === "SUCCESS") { gateBusy(); refresh(); return; }
      if (back === "ERROR") { show('<h2 id="dt">It was not connected</h2><p>The broker or SnapTrade did not complete the sign-in. Nothing was kept.</p><div class="ac"><button type="button" class="pbtn" data-c>Try again</button></div>'); return; }
      // Brokers close the day overnight: ask again once a reading is some hours old, and an hour after one failed.
      if (links.some(function (l) { return !asks(l) && (l.problem ? Date.now() - Date.parse(l.tried) > 36e5 || l.problem === "first" : Date.now() - Date.parse(l.read) > 6 * 36e5); })) refresh();
    });
  }
  function gateBusy() { if (!S) gate("Portfolio monitor", "Connected. Reading your holdings for the first time.", "Try again"); if ($("[data-go]")) $("[data-go]").setAttribute("data-again", ""); }

  /* The brokers ----------------------------------------------------------------------------- */

  var dg = $("#dg"), CLOSE = '<button type="button" class="x" data-x>Close</button>';
  function show(h) { $("#db").innerHTML = CLOSE + h; if (!dg.open) dg.showModal(); var t = $("#dt"); t.tabIndex = -1; t.focus(); }
  function date2(iso) { var d = new Date(iso); return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear(); }
  function choose() {
    show('<h2 id="dt">Connect a broker</h2><p>The monitor fills itself with your holdings and keeps them up to date.</p><input type="search" id="fd" placeholder="Find your broker" aria-label="Find your broker" autocomplete="off"><ul class="bk" id="bk"><li class="m">Loading the brokers.</li></ul>');
    var fill = function () {
      var f = $("#fd"), q = f && f.value.trim().toLowerCase();
      if (!f || !brokers) return;
      $("#bk").innerHTML = brokers.filter(function (b) { return b.n.toLowerCase().indexOf(q) >= 0; }).map(function (b) { return '<li><button type="button" data-b="' + esc(b.id) + '">' + esc(b.n) + "<span>Read only</span></button></li>"; }).join("") || '<li class="m">That broker cannot be connected yet.</li>';
    };
    $("#fd").oninput = fill; fill();
    if (!brokers) A.fn("monitor", { action: "brokers" }).then(function (j) { if (j.brokers) { brokers = j.brokers; fill(); } else if ($("#bk")) $("#bk").innerHTML = '<li class="m">The brokers did not load. Try again in a minute.</li>'; });
  }
  // What signing in takes: at the broker's own site, with a key it gives, or with the password typed into SnapTrade.
  var ENTRY = { site: "You sign in on the broker's own site", key: "You give SnapTrade a key from your broker", password: "Typed into SnapTrade, never here" };
  function permit(b) {
    show('<h2 id="dt">' + esc(b.n) + '</h2><p>You sign in through SnapTrade, the service that links brokers, then come back here.</p><table class="pt"><tbody><tr><td>Holdings, cash and what you paid</td><td>Read</td></tr><tr><td>Orders and transfers</td><td>No access</td></tr><tr><td>' + (b.how === "password" ? "Your broker password" : "Signing in") + "</td><td>" + (ENTRY[b.how] || ENTRY.site) + "</td></tr></tbody></table>" +
      '<label class="agree"><input type="checkbox" id="ok"><span>I accept SnapTrade\'s <a href="https://snaptrade.com/terms-and-conditions" target="_blank" rel="noopener">terms</a> and <a href="https://snaptrade.com/privacy-policy" target="_blank" rel="noopener">privacy policy</a>. Andra Markets may keep these holdings to show them to me. I can delete them at any time.</span></label>' +
      '<div class="ac" style="margin:0"><button type="button" class="pbtn" id="go" disabled>Agree and Continue</button><button type="button" class="lnk" data-c>Another broker</button></div><p class="err" id="er" role="alert"></p>');
    $("#ok").onchange = function () { $("#go").disabled = !this.checked; };
    $("#go").onclick = function () { leave({ broker: b.id, agreed: true }, this); };
  }
  function leave(what, b) {
    b.disabled = true; what.action = "link";
    A.fn("monitor", what).then(function (j) {
      if (j.to && /^https:\/\/([a-z0-9-]+\.)*snaptrade\.com\//.test(j.to)) { location.href = j.to; return; }
      b.disabled = false;
      var m = j.error === "signin" ? "Your session has ended. Sign in again." : "The connection could not be opened. Try again in a minute.";
      if ($("#er")) $("#er").textContent = m; else bar(m);
    });
  }
  function fix(l, b) { if (l.id === "ibkr") connect(); else leave({ id: l.id }, b); }
  function connect() {
    show('<h2 id="dt">Interactive Brokers</h2><p>Interactive Brokers sends Andra Markets a report you define, once you give it a token. The token fetches that report and nothing else.</p>' +
      '<table class="pt"><tbody><tr><td>Holdings, cash and what you paid</td><td>Read</td></tr><tr><td>Orders and transfers</td><td>No access</td></tr><tr><td>Your broker password</td><td>Never asked</td></tr></tbody></table>' +
      '<details><summary>How to get the two numbers</summary><ol class="steps"><li>In Client Portal open <b>Performance &amp; Reports</b>, then <b>Flex Queries</b>.</li><li>Create an <b>Activity Flex Query</b>. Format <b>XML</b>, period <b>Last Business Day</b>, date format <b>yyyyMMdd</b>.</li><li>Add three sections with every field: <b>Account Information</b>, <b>Cash Report</b> and <b>Open Positions</b>. In Open Positions choose <b>Summary</b> and <b>Lot</b>.</li><li>Save it and copy its <b>Query ID</b>.</li><li>On the same page open <b>Flex Web Service Configuration</b>, switch it on and generate a <b>token</b> with the longest life offered. Leave the IP address blank.</li></ol></details>' +
      '<form id="cf"><label class="fl">Token<input id="tk" type="password" autocomplete="off" spellcheck="false" required></label><label class="fl">Query ID<input id="qi" inputmode="numeric" autocomplete="off" required></label>' +
      '<label class="agree"><input type="checkbox" id="ok"><span>Andra Markets may keep these holdings, and the token encrypted, to show them to me. I can delete both at any time.</span></label>' +
      '<div class="ac" style="margin:0"><button class="pbtn" id="go" disabled>Connect</button></div><p class="err" id="er" role="alert"></p></form>');
    $("#ok").onchange = function () { $("#go").disabled = !this.checked; };
    $("#cf").onsubmit = function (e) {
      e.preventDefault();
      if (busy) return;
      var t = $("#tk").value.trim(), q = $("#qi").value.trim(), er = $("#er"), go = $("#go");
      busy = true; go.disabled = true; er.textContent = "Interactive Brokers is writing the report. It can take half a minute.";
      A.fn("monitor", { action: "connect", token: t, query: q }).then(function (j) {
        busy = false;
        if (!j.error) { dg.close(); $("#db").textContent = ""; take(j); return; }
        if (!er.isConnected) return;
        go.disabled = false; er.textContent = j.error === "signin" ? "Your session has ended. Sign in again." : WHY[j.error] || "It did not work. Try again in a minute.";
      });
    };
  }
  function manage() {
    show('<h2 id="dt">Connections</h2><p>Read only. Updated when you open this page.</p><ul class="cx">' + links.map(function (l, i) {
      return "<li><div><b>" + esc(l.n) + "</b><span>" + (l.problem ? esc(why(l)) : "Connected " + date2(l.on)) + '</span></div><p>' + (asks(l) || l.id === "ibkr" ? '<button type="button" class="lnk" data-fixn="' + i + '">' + (l.id === "ibkr" ? "New token" : "Connect again") + "</button>" : "") + '<button type="button" class="lnk" data-del="' + i + '">Disconnect</button></p></li>';
    }).join("") + '</ul><p class="err" id="er" role="alert"></p><div class="ac"><button type="button" class="pbtn" data-c>Connect another broker</button></div>');
  }
  function drop(l) {
    show('<h2 id="dt">Disconnect ' + esc(l.n) + '?</h2><p>' + (l.id === "ibkr" ? "The token" : "The connection, at SnapTrade too,") + ' and every holding read with it are deleted for good. Your Andra Markets account stays.</p><div class="ac"><button type="button" class="pbtn" id="dy">Disconnect and delete</button><button type="button" class="lnk" data-x>Keep it</button></div><p class="err" id="er" role="alert"></p>');
    $("#dy").onclick = function () {
      var b = this; b.disabled = true;
      A.fn("monitor", { action: "disconnect", id: l.id }).then(function (j) {
        if (j.error) { b.disabled = false; $("#er").textContent = "It was not deleted. Try again."; return; }
        dg.close(); take(j);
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
  $("#cn").onclick = manage; $("#re").onclick = function () { var l = broken(); if (l) fix(l, this); }; $("#up").onclick = refresh;
  $("#gate").onclick = function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-manage")) manage();
    else if (b.hasAttribute("data-fix")) { var l = broken(); if (l) fix(l, b); }
    else if (b.getAttribute("data-again") === "state") start();
    else if (b.hasAttribute("data-again")) refresh();
    else choose();
  };
  dg.onclick = function (e) { var t = e.target; if (t.closest("[data-x]")) dg.close(); else if (t.closest("[data-c]")) choose();
    else if (t = t.closest("[data-b],[data-fixn],[data-del]")) {
      if (t.hasAttribute("data-del")) drop(links[+t.getAttribute("data-del")]);
      else if (t.hasAttribute("data-fixn")) fix(links[+t.getAttribute("data-fixn")], t);
      else { var b = brokers.filter(function (x) { return x.id === t.getAttribute("data-b"); })[0]; if (b.id === "ibkr") connect(); else permit(b); }
    }
  };
  window.addEventListener("resize", function () { if (S && !$("#app").hidden) chart(); });

  if (!A.signed()) refuse("signin"); else start();
})();
