/* Andra Markets: the Markets front (markets/; owner-approved mock, 10 Dec 2026). Jupiter is drawn by
   assets/front-planet.js. This is what stands between the sections, on wide screens only: a price line in
   light, over Live Markets' name. It is a drawing, not a market: a walk with a drift and one fall in it,
   the same on every visit, with dust under it and a bright last point. */
(function () {
  "use strict";
  (function line() {
    var c = document.querySelector(".mf__line"); if (!c) return;
    var seed = 23; function rnd() { return (seed = (seed * 16807) % 2147483647) / 2147483647; }
    function gauss() { return (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; }
    var N = 220, v = [0], i, lo = 0, hi = 0;                                   // a walk with a drift and one fall in it
    for (i = 1; i < N; i++) { var d = 0.022 + gauss() * 0.075; if (i > 96 && i < 116) d -= 0.11; v.push(v[i - 1] + d); lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
    function draw() {
      var r = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;
      c.width = w * r; c.height = h * r; var g = c.getContext("2d"); g.scale(r, r); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
      function X(k) { return w * (0.06 + 0.8 * k / (N - 1)); } function Y(k) { return h * (0.86 - 0.7 * (v[k] - lo) / (hi - lo)); }
      var ex = X(N - 1), ey = Y(N - 1);
      [[0.3, 0.30], [0.13, 0.30]].forEach(function (a) { var gr = g.createRadialGradient(ex, ey, 0, ex, ey, Math.min(w * a[0], w - ex - 2, ey - 2) );
        gr.addColorStop(0, "rgba(170,190,255," + a[1] + ")"); gr.addColorStop(0.45, "rgba(140,160,255," + a[1] * 0.3 + ")"); gr.addColorStop(1, "rgba(120,140,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      for (i = 0; i < 1800; i++) { var k = Math.floor(rnd() * N), dep = -Math.log(1 - rnd()) * 0.09, q = rnd(), f = Math.pow(k / N, 1.5);   // dust under the line
        g.fillStyle = "rgba(225,232,255," + (0.08 + 0.5 * q * Math.exp(-dep * 9)) * f + ")"; g.beginPath(); g.arc(X(k), Y(k) + dep * h, 0.5 + q * Math.exp(-dep * 9), 0, 7); g.fill(); }
      [[14, 44, 0.10], [5, 20, 0.34], [1.8, 8, 1]].forEach(function (s) {
        g.beginPath(); for (i = 0; i < N; i++) g[i ? "lineTo" : "moveTo"](X(i), Y(i));
        var gr = g.createLinearGradient(X(0), 0, ex, 0); gr.addColorStop(0, "rgba(200,212,255,0)"); gr.addColorStop(0.55, "rgba(235,240,255," + s[2] * 0.7 + ")"); gr.addColorStop(1, "rgba(255,255,255," + s[2] + ")");
        g.strokeStyle = gr; g.lineWidth = s[0]; g.lineJoin = g.lineCap = "round"; g.shadowColor = "rgba(170,190,255,.9)"; g.shadowBlur = s[1]; g.stroke(); });
      if (window.frontPoint) return;                                           // the point is the reader's to move (front-point.js)
      g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff"; for (i = 0; i < 3; i++) { g.beginPath(); g.arc(ex, ey, 3.2, 0, 7); g.fill(); }
    }
    draw(); addEventListener("resize", draw);
    if (window.frontPoint) window.frontPoint(c, function (w, h) { var a = [], k; for (k = 40; k < N; k++) a.push([w * (0.06 + 0.8 * k / (N - 1)), h * (0.86 - 0.7 * (v[k] - lo) / (hi - lo))]); return a; }, 1);
  })();
})();
