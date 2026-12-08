/* Filing Analyzer (analyzer/): the drone that reads the filing. Drawn from above with its shadow on the page;
   in flight it fires short bolts at the words ahead, and over a finding its two beams burn the highlight across it.
   assets/analyzer.js calls window.AnalyzerDrone(ctx, sp, now, env) every frame. */
(function () {
  "use strict";
  var TAU = Math.PI * 2;
  var CATS = ["#F2C14E", "#F28C38", "#4C8DFF", "#A98BFF", "#8FA3B8", "#F29BB7"];
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }

  // Shared: the scan cone ahead of the creature, over the words.
  function cone(ctx, ex, ey, h, R, spread, cc, now, a) {
    var g = ctx.createRadialGradient(ex, ey, 6, ex, ey, R);
    g.addColorStop(0, rgba(cc, 0.3 * a)); g.addColorStop(1, rgba(cc, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.arc(ex, ey, R, h - spread, h + spread); ctx.closePath(); ctx.fill();
    var sw = h + Math.sin(now / 420) * spread;
    ctx.strokeStyle = rgba(cc, 0.8 * a); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(sw) * R, ey + Math.sin(sw) * R); ctx.stroke();
  }
  // A soft shadow: the silhouette drawn again, offset by the height above the page, blurred.
  function shadow(ctx, sp, S, lift, fn) {
    ctx.save();
    ctx.filter = "blur(" + (2 + lift * 5).toFixed(1) + "px)";
    ctx.translate((8 + lift * 16) * Math.min(S, 2.6), (12 + lift * 24) * Math.min(S, 2.6));
    ctx.globalAlpha = 0.17 - lift * 0.06;
    fn(true);
    ctx.restore();
    ctx.filter = "none";
  }
  function bank(sp, dt) {
    var d = ((sp.h - (sp._hp == null ? sp.h : sp._hp) + Math.PI * 3) % TAU) - Math.PI;
    sp._hp = sp.h;
    sp._bank = (sp._bank || 0) + (Math.max(-1, Math.min(1, d * 40)) - (sp._bank || 0)) * 0.12;
    return sp._bank;
  }

  // ---------- Drone: a quadcopter with twin laser cannons. Rotors blur, it banks into turns, LEDs blink.
  // In flight it fires short bolts at the words ahead; over a finding the two beams meet on the line and
  // burn the highlight across it, with sparks where they hit.
  function laser(ctx, x0, y0, x1, y1, c, w, a) {
    ctx.lineCap = "round";
    ctx.strokeStyle = rgba(c, 0.22 * a); ctx.lineWidth = w * 7; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = rgba([c[0] * 0.72 | 0, c[1] * 0.72 | 0, c[2] * 0.72 | 0], 0.9 * a); ctx.lineWidth = w * 1.9; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = rgba(c, a); ctx.lineWidth = w * 1.2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = rgba([(c[0] + 255) >> 1, (c[1] + 255) >> 1, (c[2] + 255) >> 1], 0.95 * a); ctx.lineWidth = w * 0.45; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  function flare(ctx, x, y, c, R, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, "rgba(255,255,255," + a + ")"); g.addColorStop(0.25, rgba(c, 0.85 * a)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
  }
  function drone(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, mv = Math.min(1, sp.v / 900), b = bank(sp);
    var hold = E.state === "mark", lift = hold ? 0.55 : 0.85 + Math.sin(now / 380) * 0.05;
    sp._rot = (sp._rot || 0) + 0.9;
    var ARM = 19, RR = 13;
    function body(shade) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h); ctx.scale(S * (1 - 0.06 * mv), S * (1 - 0.1 * Math.abs(b)));
      var ink = shade ? "#000" : null;
      // Arms
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (q) {
        ctx.strokeStyle = ink || "#1a1b1d"; ctx.lineWidth = 4.4; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(q[0] * 5, q[1] * 4); ctx.lineTo(q[0] * ARM, q[1] * ARM); ctx.stroke();
        if (!shade) { ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(q[0] * 6, q[1] * 4 - 1.2); ctx.lineTo(q[0] * ARM, q[1] * ARM - 1.2); ctx.stroke(); }
      });
      // Rotors: a motion disc, two blades and their ghosts, a guard ring, the hub
      [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].forEach(function (q, i) {
        var x = q[0] * ARM, y = q[1] * ARM;
        if (shade) { ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(x, y, RR, 0, TAU); ctx.fill(); return; }
        var g = ctx.createRadialGradient(x, y, 2, x, y, RR);
        g.addColorStop(0, "rgba(40,42,45,0.22)"); g.addColorStop(0.8, "rgba(40,42,45,0.12)"); g.addColorStop(1, "rgba(40,42,45,0.02)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, RR, 0, TAU); ctx.fill();
        var a0 = sp._rot * q[2] + i;
        for (var k = 0; k < 4; k++) {
          var a = a0 - q[2] * k * 0.22;
          ctx.strokeStyle = "rgba(22,23,25," + (0.55 - k * 0.13) + ")"; ctx.lineWidth = 2.2 - k * 0.4;
          ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * (RR - 1), y - Math.sin(a) * (RR - 1)); ctx.lineTo(x + Math.cos(a) * (RR - 1), y + Math.sin(a) * (RR - 1)); ctx.stroke();
        }
        ctx.strokeStyle = "rgba(30,31,33,0.85)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y, RR + 1.5, 0, TAU); ctx.stroke();
        ctx.fillStyle = "#0e0f10"; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.35)"; ctx.beginPath(); ctx.arc(x - 0.8, y - 0.8, 0.9, 0, TAU); ctx.fill();
        // LED at the motor: front pair cyan, back pair magenta, blinking out of step
        var on = 0.45 + 0.55 * (Math.sin(now / 160 + i * 1.7) > 0 ? 1 : 0.25), col = hex(q[0] > 0 ? "#F2F3F3" : "#F28C38");
        var lx = q[0] * (ARM - 5.5), ly = q[1] * (ARM - 5.5);
        ctx.fillStyle = rgba(col, 0.28 * on); ctx.beginPath(); ctx.arc(lx, ly, 4.2, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(col, on); ctx.beginPath(); ctx.arc(lx, ly, 1.5, 0, TAU); ctx.fill();
      });
      // Body: a rounded shell with a top plate, vents and a battery strip in the scan colour
      ctx.beginPath(); ctx.moveTo(-13, -7); ctx.quadraticCurveTo(-15, 0, -13, 7); ctx.lineTo(9, 8.5); ctx.quadraticCurveTo(15, 0, 9, -8.5); ctx.closePath();
      if (shade) { ctx.fillStyle = "#000"; ctx.fill(); ctx.restore(); return; }
      var gb = ctx.createRadialGradient(-3, -4, 1, 0, 0, 16);
      gb.addColorStop(0, "#5c6064"); gb.addColorStop(0.5, "#202224"); gb.addColorStop(1, "#060606");
      ctx.fillStyle = gb; ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.10)"; ctx.lineWidth = 0.8;
      for (var v = -3; v <= 3; v++) { ctx.beginPath(); ctx.moveTo(-10, v * 1.6); ctx.lineTo(-6, v * 1.6); ctx.stroke(); }
      ctx.fillStyle = rgba(cc, 0.9); ctx.fillRect(-4, -1, 8, 2);
      ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.beginPath(); ctx.ellipse(-2, -4.6, 5, 1.6, -0.1, 0, TAU); ctx.fill();
      // Twin cannons either side of the nose: a barrel, a collar and a muzzle that glows when it fires
      [-1, 1].forEach(function (k) {
        var kick = sp._kick && sp._kick[k] ? sp._kick[k] : 0, bx = 6 - kick * 2.2;
        ctx.fillStyle = "#0c0d0e"; ctx.fillRect(bx, k * 7.2 - 1.5, 11, 3);
        ctx.fillStyle = "#3a3d40"; ctx.fillRect(bx + 2, k * 7.2 - 2.1, 2.2, 4.2);
        ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.fillRect(bx, k * 7.2 - 1.5, 11, 0.7);
        ctx.fillStyle = rgba(cc, 0.35 + 0.65 * kick); ctx.beginPath(); ctx.arc(bx + 11.4, k * 7.2, 1.3 + kick * 1.2, 0, TAU); ctx.fill();
      });
      // Gimbal and lens at the nose
      ctx.fillStyle = "#0b0b0c"; ctx.beginPath(); ctx.arc(13, 0, 4.4, 0, TAU); ctx.fill();
      var gl = ctx.createRadialGradient(13.6, -0.6, 0.2, 13, 0, 3);
      gl.addColorStop(0, "#fff"); gl.addColorStop(0.35, rgba(cc, 1)); gl.addColorStop(1, "#05060a");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(13, 0, 2.8, 0, TAU); ctx.fill();
      ctx.restore();
    }
    shadow(ctx, sp, S, lift, body);
    var ch = Math.cos(sp.h), sh = Math.sin(sp.h), dt = 1 / 60;
    function muzzle(k) { return [sp.x + (17.4 * ch - k * 7.2 * sh) * S, sp.y + (17.4 * sh + k * 7.2 * ch) * S]; }
    function colOf(cat) { return cat && E.col[cat] ? hex(E.col[cat]) : cc; }
    var D = sp._las || (sp._las = { bolts: [], sparks: [], cool: 0.4, side: 1 });
    sp._kick = sp._kick || { "-1": 0, "1": 0 };
    sp._kick[-1] *= 0.82; sp._kick[1] *= 0.82;
    var ex = sp.x + ch * 15 * S, ey = sp.y + sh * 15 * S;

    // In flight: a faint cone to show where it looks, and a bolt every so often at a word inside it.
    if (E.state === "walk") {
      if (!E.nocone) cone(ctx, ex, ey, sp.h, 300, 0.42, cc, now, 0.45);
      D.cool -= dt;
      if (D.cool <= 0) {
        D.cool = 0.13 + Math.random() * 0.2; D.side = -D.side;
        var an = sp.h + (Math.random() - 0.5) * 0.7, ds = (60 + Math.random() * 120) * Math.min(S, 2.2);
        var w = E.snap(sp.x + Math.cos(an) * ds, sp.y + Math.sin(an) * ds), m = muzzle(D.side);
        D.bolts.push({ k: D.side, x0: m[0], y0: m[1], x1: w.x, y1: w.y, cat: w.cat, t: 0, dur: 0.11 });
        sp._kick[D.side] = 1;
      }
    }
    for (var bi = D.bolts.length - 1; bi >= 0; bi--) {
      var B = D.bolts[bi]; B.t += dt;
      var u1 = Math.min(1, B.t / B.dur), u0 = Math.max(0, u1 - 0.38), bc = colOf(B.cat);
      laser(ctx, B.x0 + (B.x1 - B.x0) * u0, B.y0 + (B.y1 - B.y0) * u0, B.x0 + (B.x1 - B.x0) * u1, B.y0 + (B.y1 - B.y0) * u1, bc, 1.9, 1);
      if (u1 >= 1) {
        E.ripple(B.x1, B.y1, B.cat);
        for (var n = 0; n < 4; n++) { var sa = Math.random() * TAU, sv = 60 + Math.random() * 140; D.sparks.push({ x: B.x1, y: B.y1, vx: Math.cos(sa) * sv, vy: Math.sin(sa) * sv, t: 0, life: 0.14 + Math.random() * 0.12, c: bc }); }
        D.bolts.splice(bi, 1);
      }
    }

    // Over a finding: both beams meet on a point that runs along the line, and the highlight is burnt in behind it.
    var MK = E.mark || 0.45;
    if (hold && E.live && E.live.t < MK) {
      var rs = E.live.rects, fc = E.fcol ? hex(E.fcol(E.live.f)) : colOf(E.live.f.category), tot = 0, i2;
      for (i2 = 0; i2 < rs.length; i2++) tot += rs[i2].r - rs[i2].x;
      var uu = Math.min(1, E.live.t / MK), run = uu * tot, px = rs[0].x, py = rs[0].y + rs[0].h / 2;
      for (i2 = 0; i2 < rs.length; i2++) {
        var R0 = rs[i2], wd = R0.r - R0.x, done = Math.min(wd, run);
        if (done > 0) {
          ctx.fillStyle = rgba(fc, 0.18); ctx.fillRect(R0.x - 2, R0.y - 1, done + 2, R0.h + 2);
          ctx.strokeStyle = rgba(fc, 1); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(R0.x - 2, R0.y + R0.h + 1); ctx.lineTo(R0.x + done, R0.y + R0.h + 1); ctx.stroke();
          px = R0.x + done; py = R0.y + R0.h / 2;
        }
        run -= wd; if (run <= 0) break;
      }
      var fk = 0.85 + Math.random() * 0.3;
      [-1, 1].forEach(function (k) { var m2 = muzzle(k); laser(ctx, m2[0], m2[1], px, py, fc, 3.6 * fk, 1); flare(ctx, m2[0], m2[1], fc, 8 * S, 0.9); sp._kick[k] = 0.6 + Math.random() * 0.4; });
      flare(ctx, px, py, fc, (20 + Math.random() * 9) * Math.min(S, 2), 1);
      for (var n2 = 0; n2 < 3; n2++) { var a2 = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v2 = 90 + Math.random() * 260; D.sparks.push({ x: px, y: py, vx: Math.cos(a2) * v2, vy: Math.sin(a2) * v2, t: 0, life: 0.18 + Math.random() * 0.2, c: fc }); }
    }
    for (var si = D.sparks.length - 1; si >= 0; si--) {
      var P = D.sparks[si]; P.t += dt;
      if (P.t > P.life) { D.sparks.splice(si, 1); continue; }
      P.vy += 520 * dt; var ox = P.x, oy = P.y; P.x += P.vx * dt; P.y += P.vy * dt;
      ctx.strokeStyle = rgba(P.c, 1 - P.t / P.life); ctx.lineWidth = 1.6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(ox - P.vx * dt, oy - P.vy * dt); ctx.lineTo(P.x, P.y); ctx.stroke();
    }
    body(false);
  }

  window.AnalyzerDrone = drone;
})();
