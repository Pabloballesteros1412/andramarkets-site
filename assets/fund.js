/* Andra Markets: Your fund (simulators/your-fund/), a paper long-short fund the reader runs.
   The fund is a ledger: cash, positions at their last marked value, orders waiting, every trade and the
   fund's value on each day. It is kept by `store` below, today in this browser (localStorage, andra-fund)
   and nowhere else. On each visit the ledger is rolled forward one day at a time from the daily returns
   baked into assets/lab-risk-<market>.js and the dollar rates in assets/lab-risk-fx.js: every position
   moves by its day's return in US dollars, and an order is filled at the first close of its company that
   comes after it was placed, never at one already known. The fund has returns, not prices: a stop, a
   target or an order's trigger is a percentage, checked against each close.
   The page (owner-approved mock, 2 Dec 2026): figures, then four tabs: Overview (a heat map of the
   portfolio, the fund against two indices, exposure against the fund's own limits), Trade, Portfolio and
   Analysis. Layout and colour follow DESIGN.md (Your fund); styles are assets/fund.css. */
(function () {
  "use strict";
  var page = document.querySelector('[data-tool="fund"]');
  var src = document.getElementById("fd-data");
  if (!page || !src) return;
  var P = JSON.parse(src.textContent);
  var KEY = "andra-fund", MINUS = "−", DASH = "—", MIN_TRADE = 1000, MAX_LINES = 40, MIN_DAYS = 20, STALE = 7;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var by = {};
  P.companies.forEach(function (c) { by[c.s] = c; });
  var data = {}, loading = {}, parsed = {};
  var F = null;               // the fund's ledger
  var stored = true;          // false when this browser will not keep it
  var side = "buy", pick = null, view = null;

  function q(sel) { return page.querySelector(sel); }
  var status = q(".yf-status"), fileIn = q(".yf-file"), BASE = document.body.getAttribute("data-base") || "";

  function esc(t) {
    return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function num(v, dec) {
    var s = v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (/^-[0.,]+$/.test(s)) s = s.slice(1);
    return s.replace("-", MINUS);
  }
  function money(v, sign) {
    var r = Math.round(v);
    return (r < 0 ? MINUS : sign && r > 0 ? "+" : "") + "$" + Math.abs(r).toLocaleString("en-US");
  }
  function pct(v, dec, sign) {
    var r = Number((v * 100).toFixed(dec));
    return (r > 0 && sign ? "+" : r < 0 ? MINUS : "") + num(Math.abs(r), dec) + "%";
  }
  // A rise or a fall in green or red, its sign kept (The Rise and Fall Rule).
  function mv(text) {
    var c = text.charAt(0) === "+" ? "mv mv--up" : text.charAt(0) === MINUS ? "mv mv--down" : "";
    return c ? '<span class="' + c + '">' + text + "</span>" : text;
  }
  function parse(iso) {
    var p = iso.split("-");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }
  // The weekday axis starts on a Monday.
  function axisIso(i) {
    var d = parse(data.us.start);
    d.setUTCDate(d.getUTCDate() + Math.floor(i / 5) * 7 + i % 5);
    return d.toISOString().slice(0, 10);
  }
  // The axis index of a date; a weekend counts as the Friday before, a date before the axis as -1.
  function axisIndex(iso) {
    var days = Math.round((parse(iso) - parse(data.us.start)) / 864e5);
    if (days < 0) return -1;
    return Math.floor(days / 7) * 5 + Math.min(days % 7, 4);
  }
  function dayLabel(iso) {
    var d = parse(iso);
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }
  function mean(a) { var t = 0; for (var i = 0; i < a.length; i++) t += a[i]; return t / a.length; }
  function cov(a, b) {
    var ma = mean(a), mb = mean(b), t = 0;
    for (var i = 0; i < a.length; i++) t += (a[i] - ma) * (b[i] - mb);
    return t / (a.length - 1);
  }
  function say(text, where) {
    var el = where || status;
    el.textContent = "";
    window.setTimeout(function () { el.textContent = text; }, 30);
  }

  /* The returns ------------------------------------------------------------- */

  function load(key, done) {
    if (data[key]) { done(); return; }
    if (loading[key]) { loading[key].push(done); return; }
    loading[key] = [done];
    var sc = document.createElement("script");
    sc.src = (document.body.getAttribute("data-base") || "") + "assets/" + P.files[key];
    sc.onload = function () {
      data[key] = (window.ANDRA_RISK || {})[key];
      var waiting = loading[key];
      loading[key] = null;
      if (!data[key]) { say("The prices did not load. Reload the page to try again."); return; }
      waiting.forEach(function (f) { f(); });
    };
    sc.onerror = function () {
      loading[key] = null;
      say("The prices did not load. Check your connection and try again.");
    };
    document.head.appendChild(sc);
  }
  // A series' daily log returns in basis points on the weekday axis; NaN where its market was shut.
  function series(key, sym) {
    var k = key + ":" + sym;
    if (!parsed[k]) {
      parsed[k] = ((data[key] && data[key].series[sym]) || "").split(",").map(function (x) { return x === "" ? NaN : +x; });
    }
    return parsed[k];
  }
  function lastIdx(a) {
    var i = a.length - 1;
    while (i >= 0 && isNaN(a[i])) i--;
    return i;
  }
  function own(c) { return series(c.m, c.s); }
  // A company's return on day k in US dollars: its own, less the move in its currency's units per dollar.
  function usd(c, k) {
    var r = own(c)[k], f = c.u === "USD" ? 0 : series("fx", c.u)[k];
    return (isNaN(r) ? 0 : r) - (isNaN(f) || f == null ? 0 : f);
  }
  function need() {
    var keys = { us: 1 };
    (F ? F.lots.concat(F.orders) : []).forEach(function (x) {
      var c = by[x.s];
      if (!c) return;
      keys[c.m] = 1;
      if (c.u !== "USD") keys.fx = 1;
    });
    if (pick) { keys[pick.m] = 1; if (pick.u !== "USD") keys.fx = 1; }
    return Object.keys(keys).filter(function (k) { return P.files[k] && !data[k]; });
  }
  function ready(done) {
    var missing = need();
    if (!missing.length) { done(); return; }
    var left = missing.length;
    missing.forEach(function (k) { load(k, function () { if (--left === 0) done(); }); });
  }

  /* The ledger -------------------------------------------------------------- */

  // Where the fund is kept: these three functions are the whole seam. Today, this browser. With an Andra
  // account they read and write the account instead, and a fund found here on first sign-in is sent up.
  var store = {
    load: function () { return JSON.parse(localStorage.getItem(KEY) || "null"); },
    save: function (f) { try { localStorage.setItem(KEY, JSON.stringify(f)); return true; } catch (e) { return false; } },
    clear: function () { try { localStorage.removeItem(KEY); } catch (e) { /* nothing was stored */ } }
  };
  function read() {
    try { return tidy(store.load()); } catch (e) { return null; }
  }
  function write() { stored = store.save(F); }
  // A ledger read from storage or a file, or null when it is not one.
  function tidy(f) {
    if (!f || f.v !== 1 || typeof f.cash !== "number" || !isFinite(f.cash) || !/^\d{4}-\d\d-\d\d$/.test(f.d || "") ||
        !Array.isArray(f.lots) || !Array.isArray(f.navs) || !f.navs.length) return null;
    var iso = /^\d{4}-\d\d-\d\d$/;
    f.name = String(f.name || "Your fund").slice(0, 40);
    f.started = iso.test(f.started || "") ? f.started : f.navs[0][0];
    f.lots = f.lots.filter(function (l) { return l && typeof l.s === "string" && isFinite(l.v) && isFinite(l.cost) && l.v; })
      .map(function (l) { return { s: l.s.slice(0, 20), v: +l.v, cost: +l.cost, opened: iso.test(l.opened || "") ? l.opened : f.d, n: l.n ? String(l.n).slice(0, 80) : "",
                                 sl: l.sl > 0 && l.sl < 1 ? +l.sl : 0, tp: l.tp > 0 ? +l.tp : 0, th: l.th ? String(l.th).slice(0, 160) : "" }; });
    f.orders = (Array.isArray(f.orders) ? f.orders : []).filter(function (o) {
      return o && typeof o.s === "string" && /^(buy|short|close|trim)$/.test(o.side) && iso.test(o.after || "") && (o.side === "close" || o.side === "trim" || (isFinite(o.amt) && o.amt > 0));
    }).map(function (o) { return { s: o.s.slice(0, 20), side: o.side, amt: +o.amt || 0, after: o.after, trig: o.trig === "fall" || o.trig === "rise" ? o.trig : "", by: o.by > 0 ? +o.by : 0,
                              acc: isFinite(o.acc) ? +o.acc : 0, sl: o.sl > 0 && o.sl < 1 ? +o.sl : 0, tp: o.tp > 0 ? +o.tp : 0, th: o.th ? String(o.th).slice(0, 160) : "" }; });
    f.navs = f.navs.filter(function (r) { return Array.isArray(r) && iso.test(r[0]) && isFinite(r[1]); })
      .map(function (r) { return [r[0], +r[1], isFinite(r[2]) ? +r[2] : 100, isFinite(r[3]) ? +r[3] : 100]; });
    f.log = (Array.isArray(f.log) ? f.log : []).filter(function (t) { return t && iso.test(t.d || "") && typeof t.s === "string"; })
      .map(function (t) { return { d: t.d, kind: String(t.kind || "").slice(0, 20), s: t.s.slice(0, 20), n: String(t.n || t.s).slice(0, 80), amt: +t.amt || 0, res: isFinite(t.res) && t.res != null ? +t.res : null }; });
    f.gain = { l: +(f.gain && f.gain.l) || 0, s: +(f.gain && f.gain.s) || 0 };
    // What the reader set for the fund: the fees its figures can be shown after, and four limits of its own.
    var cf = f.cfg || {}, lm = cf.lim || {}, fe = Array.isArray(cf.fee) ? cf.fee : [];
    function lim(v, d, hi) { return v > 0 && v <= hi ? +v : d; }
    f.cfg = { fee: [fe[0] >= 0 && fe[0] <= 5 ? +fe[0] : 2, fe[1] >= 0 && fe[1] <= 50 ? +fe[1] : 20],
              lim: { pos: lim(lm.pos, 0.1, 1), sec: lim(lm.sec, 0.3, 2), gross: lim(lm.gross, P.gross, P.gross), net: lim(lm.net, 1, P.gross) } };
    return f.navs.length ? f : null;
  }
  function value() {
    return F.lots.reduce(function (t, l) { return t + l.v; }, F.cash);
  }
  function lot(sym) { return F.lots.filter(function (l) { return l.s === sym; })[0]; }
  function nameOf(sym) { var c = by[sym], l = F && lot(sym); return c ? c.n : l && l.n ? l.n : sym; }

  // Roll the ledger forward to the last day every series it needs has closed.
  function roll() {
    var bench = series("us", P.bench), world = P.world ? series("us", P.world) : null;
    var end = lastIdx(bench);
    var used = {};
    F.lots.concat(F.orders).forEach(function (x) { if (by[x.s]) used[x.s] = by[x.s]; });
    Object.keys(used).forEach(function (s) {
      var c = used[s], li = lastIdx(own(c));
      // A company whose prices stopped some days ago is left where it is: it must not hold the fund back.
      if (lastIdx(bench) - li <= STALE) end = Math.min(end, li);
      if (c.u !== "USD") { var fi = lastIdx(series("fx", c.u)); if (lastIdx(bench) - fi <= STALE) end = Math.min(end, fi); }
    });
    var from = axisIndex(F.d), changed = false;
    var last = F.navs[F.navs.length - 1], sp = last[2], wd = last[3];
    for (var k = Math.max(from + 1, 0); k <= end; k++) {
      var iso = axisIso(k);
      F.lots.forEach(function (l) { var c = by[l.s]; if (c) l.v *= Math.exp(usd(c, k) / 1e4); });
      fill(k, iso);
      stops(k, iso);
      if (!isNaN(bench[k])) sp *= Math.exp(bench[k] / 1e4);
      if (world && !isNaN(world[k])) wd *= Math.exp(world[k] / 1e4);
      F.navs.push([iso, Math.round(value() * 100) / 100, Math.round(sp * 1e4) / 1e4, Math.round(wd * 1e4) / 1e4]);
      F.d = iso;
      changed = true;
    }
    // An order for a company that has left the list can never be filled.
    var gone = F.orders.filter(function (o) { return !by[o.s] && o.side !== "close"; });
    if (gone.length) { F.orders = F.orders.filter(function (o) { return by[o.s] || o.side === "close"; }); changed = true; }
    if (changed) write();
  }
  // Orders whose company closed on day k, after they were placed. An order with a trigger waits until the
  // company has fallen or risen by its percentage since it was placed; the fund has returns, not prices.
  function fill(k, iso) {
    F.orders = F.orders.filter(function (o) {
      var c = by[o.s];
      if (!c || iso <= o.after || isNaN(own(c)[k])) return true;
      var l = lot(o.s);
      if (o.side === "close" || o.side === "trim") {
        if (l) close(l, iso, o.side === "trim" ? 0.5 : 1, "");
        return false;
      }
      if (o.trig) {
        o.acc = (o.acc || 0) + own(c)[k] / 1e4;
        var moved = Math.exp(o.acc) - 1;
        if (o.trig === "fall" ? moved > -o.by : moved < o.by) return true;
      }
      var sign = o.side === "buy" ? 1 : -1;
      if (l && l.v * sign < 0) return false;  // the other side was opened meanwhile: the order lapses
      if (l) { l.v += sign * o.amt; l.cost += sign * o.amt; }
      else { l = { s: o.s, v: sign * o.amt, cost: sign * o.amt, opened: iso, n: c.n, sl: 0, tp: 0, th: "" }; F.lots.push(l); }
      if (o.sl) l.sl = o.sl;
      if (o.tp) l.tp = o.tp;
      if (o.th) l.th = o.th;
      F.cash -= sign * o.amt;
      F.log.push({ d: iso, kind: o.side === "buy" ? "Buy" : "Short", s: o.s, n: c.n, amt: o.amt, res: null });
      return false;
    });
  }
  // A position with a stop or a target is closed at the first close that takes its gain or loss past it.
  function stops(k, iso) {
    F.lots.slice().forEach(function (l) {
      var c = by[l.s];
      if (!c || isNaN(own(c)[k]) || (!l.sl && !l.tp)) return;
      var g = (l.v - l.cost) / Math.abs(l.cost);
      if (l.sl && g <= -l.sl) close(l, iso, 1, "stop");
      else if (l.tp && g >= l.tp) close(l, iso, 1, "target");
    });
  }
  function close(l, iso, frac, why) {
    frac = frac || 1;
    var v = l.v * frac, cost = l.cost * frac, res = v - cost;
    F.cash += v;
    F.gain[l.v > 0 ? "l" : "s"] += res;
    F.log.push({ d: iso, kind: (l.v > 0 ? (frac < 1 ? "Sell half" : "Sell") : (frac < 1 ? "Cover half" : "Close short")) + (why ? ", " + why : ""),
                 s: l.s, n: nameOf(l.s), amt: Math.abs(v), res: res });
    if (frac < 1) { l.v -= v; l.cost -= cost; }
    else F.lots = F.lots.filter(function (x) { return x !== l; });
  }

  /* What the page shows ------------------------------------------------------- */

  var UP = "#1fd27a", DOWN = "#ff4b52", BLUE = "#4da3ff", VIOLET = "#b78cff";
  var tab = "overview", range = 0, fees = false, hm = "day", sel = null, side = "buy", geo = null, listTerm = "", listMkt = "all", listN = 60;
  function $(n) { return q('[data-yf="' + n + '"]'); }
  function all(sel2) { return Array.prototype.slice.call(page.querySelectorAll(sel2)); }
  function signed(v, dec, unit) {
    var r = Number(v.toFixed(dec));
    return (r > 0 ? "+" : r < 0 ? MINUS : "") + num(Math.abs(r), dec) + (unit || "");
  }
  function mvp(v, dec) { return mv(signed(v * 100, dec == null ? 1 : dec, "%")); }
  function gainOf(l) { return (l.v - l.cost) / Math.abs(l.cost); }
  function sectorOf(s) { return (by[s] && by[s].k) || "Other"; }
  function cfg() { return F.cfg; }
  function today() { return axisIndex(F.d); }
  // A company's return in US dollars over the axis days a+1..b.
  function ret(c, a, b) { var t = 0; for (var k = Math.max(a + 1, 0); k <= b; k++) t += usd(c, k); return Math.exp(t / 1e4) - 1; }
  // A company's move at its own last close, in US dollars. The fund is marked at the last close in
  // New York; a market that has not closed for that day yet would show only its currency's move.
  function day(c, k) {
    var o = own(c), j = k;
    while (j > k - 6 && isNaN(o[j])) j--;
    return isNaN(o[j]) ? ret(c, k - 1, k) : Math.exp(usd(c, j) / 1e4) - 1;
  }
  function exposure() {
    var V = value(), L = 0, S = 0;
    F.lots.forEach(function (l) { if (l.v > 0) L += l.v; else S -= l.v; });
    return { V: V, l: L / V, s: S / V, g: (L + S) / V, n: (L - S) / V };
  }
  // The fund against its own four limits, with a trade added: [name, value, limit, words].
  function limits(sym, add) {
    var V = value(), w = {}, lim = cfg().lim;
    F.lots.forEach(function (l) { w[l.s] = l.v / V; });
    if (sym) w[sym] = (w[sym] || 0) + add / V;
    var L = 0, S = 0, sec = {}, big = "", bs = "";
    Object.keys(w).forEach(function (s) {
      if (w[s] > 0) L += w[s]; else S -= w[s];
      var k = sectorOf(s); sec[k] = (sec[k] || 0) + Math.abs(w[s]);
      if (!big || Math.abs(w[s]) > Math.abs(w[big])) big = s;
    });
    Object.keys(sec).forEach(function (k) { if (!bs || sec[k] > sec[bs]) bs = k; });
    return [["Gross: longs plus shorts", L + S, lim.gross, pct(L + S, 0), "your limit " + pct(lim.gross, 0)],
            ["Net: longs less shorts", Math.abs(L - S), lim.net, pct(L - S, 0, true), "your limit ±" + pct(lim.net, 0)],
            ["Largest position", big ? Math.abs(w[big]) : 0, lim.pos, big ? esc(big) + " " + pct(Math.abs(w[big]), 1) : DASH, "your limit " + pct(lim.pos, 0)],
            ["Largest sector", bs ? sec[bs] : 0, lim.sec, bs ? esc(bs) + " " + pct(sec[bs], 0) : DASH, "your limit " + pct(lim.sec, 0)]];
  }
  // The fund's value each day after the fees it shows: a share of assets each year and a share of gains above the high-water mark.
  function navAfterFees() {
    var m = cfg().fee[0] / 100, p = cfg().fee[1] / 100, out = [], g = F.navs[0][1], hw = g;
    F.navs.forEach(function (r, i) {
      if (i) { g *= r[1] / F.navs[i - 1][1]; g -= g * m / 252; if (g > hw) { g -= (g - hw) * p; hw = g; } }
      out.push(g);
    });
    return out;
  }
  function figures(after) {
    var N = after ? navAfterFees() : F.navs.map(function (r) { return r[1]; }), n = N.length - 1, rf = [], rb = [], peak = N[0], dd = 0;
    for (var i = 1; i <= n; i++) { rf.push(N[i] / N[i - 1] - 1); rb.push(F.navs[i][2] / F.navs[i - 1][2] - 1); }
    N.forEach(function (v) { if (v > peak) peak = v; if (v / peak - 1 < dd) dd = v / peak - 1; });
    var ok = n >= MIN_DAYS, vol = ok ? Math.sqrt(cov(rf, rf) * 252) : 0, vb = ok ? cov(rb, rb) : 0, sd = ok ? Math.sqrt(cov(rf, rf)) : 0;
    return { n: n, ok: ok, N: N, tot: N[n] / N[0] - 1, sp: F.navs[n][2] / 100 - 1, wd: F.navs[n][3] / 100 - 1, vol: vol, dd: dd,
             sharpe: ok && vol ? mean(rf) * 252 / vol : null, beta: ok && vb ? cov(rf, rb) / vb : null, var95: 1.65 * sd * N[n],
             ann: n ? Math.pow(N[n] / N[0], 252 / n) - 1 : 0 };
  }

  /* Logos: the ones the company pages publish. One that comes on a solid ground (a white or a coloured
     square) has that ground cut away here, in the browser, and is cropped to its mark; one too dark to
     read on black is shown in white. */
  var kind = {}, cutSrc = {};
  // A company page's folder, as tools/build_site.py co_slug names it ("go" and "live" are pages of their own).
  function slug(s) { var f = s.toLowerCase().replace(/\./g, "-").replace(/&/g, "-"); return f === "go" || f === "live" ? f + "-us" : f; }
  function logo(s) {
    var c = by[s];
    if (!c || !c.g) return '<span class="yf-nolg"></span>';
    return '<img class="yf-lg' + (kind[s] === "mono" ? " yf-mono" : "") + '" data-lg="' + esc(s) + '" src="' + (cutSrc[s] || BASE + "companies/" + esc(slug(s)) + "/logo." + c.g) + '" alt="" loading="lazy">';
  }
  // The ground's colour when at least three corners are opaque and alike; null for a logo with no ground.
  function ground(d, W, H) {
    var n = 0, r = 0, g = 0, b = 0, cs = [0, W - 1, (H - 1) * W, H * W - 1];
    cs.forEach(function (j) { if (d[j * 4 + 3] > 200) { n++; r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; } });
    if (n < 3) return null;
    r /= n; g /= n; b /= n;
    return cs.every(function (j) { return d[j * 4 + 3] <= 200 || Math.abs(d[j * 4] - r) + Math.abs(d[j * 4 + 1] - g) + Math.abs(d[j * 4 + 2] - b) < 60; }) ? [r, g, b] : null;
  }
  // Clears the ground from the edges inwards (so a white shape inside the mark stays) and softens the rim.
  function cutOut(d, W, H, k) {
    var seen = new Uint8Array(W * H), st = [], x, y;
    for (x = 0; x < W; x++) st.push(x, 0, x, H - 1);
    for (y = 0; y < H; y++) st.push(0, y, W - 1, y);
    while (st.length) {
      y = st.pop(); x = st.pop();
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      var j = y * W + x, i = j * 4;
      if (seen[j]) continue;
      var far = Math.abs(d[i] - k[0]) + Math.abs(d[i + 1] - k[1]) + Math.abs(d[i + 2] - k[2]);
      if (far > 120) continue;
      seen[j] = 1; d[i + 3] = far < 36 ? 0 : Math.round(d[i + 3] * (far - 36) / 84);
      if (far < 60) st.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }
  page.addEventListener("load", function (e) {
    var im = e.target, s = im.getAttribute && im.getAttribute("data-lg");
    if (!s || kind[s]) return;
    try {
      var nw = im.naturalWidth || 80, nh = im.naturalHeight || 80, f = Math.min(1, 160 / Math.max(nw, nh)), W = Math.max(1, Math.round(nw * f)), H = Math.max(1, Math.round(nh * f)), cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      var g = cv.getContext("2d"); g.drawImage(im, 0, 0, W, H);
      var D = g.getImageData(0, 0, W, H), d = D.data, k = ground(d, W, H), n = 0, lum = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
      if (k) cutOut(d, W, H, k);
      for (var j = 0; j < W * H; j++) if (d[j * 4 + 3] > 40) {
        var x = j % W, y = (j - x) / W;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        n++; lum += (0.2126 * d[j * 4] + 0.7152 * d[j * 4 + 1] + 0.0722 * d[j * 4 + 2]) / 255;
      }
      kind[s] = n && lum / n < 0.38 ? "mono" : "keep";
      // A ground that took the whole picture with it (a mark in the ground's own colour) is left as it came.
      if (k && n > W * H * 0.02 && x1 >= x0) {
        g.putImageData(D, 0, 0);
        var o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
        o.getContext("2d").drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
        cutSrc[s] = o.toDataURL("image/png");
      } else if (k) kind[s] = "keep";
    } catch (err) { kind[s] = "keep"; }
    all('img[data-lg="' + s + '"]').forEach(function (x) {
      if (kind[s] === "mono") x.classList.add("yf-mono");
      if (cutSrc[s] && x.getAttribute("src") !== cutSrc[s]) x.src = cutSrc[s];
    });
  }, true);
  page.addEventListener("error", function (e) { if (e.target.getAttribute && e.target.getAttribute("data-lg")) e.target.outerHTML = '<span class="yf-nolg"></span>'; }, true);

  /* Charts --------------------------------------------------------------------- */

  function fit(c, g) {
    var dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    return [W, H];
  }
  // Lines of percentages over n + 1 points; labels(i) names a point's month for the foot.
  function chart(c, o) {
    var g = c.getContext("2d"), s = fit(c, g), W = s[0], H = s[1];
    if (!W || !H) return null;
    var n = o.n, pw = W - 54, ph = H - 28, lo = 0, hi = 0;
    function X(i) { return n ? i / n * pw : 0; }
    o.series.forEach(function (x) { x.v.forEach(function (v) { if (v < lo) lo = v; if (v > hi) hi = v; }); });
    var pad = (hi - lo) * 0.08 || 0.01; lo -= pad; hi += pad;
    function Y(v) { return 6 + (1 - (v - lo) / (hi - lo)) * ph; }
    g.lineJoin = "round"; g.font = "300 12px Inter, sans-serif"; g.textBaseline = "middle";
    var raw = (hi - lo) / 4, p10 = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 5, 10].map(function (z) { return z * p10; }).filter(function (z) { return (hi - lo) / z <= 5; })[0];
    for (var v = Math.ceil(lo / st) * st; v <= hi; v += st) {
      var y = Math.round(Y(v)) + 0.5, z = Math.abs(v) < st / 1e3;
      g.strokeStyle = z ? "rgba(242,243,243,.26)" : "rgba(242,243,243,.07)"; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke();
      g.fillStyle = "#74797c"; g.textAlign = "right"; g.fillText(z ? "0%" : signed(v * 100, st < 0.01 ? 1 : 0, "%"), W, y);
    }
    g.textBaseline = "alphabetic"; g.textAlign = "left";
    var lm = o.month(0), few = n < 80;
    for (var i = 1; i <= n; i++) {
      var m = o.month(i);
      if (m === lm) continue;
      lm = m;
      if (!few && +m.slice(5) % 2 === 0) continue;
      g.fillStyle = "#74797c"; g.fillText(MONTHS[+m.slice(5) - 1] + (m.slice(5) === "01" ? " " + m.slice(0, 4) : ""), X(i), H - 6);
    }
    o.series.slice().reverse().forEach(function (x) {
      function path() { g.beginPath(); x.v.forEach(function (v, i) { if (i) g.lineTo(X(i), Y(v)); else g.moveTo(X(i), Y(v)); }); }
      if (x.fill) {
        var gr = g.createLinearGradient(0, 6, 0, 6 + ph); gr.addColorStop(0, x.fill); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; path(); g.lineTo(X(n), 6 + ph); g.lineTo(0, 6 + ph); g.fill();
      }
      g.strokeStyle = x.c; g.lineWidth = x.w; path(); g.stroke();
    });
    if (o.hover != null) {
      var hx = Math.round(X(o.hover)) + 0.5;
      g.strokeStyle = "rgba(242,243,243,.3)"; g.lineWidth = 1; g.beginPath(); g.moveTo(hx, 6); g.lineTo(hx, 6 + ph); g.stroke();
      o.series.forEach(function (x) { g.fillStyle = "#000"; g.strokeStyle = x.c; g.lineWidth = 2; g.beginPath(); g.arc(X(o.hover), Y(x.v[o.hover]), 4, 0, 7); g.fill(); g.stroke(); });
    }
    return { n: n, pw: pw };
  }
  function drawFund(hover) {
    var f = figures(fees), n = f.n, a = range ? Math.max(0, n - range) : 0;
    if (n < 1) { $("read").textContent = "The line starts at the fund's next close."; var c0 = $("cv"); fit(c0, c0.getContext("2d")); geo = null; return; }
    function rel(get) { var b = get(a), out = []; for (var i = a; i <= n; i++) out.push(get(i) / b - 1); return out; }
    var fN = rel(function (i) { return f.N[i]; }), fS = rel(function (i) { return F.navs[i][2]; }), fW = P.world ? rel(function (i) { return F.navs[i][3]; }) : null;
    var series = [{ v: fN, c: "#ffffff", w: 2.4, fill: "rgba(255,255,255,.16)" }, { v: fS, c: BLUE, w: 1.8 }];
    if (fW) series.push({ v: fW, c: VIOLET, w: 1.8 });
    geo = chart($("cv"), { n: n - a, series: series, hover: hover, month: function (i) { return F.navs[a + i][0].slice(0, 7); } });
    var at = hover == null ? n - a : hover;
    $("read").innerHTML = '<span class="yf-mut">' + dayLabel(F.navs[a + at][0]) + '</span><span><i style="border-color:#fff"></i>' + esc(F.name) + (fees ? ", after fees" : "") + " " + mvp(fN[at]) +
      '</span><span><i style="border-color:' + BLUE + '"></i>S&amp;P 500 ' + mvp(fS[at]) + "</span>" + (fW ? '<span><i style="border-color:' + VIOLET + '"></i>MSCI World ' + mvp(fW[at]) + "</span>" : "");
  }

  /* The heat map ----------------------------------------------------------------- */

  // Squarified treemap: [{it, x, y, w, h}] for items with a value v, largest first.
  function treemap(items, x, y, w, h) {
    var out = [], rest = items.slice(), total = rest.reduce(function (t, i) { return t + i.v; }, 0);
    while (rest.length) {
      var horiz = w >= h, sd = horiz ? h : w, scale = w * h / total, row = [], sum = 0, best = Infinity;
      while (rest.length) {
        var ns = sum + rest[0].v, rw = ns * scale / sd, worst = 0;
        row.concat([rest[0]]).forEach(function (r) { var len = r.v * scale / rw; worst = Math.max(worst, rw / len, len / rw); });
        if (row.length && worst > best) break;
        best = worst; row.push(rest.shift()); sum = ns;
      }
      var rw2 = sum * scale / sd, off = 0;
      row.forEach(function (r) { var len = r.v * scale / rw2; out.push(horiz ? { it: r, x: x, y: y + off, w: rw2, h: len } : { it: r, x: x + off, y: y, w: len, h: rw2 }); off += len; });
      if (horiz) { x += rw2; w -= rw2; } else { y += rw2; h -= rw2; }
      total -= sum;
    }
    return out;
  }
  // A position's move in the fund's favour: a short gains when the share falls.
  function moveOf(l) {
    var c = by[l.s], k = today(), sg = l.v > 0 ? 1 : -1;
    if (hm === "pos" || !c) return gainOf(l);
    return (hm === "day" ? day(c, k) : ret(c, Math.max(axisIndex(l.opened), k - 21), k)) * sg;
  }
  function heat() {
    var el = $("heat"), W = el.clientWidth, H = el.clientHeight;
    if (!W) return;
    var V = value(), rows = F.lots.slice().sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); });
    if (!rows.length) { el.innerHTML = '<p class="yf-empty">No positions yet: the fund is all cash. Open the Trade tab to place the first one.</p>'; $("heatSub").textContent = ""; return; }
    function mk(l) { return { l: l, v: Math.abs(l.v) / V }; }
    var L = rows.filter(function (l) { return l.v > 0; }).map(mk), S = rows.filter(function (l) { return l.v < 0; }).map(mk), cash = Math.max(0, F.cash / V);
    function tot(a) { return a.reduce(function (t, i) { return t + i.v; }, 0); }
    var tl = tot(L), ts = tot(S), cw = Math.min(cash, 0.14), sum = tl + ts + cw || 1, gap = 10, use = W - gap * 2, wl = use * tl / sum, ws = use * ts / sum, wc = use * cw / sum;
    var scale = hm === "day" ? 0.03 : hm === "month" ? 0.12 : 0.4, h = "";
    function tiles(items, x0, w, lab) {
      if (!items.length || w < 2) return;
      h += '<span class="yf-heat__lab" style="left:' + x0.toFixed(0) + 'px">' + lab + "</span>";
      treemap(items, x0, 0, w, H).forEach(function (t) {
        var l = t.it.l, m = moveOf(l), z = Number((m * 100).toFixed(1)) === 0, k = Math.min(1, Math.abs(m) / scale), rgb = m > 0 ? "var(--yf-g)" : "var(--yf-r)";
        var sz = t.w < 54 || t.h < 34 ? " yf-xs" : t.w < 96 || t.h < 72 ? " yf-s" : "";
        h += '<button type="button" class="yf-tile' + sz + '" data-sym="' + esc(l.s) + '" style="left:' + t.x.toFixed(1) + "px;top:" + t.y.toFixed(1) + "px;width:" + t.w.toFixed(1) + "px;height:" + t.h.toFixed(1) +
          "px;background:linear-gradient(to top,rgba(" + rgb + "," + (z ? 0 : (0.12 + 0.6 * k).toFixed(2)) + "),rgba(" + rgb + "," + (z ? 0 : 0.03) + ') 85%),#07080a" title="' + esc(nameOf(l.s)) + ": " + pct(t.it.v, 1) + " of the fund, " + signed(m * 100, 1, "%") +
          '"><span>' + logo(l.s) + "<b>" + esc(l.s) + '</b><span class="yf-nm">' + esc(nameOf(l.s)) + '</span></span><span><span class="yf-mv ' + (z ? "" : m > 0 ? "yf-up" : "yf-dn") + '">' + signed(m * 100, 1, "%") + '</span> <span class="yf-wt">' + pct(t.it.v, 1) + "</span></span></button>";
      });
    }
    tiles(L, 0, wl, "Longs " + pct(tl, 0));
    tiles(S, wl + gap, ws, "Shorts " + pct(ts, 0));
    if (wc > 2) h += '<span class="yf-heat__lab" style="left:' + (wl + ws + gap * 2).toFixed(0) + 'px">Cash ' + pct(cash, 0) + '</span><div class="yf-tile' + (wc < 96 ? " yf-s" : "") + '" style="left:' + (wl + ws + gap * 2).toFixed(1) + "px;top:0;width:" + wc.toFixed(1) + "px;height:" + H + 'px;background:#0b0c0e"><span><b>Cash</b><span class="yf-nm">US dollars</span></span><span><span class="yf-mv">' + money(F.cash) + "</span></span></div>";
    el.innerHTML = h;
    $("keyLo").textContent = MINUS + Math.round(scale * 100) + "%"; $("keyHi").textContent = "+" + Math.round(scale * 100) + "%";
    $("heatSub").textContent = rows.length + (rows.length === 1 ? " position: " : " positions: ") + L.length + " long, " + S.length + " short.";
  }

  /* The four tabs ------------------------------------------------------------------ */

  function renderTop() {
    var f = figures(fees), V = f.N[f.n], d1 = f.n ? f.N[f.n] / f.N[f.n - 1] - 1 : 0, wait = "after " + MIN_DAYS + " sessions";
    $("name").textContent = F.name;
    $("sub").textContent = "Started " + dayLabel(F.started) + " with " + money(F.navs[0][1]) + " of paper money · marked at the close of " + dayLabel(F.d) + (fees ? " · after fees of " + cfg().fee[0] + "% a year and " + cfg().fee[1] + "% of gains" : "");
    function fig(a, v, t) { return "<div><dt>" + a + "</dt><dd>" + v + "<small>" + t + "</small></dd></div>"; }
    $("figs").innerHTML = fig("Value", money(V), f.n ? mvp(d1, 2) + " at the last close" : "at the start") +
      fig("Return", f.n ? mvp(f.tot) : DASH, f.n ? "since the start" : "from the next close") +
      fig("Against the S&amp;P 500", f.n ? mv(signed((f.tot - f.sp) * 100, 1, " pts")) : DASH, f.n ? "S&amp;P 500 " + signed(f.sp * 100, 1, "%") : "from the next close") +
      fig("Sharpe ratio", f.sharpe == null ? DASH : num(f.sharpe, 2), f.ok ? "return for the risk taken" : wait) +
      fig("Volatility", f.ok ? pct(f.vol, 1) : DASH, f.ok ? "a year" : wait) +
      fig("Deepest fall", f.n ? mvp(f.dd) : DASH, "from a high to a low");
    $("nBook").textContent = F.lots.length || "";
  }
  function renderOverview() {
    heat(); drawFund(null);
    var e = exposure(), L = limits();
    function row(a, v, m, t, note) { return '<div class="' + (note && v > m + 1e-9 ? "yf-over" : "") + '"><span>' + a + "</span><em>" + t + '</em><i><b style="width:' + Math.min(100, v / m * 100).toFixed(1) + '%"></b></i>' + (note ? '<span class="yf-note">' + (v > m + 1e-9 ? "Over " : "") + note + "</span>" : "") + "</div>"; }
    $("expo").innerHTML = row("Long", e.l, 2, pct(e.l, 0), "") + row("Short", e.s, 2, pct(e.s, 0), "") + L.map(function (x) { return row(x[0], x[1], x[2], x[3], x[4]); }).join("");
  }
  function waiting(o) { return o.side === "close" ? "Close" : o.side === "trim" ? "Sell or cover half" : o.side === "buy" ? "Buy" : "Short"; }
  function whenFilled(o) { return o.trig ? "Once it has " + (o.trig === "fall" ? "fallen " : "risen ") + pct(o.by, 1) + " from when you placed it" : "At its next close"; }
  function renderBook() {
    var V = value(), k = today(), body = "";
    [[1, "Longs"], [-1, "Shorts"]].forEach(function (g) {
      var rows = F.lots.filter(function (l) { return l.v * g[0] > 0; }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); });
      if (!rows.length) return;
      body += '<tr class="yf-grp"><td colspan="9">' + g[1] + "</td></tr>";
      rows.forEach(function (l) {
        var c = by[l.s], gain = l.v - l.cost, busy = F.orders.some(function (o) { return o.s === l.s && (o.side === "close" || o.side === "trim"); });
        body += '<tr><td><button type="button" class="yf-posn" data-sym="' + esc(l.s) + '">' + logo(l.s) + "<span><b>" + esc(l.s) + '</b><span class="yf-nm">' + esc(nameOf(l.s)) + (c ? "" : " · no longer followed") + "</span></span></button></td>" +
          '<td class="yf-rt">' + pct(Math.abs(l.v) / V, 1) + '</td><td class="yf-rt">' + money(Math.abs(l.v)) + '</td><td class="yf-rt">' + (c ? mvp(day(c, k) * g[0], 2) : DASH) + '</td><td class="yf-rt">' + mv(money(gain, true)) + '</td><td class="yf-rt">' + mvp(gainOf(l)) +
          '</td><td class="yf-rt yf-mut">' + (l.sl ? "stop " + pct(l.sl, 0) : "") + (l.sl && l.tp ? " · " : "") + (l.tp ? "target " + pct(l.tp, 0) : "") + (!l.sl && !l.tp ? DASH : "") +
          '</td><td><input type="text" data-th="' + esc(l.s) + '" value="' + esc(l.th || "") + '" maxlength="160" placeholder="Thesis: why you hold it" aria-label="Thesis for ' + esc(nameOf(l.s)) + '"></td><td class="yf-rt">' +
          (busy ? '<span class="yf-mut">Order waiting</span>' : '<button type="button" class="yf-lnk" data-trim="' + esc(l.s) + '">Half</button> &nbsp; <button type="button" class="yf-lnk" data-close="' + esc(l.s) + '">Close</button>') + "</td></tr>";
      });
    });
    if (!F.lots.length) body += '<tr><td colspan="9" class="yf-mut">No positions yet. The fund is all cash.</td></tr>';
    body += '<tr class="yf-grp"><td colspan="9">Cash</td></tr><tr><td>US dollars</td><td class="yf-rt">' + pct(F.cash / V, 1) + '</td><td class="yf-rt">' + money(F.cash) + '</td><td colspan="6"></td></tr>';
    $("pos").innerHTML = body;
    $("sOrd").textContent = F.orders.length ? F.orders.length + " waiting" : "none";
    $("ord").innerHTML = F.orders.length ? "<table><thead><tr><th>Company</th><th>Trade</th><th>Filled</th><th class=\"yf-rt\">Amount</th><th class=\"yf-rt\"></th></tr></thead><tbody>" + F.orders.map(function (o, i) {
      return "<tr><td><b>" + esc(o.s) + '</b><span class="yf-nm">' + esc(nameOf(o.s)) + "</span></td><td>" + waiting(o) + "</td><td>" + whenFilled(o) + '</td><td class="yf-rt">' + (o.amt ? money(o.amt) : DASH) +
        '</td><td class="yf-rt"><button type="button" class="yf-lnk" data-cancel="' + i + '">Cancel</button></td></tr>';
    }).join("") + "</tbody></table>" : '<p class="yf-mut">Nothing is waiting. An order is filled at the company\'s next close, never at one already known.</p>';
    $("sLog").textContent = F.log.length + (F.log.length === 1 ? " trade" : " trades") + ". Nothing can be edited after the fact.";
    $("log").innerHTML = F.log.length ? "<table><thead><tr><th>Date</th><th>Company</th><th>Trade</th><th class=\"yf-rt\">Amount</th><th class=\"yf-rt\">Result</th></tr></thead><tbody>" + F.log.slice().reverse().map(function (t) {
      return '<tr><td class="yf-mut">' + dayLabel(t.d) + "</td><td>" + esc(t.n) + "</td><td>" + esc(t.kind) + '</td><td class="yf-rt">' + money(t.amt) + '</td><td class="yf-rt">' + (t.res != null ? mv(money(t.res, true)) : DASH) + "</td></tr>";
    }).join("") + "</tbody></table>" : '<p class="yf-mut">No trades yet.</p>';
  }
  function renderAnalysis() {
    var start = F.navs[0][1], res = {}, names = {};
    F.log.forEach(function (t) { if (t.res != null) { res[t.s] = (res[t.s] || 0) + t.res; names[t.s] = t.n; } });
    F.lots.forEach(function (l) { res[l.s] = (res[l.s] || 0) + l.v - l.cost; names[l.s] = nameOf(l.s); });
    var rows = Object.keys(res).map(function (s) { return [s, res[s]]; }).sort(function (a, b) { return b[1] - a[1]; }), mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r[1]); }).concat([1]));
    function bar(name, v, m) { return "<div><span>" + name + '</span><span class="yf-t"><i class="' + (v >= 0 ? "yf-p" : "yf-n") + '" style="width:' + (Math.abs(v) / m * 50).toFixed(1) + '%"></i></span><span class="yf-rt">' + mv(signed(v / start * 100, 2, "")) + "</span></div>"; }
    $("att").innerHTML = rows.length ? rows.map(function (r) { return bar(esc(names[r[0]] || r[0]), r[1], mx); }).join("") : '<p class="yf-mut">No position has a result yet.</p>';
    var ol = 0, os = 0;
    F.lots.forEach(function (l) { if (l.v > 0) ol += l.v - l.cost; else os += l.v - l.cost; });
    var lg = ol + F.gain.l, sg = os + F.gain.s, ms = Math.max(Math.abs(lg), Math.abs(sg), 1);
    $("sides").innerHTML = bar("Longs", lg, ms) + bar("Shorts", sg, ms);
    // month by month
    var f = figures(fees), mo = [], cur = null;
    F.navs.forEach(function (r, i) { var m = r[0].slice(0, 7); if (!cur || cur.m !== m) { cur = { m: m, a: Math.max(0, i - 1), b: i }; mo.push(cur); } else cur.b = i; });
    if (mo.length && mo[0].a === mo[0].b && mo.length > 1 && mo[0].b === 0) mo.shift();
    $("mon").innerHTML = f.n ? "<table><thead><tr><th></th>" + mo.map(function (m) { return '<th class="yf-rt">' + MONTHS[+m.m.slice(5) - 1] + " " + m.m.slice(2, 4) + "</th>"; }).join("") + "</tr></thead><tbody><tr><td>" + esc(F.name) + (fees ? ", after fees" : "") + "</td>" +
      mo.map(function (m) { return '<td class="yf-rt">' + mvp(f.N[m.b] / f.N[m.a] - 1) + "</td>"; }).join("") + "</tr><tr><td>S&amp;P 500</td>" + mo.map(function (m) { return '<td class="yf-rt">' + mvp(F.navs[m.b][2] / F.navs[m.a][2] - 1) + "</td>"; }).join("") + "</tr></tbody></table>" : '<p class="yf-mut">The first month starts at the fund\'s next close.</p>';
    // risk
    var V = value(), top = F.lots.slice().sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }), five = top.slice(0, 5).reduce(function (t, l) { return t + Math.abs(l.v); }, 0) / V;
    $("risk").innerHTML = '<p class="yf-para">' + (f.ok ? "The fund has moved " + num(f.beta || 0, 2) + " for every 1 the S&amp;P 500 moved, with a volatility of " + pct(f.vol, 1) + " a year. On 19 days in 20 its loss in a day has stayed under " + money(f.var95) + "." : "Beta, volatility and the fund's value at risk are shown after " + MIN_DAYS + " sessions.") +
      (top.length ? " Its five largest positions are " + pct(five, 0) + " of the fund." : "") + "</p>";
    var six = top.filter(function (l) { return by[l.s]; }).slice(0, 6), k = today(), R = {};
    six.forEach(function (l) { var c = by[l.s], a = []; for (var d = k - 59; d <= k; d++) a.push(usd(c, d)); R[l.s] = a; });
    function cor(a, b) { var d = Math.sqrt(cov(a, a) * cov(b, b)); return d ? cov(a, b) / d : 0; }
    $("corr").innerHTML = six.length > 1 ? '<table class="yf-corr"><tr><th></th>' + six.map(function (l) { return "<th>" + esc(l.s) + "</th>"; }).join("") + "</tr>" + six.map(function (a) {
      return "<tr><th>" + esc(a.s) + "</th>" + six.map(function (b) { var c = a === b ? 1 : cor(R[a.s], R[b.s]); var g = c > 0 ? "var(--yf-g)" : "var(--yf-r)", z = Number(c.toFixed(2)) === 0; return '<td style="background:linear-gradient(to top,rgba(' + g + "," + (z ? 0 : 0.12 + 0.6 * Math.abs(c)).toFixed(2) + "),rgba(" + g + "," + (z ? 0 : 0.03) + ') 85%),#07080a">' + num(c, 2) + "</td>"; }).join("") + "</tr>";
    }).join("") + '</table><p class="yf-para yf-mut" style="margin-top:12px">How the six largest positions have moved together over the last 60 sessions: 1 is as one, 0 not at all, below 0 against each other. A long and a short that move together offset.</p><p class="yf-key"><span>Against each other</span><i></i><span>Together</span></p>' : '<p class="yf-mut">With two or more positions, how they move together is shown here.</p>';
    var b = figures(false), a = figures(true);
    $("fees").innerHTML = '<p class="yf-para">A real fund charges its investors. With the fees set in Fund set-up, ' + cfg().fee[0] + "% of assets a year and " + cfg().fee[1] + "% of gains above the fund's last high, the return of " + signed(b.tot * 100, 1, "%") + " would have reached them as " + signed(a.tot * 100, 1, "%") + '. The "After fees" switch over the chart shows every figure that way; the fund itself is never charged.</p>';
  }

  /* Trade ---------------------------------------------------------------------------- */

  function renderList() {
    var term = listTerm.toLowerCase(), held = {}, list;
    F.lots.forEach(function (l) { held[l.s] = l.v > 0 ? "long" : "short"; });
    var inMkt = function (c) { return listMkt === "all" || c.m === listMkt; };
    if (term) list = P.companies.filter(function (c) { return inMkt(c) && (c.n.toLowerCase().indexOf(term) >= 0 || c.s.toLowerCase().indexOf(term) === 0); });
    else list = F.lots.map(function (l) { return by[l.s]; }).filter(function (c) { return c && inMkt(c); }).concat(P.companies.filter(function (c) { return !held[c.s] && inMkt(c); }));
    var k = today(), missing = {}, total = list.length;
    list = list.slice(0, listN);
    $("uniN").textContent = total.toLocaleString("en-US") + (term ? " match" : total === 1 ? " company" : " companies");
    $("uni").innerHTML = list.map(function (c) {
      var have = data[c.m] && (c.u === "USD" || data.fx);
      if (!have) { missing[c.m] = 1; if (c.u !== "USD") missing.fx = 1; }
      return '<button type="button" data-sym="' + esc(c.s) + '" aria-current="' + (sel === c.s) + '">' + logo(c.s) + "<span><b>" + esc(c.s) + "</b>" + (held[c.s] ? ' <span class="yf-mut">· ' + held[c.s] + "</span>" : "") + "<small>" + esc(c.n) + '</small></span><span class="yf-rt">' + (have ? mvp(day(c, k), 2) : DASH) + "<small>" + esc(c.c) + "</small></span></button>";
    }).join("") || '<p class="yf-mut" style="padding:14px 0">No company the site follows matches.</p>';
    var keys = Object.keys(missing).filter(function (x) { return P.files[x] && !data[x]; });
    if (keys.length) { var left = keys.length; keys.forEach(function (x) { load(x, function () { if (--left === 0 && tab === "trade") renderList(); }); }); }
  }
  if ($("uni")) $("uni").addEventListener("scroll", function () {
    var u = this;
    if (u.scrollTop + u.clientHeight < u.scrollHeight - 400 || u.querySelectorAll("button").length < listN) return;
    var y = u.scrollTop; listN += 80; renderList(); u.scrollTop = y;
  }, { passive: true });
  function amount() { var p = parseFloat($("size").value); return isFinite(p) && p > 0 ? Math.round(p / 100 * value() / 100) * 100 : 0; }
  function renderTicket() {
    var c = by[sel];
    $("tkNone").hidden = !!c; $("tk").hidden = !c;
    if (!c) return;
    pick = c;
    ready(function () {
      if (sel !== c.s) return;
      var k = today(), l = lot(c.s), a0 = k - 126, v = [], months = [];
      for (var d = a0; d <= k; d++) { v.push(ret(c, a0, d)); months.push(axisIso(Math.max(d, 0)).slice(0, 7)); }
      var up = v[v.length - 1] >= 0;
      $("tkLogo").innerHTML = logo(c.s); $("tkName").textContent = c.n; $("tkMeta").textContent = c.s + " · " + (c.k || c.c);
      $("tkPx").innerHTML = mvp(day(c, k), 2) + "<small>at its last close, in US dollars · " + signed(v[v.length - 1] * 100, 1, "%") + " in six months</small>";
      chart($("cvD"), { n: v.length - 1, series: [{ v: v, c: up ? UP : DOWN, w: 2.2, fill: up ? "rgba(31,210,122,.28)" : "rgba(255,75,82,.28)" }], month: function (i) { return months[i]; } });
      var busy = F.orders.some(function (o) { return o.s === c.s; });
      $("tkHave").innerHTML = l ? "You are " + (l.v > 0 ? "long " : "short ") + money(Math.abs(l.v)) + ", " + pct(Math.abs(l.v) / value(), 1) + " of the fund, " + mv(money(l.v - l.cost, true)) + " since " + dayLabel(l.opened) + "." +
        (busy ? " An order is waiting for it." : ' <button type="button" class="yf-lnk" data-trim="' + esc(c.s) + '">' + (l.v > 0 ? "Sell half" : "Cover half") + '</button><button type="button" class="yf-lnk" data-close="' + esc(c.s) + '">Close it</button>') : "You hold none of it.";
      all("[data-side]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-side") === side ? "true" : "false"); });
      var trig = $("trig").value, a = amount(), sign = side === "buy" ? 1 : -1, V = value(), after = ((l ? l.v : 0) + sign * a) / V;
      $("byRow").hidden = !trig;
      var L = limits(c.s, sign * a), bad = L.filter(function (x) { return x[1] > x[2] + 1e-9; });
      $("sum").innerHTML = "<dt>Order</dt><dd>" + (a ? money(a) : DASH) + "</dd><dt>Position after</dt><dd>" + (Math.abs(after) < 5e-4 ? "none" : (after > 0 ? "Long " : "Short ") + pct(Math.abs(after), 1) + " of the fund") + "</dd><dt>Gross exposure after</dt><dd>" + pct(L[0][1], 0) + "</dd>";
      $("warn").className = "yf-warn" + (bad.length ? "" : " yf-ok");
      $("warn").textContent = !a ? "" : bad.length ? "Over your own limit: " + bad.map(function (x) { return x[0].toLowerCase() + ", " + x[3].replace(/<[^>]+>/g, "") + " (" + x[4] + ")"; }).join("; ") + ". You can still place it." : "Within your limits.";
      var go = $("go");
      go.className = "yf-btn " + (side === "buy" ? "yf-btn--buy" : "yf-btn--sell");
      go.textContent = (side === "buy" ? "Buy " : "Short ") + c.s + (a ? ", " + money(a) : "");
    });
  }
  function place() {
    var c = by[sel];
    if (!c) return;
    var a = amount(), sign = side === "buy" ? 1 : -1, l = lot(c.s), trig = $("trig").value, byp = parseFloat($("by").value) / 100;
    if (a < MIN_TRADE) { say("The smallest trade is " + money(MIN_TRADE) + "."); $("size").focus(); return; }
    if (l && l.v * sign < 0) { say("The fund is " + (l.v > 0 ? "long" : "short") + " " + c.n + ". Close that position first."); return; }
    if (F.orders.some(function (o) { return o.s === c.s; })) { say("There is already an order waiting for " + c.n + ". Cancel it to place another."); return; }
    if (F.lots.length + F.orders.length >= MAX_LINES) { say("Up to " + MAX_LINES + " positions and orders. Close one to add another."); return; }
    if (trig && !(byp > 0 && byp < 0.9)) { say("Say by how much it must " + (trig === "fall" ? "fall" : "rise") + ", in per cent."); $("by").focus(); return; }
    var e = exposure();
    if (e.g + a / e.V > P.gross + 1e-9) { say("That would take gross exposure to " + pct(e.g + a / e.V, 0) + ". A fund may not pass " + pct(P.gross, 0) + "."); return; }
    var sl = parseFloat($("sl").value) / 100, tp = parseFloat($("tp").value) / 100, th = $("th").value.trim().slice(0, 160);
    ready(function () {
      var li = lastIdx(own(c));
      F.orders.push({ s: c.s, side: side, amt: a, after: li >= 0 ? axisIso(li) : F.d, trig: trig, by: trig ? byp : 0, acc: 0, sl: sl > 0 && sl < 1 ? sl : 0, tp: tp > 0 ? tp : 0, th: th });
      write();
      $("sl").value = ""; $("tp").value = ""; $("th").value = "";
      go("book");
      say((side === "buy" ? "Buy " : "Short ") + c.n + ", " + money(a) + ": placed. " + (trig ? "It waits until " + c.n + " has " + (trig === "fall" ? "fallen " : "risen ") + pct(byp, 1) + "." : "It is filled at " + c.n + "'s next close.") + (stored ? "" : " This browser is not saving the fund."));
    });
  }

  /* Set-up and the tear sheet ---------------------------------------------------------- */

  var FEES = [[2, 20], [1, 10], [0.75, 0], [0, 0]];
  function setup() {
    var d = $("dlg"), lim = cfg().lim;
    function fld(id, label, v) { return '<div class="yf-fld"><label for="yf-' + id + '">' + label + '</label><input type="text" inputmode="decimal" id="yf-' + id + '" value="' + v + '"></div>'; }
    d.innerHTML = '<div class="yf-box" role="dialog" aria-modal="true" aria-labelledby="yf-su"><h3 id="yf-su">Fund set-up</h3><p>Its name, the fees its figures can be shown after, and the limits you hold yourself to. A limit does not block a trade: the ticket and the Overview tell you when one is passed.</p>' +
      '<div class="yf-fld"><label for="yf-nm">Name</label><input type="text" id="yf-nm" maxlength="40" value="' + esc(F.name) + '"></div>' +
      '<div class="yf-fld"><label for="yf-fee">Fees shown</label><select id="yf-fee">' + FEES.map(function (f, i) { return '<option value="' + i + '">' + (f[0] ? f[0] + "% a year" + (f[1] ? " and " + f[1] + "% of gains" : ", no share of gains") : "None") + "</option>"; }).join("") + "</select></div>" +
      '<div class="yf-two">' + fld("lp", "Largest position, %", Math.round(lim.pos * 100)) + fld("ls", "Largest sector, %", Math.round(lim.sec * 100)) + "</div>" +
      '<div class="yf-two">' + fld("lg", "Gross exposure, %", Math.round(lim.gross * 100)) + fld("ln", "Net exposure, ± %", Math.round(lim.net * 100)) + "</div>" +
      '<div class="yf-acts"><button type="button" class="yf-lnk" data-dlg="x">Cancel</button><button type="button" class="yf-btn" data-dlg="save">Save</button></div></div>';
    d.hidden = false;
    var cur = 0; FEES.forEach(function (f, i) { if (f[0] === cfg().fee[0] && f[1] === cfg().fee[1]) cur = i; });
    document.getElementById("yf-fee").value = cur;
    document.getElementById("yf-nm").focus();
  }
  function saveSetup() {
    function v(id, lo, hi, was) { var x = parseFloat(document.getElementById("yf-" + id).value) / 100; return isFinite(x) && x >= lo && x <= hi ? x : was; }
    var lim = cfg().lim;
    F.name = document.getElementById("yf-nm").value.trim().slice(0, 40) || F.name;
    F.cfg = { fee: FEES[+document.getElementById("yf-fee").value] || FEES[0], lim: { pos: v("lp", 0.01, 1, lim.pos), sec: v("ls", 0.01, 2, lim.sec), gross: v("lg", 0.1, P.gross, lim.gross), net: v("ln", 0.05, P.gross, lim.net) } };
    write(); $("dlg").hidden = true; render();
  }
  function sheet() {
    var b = figures(false), a = figures(true), e = exposure(), V = e.V, top = F.lots.slice().sort(function (x, y) { return Math.abs(y.v) - Math.abs(x.v); }), sec = {};
    F.lots.forEach(function (l) { var k = sectorOf(l.s); sec[k] = (sec[k] || 0) + l.v / V; });
    function r3(n, x, y) { return "<tr><td>" + n + '</td><td class="yf-rt">' + x + '</td><td class="yf-rt">' + y + "</td></tr>"; }
    function r2(n, x) { return "<tr><td>" + n + '</td><td class="yf-rt">' + x + "</td></tr>"; }
    var d = $("dlg");
    d.innerHTML = '<div class="yf-sheet" role="dialog" aria-modal="true" aria-labelledby="yf-sh"><header><div class="yf-mk"><img src="' + BASE + 'assets/andra-mark-dark.png" alt=""><span>ANDRA MARKETS</span></div><div class="yf-acts"><span class="yf-mut" style="font-size:.8125rem">Paper fund · ' + dayLabel(F.d) +
      '</span><button type="button" class="yf-lnk" data-dlg="print">Print</button><button type="button" class="yf-lnk" data-dlg="x">Close</button></div></header>' +
      '<h3 id="yf-sh">' + esc(F.name) + '</h3><p class="yf-sub">A paper long-short equity fund run on Andra Markets since ' + dayLabel(F.started) + " with " + money(F.navs[0][1]) + " of paper money. Not a real fund: nothing here can be invested in.</p>" +
      '<dl class="yf-big4"><div><dt>Value</dt><dd>' + money(V) + "</dd></div><div><dt>Return since the start</dt><dd>" + (b.n ? mvp(b.tot) : DASH) + "</dd></div><div><dt>S&amp;P 500, same days</dt><dd>" + (b.n ? mvp(b.sp) : DASH) + "</dd></div><div><dt>Deepest fall</dt><dd>" + (b.n ? mvp(b.dd) : DASH) + "</dd></div></dl>" +
      '<div class="yf-grid"><div><h4>Return since the start: the fund in white, the S&amp;P 500 in blue</h4><div class="yf-plot"><canvas data-yf="cvS"></canvas></div><h4>Figures</h4><table><thead><tr><th></th><th class="yf-rt">Before fees</th><th class="yf-rt">After ' + cfg().fee[0] + "% and " + cfg().fee[1] + "%</th></tr></thead><tbody>" +
      r3("Return", b.n ? mvp(b.tot) : DASH, a.n ? mvp(a.tot) : DASH) + r3("A year, at this rate", b.ok ? mvp(b.ann) : DASH, a.ok ? mvp(a.ann) : DASH) + r3("Volatility", b.ok ? pct(b.vol, 1) : DASH, a.ok ? pct(a.vol, 1) : DASH) +
      r3("Sharpe ratio", b.sharpe == null ? DASH : num(b.sharpe, 2), a.sharpe == null ? DASH : num(a.sharpe, 2)) + r3("Beta to the S&amp;P 500", b.beta == null ? DASH : num(b.beta, 2), a.beta == null ? DASH : num(a.beta, 2)) + "</tbody></table></div>" +
      "<div><h4>Largest positions</h4><table><tbody>" + (top.slice(0, 8).map(function (l) { return r2(esc(nameOf(l.s)), pct(l.v / V, 1, true)); }).join("") || r2("None yet", "")) + "</tbody></table><h4>Exposure</h4><table><tbody>" + r2("Long", pct(e.l, 0)) + r2("Short", pct(e.s, 0)) + r2("Gross / net", pct(e.g, 0) + " / " + pct(e.n, 0, true)) +
      "</tbody></table><h4>Net by sector</h4><table><tbody>" + (Object.keys(sec).sort(function (x, y) { return sec[y] - sec[x]; }).map(function (k) { return r2(esc(k), pct(sec[k], 0, true)); }).join("") || r2("None yet", "")) + "</tbody></table></div></div>" +
      "<footer>Paper money: a simulator on Andra Markets, not a fund, not an offer and not a recommendation. Positions are marked at daily closes from Yahoo Finance; orders fill at the next close with no dealing costs. The results of a paper portfolio say nothing about real ones.</footer></div>";
    d.hidden = false;
    if (b.n) {
      var sv = [{ v: b.N.map(function (x) { return x / b.N[0] - 1; }), c: "#ffffff", w: 2, fill: "rgba(255,255,255,.14)" }, { v: F.navs.map(function (r) { return r[2] / 100 - 1; }), c: BLUE, w: 1.6 }];
      chart($("cvS"), { n: b.n, series: sv, month: function (i) { return F.navs[i][0].slice(0, 7); } });
    }
  }

  /* The page ------------------------------------------------------------------------------ */

  function render() {
    var has = !!F;
    $("new").hidden = has; $("run").hidden = !has;
    if (!has) return;
    renderTop();
    if (tab === "overview") renderOverview();
    else if (tab === "trade") { renderList(); renderTicket(); }
    else if (tab === "book") renderBook();
    else renderAnalysis();
  }
  function go(t) {
    tab = t;
    all("[data-pg]").forEach(function (x) { x.hidden = x.getAttribute("data-pg") !== t; });
    all("[data-tab]").forEach(function (x) { x.setAttribute("aria-selected", x.getAttribute("data-tab") === t ? "true" : "false"); });
    render();
  }
  function openTrade(sym) { if (by[sym]) sel = sym; go("trade"); }
  function queue(sym, kind2) {
    var l = lot(sym), c = by[sym];
    if (!l) return;
    if (!c) { close(l, F.d, kind2 === "trim" ? 0.5 : 1, ""); write(); render(); say(nameOf(sym) + " has no more prices: closed at its last value."); return; }
    F.orders = F.orders.filter(function (x) { return x.s !== sym; });
    pick = c;
    ready(function () {
      var li = lastIdx(own(c));
      F.orders.push({ s: sym, side: kind2, amt: 0, after: li >= 0 ? axisIso(li) : F.d });
      write(); go("book");
      say((kind2 === "trim" ? "Half of " : "Close ") + c.n + ": placed. It is filled at " + c.n + "'s next close.");
    });
  }
  var armed = false;
  page.addEventListener("click", function (e) {
    var t = e.target.closest("[data-tab],[data-mkt],[data-sym],[data-trim],[data-close],[data-cancel],[data-range],[data-fee],[data-hm],[data-side],[data-act],[data-dlg]");
    if (!t) return;
    function a(n) { return t.getAttribute(n); }
    if (a("data-act") !== "reset") armed = false;
    if (a("data-tab")) go(a("data-tab"));
    else if (a("data-trim")) queue(a("data-trim"), "trim");
    else if (a("data-close")) queue(a("data-close"), "close");
    else if (a("data-sym")) { if (tab === "trade") { sel = a("data-sym"); render(); } else openTrade(a("data-sym")); }
    else if (a("data-cancel")) { F.orders.splice(+a("data-cancel"), 1); write(); render(); say("Order cancelled."); }
    else if (a("data-range") != null) { range = +a("data-range"); all("[data-range]").forEach(function (b) { b.setAttribute("aria-pressed", b === t ? "true" : "false"); }); drawFund(null); }
    else if (a("data-fee") != null) { fees = a("data-fee") === "1"; all("[data-fee]").forEach(function (b) { b.setAttribute("aria-pressed", b === t ? "true" : "false"); }); render(); }
    else if (a("data-mkt")) { listMkt = a("data-mkt"); listN = 60; all("[data-mkt]").forEach(function (b) { b.setAttribute("aria-pressed", b === t ? "true" : "false"); }); renderList(); $("uni").scrollTop = 0; }
    else if (a("data-hm")) { hm = a("data-hm"); all("[data-hm]").forEach(function (b) { b.setAttribute("aria-pressed", b === t ? "true" : "false"); }); heat(); }
    else if (a("data-side")) { side = a("data-side"); renderTicket(); }
    else if (a("data-dlg")) { if (a("data-dlg") === "save") saveSetup(); else if (a("data-dlg") === "print") window.print(); else $("dlg").hidden = true; }
    else if (a("data-act") === "trade") openTrade(sel);
    else if (a("data-act") === "place") place();
    else if (a("data-act") === "setup") setup();
    else if (a("data-act") === "sheet") sheet();
    else if (a("data-act") === "export") exportCopy();
    else if (a("data-act") === "import") fileIn.click();
    else if (a("data-act") === "reset") {
      if (!armed) { armed = true; say("This deletes " + F.name + " and its whole record from this browser. Press Start a new fund again to confirm."); return; }
      armed = false; F = null; store.clear(); go("overview");
    }
  });
  page.addEventListener("input", function (e) {
    var t = e.target, th = t.getAttribute("data-th");
    if (th) { var l = lot(th); if (l) { l.th = t.value.slice(0, 160); write(); } }
    else if (t === $("find")) { listTerm = t.value.trim(); listN = 60; renderList(); $("uni").scrollTop = 0; }
    else if (t.closest('[data-yf="tk"]')) renderTicket();
  });
  page.addEventListener("change", function (e) { if (e.target === $("trig")) renderTicket(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("dlg").hidden) $("dlg").hidden = true; });
  $("dlg").addEventListener("click", function (e) { if (e.target === $("dlg")) $("dlg").hidden = true; });
  $("plot").addEventListener("pointermove", function (e) {
    if (!geo) return;
    var x = e.clientX - $("plot").getBoundingClientRect().left;
    drawFund(x > geo.pw ? null : Math.max(0, Math.min(geo.n, Math.round(x / geo.pw * geo.n))));
  });
  $("plot").addEventListener("pointerleave", function () { drawFund(null); });

  function exportCopy() {
    var name = "andra-markets-fund-" + F.d + ".json";
    var blob = new Blob([JSON.stringify({ fund: "Andra Markets paper fund", exported: F.d, ledger: F }, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.hidden = true;
    document.body.appendChild(a); a.click();
    window.setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    say("A copy of " + F.name + " is saved as " + name + " in your downloads.");
  }
  fileIn.addEventListener("change", function () {
    var file = fileIn.files && fileIn.files[0];
    if (!file) return;
    var r = new FileReader();
    r.onload = function () {
      fileIn.value = "";
      var f = null;
      try { f = tidy((JSON.parse(String(r.result)) || {}).ledger); } catch (e) { f = null; }
      if (!f) { say("That file is not a copy of a fund."); return; }
      F = f; write();
      ready(function () { roll(); render(); say("Imported " + F.name + "." + (stored ? "" : " This browser is not saving it.")); });
    };
    r.onerror = function () { fileIn.value = ""; say("That file could not be read."); };
    r.readAsText(file);
  });
  $("newform").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("newname").value.trim().slice(0, 40) || "Your fund";
    ready(function () {
      var d = axisIso(lastIdx(series("us", P.bench)));
      F = tidy({ v: 1, name: name, started: d, d: d, cash: P.start, lots: [], orders: [], navs: [[d, P.start, 100, 100]], log: [], gain: { l: 0, s: 0 } });
      write(); go("overview");
      say(name + " has started with " + money(P.start) + "." + (stored ? "" : " This browser is not saving it: it will be gone when you leave the page."));
    });
  });
  var lastW = 0;
  window.addEventListener("resize", function () { var w = page.clientWidth; if (w !== lastW) { lastW = w; if (F) render(); } });

  $("root").hidden = false;
  F = read();
  if (F) ready(function () { roll(); render(); });
  else render();
})();
