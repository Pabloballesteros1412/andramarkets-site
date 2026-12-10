/* Andra Markets: the Research front (research-map/; owner-approved mock, 10 Dec 2026). The Moon is drawn by
   assets/front-planet.js. This is what stands between the sections, on wide screens only: a bell curve in
   light, the spread of returns with most of them near the middle. A drawing: it carries no figure. */
(function () {
  "use strict";
  var c = document.querySelector(".rf__bell"); if (!c) return;
  var seed = 11, i; function rnd() { return (seed = (seed * 16807) % 2147483647) / 2147483647; }
  function bell(x) { return Math.exp(-x * x / 2); }                             // x in standard deviations
  var pts = []; for (i = 0; i < 2600; i++) { var x = (rnd() + rnd() + rnd() + rnd() - 2) * 1.9; pts.push([x, rnd() * bell(x), rnd()]); }
  function draw() {
    var r = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;
    c.width = w * r; c.height = h * r; var g = c.getContext("2d"); g.scale(r, r); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
    function X(x) { return w * (0.5 + x * 0.135); } function Y(v) { return h * (0.9 - v * 0.72); }
    [[0.28, 0.26], [0.12, 0.26]].forEach(function (a) { var gr = g.createRadialGradient(X(0), Y(1), 0, X(0), Y(1), Math.min(w * a[0], Y(1) - 2));
      gr.addColorStop(0, "rgba(170,190,255," + a[1] + ")"); gr.addColorStop(0.45, "rgba(140,160,255," + a[1] * 0.3 + ")"); gr.addColorStop(1, "rgba(120,140,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    pts.forEach(function (p) { var top = bell(p[0]), near = Math.exp(-(top - p[1]) * 5), f = Math.exp(-p[0] * p[0] / 6);
      g.fillStyle = "rgba(225,232,255," + (0.07 + 0.55 * near * p[2]) * f + ")"; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 0.5 + 1.1 * p[2] * near, 0, 7); g.fill(); });
    [[14, 44, 0.10], [5, 20, 0.34], [1.8, 8, 1]].forEach(function (s) {
      g.beginPath(); for (i = 0; i <= 160; i++) { var x = -3.4 + 6.8 * i / 160; g[i ? "lineTo" : "moveTo"](X(x), Y(bell(x))); }
      var gr = g.createLinearGradient(X(-3.4), 0, X(3.4), 0); gr.addColorStop(0, "rgba(200,212,255,0)"); gr.addColorStop(0.3, "rgba(235,240,255," + s[2] * 0.7 + ")"); gr.addColorStop(0.5, "rgba(255,255,255," + s[2] + ")"); gr.addColorStop(0.7, "rgba(235,240,255," + s[2] * 0.7 + ")"); gr.addColorStop(1, "rgba(200,212,255,0)");
      g.strokeStyle = gr; g.lineWidth = s[0]; g.lineJoin = g.lineCap = "round"; g.shadowColor = "rgba(170,190,255,.9)"; g.shadowBlur = s[1]; g.stroke(); });
    if (window.frontPoint) return;                                             // the point is the reader's to move (front-point.js)
    g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff"; for (i = 0; i < 3; i++) { g.beginPath(); g.arc(X(0), Y(1), 3.2, 0, 7); g.fill(); }
  }
  draw(); addEventListener("resize", draw);
  if (window.frontPoint) window.frontPoint(c, function (w, h) { var a = [], j, x; for (j = 0; j <= 200; j++) { x = -2.7 + 5.4 * j / 200; a.push([w * (0.5 + x * 0.135), h * (0.9 - bell(x) * 0.72)]); } return a; }, 0.5);
})();
