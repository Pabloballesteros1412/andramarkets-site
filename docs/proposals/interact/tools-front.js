/* Andra Markets: the Tools front (tools-map/; owner-approved mock, 10 Dec 2026). Mars is drawn by
   assets/front-planet.js. This is what stands between the Lab and Simulators, on wide screens only: the
   efficient frontier in light, a cloud of portfolios (risk across, return up) and the edge none of them
   passes, on a 2D canvas. */
(function () {
  "use strict";
  (function frontier() {
    var c = document.querySelector(".ts__fr"); if (!c) return;
    var seed = 7; function rnd() { return (seed = (seed * 16807) % 2147483647) / 2147483647; }
    var s0 = 0.16, k = 1.5, pts = [], i;                                       // m: return, about the least risky portfolio
    function sig(m) { return Math.sqrt(s0 * s0 + k * m * m); }
    for (i = 0; i < 2600; i++) { var m = (rnd() - 0.5) * 1.16, d = -Math.log(1 - rnd()) * 0.11; pts.push([sig(m) + d * (1 + rnd() * 0.6), m + (rnd() - 0.5) * 0.02, rnd()]); }
    function draw() {
      var r = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;   // not shown on phones
      c.width = w * r; c.height = h * r;
      var g = c.getContext("2d"); g.scale(r, r); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
      function X(s) { return w * (0.27 + (s - s0)); } function Y(m) { return h * (0.5 - m * 0.7); }
      [[0.26, 0.30], [0.12, 0.28]].forEach(function (a) {                      // the aura
        var cx = X(s0) + w * 0.05, gr = g.createRadialGradient(cx, Y(0), 0, cx, Y(0), w * a[0]);
        gr.addColorStop(0, "rgba(170,190,255," + a[1] + ")"); gr.addColorStop(0.45, "rgba(140,160,255," + a[1] * 0.3 + ")"); gr.addColorStop(1, "rgba(120,140,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      });
      pts.forEach(function (p) {
        var x = X(p[0]), y = Y(p[1]); if (x > w * 0.96) return;
        var near = Math.exp(-(p[0] - sig(p[1])) * 9), f = 1 - x / w;
        g.fillStyle = "rgba(225,232,255," + (0.10 + 0.6 * near * p[2]) * f + ")"; g.beginPath(); g.arc(x, y, 0.5 + 1.1 * p[2] * near, 0, 7); g.fill();
      });
      function stroke(m0, m1, al) {
        [[14, 44, 0.10], [5, 20, 0.34], [1.8, 8, 1]].forEach(function (q) {
          g.beginPath(); for (var j = 0; j <= 80; j++) { var m = m0 + (m1 - m0) * j / 80; g[j ? "lineTo" : "moveTo"](X(sig(m)), Y(m)); }
          var gr = g.createLinearGradient(X(s0), 0, w * 0.9, 0);
          gr.addColorStop(0, "rgba(255,255,255," + q[2] * al + ")"); gr.addColorStop(0.45, "rgba(235,240,255," + q[2] * al * 0.8 + ")"); gr.addColorStop(1, "rgba(200,212,255,0)");
          g.strokeStyle = gr; g.lineWidth = q[0]; g.lineCap = "round"; g.shadowColor = "rgba(170,190,255,.9)"; g.shadowBlur = q[1]; g.stroke();
        });
      }
      stroke(0, 0.6, 1); stroke(-0.6, 0, 0.38);                                // the efficient half brighter
      if (window.frontPoint) return;                                           // the point is the reader's to move (front-point.js)
      g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff";
      for (var n = 0; n < 3; n++) { g.beginPath(); g.arc(X(s0), Y(0), 3.2, 0, 7); g.fill(); }
    }
    draw(); addEventListener("resize", draw);
    if (window.frontPoint) window.frontPoint(c, function (w, h) { var a = [], j, m; for (j = 0; j <= 160; j++) { m = 0.46 - 0.92 * j / 160; a.push([w * (0.27 + sig(m) - s0), h * (0.5 - m * 0.7)]); } return a; }, 0.5);
  })();
})();
