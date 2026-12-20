/* Crypto, Pulse (crypto/pulse/; owner-approved sketch, 6 Dec 2026: docs/proposals/crypto-pulse.html).
   Bitcoin's queue of transactions, live from mempool.space's public API (no key, no cookies):
   - the queue's fee bands (/v1/fees/mempool-blocks) seed the lights already waiting, which carry no
     transaction of their own and are read as "in the queue at about n sat/vB";
   - the transactions just sent (/mempool/recent, every 3 seconds) fall in as named lights;
   - a new block (/blocks/tip/height, every 15 seconds; /v1/blocks for its pool) takes the lights that fit.
   Each light waits by its fee, the dearest at the left; a dashed line marks what fits in the next block.
   Polling stops while the tab is hidden or the reader pauses; under reduced motion nothing falls or flies. */
(function () {
  "use strict";
  var root = document.querySelector(".pu");
  if (!root) return;
  var API = "https://mempool.space/api";
  var RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INK = "242,243,243", AMB = "255,176,72";
  var FEEC = [[0, [120, 132, 150], .38], [.55, [255, 176, 72], .8], [.85, [255, 217, 154], .95], [1, [255, 244, 228], 1]];
  var N = 1400;            // lights on screen
  var c = root.querySelector(".pu__c"), x = c.getContext("2d"), W = 0, H = 0;
  var $ = function (s) { return root.querySelector(s); };
  var lerp = function (a, b, t) { return a + (b - a) * t; }, ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var gauss = function () { return Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(6.283 * Math.random()); };
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };
  var fee = function (f) { return (f >= 10 ? f.toFixed(0) : f >= 1 ? f.toFixed(1) : f.toFixed(2)) + " sat/vB"; };
  var btc = function (sats) { var b = sats / 1e8; return (b >= 100 ? fmt(b) : b >= 1 ? b.toFixed(2) : b >= .01 ? b.toFixed(3) : b.toFixed(5)) + " BTC"; };

  var S = { lights: [], seen: {}, chain: [], height: 0, last: 0, bands: null, total: 0, depth: 0, cut: 0, fly: null, paused: false, hover: null, ok: false };

  function feeCol(q) {
    for (var i = 1; i < FEEC.length; i++) if (q <= FEEC[i][0]) {
      var a = FEEC[i - 1], b = FEEC[i], k = (q - a[0]) / (b[0] - a[0]);
      return [a[1].map(function (v, j) { return Math.round(lerp(v, b[1][j], k)); }).join(","), lerp(a[2], b[2], k)];
    }
    return [FEEC[3][1].join(","), 1];
  }
  function get(path) { return fetch(API + path, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }

  // a fee drawn from the queue: a projected block by its share of the queue, then a fee inside its band
  function drawFee() {
    var b = S.bands, u = Math.random() * S.total, i = 0;
    for (; i < b.length - 1 && u > b[i].blockVSize; i++) u -= b[i].blockVSize;
    var r = b[i].feeRange, q = [0, .1, .25, .5, .75, .9, 1], p = Math.random(), j = 1;
    while (j < q.length - 1 && p > q[j]) j++;
    return lerp(r[j - 1], r[j], (p - q[j - 1]) / (q[j] - q[j - 1]));
  }
  function seedLight(fade) {
    return { fee: drawFee(), yj: gauss(), ph: Math.random() * 6.28, r: 1 + Math.random() * 1.1, seed: true, t0: fade ? performance.now() : 0, fade: fade ? 900 : 0 };
  }
  function readBands(b) {
    S.bands = b; S.total = b.reduce(function (s, k) { return s + k.blockVSize; }, 0);
    S.cut = b[0] ? b[0].feeRange[0] : 0;
    $("[data-pu=fee]").textContent = b[0] ? fee(S.cut) : "—";
    $("[data-pu=pays]").textContent = b[0] ? btc(b[0].totalFees) : "—";
  }
  function readMempool(m) { S.depth = Math.max(1, Math.ceil(m.vsize / 1e6)); $("[data-pu=wait]").textContent = fmt(m.count); }
  function readBlocks(bl) {
    bl = bl.slice().sort(function (a, b) { return a.height - b.height; });
    S.chain = bl.slice(-10).map(function (b) { return { h: b.height }; });
    var top = bl[bl.length - 1]; S.height = top.height; S.last = top.timestamp * 1000;
    $("[data-pu=h]").textContent = fmt(S.height);
    return top;
  }
  function news(b) {
    var pool = b.extras && b.extras.pool ? b.extras.pool.name : "a miner", rw = b.extras ? b.extras.reward : 0, tf = b.extras ? b.extras.totalFees : 0;
    $(".pu__news").innerHTML = "Block <b>" + fmt(b.height) + "</b> found by <b>" + pool.replace(/[<&]/g, "") + "</b>: " + fmt(b.tx_count) + " transactions"
      + (rw ? ", " + btc(rw) + " to the miner, " + btc(tf) + " of it in fees." : ".");
  }

  function start() {
    Promise.all([get("/v1/fees/mempool-blocks"), get("/mempool"), get("/v1/blocks")]).then(function (r) {
      readBands(r[0]); readMempool(r[1]); news(readBlocks(r[2]));
      for (var i = 0; i < N; i++) S.lights.push(seedLight(false));
      S.ok = true; root.classList.add("is-live");
      recent(true); loop();
    }).catch(fail);
  }
  function fail() {
    root.classList.add("is-failed");
    $(".pu__news").textContent = "";
  }

  // the transactions just sent: they fall in, each in place of a waiting light near its fee
  function recent(first) {
    if (!S.ok || S.paused || document.hidden) return;
    get("/mempool/recent").then(function (list) {
      list.reverse().forEach(function (t, i) {
        if (S.seen[t.txid]) return;
        S.seen[t.txid] = 1;
        var f = t.fee / t.vsize, idx = -1, best = 1e9;
        for (var k = 0; k < S.lights.length; k++) { var l = S.lights[k]; if (l.seed && !l.gone) { var d = Math.abs(Math.log((l.fee + .01) / (f + .01))); if (d < best) { best = d; idx = k; } } }
        var light = { id: t.txid, fee: f, vb: t.vsize, sats: t.value, yj: gauss(), ph: Math.random() * 6.28, r: Math.max(1, Math.min(4.6, .9 + Math.sqrt(t.value / 1e8) * 1.6)),
          t0: performance.now() + (first ? 0 : i * 250), fall: RM || first ? 0 : 1300 };
        if (idx >= 0) { light.rkS = S.lights[idx].rkS; S.lights[idx] = light; } else S.lights.push(light);
      });
      var keys = Object.keys(S.seen); if (keys.length > 4000) keys.slice(0, 2000).forEach(function (k) { delete S.seen[k]; });
    }).catch(function () {});
  }
  function tip() {
    if (!S.ok || S.paused || document.hidden || S.fly) return;
    get("/blocks/tip/height").then(function (h) {
      if (h <= S.height) return;
      return Promise.all([get("/v1/blocks"), get("/v1/fees/mempool-blocks"), get("/mempool")]).then(function (r) {
        var b = r[0].slice().sort(function (a, z) { return z.height - a.height; })[0];
        mine(b); readBands(r[1]); readMempool(r[2]);
      });
    }).catch(function () {});
  }
  function stats() {
    if (!S.ok || S.paused || document.hidden || S.fly) return;
    Promise.all([get("/v1/fees/mempool-blocks"), get("/mempool")]).then(function (r) { readBands(r[0]); readMempool(r[1]); }).catch(function () {});
  }

  // a block found: the lights that fit (the dearest, up to the next block's share of the queue) leave with it
  function mine(b) {
    var now = performance.now(), live = S.lights.filter(function (l) { return !l.gone; }).sort(function (a, z) { return z.fee - a.fee; });
    var share = S.bands && S.bands[0] ? S.bands[0].blockVSize / S.total : .1, n = Math.max(1, Math.round(live.length * share));
    live.slice(0, n).forEach(function (l) { l.gone = true; });
    S.fly = { t0: now, h: b.height, b: b };
    S.height = b.height; S.last = b.timestamp * 1000;
    $("[data-pu=h]").textContent = fmt(S.height);
    news(b);
  }
  function land() {
    S.chain.push({ h: S.fly.h }); if (S.chain.length > 12) S.chain.shift();
    var keep = S.lights.filter(function (l) { return !l.gone; });
    while (keep.length < N) keep.push(seedLight(!RM));
    S.lights = keep; S.fly = null;
  }

  function size() {
    var d = Math.min(2, devicePixelRatio || 1), r = c.getBoundingClientRect();
    W = r.width; H = r.height; c.width = Math.round(W * d); c.height = Math.round(H * d); x.setTransform(d, 0, 0, d, 0, 0);
  }
  function layout() {
    var left = Math.min(260, W * .24), right = W - 14;
    return { left: left, right: right, y0: H * .6, spread: H * .17, fx: function (r) { return left + 30 + r * (right - left - 30); } };
  }
  function tag(lines, px, py, align) {
    x.save(); x.textAlign = align || "left"; x.shadowColor = "rgba(0,0,0,.95)"; x.shadowBlur = 8;
    lines.forEach(function (l, i) { x.font = l[1]; x.fillStyle = l[2]; x.fillText(l[0], px, py + i * 17); x.fillText(l[0], px, py + i * 17); });
    x.restore();
  }

  function draw(now) {
    var L = layout(); x.clearRect(0, 0, W, H);
    var fly = S.fly, ft = fly ? now - fly.t0 : 0, flash = fly ? Math.max(0, 1 - Math.abs(ft - 1700) / 900) : 0;
    // the horizon
    var hz = x.createLinearGradient(0, 0, W, 0);
    hz.addColorStop(0, "rgba(" + INK + ",0)"); hz.addColorStop(.25, "rgba(" + INK + "," + (.35 + .55 * flash) + ")"); hz.addColorStop(.7, "rgba(" + INK + "," + (.12 + .3 * flash) + ")"); hz.addColorStop(1, "rgba(" + INK + ",0)");
    x.fillStyle = hz; x.fillRect(0, L.y0 - .5, W, 1);
    [[18, .05], [6, .09]].forEach(function (p) {
      var a = p[1] * (1 + 2.5 * flash), g = x.createLinearGradient(0, L.y0 - p[0], 0, L.y0 + p[0]);
      g.addColorStop(0, "rgba(" + INK + ",0)"); g.addColorStop(.5, "rgba(" + INK + "," + a + ")"); g.addColorStop(1, "rgba(" + INK + ",0)");
      x.fillStyle = g; x.fillRect(0, L.y0 - p[0], W, p[0] * 2);
    });
    // the queue by fee, the dearest at the left; the next block's line where the fee drops below its cut
    var live = S.lights.filter(function (l) { return !l.gone; }).sort(function (a, b) { return b.fee - a.fee; }), n = live.length, ci = n - 1;
    var share = S.bands && S.bands[0] ? S.bands[0].blockVSize / S.total : .1;
    ci = Math.max(0, Math.min(n - 1, Math.round(n * share)));
    live.forEach(function (l, i) { l.rk = i / Math.max(1, n - 1); if (l.rkS == null) l.rkS = l.rk; l.rkS += (l.rk - l.rkS) * .08; });
    var cx = L.fx(ci / Math.max(1, n - 1));
    (function () {
      var R0 = L.spread * 2.4, sx = Math.max(.4, (cx - L.left) / R0); x.save(); x.translate(cx, L.y0); x.scale(sx, 1);
      var g = x.createRadialGradient(0, 0, 0, 0, 0, R0); g.addColorStop(0, "rgba(" + AMB + ",.075)"); g.addColorStop(1, "rgba(" + AMB + ",0)");
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, R0, 0, 6.29); x.fill(); x.restore();
    })();
    x.setLineDash([3, 5]); x.strokeStyle = "rgba(" + INK + ",.35)"; x.beginPath(); x.moveTo(cx, 34); x.lineTo(cx, H - 40); x.stroke(); x.setLineDash([]);
    x.font = "500 13px Inter, sans-serif"; x.fillStyle = "rgb(" + INK + ")"; x.textAlign = "right"; x.fillText("Next block", cx - 8, 30);
    x.font = "13px Inter, sans-serif"; x.fillStyle = "rgba(" + INK + ",.62)"; x.textAlign = "left"; x.fillText("Waiting · " + S.depth + (S.depth === 1 ? " block" : " blocks") + " deep", cx + 8, 30);
    x.fillStyle = "rgba(" + INK + ",.45)"; x.font = "12px Inter, sans-serif";
    (W < 640 ? [0, .5, 1] : [.02, .25, .5, .75, .98]).forEach(function (q) {
      var l = live[Math.round(q * (n - 1))]; if (!l) return; var fx = L.fx(q);
      x.fillRect(fx, H - 30, 1, 5); x.textAlign = q === 0 ? "left" : q === 1 ? "right" : "center"; x.fillText(fee(l.fee), fx, H - 12);
    });
    if (W >= 640) { x.textAlign = "left"; x.fillText("← pays more", L.left - 120, H - 12); }
    // the lights
    var bx = L.left - 34, by = L.y0;
    x.globalCompositeOperation = "lighter";
    S.lights.forEach(function (l) {
      var rk = l.rkS == null ? .5 : l.rkS, tx = L.fx(rk) + Math.sin(now / 2400 + l.ph) * 2.2, ty = L.y0 + l.yj * L.spread * .85 + Math.cos(now / 3100 + l.ph) * 2;
      var fc = feeCol(1 - rk), col = fc[0], a = fc[1], r = l.r;
      if (now < l.t0) return;
      if (l.fade && now - l.t0 < l.fade) a *= (now - l.t0) / l.fade;
      if (l.fall && now - l.t0 < l.fall) {
        var k = ease((now - l.t0) / l.fall), px = lerp(tx + 120, tx, k), py = lerp(-20, ty, k);
        x.strokeStyle = "rgba(" + col + "," + (.55 * (1 - k)) + ")"; x.lineWidth = r * .9; x.beginPath(); x.moveTo(px + 34 * (1 - k), py - 70 * (1 - k)); x.lineTo(px, py); x.stroke();
        tx = px; ty = py; a = Math.min(1, a + .4 * (1 - k));
      }
      if (l.gone) {
        if (!fly) return;
        var q = RM ? 1 : ease(Math.min(1, ft / 1300)), ex = bx + (l.yj * 5) % 12, ey = by + (l.ph * 3) % 12 - 6, mx = (tx + ex) / 2, my = Math.min(ty, ey) - 60 - (l.ph * 13) % 50;
        tx = (1 - q) * (1 - q) * tx + 2 * (1 - q) * q * mx + q * q * ex; ty = (1 - q) * (1 - q) * ty + 2 * (1 - q) * q * my + q * q * ey;
        a *= 1 - Math.max(0, (ft - 1100) / 400); if (a <= 0) return;
      }
      l.sx = tx; l.sy = ty;
      if (r > 1.6) { var g = x.createRadialGradient(tx, ty, 0, tx, ty, r * 4); g.addColorStop(0, "rgba(" + col + "," + (a * .28) + ")"); g.addColorStop(1, "rgba(" + col + ",0)"); x.fillStyle = g; x.beginPath(); x.arc(tx, ty, r * 4, 0, 6.29); x.fill(); }
      x.fillStyle = l === S.hover ? "rgb(" + INK + ")" : "rgba(" + col + "," + a + ")";
      x.beginPath(); x.arc(tx, ty, r, 0, 6.29); x.fill();
    });
    x.globalCompositeOperation = "source-over";
    // the largest sums just sent, named, never on top of one another
    S.lights.filter(function (l) { return !l.seed && !l.gone && l.sats >= 20e8 && l.sx != null && !(l.fall && now - l.t0 < l.fall); })
      .sort(function (a, b) { return b.sats - a.sats; })
      .reduce(function (o, l) { if (o.length < (W < 640 ? 2 : 4) && o.every(function (q) { return Math.abs(q.sx - l.sx) > 80 || Math.abs(q.sy - l.sy) > 30; })) o.push(l); return o; }, [])
      .forEach(function (l) {
        x.strokeStyle = "rgba(" + INK + ",.45)"; x.lineWidth = 1; x.beginPath(); x.arc(l.sx, l.sy, l.r + 7 + (RM ? 0 : Math.sin(now / 700 + l.ph) * 1.5), 0, 6.29); x.stroke();
        tag([[fmt(l.sats / 1e8) + " BTC", "600 12px Inter, sans-serif", "rgb(" + INK + ")"]], Math.max(34, Math.min(W - 34, l.sx)), l.sy - l.r - 13, "center");
      });
    if (S.hover && S.hover.sx != null && !S.hover.gone) {
      var h = S.hover, right = h.sx < W - 190;
      x.strokeStyle = "rgba(" + INK + ",.9)"; x.lineWidth = 1; x.beginPath(); x.arc(h.sx, h.sy, h.r + 5, 0, 6.29); x.stroke();
      tag(h.seed ? [["In the queue", "600 13px Inter, sans-serif", "rgb(" + INK + ")"], ["about " + fee(h.fee), "12px Inter, sans-serif", "rgba(" + INK + ",.75)"]]
        : [[btc(h.sats), "600 13px Inter, sans-serif", "rgb(" + INK + ")"], [fee(h.fee) + " · " + (h.fee >= S.cut ? "next block" : "waiting"), "12px Inter, sans-serif", "rgba(" + INK + ",.75)"]],
        h.sx + (right ? 14 : -14), h.sy - 4, right ? "left" : "right");
    }
    // the chain, on the horizon at the left, and the block being made
    var B = 34, gap = 12, shift = fly ? ease(Math.max(0, Math.min(1, (ft - 1500) / 900))) : 0;
    for (var i = S.chain.length - 1, k = 0; i >= 0; i--, k++) {
      var xx = bx - B / 2 - (k + shift) * (B + gap) - B - gap, op = Math.max(0, 1 - k * .14);
      if (xx < -B) continue;
      x.strokeStyle = "rgba(" + INK + "," + (.55 * op) + ")"; x.lineWidth = 1; x.strokeRect(xx, by - B / 2, B, B);
      x.fillStyle = "rgba(" + INK + "," + ((k === 0 ? .22 : .07) * op) + ")"; x.fillRect(xx, by - B / 2, B, B);
      if (k < 4) { x.fillStyle = "rgba(" + INK + "," + (.6 * op) + ")"; x.font = "11px Inter, sans-serif"; x.textAlign = "center"; x.fillText(fmt(S.chain[i].h), xx + B / 2, by + B / 2 + 16); }
      if (k < S.chain.length - 1) { x.fillStyle = "rgba(" + INK + "," + (.3 * op) + ")"; x.fillRect(xx + B, by - .5, gap, 1); }
    }
    if (fly) {
      var kk = RM ? 1 : ease(Math.max(0, Math.min(1, (ft - 900) / 700))), s = B * kk;
      x.shadowColor = "rgba(" + INK + ",.9)"; x.shadowBlur = RM ? 0 : 28 * (1 - Math.max(0, (ft - 1800) / 800));
      x.fillStyle = "rgba(" + INK + "," + (.85 * kk) + ")"; x.fillRect(bx - s / 2 - shift * (B + gap), by - s / 2, s, s); x.shadowBlur = 0;
      if (!RM && ft > 1500 && ft < 3200) { var qq = (ft - 1500) / 1700; x.strokeStyle = "rgba(" + INK + "," + (.5 * (1 - qq)) + ")"; x.lineWidth = 1.2; x.beginPath(); x.ellipse(bx - shift * (B + gap), by, 20 + qq * 260, 8 + qq * 60, 0, 0, 6.29); x.stroke(); }
      if (ft > (RM ? 1200 : 2600)) land();
    } else {
      x.setLineDash([2, 4]); x.strokeStyle = "rgba(" + INK + ",.3)"; x.strokeRect(bx - B / 2, by - B / 2, B, B); x.setLineDash([]);
      x.fillStyle = "rgba(" + INK + ",.5)"; x.font = "11px Inter, sans-serif"; x.textAlign = "center"; x.fillText(fmt(S.height + 1), bx, by + B / 2 + 16);
    }
    var sec = Math.max(0, Math.floor((Date.now() - S.last) / 1000));
    var clk = $("[data-pu=clock]"), ct = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
    if (clk.textContent !== ct) clk.textContent = ct;   // once a second, not in every frame
  }

  // drawn only while some of it is on screen: out of sight it waits, and goes on where it is when it comes back
  var onScreen = true;
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { onScreen = e[e.length - 1].isIntersecting; }).observe(root);
  var raf = 0;
  function frame(now) {
    raf = 0;
    if (!S.paused && onScreen) draw(now);
    if (RM) setTimeout(function () { raf = requestAnimationFrame(frame); }, 1000); else raf = requestAnimationFrame(frame);
  }
  function loop() {
    size(); raf = requestAnimationFrame(frame);
    setInterval(recent, 3000); setInterval(tip, 15000); setInterval(stats, 60000);
  }

  c.addEventListener("pointermove", function (e) {
    var r = c.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, best = null, bd = 144;
    S.lights.forEach(function (l) { if (l.sx == null || l.gone) return; var d = (l.sx - mx) * (l.sx - mx) + (l.sy - my) * (l.sy - my); if (d < bd) { bd = d; best = l; } });
    S.hover = best;
    var rd = $(".pu__read");
    rd.innerHTML = !best ? "Point at a light to read its transaction."
      : best.seed ? "A transaction in the queue, at about <b>" + fee(best.fee) + "</b>."
      : "Transaction <a href=\"https://mempool.space/tx/" + best.id + "\" rel=\"noopener nofollow\" target=\"_blank\">" + best.id.slice(0, 6) + "…" + best.id.slice(-4) + "</a> · moves <b>" + btc(best.sats) + "</b> · pays <b>" + fee(best.fee) + "</b> · " + fmt(best.vb) + " vB · " + (best.fee >= S.cut ? "in the next block" : "waiting");
  });
  c.addEventListener("pointerleave", function () { S.hover = null; });
  $(".pu__pause").addEventListener("click", function (e) {
    S.paused = !S.paused; e.currentTarget.textContent = S.paused ? "Resume" : "Pause";
    root.classList.toggle("is-paused", S.paused);
    if (!S.paused) { recent(); tip(); }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && S.ok) { recent(); tip(); stats(); } });
  addEventListener("resize", function () { if (S.ok) size(); });
  start();
})();
