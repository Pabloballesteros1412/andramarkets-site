/* Andra Markets: the point of light on a front's drawing (Tools, Markets, Research), which the reader can move.
   frontPoint(canvas, path, home): path(w, h) gives the curve as points in CSS pixels, home is where the point rests
   (0 to 1 along it). While the pointer is over the drawing the point runs along the curve to the place nearest
   it, leaving a little dust; when the pointer leaves it goes home. It is drawn on a canvas of its own, over the
   drawing, so the drawing is painted once. Reduced motion: the point moves at once and leaves no dust. */
(function () {
  "use strict";
  window.frontPoint = function (c, path, home) {
    var o = document.createElement("canvas"); o.setAttribute("aria-hidden", "true");
    o.style.position = "absolute"; o.style.left = o.style.top = "0"; o.style.width = o.style.height = "100%"; o.style.pointerEvents = "none";
    c.parentNode.appendChild(o);
    var still = matchMedia("(prefers-reduced-motion: reduce)").matches, P = [], t = -1, goal = 0, rest = 0, raf = 0, dust = [], w = 0, h = 0, r = 1, g = o.getContext("2d");
    function at(u) { var i = Math.max(0, Math.min(P.length - 1, u)), a = Math.floor(i), b = Math.min(P.length - 1, a + 1), f = i - a; return [P[a][0] + (P[b][0] - P[a][0]) * f, P[a][1] + (P[b][1] - P[a][1]) * f]; }
    function paint() {
      g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter"; g.shadowBlur = 0;
      var p = at(t), away = Math.min(1, Math.abs(t - rest) / (P.length * 0.06)), i, d;
      for (i = dust.length - 1; i >= 0; i--) { d = dust[i]; d[0] += d[2]; d[1] += d[3]; d[3] += 0.012; d[4] -= 0.016; if (d[4] <= 0) { dust.splice(i, 1); continue; }
        g.fillStyle = "rgba(225,232,255," + d[4] * 0.8 + ")"; g.beginPath(); g.arc(d[0], d[1], d[5], 0, 7); g.fill(); }
      if (away > 0.02) { var gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 90);                    // its light goes with it
        gr.addColorStop(0, "rgba(170,190,255," + 0.34 * away + ")"); gr.addColorStop(0.45, "rgba(140,160,255," + 0.1 * away + ")"); gr.addColorStop(1, "rgba(120,140,255,0)");
        g.fillStyle = gr; g.fillRect(p[0] - 90, p[1] - 90, 180, 180); }
      g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff"; for (i = 0; i < 3; i++) { g.beginPath(); g.arc(p[0], p[1], 3.2 + 0.8 * away, 0, 7); g.fill(); }
    }
    function frame() {
      raf = 0; var d = goal - t;
      if (still || Math.abs(d) < 0.05) t = goal; else { t += d * 0.14; var p = at(t), n = Math.min(3, Math.abs(d) / 6);
        while (n-- > 0 && dust.length < 140) dust.push([p[0], p[1], (Math.random() - 0.5) * 1.1, (Math.random() - 0.6) * 0.9, 0.5 + Math.random() * 0.5, 0.5 + Math.random() * 1.1]); }
      paint(); if (t !== goal || dust.length) raf = requestAnimationFrame(frame);
    }
    function go() { if (!raf && w) raf = requestAnimationFrame(frame); }
    function size() {
      r = Math.min(window.devicePixelRatio || 1, 2); w = c.clientWidth; h = c.clientHeight; if (!w) return;      // not shown on phones
      o.width = w * r; o.height = h * r; P = path(w, h); rest = home * (P.length - 1); var was = goal === rest || t < 0; if (t < 0) t = rest; if (was) goal = rest; paint();
    }
    addEventListener("pointermove", function (e) {
      if (!w) return; var b = c.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, i, best = 1e9, k = rest, d;
      if (x >= 0 && y >= 0 && x <= b.width && y <= b.height) for (i = 0; i < P.length; i++) { d = (P[i][0] - x) * (P[i][0] - x) + (P[i][1] - y) * (P[i][1] - y); if (d < best) { best = d; k = i; } }
      if (k !== goal) { goal = k; go(); }
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", function () { goal = rest; go(); });
    addEventListener("resize", size); size();
  };
})();
