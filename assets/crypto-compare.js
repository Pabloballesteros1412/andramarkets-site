/* Crypto: Compare (crypto/compare/; owner-approved sketch, 5 Dec 2026, docs/proposals/crypto-live.html: "las 100 y 4 a
   la vez", and the chart to export). Up to four of the hundred largest coins from the same day: a line each (no gold:
   the first white and thick, the others white or grey, thin, dashed and dotted), the change since the first day or the
   price on a ratio scale, a read-out of any day under the pointer or the arrow keys, and two tables: change, volatility
   and deepest fall; the correlation of daily moves. Red and green only on a signed change. Each coin's closes are
   fetched when it is chosen (data/<id>.json). The chart exports as PNG and SVG with its title, key, date and source,
   its data as CSV, and a link that opens the same coins and range (?c=bitcoin,ethereum&r=1Y&s=chg). */
(function () {
  "use strict";
  var src = document.getElementById("cp-data"), app = document.querySelector(".cp-app");
  if (!src || !app) return;
  var D; try { D = JSON.parse(src.textContent); } catch (e) { return; }
  var $ = function (s) { return app.querySelector(s); };
  var MIN = "−", DAY = 864e5, MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
  var INK = "#f2f3f3", INK2 = "#a3a8aa", INK3 = "#74797c", UP = "#1fd27a", DOWN = "#ff4b52";
  var STYLE = [{ c: INK, w: 2.8, d: [] }, { c: INK2, w: 1.5, d: [] }, { c: INK, w: 1.4, d: [7, 5] }, { c: INK2, w: 1.6, d: [1.5, 4] }];
  var RANGES = { "1M": 30, "3M": 91, "1Y": 365, "3Y": 1095, "5Y": 1826, "Max": 1e9 };
  var byId = {}; D.coins.forEach(function (c) { byId[c.id] = c; });
  var cache = {};
  var today = Date.parse(D.today);

  // what the page opens on: the link's coins and range, else Bitcoin and Ethereum over a year
  var q = new URLSearchParams(location.search);
  var st = {
    picks: (q.get("c") || "").split(",").filter(function (id, i, a) { return byId[id] && a.indexOf(id) === i; }).slice(0, D.max),
    range: RANGES[q.get("r")] ? q.get("r") : "1Y", show: q.get("s") === "px" ? "px" : "chg", at: null
  };
  if (!st.picks.length) st.picks = D.open.slice();
  var S = [], A = 0, cut = false;

  function fmtD(t) { var d = new Date(t); return d.getUTCDate() + " " + MON[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
  function sgn(x, d) { d = d == null ? 1 : d; var n = +x.toFixed(d); return (n > 0 ? "+" : n < 0 ? MIN : "") + Math.abs(n).toFixed(d); }
  function cls(x) { var n = +x.toFixed(1); return n > 0 ? "up" : n < 0 ? "down" : ""; }
  function colour(x) { var n = +x.toFixed(1); return n > 0 ? UP : n < 0 ? DOWN : INK2; }
  function money(v) { return v >= 1000 ? "$" + Math.round(v).toLocaleString("en-US") : v >= 1 ? "$" + v.toFixed(2) : v >= 0.01 ? "$" + v.toFixed(4) : "$" + v.toPrecision(3); }
  function pct(v) { return (+v.toFixed(1) >= 1000 ? sgn(v, 0) : sgn(v)) + "%"; }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function dashOf(y) { return y.d.length ? (y.d[0] < 2 ? "dotted" : "dashed") : "solid"; }

  function load(id) {
    if (cache[id]) return Promise.resolve(cache[id]);
    return fetch((document.body.getAttribute("data-base") || "../../") + "crypto/compare/data/" + id + ".json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { cache[id] = { t0: Date.parse(j.s), p: j.p }; return cache[id]; });
  }

  // the window: the range back from today, but never before the first day every chosen coin has a price
  function build() {
    var want = today - Math.min(RANGES[st.range], 1e5) * DAY, first = -Infinity;
    st.picks.forEach(function (id) { first = Math.max(first, cache[id].t0); });
    A = Math.max(want, first); cut = first > want;
    S = st.picks.map(function (id) {
      var r = cache[id], i0 = Math.round((A - r.t0) / DAY), p = r.p.slice(Math.max(0, i0));
      return { id: id, name: byId[id].n, sym: byId[id].s, p: p, chg: p.map(function (v) { return (v / p[0] - 1) * 100; }) };
    });
    var n = Math.min.apply(null, S.map(function (x) { return x.p.length; }));
    S.forEach(function (x) { x.p = x.p.slice(0, n); x.chg = x.chg.slice(0, n); });
  }
  function stats() {
    return S.map(function (x) {
      var r = [], pk = x.p[0], dd = 0;
      for (var i = 1; i < x.p.length; i++) { if (x.p[i] > 0 && x.p[i - 1] > 0) r.push(Math.log(x.p[i] / x.p[i - 1])); pk = Math.max(pk, x.p[i]); dd = Math.min(dd, x.p[i] / pk - 1); }
      var m = r.reduce(function (a, b) { return a + b; }, 0) / (r.length || 1);
      var sd = r.length > 1 ? Math.sqrt(r.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / (r.length - 1)) : 0;
      return { ret: x.chg[x.chg.length - 1], vol: sd * Math.sqrt(365) * 100, dd: dd * 100, r: r };
    });
  }
  function corr(a, b) {
    var n = Math.min(a.length, b.length), ma = 0, mb = 0, i; if (n < 3) return null;
    for (i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
    var c = 0, va = 0, vb = 0; for (i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) * (a[i] - ma); vb += (b[i] - mb) * (b[i] - mb); }
    return va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : null;
  }

  // ---- the picker
  function renderPick() {
    var full = st.picks.length >= D.max;
    var h = st.picks.map(function (id, i) {
      var y = STYLE[i];
      return '<span class="cp-slot"><i style="border-top:' + Math.max(2, Math.round(y.w)) + "px " + dashOf(y) + " " + y.c + '"></i>' + esc(byId[id].n) +
        ' <span class="cp-sym">' + esc(byId[id].s) + '</span><button type="button" data-rm="' + id + '" aria-label="Remove ' + esc(byId[id].n) + '"' + (st.picks.length < 2 ? " disabled" : "") + ">&times;</button></span>";
    }).join("");
    h += '<span class="cp-add"><input type="text" role="combobox" aria-expanded="false" aria-controls="cp-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" aria-label="Add a coin"' +
      ' placeholder="' + (full ? "Four at most" : "Add a coin: name or symbol") + '"' + (full ? " disabled" : "") + '><ul id="cp-list" role="listbox" hidden></ul></span>';
    var box = $(".cp-pick"); box.innerHTML = h;
    var inp = box.querySelector("input"), list = box.querySelector("ul"), act = 0, items = [];
    function show() {
      var t = inp.value.trim().toLowerCase();
      items = D.coins.filter(function (c) { return st.picks.indexOf(c.id) < 0 && (!t || c.n.toLowerCase().indexOf(t) >= 0 || c.s.toLowerCase().indexOf(t) === 0); }).slice(0, 8);
      act = 0; list.hidden = !items.length; inp.setAttribute("aria-expanded", String(!!items.length));
      list.innerHTML = items.map(function (c, i) { return '<li role="option" id="cp-o' + i + '" aria-selected="' + (i === act) + '" data-id="' + c.id + '">' + esc(c.n) + "<small>" + esc(c.s) + "</small></li>"; }).join("");
      if (items.length) inp.setAttribute("aria-activedescendant", "cp-o0"); else inp.removeAttribute("aria-activedescendant");
    }
    function choose(id) { st.picks.push(id); refresh(true); }
    inp.addEventListener("focus", show); inp.addEventListener("input", show);
    inp.addEventListener("blur", function () { setTimeout(function () { list.hidden = true; inp.setAttribute("aria-expanded", "false"); }, 150); });
    inp.addEventListener("keydown", function (e) {
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length) {
        e.preventDefault(); act = (act + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        [].forEach.call(list.children, function (li, i) { li.setAttribute("aria-selected", String(i === act)); });
        inp.setAttribute("aria-activedescendant", "cp-o" + act);
      } else if (e.key === "Enter" && items[act]) { e.preventDefault(); choose(items[act].id); }
      else if (e.key === "Escape") { list.hidden = true; inp.setAttribute("aria-expanded", "false"); }
    });
    list.addEventListener("mousedown", function (e) { var li = e.target.closest("li"); if (li) { e.preventDefault(); choose(li.getAttribute("data-id")); } });
    [].forEach.call(box.querySelectorAll("[data-rm]"), function (b) {
      b.addEventListener("click", function () { st.picks.splice(st.picks.indexOf(b.getAttribute("data-rm")), 1); refresh(false); });
    });
  }

  // ---- drawing, shared by the screen and the image
  function geometry(w, h, pad) {
    var log = st.show === "px", lo = Infinity, hi = -Infinity;
    S.forEach(function (x) { (log ? x.p : x.chg).forEach(function (v) { if (log && !(v > 0)) return; var u = log ? Math.log10(v) : v; if (u < lo) lo = u; if (u > hi) hi = u; }); });
    var sp = (hi - lo) || 1; lo -= sp * 0.06; hi += sp * 0.06;
    var n = S[0].p.length;
    return { n: n, log: log, lo: lo, hi: hi,
      x: function (i) { return pad.l + i / Math.max(1, n - 1) * (w - pad.l - pad.r); },
      y: function (v) { return pad.t + (hi - (log ? Math.log10(Math.max(v, 1e-12)) : v)) / (hi - lo) * (h - pad.t - pad.b); } };
  }
  function ticks(G) {
    var out = [];
    if (G.log) {
      for (var e = Math.floor(G.lo); e <= Math.ceil(G.hi); e++) [1, 2, 5].forEach(function (m) { var v = m * Math.pow(10, e), l = Math.log10(v); if (l >= G.lo && l <= G.hi) out.push([v, money(v)]); });
      // more than eight: keep the powers of ten alone
      if (out.length > 8) out = out.filter(function (t) { var m = Math.log10(t[0]); return Math.abs(m - Math.round(m)) < 1e-9; });
    } else {
      var raw = (G.hi - G.lo) / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(function (k) { return k * mag; }).filter(function (k) { return k >= raw; })[0];
      for (var v = Math.ceil(G.lo / step) * step; v <= G.hi; v += step) { var r = Math.round(v * 1e6) / 1e6; out.push([r, (r > 0 ? "+" : r < 0 ? MIN : "") + Math.abs(r).toLocaleString("en-US") + "%"]); }
    }
    return out;
  }
  function value(x, i) { return st.show === "px" ? x.p[i] : x.chg[i]; }
  function labelYs(G, gap) {
    var ys = S.map(function (x, i) { return { i: i, y: G.y(value(x, G.n - 1)) }; }).sort(function (a, b) { return a.y - b.y; });
    for (var k = 1; k < ys.length; k++) if (ys[k].y - ys[k - 1].y < gap) ys[k].y = ys[k - 1].y + gap;
    var o = []; ys.forEach(function (e) { o[e.i] = e.y; }); return o;
  }
  function dateTicks(G, w) {
    var nt = w < 600 ? 2 : 4, out = [];
    for (var k = 0; k <= nt; k++) { var i = Math.round(k / nt * (G.n - 1)), d = new Date(A + i * DAY);
      out.push([i, G.n < 120 ? d.getUTCDate() + " " + MON[d.getUTCMonth()] : MON[d.getUTCMonth()] + " " + d.getUTCFullYear(), k === 0 ? "left" : k === nt ? "right" : "center"]); }
    return out;
  }
  function paint(g, w, h, pad, k) {
    var G = geometry(w, h, pad);
    g.font = 12 * k + "px " + FONT; g.textBaseline = "middle"; g.lineWidth = k;
    ticks(G).forEach(function (t) {
      var y = G.y(t[0]), zero = !G.log && t[0] === 0;
      g.strokeStyle = zero ? "rgba(242,243,243,.35)" : "rgba(242,243,243,.08)"; g.setLineDash(zero ? [4 * k, 4 * k] : []);
      g.beginPath(); g.moveTo(pad.l, y); g.lineTo(w - pad.r, y); g.stroke(); g.setLineDash([]);
      g.fillStyle = INK3; g.textAlign = "right"; g.fillText(t[1], pad.l - 10 * k, y);
    });
    g.fillStyle = INK3; dateTicks(G, w / k).forEach(function (t) { g.textAlign = t[2]; g.fillText(t[1], G.x(t[0]), h - pad.b + 20 * k); });
    S.slice().reverse().forEach(function (x) {
      var y = STYLE[S.indexOf(x)];
      g.beginPath(); for (var i = 0; i < G.n; i++) { var yy = G.y(value(x, i)); i ? g.lineTo(G.x(i), yy) : g.moveTo(G.x(i), yy); }
      g.setLineDash(y.d.map(function (z) { return z * k; })); g.lineJoin = "round"; g.lineCap = "round"; g.strokeStyle = y.c; g.lineWidth = y.w * k; g.stroke(); g.setLineDash([]);
    });
    var ly = labelYs(G, 34 * k);
    S.forEach(function (x, i) {
      var last = value(x, G.n - 1), ch = x.chg[G.n - 1];
      g.fillStyle = STYLE[i].c; g.beginPath(); g.arc(G.x(G.n - 1), G.y(last), 3 * k, 0, 7); g.fill();
      g.textAlign = "left"; g.fillStyle = INK; g.font = "500 " + 13 * k + "px " + FONT; g.fillText(x.name, w - pad.r + 12 * k, ly[i] - 8 * k);
      g.font = 13 * k + "px " + FONT; g.fillStyle = st.show === "px" ? INK2 : colour(ch); g.fillText(st.show === "px" ? money(last) : pct(ch), w - pad.r + 12 * k, ly[i] + 9 * k);
    });
    return G;
  }

  var cv = $(".cp-plot canvas"), G = null, PAD = null;
  function drawScreen() {
    if (!S.length) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    var g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    PAD = { l: w < 600 ? 54 : 64, r: w < 600 ? 92 : 128, t: 14, b: 34 };
    G = paint(g, w, h, PAD, 1);
    if (st.at != null) {
      var x = G.x(st.at); g.strokeStyle = "rgba(242,243,243,.4)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, PAD.t); g.lineTo(x, h - PAD.b); g.stroke();
      S.forEach(function (s, i) { g.fillStyle = STYLE[i].c; g.beginPath(); g.arc(x, G.y(value(s, st.at)), 3.5, 0, 7); g.fill(); });
    }
    var i = st.at == null ? G.n - 1 : st.at;
    $(".cp-read").innerHTML = "<b>" + fmtD(A + i * DAY) + "</b> · " + S.map(function (s) { var c = s.chg[i]; return esc(s.name) + " " + money(s.p[i]) + ' <span class="' + cls(c) + '">' + pct(c) + "</span>"; }).join(" · ");
  }
  function renderTables() {
    var T = stats();
    $(".cp-stats").innerHTML = '<thead><tr><th scope="col">Coin</th><th scope="col">Change</th><th scope="col">Volatility</th><th scope="col">Deepest fall</th></tr></thead><tbody>' +
      S.map(function (s, i) { var y = STYLE[i]; return '<tr><th scope="row"><i class="cp-key" style="border-top:2px ' + dashOf(y) + " " + y.c + '"></i>' + esc(s.name) + '</th><td class="' + cls(T[i].ret) + '">' + pct(T[i].ret) +
        "</td><td>" + T[i].vol.toFixed(0) + '%</td><td class="' + cls(T[i].dd) + '">' + pct(T[i].dd) + "</td></tr>"; }).join("") + "</tbody>";
    $(".cp-corr").innerHTML = S.length < 2 ? "<tbody><tr><td>Add a second coin.</td></tr></tbody>" :
      '<thead><tr><th scope="col"><span class="visually-hidden">Coin</span></th>' + S.slice(1).map(function (s) { return '<th scope="col">' + esc(s.sym) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      S.slice(0, -1).map(function (a, i) { return '<tr><th scope="row">' + esc(a.sym) + "</th>" + S.slice(1).map(function (b, j) { if (j + 1 <= i) return "<td></td>"; var r = corr(T[i].r, T[j + 1].r); return "<td>" + (r == null ? "n/a" : (+r.toFixed(2) < 0 ? MIN : "") + Math.abs(+r.toFixed(2)).toFixed(2)) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody>";
    var n = S[0].p.length;
    $(".cp-period").textContent = (cut ? "The range starts on " + fmtD(A) + ", the first day all " + S.length + " coins have a price. " : "From " + fmtD(A) + " to " + fmtD(A + (n - 1) * DAY) + ". ") +
      "Coin Metrics and CoinGecko, daily closes in US dollars; CoinGecko for today, " + D.when + ". Past moves promise nothing; not investment advice.";
  }
  function query() { return "?c=" + st.picks.join(",") + "&r=" + st.range + (st.show === "px" ? "&s=px" : ""); }
  function refresh(focusAdd) {
    renderPick();
    app.setAttribute("aria-busy", "true");
    Promise.all(st.picks.map(load)).then(function () {
      build(); st.at = null; renderTables(); drawScreen(); app.removeAttribute("aria-busy");
      if (history.replaceState) history.replaceState(null, "", query());
      if (focusAdd) { var i = app.querySelector(".cp-add input"); if (i && !i.disabled) i.focus(); }
    }, function () { app.removeAttribute("aria-busy"); toast("A coin's prices did not load. Try again."); });
  }

  // ---- range and show
  function chips(attr, key) {
    [].forEach.call(app.querySelectorAll("[" + attr + "]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute(attr) === st[key]));
      b.addEventListener("click", function () {
        st[key] = b.getAttribute(attr);
        [].forEach.call(app.querySelectorAll("[" + attr + "]"), function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        refresh(false);
      });
    });
  }
  chips("data-range", "range"); chips("data-show", "show");

  // ---- reading a day
  function at(clientX) { var r = cv.getBoundingClientRect(), x = clientX - r.left; return Math.max(0, Math.min(G.n - 1, Math.round((x - PAD.l) / (r.width - PAD.l - PAD.r) * (G.n - 1)))); }
  cv.addEventListener("pointermove", function (e) { if (!G) return; st.at = at(e.clientX); drawScreen(); });
  cv.addEventListener("pointerleave", function () { if (document.activeElement === cv) return; st.at = null; drawScreen(); });
  cv.addEventListener("blur", function () { st.at = null; drawScreen(); });
  cv.addEventListener("keydown", function (e) {
    var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d || !G) return; e.preventDefault();
    st.at = Math.max(0, Math.min(G.n - 1, (st.at == null ? G.n - 1 : st.at) + d * (e.shiftKey ? 30 : 1))); drawScreen();
  });
  if ("ResizeObserver" in window) new ResizeObserver(function () { drawScreen(); }).observe(cv);
  else window.addEventListener("resize", drawScreen);

  // ---- export
  var expB = $(".cp-exp__b"), expM = $(".cp-exp__m");
  function closeMenu() { expM.hidden = true; expB.setAttribute("aria-expanded", "false"); }
  expB.addEventListener("click", function () { expM.hidden = !expM.hidden; expB.setAttribute("aria-expanded", String(!expM.hidden)); if (!expM.hidden) expM.querySelector("button").focus(); });
  document.addEventListener("click", function (e) { if (!e.target.closest(".cp-exp")) closeMenu(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !expM.hidden) { closeMenu(); expB.focus(); } });
  expM.addEventListener("click", function (e) { var b = e.target.closest("[data-x]"); if (!b) return; closeMenu(); ({ png: png, svg: svg, csv: csv, link: link })[b.getAttribute("data-x")](); });

  var toastWait;
  function toast(t) { var el = $(".cp-toast"); el.textContent = t; el.hidden = false; clearTimeout(toastWait); toastWait = setTimeout(function () { el.hidden = true; }, 2400); }
  function title() { return S.map(function (s) { return s.name; }).join(", "); }
  function subtitle() { return (st.show === "px" ? "Price in US dollars, ratio scale" : "Change since " + fmtD(A)) + " · " + (st.range === "Max" ? "all the history they share" : st.range); }
  function source() { return "Andra Markets · Coin Metrics, CoinGecko · " + fmtD(today); }
  function slug() { return "andra-crypto-" + S.map(function (s) { return s.sym.toLowerCase().replace(/[^a-z0-9]/g, ""); }).join("-") + "-" + st.range.toLowerCase(); }
  function save(name, blob) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function png() {
    if (!S.length) return;
    var k = 2, W = 1200, H = 675, horse = new Image();
    function draw(withLogo) {
      var c = document.createElement("canvas"); c.width = W * k; c.height = H * k; var g = c.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, W * k, H * k);
      g.textBaseline = "alphabetic"; g.textAlign = "left";
      g.fillStyle = INK; g.font = "800 " + 34 * k + "px " + FONT; g.fillText(title(), 48 * k, 72 * k);
      g.fillStyle = INK2; g.font = 16 * k + "px " + FONT; g.fillText(subtitle(), 48 * k, 102 * k);
      if (withLogo && horse.naturalWidth) { g.globalCompositeOperation = "lighten"; g.drawImage(horse, (W - 108) * k, 28 * k, 64 * k, 64 * k); g.globalCompositeOperation = "source-over"; }
      g.save(); g.translate(0, 124 * k); paint(g, W * k, (H - 190) * k, { l: 110 * k, r: 180 * k, t: 10 * k, b: 40 * k }, k); g.restore();
      g.textBaseline = "alphabetic"; g.textAlign = "left"; g.font = 13 * k + "px " + FONT; g.fillStyle = INK3; g.fillText(source(), 48 * k, (H - 28) * k);
      try { c.toBlob(function (b) { if (b) { save(slug() + ".png", b); toast("Image saved"); } }); } catch (e) { if (withLogo) draw(false); }
    }
    horse.onload = function () { draw(true); }; horse.onerror = function () { draw(false); };
    horse.src = D.logo;
  }
  function svg() {
    if (!S.length) return;
    var W = 1200, H = 675, pad = { l: 110, r: 180, t: 134, b: 106 }, G2 = geometry(W, H, pad), o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" font-family="' + esc(FONT) + '"><rect width="100%" height="100%" fill="#000"/>');
    o.push('<text x="48" y="72" fill="' + INK + '" font-size="34" font-weight="800">' + esc(title()) + '</text><text x="48" y="102" fill="' + INK2 + '" font-size="16">' + esc(subtitle()) + "</text>");
    ticks(G2).forEach(function (t) { var y = G2.y(t[0]).toFixed(1), zero = !G2.log && t[0] === 0;
      o.push('<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + y + '" y2="' + y + '" stroke="' + INK + '" stroke-opacity="' + (zero ? 0.35 : 0.08) + '"' + (zero ? ' stroke-dasharray="4 4"' : "") + "/>" +
        '<text x="' + (pad.l - 10) + '" y="' + y + '" dy="4" text-anchor="end" fill="' + INK3 + '" font-size="12">' + esc(t[1]) + "</text>"); });
    dateTicks(G2, W).forEach(function (t) { o.push('<text x="' + G2.x(t[0]).toFixed(1) + '" y="' + (H - pad.b + 24) + '" text-anchor="' + (t[2] === "left" ? "start" : t[2] === "right" ? "end" : "middle") + '" fill="' + INK3 + '" font-size="12">' + esc(t[1]) + "</text>"); });
    var ly = labelYs(G2, 34);
    S.forEach(function (x, i) {
      var y = STYLE[i], pts = [], step = Math.max(1, Math.floor(G2.n / 800));
      for (var j = 0; j < G2.n; j += step) pts.push(G2.x(j).toFixed(1) + "," + G2.y(value(x, j)).toFixed(1));
      pts.push(G2.x(G2.n - 1).toFixed(1) + "," + G2.y(value(x, G2.n - 1)).toFixed(1));
      o.push('<polyline fill="none" stroke="' + y.c + '" stroke-width="' + y.w + '" stroke-linejoin="round" stroke-linecap="round"' + (y.d.length ? ' stroke-dasharray="' + y.d.join(" ") + '"' : "") + ' points="' + pts.join(" ") + '"/>');
      var ch = x.chg[G2.n - 1], last = value(x, G2.n - 1);
      o.push('<text x="' + (W - pad.r + 12) + '" y="' + (ly[i] - 4).toFixed(1) + '" fill="' + INK + '" font-size="13" font-weight="500">' + esc(x.name) + "</text>" +
        '<text x="' + (W - pad.r + 12) + '" y="' + (ly[i] + 13).toFixed(1) + '" fill="' + (st.show === "px" ? INK2 : colour(ch)) + '" font-size="13">' + esc(st.show === "px" ? money(last) : pct(ch)) + "</text>");
    });
    o.push('<text x="48" y="' + (H - 28) + '" fill="' + INK3 + '" font-size="13">' + esc(source()) + "</text></svg>");
    save(slug() + ".svg", new Blob([o.join("")], { type: "image/svg+xml" })); toast("Vector saved");
  }
  function csv() {
    if (!S.length) return;
    var rows = ["date," + S.map(function (s) { var k = s.sym.toLowerCase(); return k + "_usd," + k + "_change_pct"; }).join(",")];
    for (var i = 0; i < S[0].p.length; i++) rows.push(new Date(A + i * DAY).toISOString().slice(0, 10) + "," + S.map(function (s) { return s.p[i] + "," + s.chg[i].toFixed(3); }).join(","));
    rows.push(""); rows.push("# " + source() + ". Daily closes in US dollars; change since the first day.");
    save(slug() + ".csv", new Blob([rows.join("\n") + "\n"], { type: "text/csv" })); toast("Data saved");
  }
  function link() {
    var u = location.origin + location.pathname + query();
    var done = function () { toast("Link copied"); }, fail = function () { toast(u); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(done, fail); else fail();
  }

  app.hidden = false;
  var go = function () { refresh(false); };
  if (document.fonts && document.fonts.load) document.fonts.load("400 12px Inter").then(go, go); else go();
})();
