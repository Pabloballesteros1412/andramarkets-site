/* Crypto, Liquidations (crypto/liquidations/; owner-approved sketch, 6 Dec 2026: docs/proposals/crypto-pulse.html).
   Leveraged traders closed out by Binance's futures exchange, live, from its public streams (no key, no cookies):
   !forceOrder@arr (at most the largest closure of each contract every second) and Bitcoin's mark price every second.
   The last five minutes on a line of Bitcoin's price; each closure falls in as a bubble as large as the bet,
   longs in amber and shorts in ice (owner, 6 Dec 2026: red and green stay for rises and falls). The live chart starts
   empty when the page opens; the cascades recorded by worker-cascades/ (data-api) are listed under it and replay in
   the same chart, faster than they happened ("la dos", owner, 6 Dec 2026). Under reduced motion nothing falls and the
   chart redraws once a second. */
(function () {
  "use strict";
  var root = document.querySelector(".lq");
  if (!root) return;
  // Binance moved its futures market streams to /market (the old /stream path opens but stays silent since 23 Apr 2026)
  var URL_WS = "wss://fstream.binance.com/market/stream?streams=!forceOrder@arr/btcusdt@markPrice@1s";
  var RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INK = "242,243,243", LONG = "255,176,72", SHORT = "143,200,255", WIN = 300000;
  var c = root.querySelector(".lq__c"), x = c.getContext("2d"), W = 0, H = 0;
  var $ = function (s) { return root.querySelector(s); };
  var lerp = function (a, b, t) { return a + (b - a) * t; }, ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };
  var usd = function (v) { return v >= 1e6 ? "$" + (v / 1e6).toFixed(2) + "M" : v >= 1e3 ? "$" + (v / 1e3).toFixed(1) + "K" : "$" + Math.round(v); };
  var S = { L: { ev: [], px: [] }, rp: null, ev: [], px: [], filter: "all", hover: null, since: Date.now(), ws: null, tries: 0, last: 0 };
  var FEED = root.querySelector(".lq__feed ol");

  var pass = function (e) { return S.filter === "all" || (S.filter === "other" ? ["BTC", "ETH", "SOL"].indexOf(e.c) < 0 : e.c === S.filter); };
  function coin(sym) { return sym.replace(/(USDT|USDC|BUSD|USD)(_\d+)?$/, "").replace(/^1000+/, "").replace(/^1M/, "") || sym; }
  function priceIn(px, t) { for (var i = px.length - 1; i >= 0; i--) if (px[i].t <= t) return px[i].p; return px.length ? px[0].p : null; }
  function priceAt(t) { return priceIn(S.L.px, t); }

  function connect() {
    var ws;
    try { ws = new WebSocket(URL_WS); } catch (e) { return retry(); }
    S.ws = ws;
    var heard = Date.now(), dog = setInterval(function () { if (Date.now() - heard > 15000) { clearInterval(dog); try { ws.close(); } catch (e) {} } }, 5000);
    ws.onopen = function () { root.classList.remove("is-failed"); };
    ws.onmessage = function (m) {
      heard = Date.now(); if (!root.classList.contains("is-live")) { S.tries = 0; root.classList.add("is-live"); root.classList.remove("is-failed", "is-waiting"); }
      var d; try { d = JSON.parse(m.data).data; } catch (e) { return; }
      if (!d) return;
      if (d.e === "markPriceUpdate") {
        var p = +d.p, t = Date.now(); if (!(p > 0)) return;
        S.L.px.push({ t: t, p: p }); S.last = t;
      } else if (d.e === "forceOrder" && d.o) {
        var o = d.o, qty = +(o.z || o.q), ap = +(o.ap || o.p), v = qty * ap;
        if (!(v > 0)) return;
        var now = Date.now(), e = { t: now, born: performance.now(), p: priceAt(now), side: o.S === "SELL" ? "L" : "S", v: v, c: coin(o.s), at: ap };
        if (e.p == null) return;
        S.L.ev.push(e); if (!S.rp) feed(e);
      }
    };
    ws.onclose = function () { clearInterval(dog); root.classList.remove("is-live"); retry(); };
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
    var real = Date.now();
    S.L.px = S.L.px.filter(function (o) { return real - o.t < WIN + 4000; }); S.L.ev = S.L.ev.filter(function (o) { return real - o.t < WIN + 4000; });
    if (S.rp) advance(pnow);
    var D = S.rp || S.L, now = S.rp ? S.rp.now : real; S.ev = D.ev; S.px = D.px;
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
    var ty = top + 6;
    if (S.rp) { tag([["Replay · " + when(S.rp.rec.start) + (S.rp.rec.src ? " · " + S.rp.rec.src : ""), "700 15px Inter, sans-serif", "rgb(" + INK + ")"], [Math.round(S.rp.speed) + "× faster than it happened", "13px Inter, sans-serif", "rgba(" + INK + ",.8)"]], 4, ty); ty += 48; }
    if (cv > (S.rp && S.rp.rec.src === "OKX" ? 1e6 : 4e6)) tag([["Cascade", "700 15px Inter, sans-serif", "rgb(" + INK + ")"], [usd(cv) + " of " + (cs === "L" ? "longs" : "shorts") + " closed in 30 seconds", "13px Inter, sans-serif", "rgba(" + INK + ",.8)"]], 4, ty);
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
    var began = S.rp ? S.rp.rec.from : S.since, span = Math.min(5, (now - began) / 60000);
    var pace = (span >= 2 && all) ? m1 / (all / span) : 0;
    put(vis, sumL, sumS, pace, big);
  }
  // the readouts are written in every frame: only what changed touches the page, so it is not laid out again for nothing
  function text(sel, v) { var e = $(sel); v = String(v); if (e.textContent !== v) e.textContent = v; }
  function put(vis, sumL, sumS, pace, big) {
    var watched = !S.rp && Date.now() - S.since < WIN;
    text("[data-lq=k]", watched ? "so far" : "last 5 min");
    text("[data-lq=k2]", watched ? "so far" : "last 5 min");
    text("[data-lq=long]", vis ? usd(sumL) : "—");
    text("[data-lq=short]", vis ? usd(sumS) : "—");
    text("[data-lq=big]", big ? usd(big.v) + " " + big.c + " " + (big.side === "L" ? "long" : "short") : "—");
    text("[data-lq=pace]", pace ? pace.toFixed(1) + "× the usual" : "—");
    var px = $("[data-lq=px]");
    if (vis && vis.length) {
      var a = vis[0].p, b = vis[vis.length - 1].p, ch = (b / a - 1) * 100, cls = ch >= .005 ? "mv--up" : ch <= -.005 ? "mv--down" : "";
      var h = "$" + fmt(b) + ' <span class="lq__ch ' + cls + '">' + (cls === "mv--up" ? "+" : cls ? "−" : "") + Math.abs(ch).toFixed(2) + "%</span>";
      if (px.getAttribute("data-was") !== h) { px.innerHTML = h; px.setAttribute("data-was", h); }
    } else if (px.getAttribute("data-was") !== "—") { px.textContent = "—"; px.setAttribute("data-was", "—"); }
  }

  // drawn only while some of it is on screen: out of sight it waits, and goes on where it is when it comes back
  var onScreen = true;
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { onScreen = e[e.length - 1].isIntersecting; }).observe(root);
  function frame(pnow) {
    if (onScreen) draw(pnow);
    if (RM) setTimeout(function () { requestAnimationFrame(frame); }, 1000); else requestAnimationFrame(frame);
  }
  c.addEventListener("pointermove", function (ev) {
    var r = c.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top, best = null, bd = Infinity;
    S.ev.forEach(function (o) { if (o.sx == null || !pass(o)) return; var d = Math.hypot(o.sx - mx, o.sy - my); if (d < Math.max(8, o.r) && d < bd) { bd = d; best = o; } });
    S.hover = best;
    $(".lq__read").innerHTML = best ? "<b>" + best.c + "</b> " + (best.side === "L" ? "long" : "short") + " closed at <b>$" + (best.at >= 100 ? fmt(best.at) : best.at.toPrecision(4)) + "</b>: <b>" + usd(best.v) + "</b> · " + (S.rp ? new Date(best.t).toTimeString().slice(0, 8) : Math.round((Date.now() - best.t) / 1000) + "s ago") : "Point at a bubble to read it.";
  });
  c.addEventListener("pointerleave", function () { S.hover = null; });
  root.querySelectorAll("[data-c]").forEach(function (b) {
    b.addEventListener("click", function () {
      root.querySelectorAll("[data-c]").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      S.filter = b.getAttribute("data-c"); FEED.innerHTML = "";
      S.ev.slice(-40).forEach(feed);
    });
  });
  // ---- the recorded cascades: a list under the chart, the last one under the figures, and their replay
  var API = root.getAttribute("data-api"), MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function when(t) { var d = new Date(t); return d.getDate() + " " + MON[d.getMonth()] + ", " + d.toTimeString().slice(0, 5); }
  function mins(ms) { var m = Math.round(ms / 60000); return m < 1 ? "under a minute" : m === 1 ? "1 minute" : m + " minutes"; }
  function move(btc) {
    if (!btc) return "";
    var ch = (btc[1] / btc[0] - 1) * 100, cls = ch >= .05 ? "mv--up" : ch <= -.05 ? "mv--down" : "";
    return ' · Bitcoin <span class="' + cls + '">' + (cls === "mv--up" ? "+" : cls ? "−" : "") + Math.abs(ch).toFixed(1) + "%</span>";
  }
  function line(k) { return usd(k.total) + " of " + (k.side === "L" ? "longs" : "shorts") + (k.src ? " on " + k.src : "") + " in " + mins(k.end - k.start) + move(k.btc); }
  function listCascades() {
    if (!API) return;
    fetch(API + "/cascades").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var list = (d && d.cascades || []).filter(function (k) { return k && /^\d+$/.test(k.id) && k.total > 0; });
      var past = root.querySelector(".lq__past"), last = root.querySelector(".lq__last");
      if (!list.length) { past.hidden = true; last.hidden = true; return; }
      past.querySelector("ol").innerHTML = list.slice(0, 10).map(function (k) {
        return '<li><span class="lq__t">' + when(k.start) + '</span><span>' + line(k) + '</span><button type="button" class="btn btn--ghost btn--sm" data-replay="' + k.id + '">Replay</button></li>';
      }).join("");
      past.hidden = false;
      last.innerHTML = '<span class="lq__last-k">Last cascade</span> ' + when(list[0].start) + " · " + line(list[0]) + ' <button type="button" class="btn btn--ghost btn--sm" data-replay="' + list[0].id + '">Replay</button>';
      last.hidden = false;
    }).catch(function () {});
  }
  function replay(id, btn) {
    if (btn) btn.disabled = true;
    fetch(API + "/cascades/" + id).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (rec) {
      if (btn) btn.disabled = false;
      var px = (rec.px || []).map(function (q) { return { t: q[0], p: q[1] }; });
      var ev = (rec.ev || []).map(function (e) { return { t: e[0], side: e[1], v: e[2], c: String(e[3]), at: e[4], p: priceIn(px, e[0]) }; }).filter(function (e) { return e.p != null; });
      if (!px.length) return;
      var dur = rec.to - rec.from, speed = Math.max(4, dur / 40000);
      S.rp = { rec: rec, allPx: px, allEv: ev, px: [], ev: [], i: 0, j: 0, speed: speed, p0: performance.now(), now: rec.from };
      root.classList.add("is-replay"); FEED.innerHTML = ""; S.hover = null;
      $(".lq__live").hidden = false;
      $("[data-lq=mode]").textContent = "Replay";
      root.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "start" });
    }).catch(function () { if (btn) btn.disabled = false; });
  }
  function advance(pnow) {
    var r = S.rp; r.now = Math.min(r.rec.to, r.rec.from + (pnow - r.p0) * r.speed);
    while (r.j < r.allPx.length && r.allPx[r.j].t <= r.now) r.px.push(r.allPx[r.j++]);
    while (r.i < r.allEv.length && r.allEv[r.i].t <= r.now) { var e = r.allEv[r.i++]; e.born = pnow; r.ev.push(e); feed(e); }
  }
  function backToLive() {
    S.rp = null; root.classList.remove("is-replay"); $(".lq__live").hidden = true; $("[data-lq=mode]").textContent = "Live";
    FEED.innerHTML = ""; S.L.ev.slice(-40).forEach(feed); S.hover = null;
  }
  root.addEventListener("click", function (e) {
    var b = e.target.closest("[data-replay]"); if (b) replay(b.getAttribute("data-replay"), b);
    if (e.target.closest(".lq__live")) backToLive();
  });
  listCascades(); setInterval(listCascades, 300000);

  // ---- by coin, on OKX: the sums the recorder keeps (worker-cascades/src/totals.js), as a heat map; owner, 16 Dec 2026
  var M = { el: root.querySelector(".lqm"), h: 24, d: null };
  var big = function (v) { return v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "B" : v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? "$" + Math.round(v / 1e3) + "K" : "$" + Math.round(v); };
  var NAME = { 1: "Last hour", 4: "Last 4 hours", 12: "Last 12 hours", 24: "Last 24 hours" };
  var esc = function (s) { return String(s).replace(/[^A-Za-z0-9 .]/g, ""); };
  // a squarified treemap: [item, left, top, width, height] for every item, largest first
  function tiles(items, W, H) {
    var out = [];
    (function lay(list, x, y, w, h) {
      if (!list.length) return;
      var short = Math.min(w, h), row = [], best = Infinity, s = 0, i = 0;
      for (; i < list.length; i++) {
        var s2 = s + list[i].a, mx = list[i].a, mn = list[i].a;
        row.forEach(function (r) { mx = Math.max(mx, r.a); mn = Math.min(mn, r.a); });
        var worst = Math.max(short * short * mx / (s2 * s2), s2 * s2 / (short * short * mn));
        if (worst > best) break;
        best = worst; row.push(list[i]); s = s2;
      }
      var th = s / short, o = 0;
      row.forEach(function (r) { var l = r.a / th; out.push(w >= h ? [r, x, y + o, th, l] : [r, x + o, y, l, th]); o += l; });
      if (w >= h) lay(list.slice(i), x + th, y, w - th, h); else lay(list.slice(i), x, y + th, w, h - th);
    })(items, 0, 0, W, H);
    return out;
  }
  function drawMap() {
    if (!M.d) return;
    var v = M.d.hours[M.h], map = M.el.querySelector(".lqm__map"), none = M.el.querySelector(".lqm__none");
    var sum = v ? v.long + v.short : 0;
    none.hidden = sum > 0; map.hidden = !(sum > 0);
    if (!(sum > 0)) { none.textContent = "Nothing was closed on OKX in the " + NAME[M.h].toLowerCase() + "."; return; }
    // at most 24 tiles: the smaller coins join the rest as "Others"
    var list = v.coins.slice(0, 23).map(function (c) { return { c: esc(c[0]), l: c[1], s: c[2] }; }), rest = v.coins.slice(23).reduce(function (r, c) { return [r[0] + c[1], r[1] + c[2]]; }, (v.rest || [0, 0]).slice());
    if (rest[0] + rest[1] > 0) list.push({ c: "Others", l: rest[0], s: rest[1] });
    list.sort(function (a, b) { return b.l + b.s - a.l - a.s; });
    var W = map.clientWidth, H = map.clientHeight;
    list.forEach(function (i) { i.a = (i.l + i.s) / sum * W * H; });
    var old = {}; [].forEach.call(map.children, function (li) { old[li.getAttribute("data-c")] = li; });
    tiles(list, W, H).forEach(function (t) {
      var i = t[0], w = Math.max(0, t[3] - 2), h = Math.max(0, t[4] - 2), tot = i.l + i.s, long = i.l >= i.s, share = (long ? i.l : i.s) / tot;
      var dom = Math.min(1, (share - .5) * 2.4 + .25), rgb = long ? LONG : SHORT, li = old[i.c] || document.createElement("li");
      delete old[i.c];
      li.setAttribute("data-c", i.c);
      li.style.cssText = "left:" + t[1].toFixed(1) + "px;top:" + t[2].toFixed(1) + "px;width:" + w.toFixed(1) + "px;height:" + h.toFixed(1) + "px;background:radial-gradient(ellipse 70% 70% at 50% 55%,rgba(" + rgb + "," + (.16 + .26 * dom).toFixed(2) + "),rgba(" + rgb + "," + (.02 + .05 * dom).toFixed(2) + ") 100%);box-shadow:inset 0 0 0 1px rgba(" + rgb + "," + (.3 + .4 * dom).toFixed(2) + ")";
      var side = (long ? "Longs " : "Shorts ") + Math.round(share * 100) + "%", fs = Math.max(11, Math.min(44, Math.sqrt(w * h) / 6.5));
      li.title = i.c + " · " + big(tot) + " · " + side; li.setAttribute("aria-label", i.c + ", " + big(tot) + " closed, " + side.toLowerCase());
      li.innerHTML = !(w > 38 && h > 20) ? "" : '<b style="font-size:' + fs.toFixed(1) + 'px">' + i.c + "</b>" +
        (w > 70 && h > 46 ? '<span style="font-size:' + Math.max(11, fs * .62).toFixed(1) + 'px">' + big(tot) + "</span>" : "") +
        (w > 120 && h > 90 ? '<i style="font-size:' + Math.max(11, Math.min(14, fs * .36)).toFixed(1) + 'px">' + side + "</i>" : "");
      if (!li.parentNode) map.appendChild(li);
    });
    for (var k in old) map.removeChild(old[k]);
  }
  function drawTotals() {
    var d = M.d, day = d.hours[24], b = day && day.big;
    M.el.querySelector(".lqm__tot dl").innerHTML = [1, 4, 12, 24].map(function (h) {
      var v = d.hours[h] || { long: 0, short: 0 }, tot = v.long + v.short;
      return '<div class="lqm__row"><div><dt>' + NAME[h] + "</dt><dd>" + big(tot) + "</dd></div>" +
        (tot > 0 ? '<div class="lqm__bar"><span class="is-l" style="width:' + (v.long / tot * 100).toFixed(1) + '%"></span><span class="is-s"></span></div>' : "") +
        '<div class="lqm__ls"><span>Longs ' + big(v.long) + "</span><span>Shorts " + big(v.short) + "</span></div></div>";
    }).join("");
    var p = M.el.querySelector(".lqm__big");
    p.hidden = !b;
    if (b) p.innerHTML = "Largest, last 24 hours: <b>" + big(b[0]) + "</b>, a " + (b[2] === "L" ? "long" : "short") + " on " + esc(b[1]) + (b[3] > 0 ? " at $" + (b[3] >= 100 ? fmt(b[3]) : (+b[3]).toPrecision(4)) : "");
    // until a whole day has been counted, say since when
    M.el.querySelector("[data-lqm=since]").textContent = d.since && d.at - d.since < 86400000 ? "Counted since " + when(d.since) + "." : "";
  }
  function loadMap() {
    if (!API || !M.el || document.hidden) return;
    fetch(API + "/totals").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      if (!d || !d.hours || !d.since) return;
      M.d = d; M.el.hidden = false; drawTotals(); drawMap();
    }).catch(function () {});
  }
  if (M.el) {
    M.el.addEventListener("click", function (e) {
      var b = e.target.closest("[data-h]"); if (!b) return;
      M.el.querySelectorAll("[data-h]").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      M.h = +b.getAttribute("data-h"); drawMap();
    });
    addEventListener("resize", drawMap);
    loadMap(); setInterval(loadMap, 60000);
  }

  var at = new Date(S.since);
  document.querySelector("[data-lq=since]").textContent = "Watching since " + at.toTimeString().slice(0, 5);
  addEventListener("resize", size);
  size(); connect(); requestAnimationFrame(frame);
})();
