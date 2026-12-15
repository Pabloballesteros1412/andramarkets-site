/* Crypto: Fear & Greed (crypto/fear-greed/; owner, 15 Dec 2026: a section of its own, in the group's light, with
   "not one line that is not needed"). From the JSON in the page (CoinMarketCap's index, one reading a day).
   Under the page head, the last year as a line of amber light with a soft fall of light under it, drawn from its
   first day to today in five seconds, as Derivatives draws its pulse; Replay draws it again. Once drawn it stays
   alive while it is on screen: today's light breathes and every eight seconds a beat of light runs along the line. Today's figure stands large at the
   left with its word; behind the line, dim, Bitcoin's price on its own scale. No grid and no axes: the index is
   always 0 to 100, and the highest and lowest days on show carry their level, their date and Bitcoin's price that
   day. At the right, the stretch on show: three months, a year (as it opens) or every day CoinMarketCap has kept
   (a reader of the Forum, 15 Dec 2026: "the overall timeframe", to see where the index stood lowest against the
   price); choosing one draws the line again. Once drawn, pointing at the line or the arrow keys read out any day in the figure
   itself. Under reduced motion it is drawn at once and nothing moves.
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
  var t0 = Date.parse(J.start), TA = J.d.map(function (k) { return t0 + k * DAY; }), VA = J.v, PA = J.p && J.p.length === VA.length ? J.p : null;
  var T, V, P, N, hi, lo, pmin, pmax, marks;  // the days on show: the last year, or another stretch chosen at the right
  var f = still ? 1 : 0, raf = 0, at = null, geo = {};
  var beat = 0.5, run = null, seen = false, t1 = 0;  // today's light breathing (0 to 1), the beat's place on the line (0 to 1, or none), whether the piece is on screen
  var read = box.querySelector(".vr__read"), chips = [].slice.call(box.querySelectorAll("[data-back]")), back = 365;
  chips.forEach(function (b) { if (b.getAttribute("aria-pressed") === "true") back = +b.getAttribute("data-back"); });
  function usd(v) { return "$" + Math.round(v).toLocaleString("en-US"); }
  function scale() {
    var from = 0, end = TA[TA.length - 1]; if (back) while (from < TA.length - 30 && TA[from] < end - back * DAY) from++;
    T = TA.slice(from); V = VA.slice(from); P = PA ? PA.slice(from) : null; N = V.length; hi = 0; lo = 0; pmin = 1e18; pmax = 0;
    V.forEach(function (v, i) { if (v > V[hi]) hi = i; if (v <= V[lo]) lo = i; });
    if (P) P.forEach(function (v) { if (v != null) { pmin = Math.min(pmin, v); pmax = Math.max(pmax, v); } }); if (P && !(pmax > pmin)) P = null;
    // a mark for the stretch's highest and lowest days, each with Bitcoin's price that day; none on today's light
    marks = []; if (hi < N - 1) marks.push([hi, -1]); if (lo < N - 1 && lo !== hi) marks.push([lo, 1]);
  }
  scale();

  function draw() {
    var w = box.clientWidth, h = box.clientHeight; if (!w) return;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); var c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.textBaseline = "middle";
    var narrow = w < 700, pad = Math.max(narrow ? 16 : 24, (w - 1328) / 2), X0 = pad, X1 = w - pad - 30, Tp = narrow ? 150 : 140, B = h - 84, end = Math.round(f * (N - 1)), sel = at != null ? at : end;
    function X(i) { return X0 + (T[i] - T[0]) / (T[N - 1] - T[0]) * (X1 - X0); } function Y(v) { return B - v / 100 * (B - Tp); } geo = { X0: X0, X1: X1 };
    // Bitcoin's price behind, dim, on its own scale
    if (P) { c.beginPath(); var on = false; for (var q = 0; q <= end; q++) { if (P[q] == null) { on = false; continue; } var py = B - (P[q] - pmin) / (pmax - pmin) * (B - Tp); on ? c.lineTo(X(q), py) : c.moveTo(X(q), py); on = true; } c.strokeStyle = "rgba(242,243,243,.3)"; c.lineWidth = 1; c.stroke(); }
    // the line and the light that falls from it
    var grd = c.createLinearGradient(0, Tp, 0, B); grd.addColorStop(0, "rgba(255,176,72,.20)"); grd.addColorStop(1, "rgba(255,176,72,0)");
    c.beginPath(); c.moveTo(X(0), B); for (var i = 0; i <= end; i++) c.lineTo(X(i), Y(V[i])); c.lineTo(X(end), B); c.closePath(); c.fillStyle = grd; c.fill();
    c.globalCompositeOperation = "lighter"; [[16, 0.05], [6, 0.12], [2.2, 0.95]].forEach(function (p) { var thin = narrow && N > 500 ? 0.6 : 1; c.beginPath(); for (var k = 0; k <= end; k++) k ? c.lineTo(X(k), Y(V[k])) : c.moveTo(X(k), Y(V[k])); c.strokeStyle = "rgba(255,176,72," + p[1] + ")"; c.lineWidth = p[0] * thin; c.lineJoin = "round"; c.stroke(); });
    // a beat of light that runs along the line, and today's light, which breathes
    if (run != null) { var rp = run * (N - 1), r0 = Math.floor(rp), r1 = Math.min(N - 1, r0 + 1), rx = X(r0) + (X(r1) - X(r0)) * (rp - r0), ry = Y(V[r0]) + (Y(V[r1]) - Y(V[r0])) * (rp - r0), fade = Math.sin(Math.PI * run), rg = c.createRadialGradient(rx, ry, 0, rx, ry, 18); rg.addColorStop(0, "rgba(255,225,170," + (0.9 * fade).toFixed(3) + ")"); rg.addColorStop(0.3, "rgba(255,176,72," + (0.28 * fade).toFixed(3) + ")"); rg.addColorStop(1, "rgba(255,176,72,0)"); c.fillStyle = rg; c.beginPath(); c.arc(rx, ry, 18, 0, 7); c.fill(); }
    var hx = X(end), hy = Y(V[end]), hr = 22 + 12 * beat, gr = c.createRadialGradient(hx, hy, 0, hx, hy, hr); gr.addColorStop(0, "rgba(255,200,120,.95)"); gr.addColorStop(0.25, "rgba(255,176,72," + (0.22 + 0.2 * beat).toFixed(3) + ")"); gr.addColorStop(1, "rgba(255,176,72,0)"); c.fillStyle = gr; c.beginPath(); c.arc(hx, hy, hr, 0, 7); c.fill(); c.globalCompositeOperation = "source-over";
    marks.forEach(function (m) { var p = m[0], s = m[1]; if (p > end) return; var x = X(p), y = Y(V[p]); c.fillStyle = "#ffd99a"; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill();
      var note = day(T[p]) + (P && P[p] != null && !narrow ? " · " + usd(P[p]) : ""); c.font = "300 12px" + FONT; var half = c.measureText(note).width / 2 + 2, tx = Math.max(X0 + half, Math.min(X1 + 26 - half, x));
      c.textAlign = "center"; c.fillStyle = "#a3a8aa"; c.fillText(note, tx, y + (s < 0 ? -14 : 32)); c.font = "400 13px" + FONT; c.fillStyle = "#f2f3f3"; c.fillText(V[p], tx, y + (s < 0 ? -30 : 16)); });
    if (at != null) { c.fillStyle = "#ffd99a"; c.beginPath(); c.arc(X(at), Y(V[at]), 4, 0, 7); c.fill(); }
    if (read) { var bp = null; if (P) for (var r = sel; r >= 0 && bp == null; r--) bp = P[r]; read.textContent = P ? (at != null ? day(T[sel]) + ": " + V[sel] + ", " + word(V[sel]).toLowerCase() + " · " + tr("Bitcoin") + " " + usd(bp) : tr("The grey line is Bitcoin's price, on its own scale")) : ""; }
    fig.textContent = V[sel]; say.textContent = at != null || f < 1 ? word(V[sel]) + " · " + day(T[sel]) : word(V[sel]);
  }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  // drawn from its first day to today in five seconds; then it stays alive while it is on screen: today's light
  // breathes and, every eight seconds, a beat of light runs the length of the line
  function frame(n) {
    raf = 0; if (f < 1) { f = ease(Math.max(0, Math.min(1, (n - t1) / 5000))); if (n - t1 >= 5000) { f = 1; t1 = n; } }
    else { var k = ((n - t1) % 8000) / 2600; run = k < 1 ? k : null; beat = 0.5 + 0.5 * Math.sin((n - t1) / 900); }
    draw(); if (seen && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && started && !still && seen && !document.hidden) raf = requestAnimationFrame(frame); }
  function play() { cancelAnimationFrame(raf); raf = 0; at = null; run = null; beat = 0.5; if (still) { f = 1; draw(); return; } f = 0; t1 = performance.now(); raf = requestAnimationFrame(frame); }
  function pick(e) { if (f < 1) return; var b = cv.getBoundingClientRect(), x = e.clientX - b.left; if (x < geo.X0 - 10 || x > geo.X1 + 10) { if (at != null) { at = null; draw(); } return; }
    var t = T[0] + Math.max(0, Math.min(1, (x - geo.X0) / (geo.X1 - geo.X0))) * (T[N - 1] - T[0]), best = 0; for (var i = 1; i < N; i++) if (Math.abs(T[i] - t) < Math.abs(T[best] - t)) best = i; if (best !== at) { at = best; draw(); } }
  cv.addEventListener("pointermove", pick); cv.addEventListener("pointerdown", pick); cv.addEventListener("pointerleave", function () { if (at != null) { at = null; draw(); } });
  cv.tabIndex = 0; cv.addEventListener("keydown", function (e) { var dlt = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!dlt || f < 1) return; e.preventDefault(); at = Math.max(0, Math.min(N - 1, (at == null ? N - 1 : at) + dlt * (e.shiftKey ? 30 : 1))); draw(); });
  cv.addEventListener("blur", function () { if (at != null) { at = null; draw(); } });
  box.hidden = false; document.querySelector("main").classList.add("has-race");
  var started = false, go = function () { if (started) return; started = true; play(); };
  chips.forEach(function (b) { b.addEventListener("click", function () { back = +b.getAttribute("data-back"); chips.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); scale(); started = true; play(); }); });
  var rep = box.querySelector(".vr__replay"); if (rep) rep.addEventListener("click", function () { started = true; play(); });
  fonts(function () { if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; if (seen) { go(); wake(); } }).observe(box); else { seen = true; go(); } });
  document.addEventListener("visibilitychange", wake);
  if ("ResizeObserver" in window) new ResizeObserver(function () { if (started) draw(); }).observe(box);
})();
