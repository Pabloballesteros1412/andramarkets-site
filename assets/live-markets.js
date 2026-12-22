// Live Markets (tools/page_live_markets.py; owner-approved mock, 22 Dec 2026): the prices of the build
// (live-markets/data.js, window.ANDRA_LIVE), kept fresh by assets/live-core.js for what is in view, and drawn by the
// site's own chart (live-chart.js) and heatmap (live-map.js). Nothing here is loaded from another site.
(function () {
  "use strict";
  var D = window.ANDRA_LIVE, L = window.AndraLive, root = document.querySelector(".lv");
  if (!root || !L) return;
  function $(i) { return document.getElementById(i); }
  if (!D) { $("lv-off").hidden = false; return; }
  var Q = L.Q, esc = L.esc, f = L.f, mark = L.mark, N = D.names;
  // [price, previous close, volume, time, line as letters]: the short form the build writes for the companies
  Object.keys(D.z).forEach(function (s) { var z = D.z[s], c = []; for (var i = 0; i < z[4].length; i++) c.push(z[4].charCodeAt(i)); Q[s] = Q[s] || { p: z[0], pv: z[1], v: z[2], t: D.at - z[3] * 60, c: c }; });
  L.seed(D.q); L.sheets = D.sheets; L.logos = D.logos; L.coin = {}; D.coins.forEach(function (c) { if (c[7]) L.coin[c[7]] = "coin:" + c[0]; });
  var CO = {}, LIST = D.co.map(function (r) { return (CO[r[0]] = { s: r[0], n: r[1], k: r[2], g: D.sec[r[3]], m: r[4], v: r[5], pe: r[6], u: "../companies/" + (r[7] || r[0].toLowerCase().replace(/[.&]/g, "-")) + "/" }); });
  function has(r) { return Q[r.s]; }
  var MK = { "All markets": LIST, "United States": LIST.filter(function (r) { return r.k === 0; }), "Europe": LIST.filter(function (r) { return r.k === 1; }), "Asia": LIST.filter(function (r) { return r.k === 2; }), "Spain": LIST.filter(function (r) { return /\.MC$/.test(r.s); }) };
  var MARKETS = Object.keys(MK).filter(function (k) { return MK[k].some(has); });
  function name(s) { return N[s] || (CO[s] && CO[s].n) || extra[s] || s; }
  var extra = {};
  function btn(label, on, attr) { return '<button type="button" aria-pressed="' + !!on + '" ' + attr + ">" + label + "</button>"; }
  function when(t) { return new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).replace("Sept", "Sep"); }
  function vol(v) { return v ? f(v / 1e6, 1) + "m" : "–"; }
  function co(s, n) { var r = CO[s], inner = mark(s, 24, 40) + '<span translate="no"><b>' + esc(s) + "</b><small>" + esc(n) + "</small></span>"; return r ? '<a class="lv-co" href="' + r.u + '">' + inner + "</a>" : '<span class="lv-co">' + inner + "</span>"; }
  function cells(s) { return { line: '<td class="hm" data-k="' + esc(s) + '" data-w="92" data-h="28"></td>', p: '<td data-p="' + esc(s) + '"></td>', m: '<td><span data-m="' + esc(s) + '"></span></td>' }; }
  // what is near the screen, so only that is kept fresh
  var near = {};
  function look(id) { var el = $(id); if (!window.IntersectionObserver) { near[id] = true; return; } new IntersectionObserver(function (e) { near[id] = e[e.length - 1].isIntersecting; }, { rootMargin: "200px" }).observe(el); }

  $("minis").innerHTML = D.minis.filter(function (s) { return Q[s]; }).map(function (s) { return '<button type="button" class="lv-mini" data-y="' + s + '"><span class="n">' + mark(s, 22) + L.named(s, name(s)) + '</span><span class="p"><span data-p="' + s + '"></span><span data-m="' + s + '"></span></span><span data-k="' + s + '" data-w="100" data-h="44"></span></button>'; }).join("");

  // ---- the chart and its bar
  var RANGES = ["1D", "5D", "1M", "3M", "6M", "1Y", "2Y", "5Y", "All"], IND = ["SMA 20", "SMA 50", "SMA 200", "Bollinger", "Volume", "RSI", "MACD"];
  var TOOLS = { cur: ["Cursor", '<path d="M9 2v14M2 9h14"/>'], tr: ["Trend line", '<path d="M3 15L15 3"/><circle cx="3" cy="15" r="1.5"/><circle cx="15" cy="3" r="1.5"/>'], hl: ["Horizontal line", '<path d="M1 9h16"/><circle cx="9" cy="9" r="1.6"/>'], fi: ["Fibonacci", '<path d="M2 3h14M2 7h14M2 10h14M2 15h14"/>'], re: ["Rectangle", '<path d="M3 4h12v10H3z"/>'], x: ["Clear drawings", '<path d="M3 5h12M7 5V3h4v2M5 5l1 11h6l1-11"/>'] };
  var want = (new URLSearchParams(location.search).get("s") || "").toUpperCase();
  var first = /^[A-Z0-9^][A-Z0-9.^=&-]{0,19}$/.test(want) ? want : D.watch[0], small = root.clientWidth < 641;
  var chart = window.AndraChart($("chart"), {
    s: first, name: name(first), range: "6M", on: small ? { "SMA 50": 1, "Volume": 1 } : { "SMA 50": 1, "SMA 200": 1, "Volume": 1, "RSI": 1 },
    onname: function (n) { extra[chart.state.s] = n; head(); if (near.news) news(); }, onzoom: bars, ondraw: tools,
    // the API is down: two years of daily candles from the build, for the watchlist's symbols
    fallback: function (s, tf, err) {
      if (err && err.status === 404 || tf === "5m" || tf === "1h" || D.watch.indexOf(s) < 0) return Promise.reject(err);
      return stored().then(function (B) { if (!B[s]) throw err; return { c: tf === "1d" ? B[s] : weeks(B[s]) }; });
    }
  }), T = chart.state, kept = null;
  function stored() { return kept || (kept = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = L.base + D.bars; s.onload = function () { ok(window.ANDRA_BARS || {}); }; s.onerror = no; document.head.appendChild(s); })); }
  function weeks(b) { var out = [], wk = null; b.forEach(function (k) { var w = Math.floor((k[0] / 86400 + 3) / 7), q; if (w !== wk) { wk = w; out.push(k.slice()); } else { q = out[out.length - 1]; q[2] = Math.max(q[2], k[2]); q[3] = Math.min(q[3], k[3]); q[4] = k[4]; q[5] += k[5]; } }); return out; }
  function head() {
    var s = T.s, r = CO[s];
    $("sy").innerHTML = mark(s, 26, r ? 44 : 0) + L.named(s, name(s)) + '<span data-p="' + esc(s) + '"></span><span data-m="' + esc(s) + '"></span>' + (r ? '<a href="' + r.u + '">Company page</a>' : "");
    L.paint($("sy"));
  }
  function other() { return T.s === "^NDX" ? "^GSPC" : "^NDX"; }
  function bars() {
    $("tf").innerHTML = [["5m", "5m"], ["1h", "1h"], ["D", "1d"], ["W", "1wk"]].map(function (x) { return btn(x[0], T.tf === x[1], 'data-tf="' + x[1] + '"'); }).join("");
    $("ty").innerHTML = ["Candles", "Line", "Area"].map(function (x) { return btn(x, T.type === x, 'data-ty="' + x + '"'); }).join("");
    $("ind").innerHTML = IND.map(function (x) { return btn(x, T.on[x], 'data-in="' + x + '"'); }).join("");
    $("cmp").innerHTML = btn("vs " + esc(name(other())), T.cmp, "data-cmp");
    $("rng").innerHTML = RANGES.map(function (x) { return btn(x, T.range === x, 'data-rg="' + x + '"'); }).join("");
    tools();
  }
  function tools() { $("tools").innerHTML = Object.keys(TOOLS).map(function (k) { return btn('<svg viewBox="0 0 18 18" aria-hidden="true">' + TOOLS[k][1] + "</svg>", T.tool === k, 'data-to="' + k + '" title="' + TOOLS[k][0] + '" aria-label="' + TOOLS[k][0] + '"'); }).join(""); }
  $("wl").innerHTML = "<p><span>Watchlist</span><span>Last, change</span></p>" + D.watch.map(function (s) { return btn(mark(s, 22, 40) + L.named(s, name(s)) + '<span data-p="' + s + '"></span><span data-m="' + s + '"></span>', s === T.s, 'data-y="' + s + '"'); }).join("");
  function choose(s, n) {
    if (n && !name(s)) extra[s] = n; if (n && name(s) === s) extra[s] = n;
    root.setAttribute("data-symbol", s);
    if (s !== T.s) chart.set({ s: s, name: name(s), cmp: null });
    head(); bars(); nw = CO[s] ? s : ""; if (near.news) news(); else stale = true;
    [].forEach.call($("wl").querySelectorAll("[data-y]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-y") === s); });
    if (!Q[s]) L.refresh([s]).then(head, function () {});
    document.dispatchEvent(new CustomEvent("andra:symbol", { detail: s }));
  }

  // ---- the search: the site's companies at once, then any symbol Yahoo Finance lists
  (function () {
    var form = $("find"), q = form.querySelector("input"), ul = form.querySelector("ul"), hits = [], at = -1, ask = 0, wait;
    function close() { ul.hidden = true; at = -1; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); }
    function show(more) {
      ul.innerHTML = hits.length ? hits.map(function (h, i) { return '<li role="option" id="fo-' + i + '" aria-selected="' + (i === at) + '" data-i="' + i + '"><b translate="no">' + esc(h[0]) + '</b><span translate="no">' + esc(h[1]) + '</span><small translate="no">' + esc(h[2]) + "</small></li>"; }).join("") : '<li class="no">' + (more ? "Searching…" : "No symbol found.") + "</li>";
      ul.hidden = false; q.setAttribute("aria-expanded", "true"); if (at >= 0) q.setAttribute("aria-activedescendant", "fo-" + at);
    }
    function local(t) {
      var u = t.toUpperCase(), l = t.toLowerCase(), fixed = Object.keys(N).map(function (s) { return { s: s, n: N[s], m: 1e9 }; });
      return fixed.concat(LIST).map(function (r) { var n = r.n.toLowerCase(), z = " " + (D.also[r.s] || "").toLowerCase(), p = z.indexOf(" " + l) >= 0 ? 3.5 : r.s === u ? 4 : n.indexOf(l) === 0 ? 3 : r.s.indexOf(u) === 0 ? 2 : n.indexOf(" " + l) >= 0 ? 1 : 0; return [p, r]; }).filter(function (x) { return x[0]; })
        .sort(function (a, b) { return b[0] - a[0] || b[1].m - a[1].m; }).filter(function (x, i, a) { return a.findIndex(function (y) { return y[1].s === x[1].s; }) === i; }).slice(0, 6).map(function (x) { return [x[1].s, x[1].n, ""]; });
    }
    function pick(i) { var h = hits[i]; if (!h) return; q.value = ""; close(); choose(h[0], h[1]); q.blur(); }
    q.addEventListener("input", function () {
      var t = q.value.trim(), me = ++ask; clearTimeout(wait);
      if (!t) return close();
      hits = local(t); at = -1; show(true);
      wait = setTimeout(function () {
        L.get("/find?q=" + encodeURIComponent(t)).then(function (d) {
          if (me !== ask) return; var had = {}; hits.forEach(function (h) { had[h[0]] = 1; });
          (d.results || []).forEach(function (r) { if (!had[r.s]) hits.push([r.s, r.n, r.x || ""]); }); hits = hits.slice(0, 12); show();
        }).catch(function () { if (me === ask) show(); });
      }, 250);
    });
    q.addEventListener("keydown", function (e) {
      if (e.key === "Escape") return close();
      if (ul.hidden || !/^Arrow(Up|Down)$/.test(e.key)) return;
      e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % (hits.length || 1); show();
    });
    form.addEventListener("submit", function (e) { e.preventDefault(); pick(Math.max(0, at)); });
    ul.addEventListener("pointerdown", function (e) { var li = e.target.closest("[data-i]"); if (li) { e.preventDefault(); pick(+li.getAttribute("data-i")); } });
    q.addEventListener("blur", close);
  })();

  // ---- the heatmap
  var hm = MARKETS.indexOf("United States") >= 0 ? "United States" : MARKETS[0] || "Crypto", hs = "", drawn = "";
  var heat = window.AndraHeat($("heat"), {
    group: true, back: "← All sectors ·",
    tip: function (q) { var c = q.c() || 0, s = q.y || q.id; return L.logo(q.logo || q.id, 90, 30) + '<b translate="no">' + esc(q.n) + '</b><span><span translate="no">' + esc(q.y ? q.t : q.id) + "</span>" + (q.g ? " · <span>" + esc(q.g) + "</span>" : "") + "</span><p>" + (Q[s] ? L.price(s) : L.f(q.p, L.digits("-USD", q.p))) + ' <em class="' + L.cls(c) + '">' + L.pct(c) + "</em></p>" + (Q[s] ? L.line(Q[s].c, c, 180, 44) : "") + "<span><span>Market value</span> " + esc(q.v) + (q.pe ? " · P/E " + esc(q.pe) : "") + "</span>"; },
    open: function (g) { hs = hs ? "" : g; map(); $("heat-s").scrollIntoView({ block: "start" }); }
  });
  function map() {
    var list = hm === "Crypto" ? D.coins.map(function (c) { return { id: "coin:" + c[0], t: c[1], n: c[2], m: Math.pow(c[3], .62), v: c[4], p: c[5], y: c[7], u: c[8], c: function () { return c[7] && Q[c[7]] ? L.move(c[7]) : c[6]; } }; })
      : MK[hm].filter(function (r) { return has(r) && (!hs || r.g === hs); }).map(function (r) { return { id: r.s, t: r.s.replace(/\.[A-Z]+$/, ""), n: r.n, m: Math.pow(r.m, .62), v: r.v, pe: r.pe, g: r.g, u: r.u, c: function () { return L.move(r.s); } }; });
    $("hc").innerHTML = MARKETS.concat(D.coins.length ? ["Crypto"] : []).map(function (x) { return btn(x, x === hm, 'data-hm="' + x + '"'); }).join("");
    if (hm === "Crypto") list.forEach(function (q) { q.g = ""; });
    heat.show(list); drawn = hm + hs;
    $("hn").innerHTML = (hm === "Crypto" ? "<span>" + list.length + " coins.</span>" : "<span>" + list.length.toLocaleString("en-US") + " companies.</span>" + (hs ? "" : " <span>Choose a sector to open it.</span>")) + " <span>Tiles grow with market value, on a compressed scale so the smaller ones can be seen.</span>";
    $("heat").setAttribute("aria-label", "Heatmap: " + hm);
  }
  L.key($("key"));

  // ---- movers, quotes, currencies, screener, news, economy
  var mk = "United States", mm = "active", mshown = [], qg = Object.keys(D.quotes)[0], sm = hm === "Crypto" ? "" : hm, se = "", so = ["m", -1], sn = 20, sshown = [], nw = "", stale = false, wk = "gdp", moves = D.movers;
  function movers() {
    $("mc").innerHTML = ["United States", "Spain"].filter(function (x) { return x !== "Spain" || MARKETS.indexOf(x) >= 0; }).map(function (x) { return btn(x, mk === x, 'data-mk="' + x + '"'); }).join("") + [["active", "Most active"], ["gain", "Gainers"], ["lose", "Losers"]].map(function (x) { return btn(x[1], mm === x[0], 'data-mm="' + x[0] + '"'); }).join("");
    var l = mk === "Spain" ? MK.Spain.filter(has).sort(function (a, b) { return mm === "active" ? Q[b.s].v * Q[b.s].p - Q[a.s].v * Q[a.s].p : (L.move(b.s) - L.move(a.s)) * (mm === "gain" ? 1 : -1); }) : (moves[mm] || []).filter(has);
    l = l.slice(0, 9); mshown = l.map(function (r) { return r.s; });
    $("mv").innerHTML = '<thead><tr><th scope="col">Company</th><th scope="col" class="hm">Session</th><th scope="col">Last</th><th scope="col">Change</th><th scope="col" class="hm">Volume</th></tr></thead><tbody>' + l.map(function (r) { var c = cells(r.s); return "<tr><td>" + co(r.s, name(r.s) === r.s ? r.n : name(r.s)) + "</td>" + c.line + c.p + c.m + '<td class="hm d">' + vol(Q[r.s].v) + "</td></tr>"; }).join("") + "</tbody>";
    L.paint($("mv"));
  }
  function quotes() {
    $("qc").innerHTML = Object.keys(D.quotes).map(function (x) { return btn(x, qg === x, 'data-qg="' + x + '"'); }).join("");
    $("qt").innerHTML = '<thead><tr><th scope="col">Market</th><th scope="col">Session</th><th scope="col">Last</th><th scope="col">Change</th><th scope="col" class="hm">Previous</th><th scope="col" class="hm">Low and high of the day</th><th scope="col">Time, UTC</th></tr></thead><tbody>' + D.quotes[qg].filter(function (s) { return Q[s]; }).map(function (s) {
      var q = Q[s], c = cells(s), d = L.digits(s, q.p), h = q.h || q.p, l = q.l || q.p;
      return '<tr><td><button type="button" class="lv-co" data-y="' + s + '">' + mark(s, 26) + '<b>' + L.named(s, name(s)) + "</b></button></td>" + c.line.replace(' class="hm"', "") + c.p + c.m + '<td class="hm">' + f(q.pv, d) + '</td><td class="hm d">' + f(l, d) + '<span class="lv-rg"><i style="left:' + Math.max(0, Math.min(97, (q.p - l) / ((h - l) || 1) * 100)) + '%"></i></span>' + f(h, d) + '</td><td class="d">' + when(q.t) + "</td></tr>";
    }).join("") + "</tbody>";
    L.paint($("qt"));
  }
  function currencies() {
    var need = ["EURUSD=X", "GBPUSD=X", "USDJPY=X", "USDCHF=X"]; if (!need.every(function (s) { return Q[s]; })) { $("fx-s").hidden = true; return; }
    function rate(k) { return { USD: 1, EUR: Q["EURUSD=X"][k], GBP: Q["GBPUSD=X"][k], JPY: 1 / Q["USDJPY=X"][k], CHF: 1 / Q["USDCHF=X"][k] }; }
    var a = rate("p"), b = rate("pv"), K = ["EUR", "USD", "GBP", "JPY", "CHF"], F = { EUR: "EU", USD: "US", GBP: "GB", JPY: "JP", CHF: "CH" };
    function flag(k) { return '<span class="f" translate="no">' + L.flag(F[k]) + k + "</span>"; }
    $("fx").innerHTML = "<thead><tr><td></td>" + K.map(function (k) { return '<th scope="col">' + flag(k) + "</th>"; }).join("") + "</tr></thead><tbody>" + K.map(function (r) {
      return '<tr><th scope="row" style="text-align:left">' + flag(r) + "</th>" + K.map(function (c) { if (r === c) return "<td><span>–</span></td>"; var m = (a[r] / a[c] / (b[r] / b[c]) - 1) * 100; return '<td><span style="background:' + L.heat(m * 4) + '">' + L.pct(m) + "<br><small>" + f(a[r] / a[c], c === "JPY" ? 2 : 4) + "</small></span></td>"; }).join("") + "</tr>";
    }).join("") + "</tbody>";
  }
  function screener() {
    var base = (MK[sm] || []).filter(has), secs = base.map(function (r) { return r.g; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var val = { m: function (r) { return r.m; }, c: function (r) { return L.move(r.s); }, v: function (r) { return Q[r.s].v || 0; }, pe: function (r) { return parseFloat(r.pe) || (so[1] > 0 ? 1e9 : 0); }, n: function (r) { return r.n.toLowerCase(); } }[so[0]];
    var l = base.filter(function (r) { return !se || r.g === se; }).sort(function (a, b) { var x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * so[1]; });
    $("sc").innerHTML = MARKETS.map(function (x) { return btn(x, sm === x, 'data-sm="' + x + '"'); }).join("");
    $("ss").innerHTML = btn("All sectors", !se, 'data-se=""') + secs.map(function (x) { return btn(esc(x), se === x, 'data-se="' + esc(x) + '"'); }).join("");
    function th(k, t, c) { var on = so[0] === k; return '<th scope="col" class="' + (c || "") + '"' + (on ? ' aria-sort="' + (so[1] < 0 ? "descending" : "ascending") + '"' : "") + '><button type="button" data-so="' + k + '"' + (on ? " data-on" : "") + "><span>" + t + "</span>" + (on ? (so[1] < 0 ? " ↓" : " ↑") : "") + "</button></th>"; }
    var cut = l.slice(0, sn); sshown = cut.slice(0, 100).map(function (r) { return r.s; });
    $("scr").innerHTML = "<thead><tr>" + th("n", "Company") + '<th scope="col" class="hm">Sector</th><th scope="col" class="hm">Session</th><th scope="col">Last</th>' + th("c", "Change") + th("v", "Volume", "hm") + th("m", "Market value") + th("pe", "P/E", "hm") + "</tr></thead><tbody>" + cut.map(function (r) { var c = cells(r.s); return "<tr><td>" + co(r.s, r.n) + '</td><td class="hm d">' + esc(r.g) + "</td>" + c.line + c.p + c.m + '<td class="hm">' + vol(Q[r.s].v) + "</td><td>" + esc(r.v) + '</td><td class="hm">' + esc(r.pe || "–") + "</td></tr>"; }).join("") + "</tbody>";
    L.paint($("scr"));
    $("more").hidden = l.length <= sn; $("more").textContent = "Show 40 more of " + l.length.toLocaleString("en-US");
  }
  var fresh = {};
  function news() {
    var s = nw, chip = CO[T.s] ? T.s : ""; stale = false;
    $("nc").innerHTML = chip ? btn("Markets", !s, 'data-nw=""') + btn(L.named(chip, name(chip)), s === chip, 'data-nw="' + esc(chip) + '"') : "";
    function put(l) { $("nw").innerHTML = l.length ? l.slice(0, 9).map(function (n) { return '<a href="' + esc(n.u) + '" target="_blank" rel="noopener noreferrer nofollow"><b translate="no" lang="en">' + esc(n.t) + '</b><span class="m"><span translate="no">' + esc(n.p) + "</span> <span>" + when(n.a) + " UTC</span></span></a>"; }).join("") : '<p class="d">No headlines now.</p>'; }
    if (fresh[s] && Date.now() - fresh[s].at < 3e5) return put(fresh[s].l);
    if (s) $("nw").innerHTML = '<p class="d">Loading the headlines…</p>'; else put(D.news);
    L.get("/headlines" + (s ? "?s=" + encodeURIComponent(s) : "")).then(function (d) { var l = (d.items || []).filter(function (n) { return /^https:\/\//.test(n.u); }); fresh[s] = { at: Date.now(), l: l }; if (nw === s && (s || l.length)) put(l); })
      .catch(function () { if (nw === s && s) $("nw").innerHTML = '<p class="d">The headlines did not load.</p>'; });
  }
  function economy() {
    var W = D.world, G = window.ANDRA_MAP; if (!W || !G) { $("eco").hidden = true; return; }
    var K = { gdp: "GDP growth", cpi: "Inflation", unemp: "Unemployment", y10: "10Y yield" };
    $("wc").innerHTML = Object.keys(K).map(function (k) { return btn(K[k], wk === k, 'data-wk="' + k + '"'); }).join("");
    var vs = Object.keys(W).map(function (i) { return W[i][wk]; }).filter(Boolean).map(function (x) { return x[0]; }).sort(function (a, b) { return a - b; });
    $("map").innerHTML = '<path d="' + G._b + '" style="fill:none;stroke:rgba(242,243,243,.2)"/>' + Object.keys(G).filter(function (i) { return i !== "_b"; }).map(function (i) { var x = W[i] && W[i][wk], r = x ? vs.indexOf(x[0]) / ((vs.length - 1) || 1) : 0; return '<path d="' + G[i] + '" fill="' + (x ? "rgb(" + Math.round(52 + 190 * r) + "," + Math.round(62 + 181 * r) + "," + Math.round(84 + 159 * r) + ")" : "#17191b") + '">' + (x ? "<title>" + esc(W[i].n) + ": " + x[0] + "%, " + esc(x[1]) + "</title>" : "") + "</path>"; }).join("");
    $("wn").textContent = vs.length ? "From " + vs[0] + "% (darkest) to " + vs[vs.length - 1] + "% (lightest), " + vs.length + " economies." : "";
  }

  root.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return; var d = b.dataset;
    if (d.y) { choose(d.y); if (!b.closest(".tm")) document.querySelector(".tm").scrollIntoView({ block: "start" }); }
    else if (d.tf) { chart.set({ tf: d.tf }); bars(); } else if (d.ty) { chart.set({ type: d.ty }); bars(); } else if (d.in) { chart.toggle(d.in); bars(); } else if (d.rg) { chart.set({ range: d.rg }); bars(); }
    else if ("cmp" in d) { chart.set({ cmp: T.cmp ? null : other(), cmpName: name(other()) }); bars(); }
    else if (d.to) { if (d.to === "x") chart.clear(); else chart.set({ tool: d.to }); tools(); }
    else if (d.hm) { hm = d.hm; hs = ""; map(); } else if (d.mk) { mk = d.mk; movers(); } else if (d.mm) { mm = d.mm; movers(); } else if (d.qg) { qg = d.qg; quotes(); } else if (d.wk) { wk = d.wk; economy(); }
    else if (b.id === "more") { sn += 40; screener(); } else if (d.sm) { sm = d.sm; se = ""; sn = 20; screener(); } else if ("se" in d) { se = d.se; sn = 20; screener(); } else if (d.so) { so = [d.so, so[0] === d.so ? -so[1] : d.so === "n" ? 1 : -1]; screener(); }
    else if ("nw" in d) { nw = d.nw; news(); }
  });

  head(); bars(); L.paint($("minis")); L.paint($("wl")); movers(); quotes(); currencies(); screener(); news(); economy();
  ["heat", "mv", "scr", "news", "qt", "chart"].forEach(look);
  // the heatmap's logos are its sheets, a few megabytes: drawn only as it comes near
  if (window.IntersectionObserver) { var io = new IntersectionObserver(function (e) { if (e[e.length - 1].isIntersecting) { io.disconnect(); map(); } }, { rootMargin: "700px" }); io.observe($("heat")); $("hn").textContent = ""; } else map();

  // ---- kept fresh: the fixed symbols always; the rest while they are near the screen
  var fixed = D.minis.concat(D.watch); Object.keys(D.quotes).forEach(function (k) { fixed = fixed.concat(D.quotes[k]); });
  fixed = fixed.filter(function (s, i) { return fixed.indexOf(s) === i; });
  L.watch(function () { return fixed; });
  L.watch(function () { return fixed.indexOf(T.s) < 0 ? [T.s] : []; });
  L.watch(function () { return near.mv ? mshown : []; });
  L.watch(function () { return near.scr ? sshown : []; });
  [0, 1, 2].forEach(function (i) {
    // the 300 largest on the map, the same hundreds for every reader so they share one answer
    L.watch(function () { if (!near.heat || !drawn) return []; var l = hm === "Crypto" ? D.coins.map(function (c) { return c[7]; }).filter(Boolean) : MK[hm].filter(function (r) { return !hs || r.g === hs; }).map(function (r) { return r.s; }); return l.slice(i * 100, i * 100 + 100); });
  });
  L.on(function (s) {
    note(); if (!s.length) return;
    if (drawn) heat.colour();
    if (s.some(function (x) { return D.quotes[qg].indexOf(x) >= 0; })) { quotes(); currencies(); }
  });
  if (stale) news();
  setInterval(function () { if (!document.hidden && near.mv) L.get("/movers").then(function (d) { if (d.active) { moves = d; var miss = [].concat(d.active, d.gain, d.lose).map(function (r) { return r.s; }).filter(function (s) { return !Q[s]; }); (miss.length ? L.refresh(miss) : Promise.resolve()).then(movers, movers); } }).catch(function () {}); }, 120000);
  function note() { $("at").textContent = L.down ? "Live updates are paused. Prices as of " + when(D.at) + " UTC." : L.at ? "Updated " + when(L.at / 1000) + " UTC, every minute." : "Prices as of " + when(D.at) + " UTC."; }
  note();
  root.setAttribute("data-symbol", T.s);
  document.dispatchEvent(new CustomEvent("andra:symbol", { detail: T.s }));
  if (!Q[T.s]) L.refresh([T.s]).then(head, function () {});
})();
