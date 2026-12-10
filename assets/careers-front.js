/* Andra Markets: the Careers front (careers/; owner-approved mock, 10 Dec 2026). Neptune is drawn by assets/front-planet.js. Between the two sides, on wide screens only: a flight of steps in
   light, rising from the left to a bright point on the top one. A drawing: it carries no figure. */
(function () {
  "use strict";
  var c = document.querySelector(".cf__steps"); if (!c) return;
  var seed = 31, i; function rnd() { return (seed = (seed * 16807) % 2147483647) / 2147483647; }
  var S = 5, dust = []; for (i = 0; i < 1900; i++) dust.push([rnd(), -Math.log(1 - rnd()) * 0.1, rnd()]);
  function path(w, h) {                                                        // S treads, each a little longer and higher than the last
    var a = [], x0 = w * 0.08, x1 = w * 0.9, y0 = h * 0.88, y1 = h * 0.16, k, j, n = 22;
    for (k = 0; k < S; k++) { var xa = x0 + (x1 - x0) * k / S, xb = x0 + (x1 - x0) * (k + 1) / S, y = y0 + (y1 - y0) * k / (S - 1), yn = y0 + (y1 - y0) * (k + 1) / (S - 1);
      for (j = 0; j < n; j++) a.push([xa + (xb - xa) * j / n, y]);
      if (k < S - 1) for (j = 0; j < n; j++) a.push([xb, y + (yn - y) * j / n]); else a.push([xb, y]); }
    return a;
  }
  function draw() {
    var r = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;
    c.width = w * r; c.height = h * r; var g = c.getContext("2d"); g.scale(r, r); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
    var P = path(w, h), e = P[P.length - 1];
    [[0.3, 0.30], [0.13, 0.30]].forEach(function (a) { var gr = g.createRadialGradient(e[0], e[1], 0, e[0], e[1], Math.min(w * a[0], w - e[0] - 2, e[1] - 2));
      gr.addColorStop(0, "rgba(170,190,255," + a[1] + ")"); gr.addColorStop(0.45, "rgba(140,160,255," + a[1] * 0.3 + ")"); gr.addColorStop(1, "rgba(120,140,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    dust.forEach(function (d) { var p = P[Math.floor(d[0] * (P.length - 1))], f = Math.pow(d[0], 1.4), near = Math.exp(-d[1] * 9);
      g.fillStyle = "rgba(225,232,255," + (0.08 + 0.5 * d[2] * near) * f + ")"; g.beginPath(); g.arc(p[0] + (d[2] - 0.5) * 6, p[1] + d[1] * h, 0.5 + d[2] * near, 0, 7); g.fill(); });
    [[14, 44, 0.10], [5, 20, 0.34], [1.8, 8, 1]].forEach(function (s) {
      g.beginPath(); for (i = 0; i < P.length; i++) g[i ? "lineTo" : "moveTo"](P[i][0], P[i][1]);
      var gr = g.createLinearGradient(P[0][0], 0, e[0], 0); gr.addColorStop(0, "rgba(200,212,255,0)"); gr.addColorStop(0.55, "rgba(235,240,255," + s[2] * 0.7 + ")"); gr.addColorStop(1, "rgba(255,255,255," + s[2] + ")");
      g.strokeStyle = gr; g.lineWidth = s[0]; g.lineJoin = g.lineCap = "round"; g.shadowColor = "rgba(170,190,255,.9)"; g.shadowBlur = s[1]; g.stroke(); });
    if (window.frontPoint) return;                                             // the point is the reader's to move (front-point.js)
    g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff"; for (i = 0; i < 3; i++) { g.beginPath(); g.arc(e[0], e[1], 3.2, 0, 7); g.fill(); }
  }
  draw(); addEventListener("resize", draw);
  if (window.frontPoint) window.frontPoint(c, function (w, h) { return path(w, h).slice(30); }, 1);
})();
