/* Crypto: Fear & Greed (crypto/fear-greed/; owner, 15 Dec 2026: a section of its own, in the group's light, with
   "not one line that is not needed"). From the JSON in the page (CoinMarketCap's index, one reading a day).
   Under the page head, the last year as a line of amber light with a soft fall of light under it, drawn from its
   first day to today in about three seconds, as Derivatives draws its pulse. Today's figure stands large at the
   left with its word; behind the line, dim, Bitcoin's price on its own scale. No grid and no axes: the index is
   always 0 to 100, and the year's highest and lowest days carry their level and date. Once drawn, pointing at the line or the arrow keys read out any day in the figure
   itself. Under reduced motion it is drawn at once.
   Amber is the group's light, not a rise; the index is a level, so nothing here is red or green. Without this
   script the page keeps its head, its panels and Latest. */
(function () {
  "use strict";
  function tr(s) { return window.AndraI18n ? window.AndraI18n.t(s) : s; }
  var src = document.getElementById("fg-data"), box = document.querySelector(".fgh"); if (!src || !box) return;
  var J; try { J = JSON.parse(src.textContent); } catch (e) { return; }
  if (!J.v || J.v.length < 30) return;
  var DAY = 864e5, MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, dpr = Math.min(window.devicePixelRatio || 1, 2), FONT = " Inter, 'Helvetica Neue', Arial, sans-serif";
  function day(t) { var d = new Date(t); return d.getUTCDate() + " " + tr(MON[d.getUTCMonth()]) + " " + d.getUTCFullYear(); }
  function word(v) { return tr(v < 20 ? "Extreme fear" : v < 40 ? "Fear" : v < 60 ? "Neutral" : v < 80 ? "Greed" : "Extreme greed"); }
  function fonts(fn) { if (document.fonts && document.fonts.load) document.fonts.load("300 12px Inter").then(fn, fn); else fn(); }

  var cv = box.querySelector(".vr__c"), fig = box.querySelector(".dvh__fig b"), say = box.querySelector(".dvh__fig span");
  var t0 = Date.parse(J.start), T = J.d.map(function (k) { return t0 + k * DAY; }), V = J.v, N = V.length;
  var f = still ? 1 : 0, raf = 0, at = null, geo = {}, hi = 0, lo = 0;
  V.forEach(function (v, i) { if (v > V[hi]) hi = i; if (v < V[lo]) lo = i; });
  var P = J.p && J.p.length === N ? J.p : null, pmin = 1e18, pmax = 0, read = box.querySelector(".vr__read");
  if (P) P.forEach(function (v) { if (v != null) { pmin = Math.min(pmin, v); pmax = Math.max(pmax, v); } }); if (P && !(pmax > pmin)) P = null;
  function usd(v) { return "$" + Math.round(v).toLocaleString("en-US"); }
  // a mark for the year's high and low; the low is left alone when it sits on today's light or on the high
  var gap = Math.round(N / 12), marks = [[hi, -1]]; if (N - 1 - lo > gap && Math.abs(lo - hi) > gap) marks.push([lo, 1]);

  function draw() {
    var w = box.clientWidth, h = box.clientHeight; if (!w) return;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); var c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.textBaseline = "middle";
    var narrow = w < 700, pad = Math.max(narrow ? 16 : 24, (w - 1328) / 2), X0 = pad, X1 = w - pad - 30, Tp = narrow ? 150 : 140, B = h - 44, end = Math.round(f * (N - 1)), sel = at != null ? at : end;
    function X(i) { return X0 + (T[i] - T[0]) / (T[N - 1] - T[0]) * (X1 - X0); } function Y(v) { return B - v / 100 * (B - Tp); } geo = { X0: X0, X1: X1 };
    // Bitcoin's price behind, dim, on its own scale
    if (P) { c.beginPath(); var on = false; for (var q = 0; q <= end; q++) { if (P[q] == null) { on = false; continue; } var py = B - (P[q] - pmin) / (pmax - pmin) * (B - Tp); on ? c.lineTo(X(q), py) : c.moveTo(X(q), py); on = true; } c.strokeStyle = "rgba(242,243,243,.3)"; c.lineWidth = 1; c.stroke(); }
    // the line and the light that falls from it
    var grd = c.createLinearGradient(0, Tp, 0, B); grd.addColorStop(0, "rgba(255,176,72,.20)"); grd.addColorStop(1, "rgba(255,176,72,0)");
    c.beginPath(); c.moveTo(X(0), B); for (var i = 0; i <= end; i++) c.lineTo(X(i), Y(V[i])); c.lineTo(X(end), B); c.closePath(); c.fillStyle = grd; c.fill();
    c.globalCompositeOperation = "lighter"; [[16, 0.05], [6, 0.12], [2.2, 0.95]].forEach(function (p) { c.beginPath(); for (var k = 0; k <= end; k++) k ? c.lineTo(X(k), Y(V[k])) : c.moveTo(X(k), Y(V[k])); c.strokeStyle = "rgba(255,176,72," + p[1] + ")"; c.lineWidth = p[0]; c.lineJoin = "round"; c.stroke(); });
    var hx = X(end), hy = Y(V[end]), gr = c.createRadialGradient(hx, hy, 0, hx, hy, 26); gr.addColorStop(0, "rgba(255,200,120,.95)"); gr.addColorStop(0.25, "rgba(255,176,72,.3)"); gr.addColorStop(1, "rgba(255,176,72,0)"); c.fillStyle = gr; c.beginPath(); c.arc(hx, hy, 26, 0, 7); c.fill(); c.globalCompositeOperation = "source-over";
    marks.forEach(function (m) { var p = m[0], s = m[1]; if (p > end) return; var x = X(p), y = Y(V[p]); c.fillStyle = "#ffd99a"; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
      var tx = Math.max(X0 + 38, Math.min(X1 - 38, x)); c.textAlign = "center"; c.font = "400 13px" + FONT; c.fillStyle = "#f2f3f3"; c.fillText(V[p], tx, y + (s < 0 ? -30 : 16)); c.font = "300 12px" + FONT; c.fillStyle = "#a3a8aa"; c.fillText(day(T[p]), tx, y + (s < 0 ? -14 : 32)); });
    if (at != null) { c.fillStyle = "#ffd99a"; c.beginPath(); c.arc(X(at), Y(V[at]), 4, 0, 7); c.fill(); }
    if (read) { var bp = null; if (P) for (var r = sel; r >= 0 && bp == null; r--) bp = P[r]; read.textContent = P ? (at != null ? day(T[sel]) + ": " + V[sel] + ", " + word(V[sel]).toLowerCase() + " · " + tr("Bitcoin") + " " + usd(bp) : tr("The grey line is Bitcoin's price, on its own scale")) : ""; }
    fig.textContent = V[sel]; say.textContent = at != null || f < 1 ? word(V[sel]) + " · " + day(T[sel]) : word(V[sel]);
  }
  function play() { cancelAnimationFrame(raf); at = null; if (still) { f = 1; draw(); return; } var s0 = performance.now(); f = 0; (function tick(n) { f = Math.max(0, Math.min(1, (n - s0) / 3000)); draw(); if (f < 1) raf = requestAnimationFrame(tick); })(s0); }
  function pick(e) { if (f < 1) return; var b = cv.getBoundingClientRect(), x = e.clientX - b.left; if (x < geo.X0 - 10 || x > geo.X1 + 10) { if (at != null) { at = null; draw(); } return; }
    var t = T[0] + Math.max(0, Math.min(1, (x - geo.X0) / (geo.X1 - geo.X0))) * (T[N - 1] - T[0]), best = 0; for (var i = 1; i < N; i++) if (Math.abs(T[i] - t) < Math.abs(T[best] - t)) best = i; if (best !== at) { at = best; draw(); } }
  cv.addEventListener("pointermove", pick); cv.addEventListener("pointerdown", pick); cv.addEventListener("pointerleave", function () { if (at != null) { at = null; draw(); } });
  cv.tabIndex = 0; cv.addEventListener("keydown", function (e) { var dlt = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!dlt || f < 1) return; e.preventDefault(); at = Math.max(0, Math.min(N - 1, (at == null ? N - 1 : at) + dlt * (e.shiftKey ? 30 : 1))); draw(); });
  cv.addEventListener("blur", function () { if (at != null) { at = null; draw(); } });
  box.hidden = false; document.querySelector("main").classList.add("has-race");
  var started = false, go = function () { if (started) return; started = true; play(); };
  fonts(function () { if ("IntersectionObserver" in window) new IntersectionObserver(function (en, ob) { if (en[0].isIntersecting) { ob.disconnect(); go(); } }).observe(box); else go(); });
  if ("ResizeObserver" in window) new ResizeObserver(function () { if (started) draw(); }).observe(box);
})();
