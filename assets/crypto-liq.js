/* Crypto, Liquidations (crypto/liquidations/; owner-approved sketch, 6 Dec 2026: docs/proposals/crypto-pulse.html).
   Leveraged traders closed out by Binance's futures exchange, live, from its public streams (no key, no cookies):
   !forceOrder@arr (at most the largest closure of each contract every second) and Bitcoin's mark price every second.
   The last five minutes on a line of Bitcoin's price; each closure falls in as a bubble as large as the bet,
   longs in amber and shorts in ice (owner, 6 Dec 2026: red and green stay for rises and falls). Nothing is kept:
   the chart starts empty when the page opens. Under reduced motion nothing falls and the chart redraws once a second. */
(function () {
  "use strict";
  var root = document.querySelector(".lq");
  if (!root) return;
  var URL_WS = "wss://fstream.binance.com/stream?streams=!forceOrder@arr/btcusdt@markPrice@1s";
  var RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INK = "242,243,243", LONG = "255,176,72", SHORT = "143,200,255", WIN = 300000;
  var c = root.querySelector(".lq__c"), x = c.getContext("2d"), W = 0, H = 0;
  var $ = function (s) { return root.querySelector(s); };
  var lerp = function (a, b, t) { return a + (b - a) * t; }, ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };
  var usd = function (v) { return v >= 1e6 ? "$" + (v / 1e6).toFixed(2) + "M" : v >= 1e3 ? "$" + (v / 1e3).toFixed(1) + "K" : "$" + Math.round(v); };
  var S = { ev: [], px: [], filter: "all", hover: null, since: Date.now(), ws: null, tries: 0, last: 0 };
  var FEED = root.querySelector(".lq__feed ol");

  var pass = function (e) { return S.filter === "all" || (S.filter === "other" ? ["BTC", "ETH", "SOL"].indexOf(e.c) < 0 : e.c === S.filter); };
  function coin(sym) { return sym.replace(/(USDT|USDC|BUSD|USD)(_\d+)?$/, "").replace(/^1000+/, "").replace(/^1M/, "") || sym; }
  function priceAt(t) { for (var i = S.px.length - 1; i >= 0; i--) if (S.px[i].t <= t) return S.px[i].p; return S.px.length ? S.px[0].p : null; }

  function connect() {
    var ws;
    try { ws = new WebSocket(URL_WS); } catch (e) { return retry(); }
    S.ws = ws;
    ws.onopen = function () { S.tries = 0; root.classList.add("is-live"); root.classList.remove("is-failed", "is-waiting"); };
    ws.onmessage = function (m) {
      var d; try { d = JSON.parse(m.data).data; } catch (e) { return; }
      if (!d) return;
      if (d.e === "markPriceUpdate") {
        var p = +d.p, t = Date.now(); if (!(p > 0)) return;
        S.px.push({ t: t, p: p }); S.last = t;
      } else if (d.e === "forceOrder" && d.o) {
        var o = d.o, qty = +(o.z || o.q), ap = +(o.ap || o.p), v = qty * ap;
        if (!(v > 0)) return;
        var now = Date.now(), e = { t: now, born: performance.now(), p: priceAt(now), side: o.S === "SELL" ? "L" : "S", v: v, c: coin(o.s), at: ap };
        if (e.p == null) return;
        S.ev.push(e); feed(e);
      }
    };
    ws.onclose = function () { root.classList.remove("is-live"); retry(); };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function retry() {
    S.tries++;
    if (S.tries > 4) { root.classList.add("is-failed"); return; }
    root.classList.add("is-waiting");
    setTimeout(connect, Math.min(15000, 1500 * Math.pow(2, S.tries)));
  }

  function feed(e) {
    if (!pass(e)) return;
    var li = document.createElement("li"), d = new Date(e.t);
    if (e.v >= 1e6) li.className = "is-big";
    li.innerHTML = '<span class="lq__t">' + d.toTimeString().slice(0, 8) + "</span><span>" + e.c.replace(/[<&]/g, "") + '</span><span class="lq__sd lq__sd--' + e.side + '">' + (e.side === "L" ? "Long" : "Short") + '</span><span class="lq__v">' + usd(e.v) + "</span>";
    FEED.insertBefore(li, FEED.firstChild);
    while (FEED.children.length > 40) FEED.removeChild(FEED.lastChild);
  }

  function size() {
    var d = Math.min(2, devicePixelRatio || 1), r = c.getBoundingClientRect();
    W = r.width; H = r.height; c.width = Math.round(W * d); c.height = Math.round(H * d); x.setTransform(d, 0, 0, d, 0, 0);
  }
  function tag(lines, px, py, align) {
    x.save(); x.textAlign = align || "left"; x.shadowColor = "rgba(0,0,0,.95)"; x.shadowBlur = 8;
    lines.forEach(function (l, i) { x.font = l[1]; x.fillStyle = l[2]; x.fillText(l[0], px, py + i * 17); x.fillText(l[0], px, py + i * 17); });
    x.restore();
  }

  function draw(pnow) {
    var now = Date.now();
    S.px = S.px.filter(function (o) { return now - o.t < WIN + 4000; }); S.ev = S.ev.filter(function (o) { return now - o.t < WIN + 4000; });
    x.clearRect(0, 0, W, H);
    var top = 30, histH = 90, bot = H - histH - 30, R = W - 96;
    var vis = S.px.filter(function (o) { return now - o.t < WIN; });
    var X = function (t) { return R - (now - t) / WIN * R; };
    x.font = "12px Inter, sans-serif";
    for (var m = 1; m <= 4; m++) { x.fillStyle = "rgba(" + INK + ",.45)"; x.textAlign = "center"; x.fillText("−" + m + " min", X(now - m * 60000), H - 8); }
    x.textAlign = "left"; x.fillText("now", R + 8, H - 8);
    if (!vis.length) { put(null, 0, 0, 0, null); return; }
    var lo = Infinity, hi = -Infinity; vis.forEach(function (o) { lo = Math.min(lo, o.p); hi = Math.max(hi, o.p); });
    var pad = (hi - lo) * .25 + Math.max(20, lo * .0004); lo -= pad; hi += pad;
    var Y = function (p) { return bot - (p - lo) / (hi - lo) * (bot - top); };
    var step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 3))), st = (hi - lo) / step > 6 ? step * 2 : step;
    for (var v = Math.ceil(lo / st) * st; v < hi; v += st) { x.fillStyle = "rgba(" + INK + ",.08)"; x.fillRect(0, Y(v), R, 1); }
    // the price, a line of light
    x.beginPath(); vis.forEach(function (o, i) { if (i) x.lineTo(X(o.t), Y(o.p)); else x.moveTo(X(o.t), Y(o.p)); });
    [[9, .04], [4, .1], [1.6, 1]].forEach(function (s) { x.strokeStyle = "rgba(" + INK + "," + s[1] + ")"; x.lineWidth = s[0]; x.stroke(); });
    var last = vis[vis.length - 1];
    x.fillStyle = "rgb(" + INK + ")"; x.beginPath(); x.arc(X(last.t), Y(last.p), 3.5, 0, 6.29); x.fill();
    // the closures
    var sumL = 0, sumS = 0, big = null, bins = {}, bigs = [];
    S.ev.forEach(function (e) {
      if (now - e.t > WIN || !pass(e)) return;
      if (e.side === "L") sumL += e.v; else sumS += e.v;
      if (!big || e.v > big.v) big = e;
      var b = Math.floor((now - e.t) / 10000); bins[b] = bins[b] || { L: 0, S: 0 }; bins[b][e.side] += e.v;
      var r = Math.max(2, Math.min(18, Math.sqrt(e.v) / 40)), y = Y(e.p), k = Math.min(1, (pnow - e.born) / 700);
      if (!RM && k < 1) y = lerp(top - 30, y, ease(k));
      var col = e.side === "L" ? LONG : SHORT, xx = Math.min(R - r, X(e.t)); e.sx = xx; e.sy = y; e.r = r;
      x.fillStyle = "rgba(" + col + "," + (e === S.hover ? .3 : .09) + ")"; x.beginPath(); x.arc(xx, y, r, 0, 6.29); x.fill();
      x.strokeStyle = "rgba(" + col + "," + (e === S.hover ? 1 : .55) + ")"; x.lineWidth = 1; x.stroke();
      x.fillStyle = "rgb(" + col + ")"; x.beginPath(); x.arc(xx, y, 1.6, 0, 6.29); x.fill();
      var kb = (pnow - e.born) / 1800;
      if (!RM && e.v >= 1e6 && kb > 0 && kb < 1) { x.strokeStyle = "rgba(" + col + "," + (.35 * (1 - kb)) + ")"; x.beginPath(); x.arc(xx, y, r + kb * 46, 0, 6.29); x.stroke(); }
      if (e.v >= 1e6) bigs.push({ e: e, xx: xx, y: y, r: r });
    });
    bigs.sort(function (a, b) { return b.e.v - a.e.v; })
      .reduce(function (o, b) { if (o.length < 3 && o.every(function (q) { return Math.abs(q.xx - b.xx) > 90 || Math.abs(q.y - b.y) > 26; })) o.push(b); return o; }, [])
      .forEach(function (b) { tag([[usd(b.e.v) + " " + b.e.c, "600 12px Inter, sans-serif", "rgb(" + INK + ")"]], Math.min(R - 40, b.xx), b.y - b.r - 8, "center"); });
    // where Bitcoin stood when they were closed: a profile at the right, under the scale
    var NB = 24, prof = []; for (var i = 0; i < NB; i++) prof.push({ L: 0, S: 0 });
    S.ev.forEach(function (e) { if (now - e.t > WIN || !pass(e)) return; var b = Math.max(0, Math.min(NB - 1, Math.floor((e.p - lo) / (hi - lo) * NB))); prof[b][e.side] += e.v; });
    var pm = Math.max.apply(null, [1].concat(prof.map(function (b) { return Math.sqrt(b.L + b.S); }))), bh = (bot - top) / NB;
    prof.forEach(function (b, i) {
      var yy = bot - (i + 1) * bh + bh / 2 - 1, wl = Math.sqrt(b.L + b.S) / pm * 64, wL = (b.L + b.S) ? wl * b.L / (b.L + b.S) : 0;
      x.fillStyle = "rgba(" + LONG + ",.55)"; x.fillRect(R + 4, yy, wL, 2); x.fillStyle = "rgba(" + SHORT + ",.55)"; x.fillRect(R + 4 + wL, yy, wl - wL, 2);
    });
    for (v = Math.ceil(lo / st) * st; v < hi; v += st) tag([["$" + fmt(v), "12px Inter, sans-serif", "rgba(" + INK + ",.6)"]], R + 8, Y(v) + 4);
    // a cascade, named while it lasts
    var c30 = { L: 0, S: 0 }, m1 = 0, all = 0;
    S.ev.forEach(function (e) { if (!pass(e)) return; var age = now - e.t; if (age < 30000) c30[e.side] += e.v; if (age < 60000) m1 += e.v; if (age < WIN) all += e.v; });
    var cs = c30.L > c30.S ? "L" : "S", cv = c30[cs];
    if (cv > 4e6) tag([["Cascade", "700 15px Inter, sans-serif", "rgb(" + INK + ")"], [usd(cv) + " of " + (cs === "L" ? "longs" : "shorts") + " closed in 30 seconds", "13px Inter, sans-serif", "rgba(" + INK + ",.8)"]], 4, top + 6);
    if (S.hover && S.hover.sx != null) {
      var h = S.hover, right = h.sx < R - 200;
      tag([[usd(h.v) + " " + h.c + " " + (h.side === "L" ? "long" : "short"), "600 13px Inter, sans-serif", "rgb(" + INK + ")"], ["closed at $" + (h.at >= 100 ? fmt(h.at) : h.at.toPrecision(4)), "12px Inter, sans-serif", "rgba(" + INK + ",.75)"]],
        h.sx + (right ? h.r + 10 : -h.r - 10), h.sy - 4, right ? "left" : "right");
    }
    // every ten seconds: shorts up, longs down
    var mid = bot + 24 + histH / 2; x.fillStyle = "rgba(" + INK + ",.2)"; x.fillRect(0, mid, R, 1);
    var mx = 1; Object.keys(bins).forEach(function (k) { mx = Math.max(mx, Math.sqrt(bins[k].L), Math.sqrt(bins[k].S)); });
    var bw = R / 30, bp = Math.max(2, bw * .28);
    Object.keys(bins).forEach(function (k) {
      var xx = R - (+k + 1) * bw + 1, b = bins[k], hs = Math.sqrt(b.S) / mx * (histH / 2 - 4), hl = Math.sqrt(b.L) / mx * (histH / 2 - 4);
      x.fillStyle = "rgba(" + SHORT + ",.75)"; x.fillRect(xx + bp / 2, mid - hs, bw - bp, hs);
      x.fillStyle = "rgba(" + LONG + ",.75)"; x.fillRect(xx + bp / 2, mid + 1, bw - bp, hl);
    });
    x.fillStyle = "rgba(" + INK + ",.5)"; x.font = "11px Inter, sans-serif"; x.textAlign = "left"; x.fillText("Shorts", R + 8, mid - 8); x.fillText("Longs", R + 8, mid + 16);
    var pace = (now - S.since > 120000 && all) ? m1 / (all / Math.min(5, (now - S.since) / 60000)) : 0;
    put(vis, sumL, sumS, pace, big);
  }
  function put(vis, sumL, sumS, pace, big) {
    var watched = Date.now() - S.since < WIN;
    $("[data-lq=k]").textContent = watched ? "so far" : "last 5 min";
    $("[data-lq=k2]").textContent = watched ? "so far" : "last 5 min";
    $("[data-lq=long]").textContent = vis ? usd(sumL) : "—";
    $("[data-lq=short]").textContent = vis ? usd(sumS) : "—";
    $("[data-lq=big]").textContent = big ? usd(big.v) + " " + big.c + " " + (big.side === "L" ? "long" : "short") : "—";
    $("[data-lq=pace]").textContent = pace ? pace.toFixed(1) + "× the usual" : "—";
    var px = $("[data-lq=px]");
    if (vis && vis.length) {
      var a = vis[0].p, b = vis[vis.length - 1].p, ch = (b / a - 1) * 100, cls = ch >= .005 ? "mv--up" : ch <= -.005 ? "mv--down" : "";
      px.innerHTML = "$" + fmt(b) + ' <span class="lq__ch ' + cls + '">' + (cls === "mv--up" ? "+" : cls ? "−" : "") + Math.abs(ch).toFixed(2) + "%</span>";
    } else px.textContent = "—";
  }

  function frame(pnow) {
    draw(pnow);
    if (RM) setTimeout(function () { requestAnimationFrame(frame); }, 1000); else requestAnimationFrame(frame);
  }
  c.addEventListener("pointermove", function (ev) {
    var r = c.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top, best = null, bd = Infinity;
    S.ev.forEach(function (o) { if (o.sx == null || !pass(o)) return; var d = Math.hypot(o.sx - mx, o.sy - my); if (d < Math.max(8, o.r) && d < bd) { bd = d; best = o; } });
    S.hover = best;
    $(".lq__read").innerHTML = best ? "<b>" + best.c + "</b> " + (best.side === "L" ? "long" : "short") + " closed at <b>$" + (best.at >= 100 ? fmt(best.at) : best.at.toPrecision(4)) + "</b>: <b>" + usd(best.v) + "</b> · " + Math.round((Date.now() - best.t) / 1000) + "s ago" : "Point at a bubble to read it.";
  });
  c.addEventListener("pointerleave", function () { S.hover = null; });
  root.querySelectorAll("[data-c]").forEach(function (b) {
    b.addEventListener("click", function () {
      root.querySelectorAll("[data-c]").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      S.filter = b.getAttribute("data-c"); FEED.innerHTML = "";
      S.ev.slice(-40).forEach(feed);
    });
  });
  var at = new Date(S.since);
  document.querySelector("[data-lq=since]").textContent = "Watching since " + at.toTimeString().slice(0, 5);
  addEventListener("resize", size);
  size(); connect(); requestAnimationFrame(frame);
})();
