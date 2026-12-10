/* The flying saucer: the other reader of the Filing Analyzer, seen from above. It is drawn in units
   of 48 across, at (sp.x, sp.y), and takes the same arguments as the drone (assets/analyzer-drone.js).
   E.S is the size of a unit and E.cc the colour of its lights, as [r, g, b]. */
(function () {
  var TAU = Math.PI * 2;
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function saucer(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, spin = now / 3000;
    function hull(sh) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.scale(S, S);
      // the glow it throws on the page
      var gl = ctx.createRadialGradient(0, 0, 18, 0, 0, 34); gl.addColorStop(0, rgba(cc, 0.28)); gl.addColorStop(1, rgba(cc, 0));
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill();
      // outer hull: brushed metal lit from the upper left
      var g = ctx.createLinearGradient(-17, -17, 17, 17);
      g.addColorStop(0, "#f6f7f8"); g.addColorStop(0.35, "#b9bec4"); g.addColorStop(0.7, "#6c727a"); g.addColorStop(1, "#2f3338");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill();
      ctx.strokeStyle = "#15171a"; ctx.lineWidth = 0.8; ctx.stroke();
      // bevel
      var b = ctx.createLinearGradient(-17, -17, 17, 17); b.addColorStop(0, "rgba(255,255,255,.9)"); b.addColorStop(0.5, "rgba(255,255,255,0)"); b.addColorStop(1, "rgba(0,0,0,.55)");
      ctx.strokeStyle = b; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, 22.9, 0, TAU); ctx.stroke();
      // panel seams, turning slowly
      ctx.strokeStyle = "rgba(20,22,26,.42)"; ctx.lineWidth = 0.45;
      for (var i = 0; i < 12; i++) { var a = i / 12 * TAU + spin; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 13.2, Math.sin(a) * 13.2); ctx.lineTo(Math.cos(a) * 22.4, Math.sin(a) * 22.4); ctx.stroke(); }
      // the trench the lights sit in
      var t = ctx.createLinearGradient(-14, -14, 14, 14); t.addColorStop(0, "#22252a"); t.addColorStop(1, "#50555c");
      ctx.strokeStyle = t; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.arc(0, 0, 17.6, 0, TAU); ctx.stroke();
      for (i = 0; i < 12; i++) {
        var la = (i + 0.5) / 12 * TAU + spin, lx = Math.cos(la) * 17.6, ly = Math.sin(la) * 17.6, k = ((i + Math.floor(now / 90)) % 12), on = k < 4, w = on ? 1 - k / 4 : 0;
        if (on) { var lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, 5.5); lg.addColorStop(0, rgba(cc, 0.95 * (0.4 + w * 0.6))); lg.addColorStop(1, rgba(cc, 0)); ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, TAU); ctx.fill(); }
        ctx.fillStyle = on ? "#ffffff" : "#0d0e10"; ctx.beginPath(); ctx.arc(lx, ly, 1.5, 0, TAU); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 0.3; ctx.stroke();
      }
      // inner deck
      var d0 = ctx.createLinearGradient(-10, -10, 10, 10); d0.addColorStop(0, "#dfe2e6"); d0.addColorStop(1, "#555b63");
      ctx.fillStyle = d0; ctx.beginPath(); ctx.arc(0, 0, 13.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 0.6; ctx.stroke();
      // dome: dark glass with a sky reflection and a faint light inside
      var d = ctx.createRadialGradient(-2.5, -3, 0.5, 0, 0, 10.5);
      d.addColorStop(0, "#8f9aa6"); d.addColorStop(0.5, "#2b3138"); d.addColorStop(1, "#0b0d10");
      ctx.fillStyle = d; ctx.beginPath(); ctx.arc(0, 0, 9.6, 0, TAU); ctx.fill();
      var ins = ctx.createRadialGradient(1.5, 2, 0, 1.5, 2, 6); ins.addColorStop(0, rgba(cc, 0.55)); ins.addColorStop(1, rgba(cc, 0));
      ctx.fillStyle = ins; ctx.beginPath(); ctx.arc(0, 0, 9.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath(); ctx.ellipse(-3.6, -4.4, 3.6, 1.5, -0.7, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(4.2, 5, 0.9, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(0, 0, 9.6, 3.4, 5.2); ctx.stroke();
      ctx.restore();
    }
    // its shadow on the page: a soft disc, down and to the right
    var sx = sp.x + 10 * S, sy = sp.y + 17 * S, sg = ctx.createRadialGradient(sx, sy, 14 * S, sx, sy, 32 * S);
    sg.addColorStop(0, "rgba(0,0,0,.24)"); sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 32 * S, 0, TAU); ctx.fill();
    hull(false);
  }
  window.AnalyzerSaucer = saucer;
})();
