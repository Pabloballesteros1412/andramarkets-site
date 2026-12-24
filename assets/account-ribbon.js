/* Andra Markets: the ribbon of light on "Your account" (account/; owner-approved mock, 24 Dec 2026:
   docs/proposals/your-account-ribbon.html). A veil of fine lines, twisted, turning very slowly over the horizon.
   Every account has its own: its turns come from the account's id, which never leaves the browser. A drawing: it
   carries no figure. Wide screens only (the owner wanted none on phones); still under reduced motion.
   AndraRibbon(token) draws the one of the account the session belongs to. */
(function () {
  "use strict";
  var c = document.getElementById("ya-ribbon"); if (!c) return;
  var still = matchMedia("(prefers-reduced-motion: reduce)"), LINES = 72, STEPS = 120, w = 0, h = 0, g = c.getContext("2d"), S = null, raf = 0, last = 0, t0 = 0;
  // numbers from 0 to 1 that are always the same for the same account
  function own(text) {
    var n = 2166136261, i; for (i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
    return function () { n = Math.imul(n ^ n >>> 15, 2246822519) + 1831565813 | 0; return ((n ^ n >>> 14) >>> 0) / 4294967296; };
  }
  function id(token) { try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || ""; } catch (e) { return ""; } }
  function size() {
    var r = Math.min(window.devicePixelRatio || 1, 2); w = c.clientWidth; h = c.clientHeight;
    if (w) { c.width = Math.round(w * r); c.height = Math.round(h * r); g.setTransform(r, 0, 0, r, 0, 0); g.globalCompositeOperation = "lighter"; g.lineJoin = "round"; }
  }
  function fade(k) {
    var q = g.createLinearGradient(0, 0, w, 0);
    q.addColorStop(0, "rgba(190,205,255,0)"); q.addColorStop(0.3, "rgba(220,230,255," + k * 0.8 + ")"); q.addColorStop(0.6, "rgba(240,244,255," + k + ")"); q.addColorStop(1, "rgba(190,205,255,0)");
    return q;
  }
  function draw(s) {
    var a = s * 0.11, n, i, u, e, t, m, env, y, o;
    g.clearRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h / 2); g.scale(1, h / w); o = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    o.addColorStop(0, "rgba(165,185,255,.13)"); o.addColorStop(0.5, "rgba(130,155,255,.045)"); o.addColorStop(1, "rgba(120,140,255,0)"); g.fillStyle = o; g.fillRect(-w / 2, -w / 2, w, w); g.restore();
    for (n = 0; n < LINES; n++) {
      u = n / (LINES - 1); e = Math.pow(Math.abs(2 * u - 1), 6); g.beginPath();
      for (i = 0; i <= STEPS; i++) {
        t = i / STEPS; m = t * Math.PI * 2; env = Math.pow(Math.sin(t * Math.PI), 0.8);
        y = 0.5 + env * (0.16 * S.up * Math.sin(m * S.wave + S.a + a) + 0.5 * (u - 0.5) * Math.cos(m * S.twist + S.b + a * 0.8) + 0.06 * Math.sin(m * 2.1 + u * 3.2 + S.c - a * 1.3));
        g[i ? "lineTo" : "moveTo"](w * (0.02 + 0.96 * t), h * y);
      }
      if (e > 0.45) { g.strokeStyle = fade(0.07 * e); g.lineWidth = 9; g.stroke(); g.strokeStyle = fade(0.16 * e); g.lineWidth = 4; g.stroke(); }   // the glow of its two edges
      g.strokeStyle = fade(0.18 + 0.72 * e); g.lineWidth = 0.6 + 0.9 * e; g.stroke();
    }
  }
  function frame(now) {
    raf = 0; if (!S || !c.clientWidth || document.hidden) return;             // another screen of the account, or a phone
    if (now - last > 32) { last = now; draw(still.matches ? 0 : (now - t0) / 1000); }
    if (!still.matches) raf = requestAnimationFrame(frame);
  }
  function go() { if (!raf && S) raf = requestAnimationFrame(frame); }
  window.AndraRibbon = function (token) {
    var r = own(id(token) || "andra");
    S = { a: r() * 6.283, b: r() * 6.283, c: r() * 6.283, wave: 0.9 + r() * 0.45, twist: 0.8 + r() * 0.6, up: r() < 0.5 ? -1 : 1 };
    t0 = t0 || performance.now(); last = 0; size(); go();
  };
  addEventListener("resize", function () { last = 0; size(); go(); });
  document.addEventListener("visibilitychange", go);
  if (still.addEventListener) still.addEventListener("change", function () { last = 0; go(); });
})();
