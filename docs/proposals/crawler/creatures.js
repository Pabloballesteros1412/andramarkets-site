/* Filing Crawler (proposal): four flyers to stand in for the spider, chosen with ?bug=drone,
   butterfly, ufo or bird. Each one is drawn from above, as the spider is, at the same scale, with
   its own shadow on the page, the same turning scan cone in the six category colours, and its own
   way of reading a finding (hover and scan, settle on it, light it with a beam, peck it).
   crawler.js calls window.CrawlerBugs[kind](ctx, sp, now, env) every frame. */
(function () {
  "use strict";
  var TAU = Math.PI * 2;
  var CATS = ["#F2C14E", "#F28C38", "#4C8DFF", "#A98BFF", "#8FA3B8", "#F29BB7"];
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }

  // Shared: the scan cone ahead of the creature, as on the spider.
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
    ctx.strokeStyle = rgba(c, 0.16 * a); ctx.lineWidth = w * 5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = rgba([c[0] * 0.72 | 0, c[1] * 0.72 | 0, c[2] * 0.72 | 0], 0.9 * a); ctx.lineWidth = w * 1.9; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = rgba(c, a); ctx.lineWidth = w * 1.2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255," + 0.9 * a + ")"; ctx.lineWidth = w * 0.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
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
      cone(ctx, ex, ey, sp.h, 300, 0.42, cc, now, 0.45);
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
    if (hold && E.live && E.live.t < 0.45) {
      var rs = E.live.rects, fc = E.fcol ? hex(E.fcol(E.live.f)) : colOf(E.live.f.category), tot = 0, i2;
      for (i2 = 0; i2 < rs.length; i2++) tot += rs[i2].r - rs[i2].x;
      var uu = Math.min(1, E.live.t / 0.42), run = (1 - Math.pow(1 - uu, 2)) * tot, px = rs[0].x, py = rs[0].y + rs[0].h / 2;
      for (i2 = 0; i2 < rs.length; i2++) {
        var R0 = rs[i2], wd = R0.r - R0.x, done = Math.min(wd, run);
        if (done > 0) {
          ctx.fillStyle = rgba(fc, 0.32); ctx.fillRect(R0.x - 2, R0.y - 1, done + 2, R0.h + 2);
          ctx.strokeStyle = rgba(fc, 0.95); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(R0.x - 2, R0.y + R0.h + 1); ctx.lineTo(R0.x + done, R0.y + R0.h + 1); ctx.stroke();
          px = R0.x + done; py = R0.y + R0.h / 2;
        }
        run -= wd; if (run <= 0) break;
      }
      var fk = 0.85 + Math.random() * 0.3;
      [-1, 1].forEach(function (k) { var m2 = muzzle(k); laser(ctx, m2[0], m2[1], px, py, fc, 2.3 * fk, 1); flare(ctx, m2[0], m2[1], fc, 7 * S, 0.9); sp._kick[k] = 0.6 + Math.random() * 0.4; });
      flare(ctx, px, py, fc, (13 + Math.random() * 7) * Math.min(S, 2), 1);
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

  // ---------- Butterfly: four patterned wings that flap from above (their span narrows and opens), veins,
  // margin dots, eyespots in the category colours, a segmented body and clubbed antennae. It settles on each
  // finding and fans its wings slowly while it reads.
  function butterfly(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, hold = E.state === "mark", b = bank(sp);
    sp._ph = (sp._ph || 0) + (hold ? 0.06 : 0.42 + Math.min(0.2, sp.v / 9000));
    var open = hold ? 0.55 + 0.45 * Math.cos(sp._ph) : 0.18 + 0.82 * Math.abs(Math.cos(sp._ph));
    var lift = hold ? 0.12 : 0.7 + 0.15 * Math.sin(sp._ph);
    var tilt = Math.sin(now / 900) * 0.08 + b * 0.25;
    function fore(sh) {
      ctx.beginPath(); ctx.moveTo(4, 1.5);
      ctx.bezierCurveTo(9, 10, 22, 26, 17, 38); ctx.bezierCurveTo(13, 45, 0, 44, -5, 36);
      ctx.bezierCurveTo(-8, 26, -4, 10, -1, 2.5); ctx.closePath();
    }
    function hind() {
      ctx.beginPath(); ctx.moveTo(-1, 2.5);
      ctx.bezierCurveTo(-2, 12, -6, 24, -15, 31); ctx.bezierCurveTo(-21, 36, -31, 32, -29, 22);
      ctx.bezierCurveTo(-27, 13, -14, 5, -2, 2.5); ctx.closePath();
    }
    function wings(side, shade) {
      ctx.save(); ctx.scale(1, side * open);
      // Hind wing, then fore wing over it
      [hind, fore].forEach(function (shape, wi) {
        shape();
        if (shade) { ctx.fillStyle = "#000"; ctx.fill(); return; }
        var g = wi ? ctx.createLinearGradient(0, 0, 10, 42) : ctx.createLinearGradient(0, 0, -24, 30);
        g.addColorStop(0, "#2b2d31"); g.addColorStop(0.55, "#121315"); g.addColorStop(1, "#050506");
        ctx.fillStyle = g; ctx.fill();
        ctx.save(); shape(); ctx.clip();
        if (wi) {
          // Fore wing: a long band shading from cyan to violet, and three white margin dots
          var gb = ctx.createLinearGradient(2, 8, 14, 34);
          gb.addColorStop(0, "#4C8DFF"); gb.addColorStop(1, "#F29BB7");
          ctx.fillStyle = gb; ctx.beginPath(); ctx.ellipse(6, 22, 4.2, 13, -0.38, 0, TAU); ctx.fill();
          ctx.fillStyle = "#F2C14E"; ctx.beginPath(); ctx.arc(12.5, 35, 2.2, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(247,247,243,0.9)";
          [[8, 40.5], [2, 41.5], [-3.5, 38]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0], d[1], 1.1, 0, TAU); ctx.fill(); });
        } else {
          // Hind wing: an eyespot, magenta inside a yellow ring, and a lime crescent at the edge
          ctx.fillStyle = "#F2C14E"; ctx.beginPath(); ctx.arc(-18, 22, 5.6, 0, TAU); ctx.fill();
          ctx.fillStyle = "#F28C38"; ctx.beginPath(); ctx.arc(-18, 22, 3.6, 0, TAU); ctx.fill();
          ctx.fillStyle = "#0a0a0b"; ctx.beginPath(); ctx.arc(-18, 22, 1.7, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.beginPath(); ctx.arc(-18.7, 21.2, 0.7, 0, TAU); ctx.fill();
          ctx.strokeStyle = "#A98BFF"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(-21, 24, 10.5, 0.7, 1.9); ctx.stroke();
        }
        // Veins from the root
        ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = 0.6;
        var ends = wi ? [[17, 38], [10, 43], [2, 43], [-5, 36], [19, 30]] : [[-15, 31], [-24, 33], [-29, 24], [-27, 14]];
        ends.forEach(function (e) { ctx.beginPath(); ctx.moveTo(0, 2); ctx.quadraticCurveTo(e[0] * 0.4, e[1] * 0.55, e[0], e[1]); ctx.stroke(); });
        ctx.restore();
        // The light falls on the wing as it turns: a sheen that grows as it opens
        shape(); ctx.fillStyle = "rgba(255,255,255," + (0.05 + 0.1 * open) + ")"; ctx.save(); ctx.clip();
        ctx.beginPath(); ctx.ellipse(wi ? 8 : -12, wi ? 12 : 10, 7, 3, wi ? 0.9 : -0.6, 0, TAU); ctx.fill(); ctx.restore();
        shape(); ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = 0.7; ctx.stroke();
      });
      ctx.restore();
    }
    function all(shade) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h + tilt * 0.3); ctx.scale(S * 1.15, S * 1.15);
      wings(1, shade); wings(-1, shade);
      if (shade) { ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(-4, 0, 14, 2.6, 0, 0, TAU); ctx.fill(); ctx.restore(); return; }
      // Abdomen: segments, then thorax with fur, then head with eyes
      for (var s = 0; s < 6; s++) {
        var x = -6 - s * 2.6, w = 2.4 - s * 0.28;
        ctx.fillStyle = s % 2 ? "#18191b" : "#26282b"; ctx.beginPath(); ctx.ellipse(x, 0, 1.9, w, 0, 0, TAU); ctx.fill();
      }
      var gt = ctx.createRadialGradient(1, -1, 0.3, 1.5, 0, 4.5);
      gt.addColorStop(0, "#5a5e62"); gt.addColorStop(1, "#0b0b0c");
      ctx.fillStyle = gt; ctx.beginPath(); ctx.ellipse(1.5, 0, 5, 3.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#101112"; ctx.beginPath(); ctx.arc(7.6, 0, 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(cc, 0.95); ctx.beginPath(); ctx.arc(8.6, -1.7, 1.05, 0, TAU); ctx.arc(8.6, 1.7, 1.05, 0, TAU); ctx.fill();
      // Antennae that sway, with clubbed tips in the scan colour
      var sw = Math.sin(now / 260) * 1.6;
      ctx.strokeStyle = "#151617"; ctx.lineWidth = 0.7; ctx.lineCap = "round";
      [-1, 1].forEach(function (k) {
        var tx = 21, ty = k * (7.5 + sw * k * 0.4);
        ctx.beginPath(); ctx.moveTo(9.2, k * 1.4); ctx.quadraticCurveTo(15, k * 2.2, tx, ty); ctx.stroke();
        ctx.fillStyle = "#151617"; ctx.beginPath(); ctx.ellipse(tx, ty, 1.6, 1.1, Math.atan2(ty, tx), 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(cc, 0.9); ctx.beginPath(); ctx.arc(tx + 0.5, ty, 0.6, 0, TAU); ctx.fill();
      });
      ctx.restore();
    }
    shadow(ctx, sp, S, lift, all);
    var ex = sp.x + Math.cos(sp.h) * 12 * S, ey = sp.y + Math.sin(sp.h) * 12 * S;
    if (!hold) cone(ctx, ex, ey, sp.h, 140 * S, 0.4, cc, now, 0.9);
    // Wing dust: a few glittering scales fall in the category colours as it flies
    sp._dust = sp._dust || [];
    if (!hold && Math.random() < 0.5) sp._dust.push({ x: sp.x - Math.cos(sp.h) * 10 * S + (Math.random() - 0.5) * 30 * S, y: sp.y - Math.sin(sp.h) * 10 * S + (Math.random() - 0.5) * 30 * S, t: 0, c: CATS[(Math.random() * 6) | 0], s: 1 + Math.random() * 2 });
    for (var d = sp._dust.length - 1; d >= 0; d--) {
      var p = sp._dust[d]; p.t += 1 / 60; p.y += 0.25;
      if (p.t > 0.9) { sp._dust.splice(d, 1); continue; }
      ctx.globalAlpha = (1 - p.t / 0.9) * 0.9; ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * 6); ctx.fillRect(-p.s, -p.s * 0.5, p.s * 2, p.s); ctx.restore();
    }
    ctx.globalAlpha = 1;
    all(false);
  }

  // ---------- UFO: a saucer from above. A metal rim with panel lines, a ring of lights chasing through the six
  // colours, a glass dome with a pilot's silhouette, a pool of light under it that sweeps the words; over a
  // finding the beam narrows onto it and scan lines run through.
  function ufo(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, hold = E.state === "mark", mv = Math.min(1, sp.v / 900), b = bank(sp);
    sp._spin = (sp._spin || 0) + 0.035 + mv * 0.03;
    var bob = Math.sin(now / 420), lift = 0.95 + bob * 0.05, R = 30;
    function disc(shade) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h); ctx.scale(S * (1 - 0.05 * mv), S * (1 - 0.08 * Math.abs(b)));
      if (shade) { ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); ctx.restore(); return; }
      // Rim
      var g = ctx.createRadialGradient(-8, -10, 2, 0, 0, R);
      g.addColorStop(0, "#6a6e73"); g.addColorStop(0.45, "#2a2c2f"); g.addColorStop(0.8, "#121315"); g.addColorStop(1, "#050506");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(0, 0, R - 1, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
      ctx.save(); ctx.rotate(sp._spin);
      ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = 0.7;
      for (var k = 0; k < 16; k++) { var a = k / 16 * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 17, Math.sin(a) * 17); ctx.lineTo(Math.cos(a) * (R - 2), Math.sin(a) * (R - 2)); ctx.stroke(); }
      ctx.strokeStyle = "rgba(0,0,0,0.7)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 21.5, 0, TAU); ctx.stroke();
      // Twelve lights in the six colours; the chase runs round the rim
      for (var L = 0; L < 12; L++) {
        var a2 = L / 12 * TAU, lx = Math.cos(a2) * 25.5, ly = Math.sin(a2) * 25.5, col = hex(CATS[L % 6]);
        var on = 0.35 + 0.65 * Math.max(0, Math.cos(a2 * 1 - now / 160 * 1.0 % TAU));
        ctx.fillStyle = rgba(col, 0.25 * on); ctx.beginPath(); ctx.arc(lx, ly, 4.2, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(col, 0.4 + 0.6 * on); ctx.beginPath(); ctx.arc(lx, ly, 1.7, 0, TAU); ctx.fill();
      }
      ctx.restore();
      // Dome: glass over a seat, tinted by the scan colour
      var gd = ctx.createRadialGradient(-4, -5, 1, 0, 0, 14);
      gd.addColorStop(0, "rgba(235,250,255,0.95)"); gd.addColorStop(0.35, rgba(cc, 0.55)); gd.addColorStop(1, "rgba(10,20,28,0.95)");
      ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(10,12,14,0.65)"; ctx.beginPath(); ctx.ellipse(1.5, 0, 4.2, 3.6, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(4.5, -2.4, 1.2, 0.9, 0.4, 0, TAU); ctx.ellipse(4.5, 2.4, 1.2, 0.9, -0.4, 0, TAU); ctx.fillStyle = rgba(cc, 0.9); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.beginPath(); ctx.ellipse(-5, -6, 4.2, 1.8, -0.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // The light pool and the beam come first, under the craft.
    var px = sp.x + (8 + lift * 16) * S, py = sp.y + (12 + lift * 24) * S;
    if (hold && E.live) {
      var r = E.live.rects[0], cx = (r.x + r.r) / 2, cy = r.y + r.h / 2, w = (r.r - r.x) / 2 + 14;
      var gp = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 1.2);
      gp.addColorStop(0, rgba(cc, 0.32)); gp.addColorStop(1, rgba(cc, 0));
      ctx.fillStyle = gp; ctx.beginPath(); ctx.ellipse(cx, cy, w * 1.2, r.h * 2.2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(cc, 0.16); ctx.beginPath(); ctx.moveTo(sp.x - 14 * S, sp.y); ctx.lineTo(sp.x + 14 * S, sp.y); ctx.lineTo(r.r + 10, cy); ctx.lineTo(r.x - 10, cy); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(cc, 0.7); ctx.lineWidth = 1;
      for (var s = 0; s < 3; s++) { var yy = r.y + ((E.live.t * 60 + s * 8) % (r.h + 6)) - 3; ctx.beginPath(); ctx.moveTo(r.x - 6, yy); ctx.lineTo(r.r + 6, yy); ctx.stroke(); }
    } else {
      var gp2 = ctx.createRadialGradient(px, py, 4, px, py, 70 * S);
      gp2.addColorStop(0, rgba(cc, 0.26)); gp2.addColorStop(1, rgba(cc, 0));
      ctx.fillStyle = gp2; ctx.beginPath(); ctx.arc(px, py, 70 * S, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(cc, 0.35 + 0.2 * bob); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(px, py, (40 + 8 * bob) * S, 0, TAU); ctx.stroke();
      cone(ctx, sp.x + Math.cos(sp.h) * 26 * S, sp.y + Math.sin(sp.h) * 26 * S, sp.h, 130 * S, 0.36, cc, now, 0.7);
    }
    shadow(ctx, sp, S, lift, disc);
    disc(false);
  }

  // ---------- Bird: a swallow from above. Wings with layered primaries that sweep as they beat and glide,
  // a forked tail, an iridescent band in the category colours, an orange throat; over a finding it lands
  // beside it and pecks it, word by word.
  function bird(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, hold = E.state === "mark", b = bank(sp), far = sp.v > 1600;
    sp._ph = (sp._ph || 0) + (hold ? 0 : far ? 0.12 : 0.38);
    var beat = hold ? -0.85 : far ? 0.65 + 0.12 * Math.sin(sp._ph) : Math.cos(sp._ph);   // 1 up and out, -1 folded
    var span = hold ? 0.38 : 0.62 + 0.38 * (0.5 + 0.5 * beat), sweep = hold ? 0.95 : 0.25 - 0.25 * beat;
    var peck = hold && E.live ? Math.max(0, Math.sin(E.live.t * 22)) : 0;
    var lift = hold ? 0.08 : 0.75;
    if (hold && E.live && peck > 0.95 && !sp._pk) { sp._pk = 1; E.ripple(sp.x + Math.cos(sp.h) * 34 * S, sp.y + Math.sin(sp.h) * 34 * S, E.live.f.category); }
    if (peck < 0.5) sp._pk = 0;
    function wing(side, shade) {
      ctx.save(); ctx.translate(3, side * 3.5); ctx.rotate(side * -sweep * 0.9); ctx.scale(1, side * span);
      // Coverts, then seven primaries fanning at the tip
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(6, 8, 6, 24, 0, 34); ctx.lineTo(-10, 30); ctx.bezierCurveTo(-11, 18, -9, 6, -7, 0); ctx.closePath();
      if (shade) { ctx.fillStyle = "#000"; ctx.fill(); }
      else {
        var g = ctx.createLinearGradient(0, 0, 0, 34); g.addColorStop(0, "#22262d"); g.addColorStop(1, "#0b0c0f");
        ctx.fillStyle = g; ctx.fill();
        // Iridescent band across the coverts, shading through the scan colour
        var gb = ctx.createLinearGradient(-6, 6, 4, 16); gb.addColorStop(0, "#4C8DFF"); gb.addColorStop(0.5, rgba(cc, 1)); gb.addColorStop(1, "#F29BB7");
        ctx.fillStyle = gb; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.moveTo(-1, 7); ctx.bezierCurveTo(3, 9, 4, 14, 3, 17); ctx.lineTo(-7, 15); ctx.bezierCurveTo(-8, 12, -7, 9, -6, 6); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = "rgba(255,255,255,0.09)"; ctx.lineWidth = 0.6;
        for (var f = 0; f < 5; f++) { ctx.beginPath(); ctx.moveTo(-8 + f * 1.6, 2 + f * 0.4); ctx.lineTo(-7 + f * 1.8, 26 - f); ctx.stroke(); }
      }
      for (var p = 0; p < 7; p++) {
        var a = 1.15 + p * 0.16, len = 20 - Math.abs(p - 2) * 1.6, bx = -2 - p * 1.3, by = 28 + p * 0.6;
        var ex = bx + Math.cos(Math.PI - a) * len, ey = by + Math.sin(a) * len * 0.9;
        ctx.beginPath(); ctx.moveTo(bx - 2, by); ctx.quadraticCurveTo((bx + ex) / 2 - 2, (by + ey) / 2, ex, ey); ctx.quadraticCurveTo((bx + ex) / 2 + 2, (by + ey) / 2, bx + 2, by - 1); ctx.closePath();
        ctx.fillStyle = shade ? "#000" : p % 2 ? "#0d0f12" : "#15181d"; ctx.fill();
        if (!shade) { ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.lineWidth = 0.5; ctx.stroke(); }
      }
      ctx.restore();
    }
    function all(shade) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h + b * 0.08); ctx.scale(S * 1.2 * (1 - 0.12 * Math.abs(b)), S * 1.2);
      // Forked tail streamers
      [-1, 1].forEach(function (k) {
        ctx.beginPath(); ctx.moveTo(-12, k * 1.5); ctx.quadraticCurveTo(-24, k * (4 + span * 2), -36, k * (8 + span * 3)); ctx.lineTo(-33, k * (5 + span * 2)); ctx.quadraticCurveTo(-22, k * 2, -12, k * -1); ctx.closePath();
        ctx.fillStyle = shade ? "#000" : "#0e1014"; ctx.fill();
      });
      wing(1, shade); wing(-1, shade);
      // Body, head pushed forward on each peck, beak
      var hx = 13 + peck * 7;
      ctx.beginPath(); ctx.moveTo(hx, 0); ctx.bezierCurveTo(hx - 2, -6, 2, -6.5, -6, -4.5); ctx.quadraticCurveTo(-14, -2, -14, 0); ctx.quadraticCurveTo(-14, 2, -6, 4.5); ctx.bezierCurveTo(2, 6.5, hx - 2, 6, hx, 0);
      if (shade) { ctx.fillStyle = "#000"; ctx.fill(); ctx.beginPath(); ctx.arc(hx, 0, 4.6, 0, TAU); ctx.fill(); ctx.restore(); return; }
      var gb = ctx.createRadialGradient(0, -2, 0.5, 0, 0, 12); gb.addColorStop(0, "#3d4450"); gb.addColorStop(0.6, "#161a20"); gb.addColorStop(1, "#07080a");
      ctx.fillStyle = gb; ctx.fill();
      ctx.fillStyle = "#8FA3B8"; ctx.beginPath(); ctx.ellipse(hx + 0.5, 0, 2.6, 3.4, 0, 0, TAU); ctx.fill();
      var gh = ctx.createRadialGradient(hx - 1, -1.5, 0.3, hx, 0, 4.8); gh.addColorStop(0, "#4a5260"); gh.addColorStop(1, "#08090b");
      ctx.fillStyle = gh; ctx.beginPath(); ctx.arc(hx - 1.2, 0, 4.4, 0, TAU); ctx.fill();
      ctx.fillStyle = "#121314"; ctx.beginPath(); ctx.moveTo(hx + 2.6, -1.4); ctx.lineTo(hx + 8.5, 0); ctx.lineTo(hx + 2.6, 1.4); ctx.closePath(); ctx.fill();
      [-1, 1].forEach(function (k) {
        ctx.fillStyle = "#f7f7f3"; ctx.beginPath(); ctx.arc(hx + 0.6, k * 2.6, 1.05, 0, TAU); ctx.fill();
        ctx.fillStyle = "#050505"; ctx.beginPath(); ctx.arc(hx + 0.9, k * 2.6, 0.6, 0, TAU); ctx.fill();
      });
      ctx.fillStyle = "rgba(255,255,255,0.18)"; ctx.beginPath(); ctx.ellipse(-2, -2.4, 6, 1.2, -0.05, 0, TAU); ctx.fill();
      ctx.restore();
    }
    shadow(ctx, sp, S, lift, all);
    if (!hold) cone(ctx, sp.x + Math.cos(sp.h) * 24 * S, sp.y + Math.sin(sp.h) * 24 * S, sp.h, 150 * S, 0.38, cc, now, 0.85);
    all(false);
  }


  // ---------- Horse: Andra's animal, seen from above, at the spider's size. Its four hooves are planted on the
  // words and step in a real gait (trot when close, gallop on long runs); every landing leaves a ring and a
  // horseshoe print in the colour of the word under it. Mane and tail stream with speed, the head nods with the
  // stride, a saddle cloth carries the four chevrons the spider had on its back. At a finding it lowers its head
  // to the phrase and stamps a front hoof.
  var FET = ["#8FA3B8", "#F2C14E", "#4C8DFF", "#A98BFF"];
  var HIP = [[15, -8.5], [15, 8.5], [-17, -10], [-17, 10]];        // FL FR HL HR, body units
  var REST = [[23, -21], [23, 21], [-24, -23], [-24, 23]];
  function horse(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, hold = E.state === "mark", dt = 1 / 60;
    var ch = Math.cos(sp.h), sh = Math.sin(sp.h);
    function W(p) { return [sp.x + (p[0] * ch - p[1] * sh) * S, sp.y + (p[0] * sh + p[1] * ch) * S]; }
    var H = sp._h || (sp._h = { px: sp.x, py: sp.y, ph: 0, v: 0, legs: null, prints: [], dust: [], nod: 0 });
    var mvx = sp.x - H.px, mvy = sp.y - H.py; H.px = sp.x; H.py = sp.y;
    var spd = Math.hypot(mvx, mvy) * 60; H.v += (spd - H.v) * 0.25;
    var v = H.v, gallop = v > 520, moving = v > 24;
    if (!H.legs) H.legs = REST.map(function (r) { var w = W(r); return { f: w, from: w, to: w, t: 1, dur: 0.14, cyc: -1, cat: "" }; });
    var freq = Math.max(1.5, Math.min(3.6, v / 240)), stride = Math.min(v / freq, 46 * S);
    if (moving) H.ph += freq * dt;
    var OFF = gallop ? [0.45, 0.57, 0, 0.12] : [0, 0.5, 0.52, 0.02];
    var reach = 31 * S;
    H.legs.forEach(function (L, i) {
      var rest = W(REST[i]), hip = W(HIP[i]);
      if (L.t >= 1) {
        var go = false, tx = rest[0], ty = rest[1];
        if (moving) {
          var c = Math.floor(H.ph - OFF[i]);
          if (c > L.cyc) { L.cyc = c; go = true; var ux = mvx / (Math.hypot(mvx, mvy) || 1), uy = mvy / (Math.hypot(mvx, mvy) || 1); tx += ux * stride * 0.5; ty += uy * stride * 0.5; }
        } else if (Math.hypot(L.f[0] - rest[0], L.f[1] - rest[1]) > 7 * S && !H.legs.some(function (o) { return o.t < 1; })) go = true;
        if (go) { var sn = E.snap(tx, ty); if (Math.hypot(sn.x - tx, sn.y - ty) > 12 * S) sn = { x: tx, y: ty, cat: "" }; L.from = L.f.slice(); L.to = [sn.x, sn.y]; L.cat = sn.cat; L.t = 0; L.dur = Math.min(0.2, 0.42 / freq); }
      }
      if (L.t < 1) {
        L.t = Math.min(1, L.t + dt / L.dur);
        var e = L.t < 0.5 ? 2 * L.t * L.t : 1 - Math.pow(-2 * L.t + 2, 2) / 2;
        L.f = [L.from[0] + (L.to[0] - L.from[0]) * e, L.from[1] + (L.to[1] - L.from[1]) * e];
        if (L.t >= 1) {
          E.ripple(L.to[0], L.to[1], L.cat);
          H.prints.push({ x: L.to[0], y: L.to[1], a: sp.h, cat: L.cat, t0: now });
          if (H.prints.length > 700) H.prints.shift();
          if (gallop) for (var d = 0; d < 3; d++) H.dust.push({ x: L.to[0], y: L.to[1], vx: -ch * 60 + (Math.random() - 0.5) * 80, vy: -sh * 60 + (Math.random() - 0.5) * 80, t: 0 });
        }
      }
      // A planted hoof never stretches past the leg: at a full run it is drawn along.
      var dx = L.f[0] - hip[0], dy = L.f[1] - hip[1], dd = Math.hypot(dx, dy);
      if (dd > reach) { L.f = [hip[0] + dx / dd * reach, hip[1] + dy / dd * reach]; if (L.t < 1) L.to = L.f.slice(); }
    });
    // At a finding: one front hoof paws the page, then stamps as the mark bursts.
    var paw = 0;
    if (hold && E.live) {
      var lt = E.live.t; paw = lt < 0.42 ? Math.abs(Math.sin(lt * 15)) : 0;
      if (lt >= 0.42 && !H.stamped) { H.stamped = 1; var fl = H.legs[1].f; E.ripple(fl[0], fl[1], E.live.f.category); E.ripple(fl[0], fl[1], E.live.f.category); H.prints.push({ x: fl[0], y: fl[1], a: sp.h, cat: E.live.f.category, t0: now, big: 1 }); }
    } else H.stamped = 0;

    // Hoofprints: a horseshoe, open to the rear; grey ones fade, coloured ones stay.
    for (var p = H.prints.length - 1; p >= 0; p--) {
      var P = H.prints[p], age = (now - P.t0) / 1000;
      if (!P.cat && age > 5) { H.prints.splice(p, 1); continue; }
      var col = P.cat ? hex(E.col[P.cat]) : [120, 124, 128], al = P.cat ? 0.9 : 0.5 * (1 - age / 5);
      var pop = Math.min(1, age / 0.18), r = (P.big ? 6.2 : 4.2) * S * (0.6 + 0.4 * pop);
      ctx.strokeStyle = rgba(col, al); ctx.lineWidth = (P.big ? 1.3 : 0.95) * S; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(P.x, P.y, r, P.a + Math.PI * 0.36, P.a - Math.PI * 0.36 + TAU, true); ctx.stroke();
      if (P.cat) { ctx.fillStyle = rgba(col, 0.16); ctx.beginPath(); ctx.arc(P.x, P.y, r, 0, TAU); ctx.fill(); }
    }
    for (var q = H.dust.length - 1; q >= 0; q--) {
      var D = H.dust[q]; D.t += dt; if (D.t > 0.5) { H.dust.splice(q, 1); continue; }
      D.x += D.vx * dt; D.y += D.vy * dt;
      ctx.fillStyle = "rgba(120,124,128," + (0.3 * (1 - D.t / 0.5)) + ")"; ctx.beginPath(); ctx.arc(D.x, D.y, (2 + D.t * 14) * S * 0.5, 0, TAU); ctx.fill();
    }

    var cyc = H.ph * TAU, bob = moving ? Math.sin(cyc * 2) : Math.sin(now / 700) * 0.3;
    H.nod += ((hold ? 1 : 0) - H.nod) * 0.12;
    var turn = bank(sp), neckLen = 20 + (moving ? bob * (gallop ? 2.6 : 1.2) : 0) + H.nod * 5, neckA = turn * 0.5 + (hold ? 0.38 : 0) * H.nod + Math.sin(now / 900) * 0.03;
    var stream = Math.min(1, v / 900), wind = Math.sin(now / 110) * (0.4 + stream), wind2 = Math.cos(now / 150) * (0.4 + stream);

    function legs(shade) {
      H.legs.forEach(function (L, i) {
        var hip = W(HIP[i]), f = L.f.slice(), lift = L.t < 1 ? Math.sin(Math.PI * L.t) : 0;
        if (i === 1 && paw) { lift = paw; f = [f[0] + ch * paw * 5 * S, f[1] + sh * paw * 5 * S]; }
        var dx = f[0] - hip[0], dy = f[1] - hip[1], d = Math.min(reach - 0.5, Math.hypot(dx, dy)) || 1, l = reach / 2;
        var hgt = Math.sqrt(Math.max(0, l * l - d * d / 4)) * (0.55 + 0.45 * lift), side = i % 2 ? 1 : -1, back = i < 2 ? 1 : -1;
        var nx = -dy / d, ny = dx / d, sgn = ((nx * -sh + ny * ch) * side > 0 ? 1 : -1) * 0.6;
        var kn = [hip[0] + dx / 2 + nx * hgt * sgn - ch * hgt * 0.5 * back, hip[1] + dy / 2 + ny * hgt * sgn - sh * hgt * 0.5 * back];
        var ink = shade ? "rgba(0,0,0,1)" : null;
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = ink || "#1b1c1e"; ctx.lineWidth = 5.2 * S; ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(kn[0], kn[1]); ctx.stroke();
        ctx.strokeStyle = ink || "#141516"; ctx.lineWidth = 3 * S; ctx.beginPath(); ctx.moveTo(kn[0], kn[1]); ctx.lineTo(f[0], f[1]); ctx.stroke();
        var hs = (3.3 + lift * 0.9) * S, ha = Math.atan2(f[1] - kn[1], f[0] - kn[0]);
        ctx.fillStyle = ink || "#060606"; ctx.beginPath(); ctx.ellipse(f[0], f[1], hs * 1.15, hs, ha, 0, TAU); ctx.fill();
        if (shade) return;
        ctx.fillStyle = "#26282b"; ctx.beginPath(); ctx.arc(kn[0], kn[1], 2.5 * S, 0, TAU); ctx.fill();
        // Fetlock band in a category colour, as the spider's knees had
        var bx = f[0] - Math.cos(ha) * hs * 1.5, by = f[1] - Math.sin(ha) * hs * 1.5;
        ctx.strokeStyle = FET[i]; ctx.lineWidth = 1.5 * S; ctx.beginPath(); ctx.moveTo(bx - Math.sin(ha) * 2.2 * S, by + Math.cos(ha) * 2.2 * S); ctx.lineTo(bx + Math.sin(ha) * 2.2 * S, by - Math.cos(ha) * 2.2 * S); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.beginPath(); ctx.ellipse(f[0] - hs * 0.2, f[1] - hs * 0.3, hs * 0.5, hs * 0.25, ha, 0, TAU); ctx.fill();
      });
    }
    function body(shade) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h); ctx.scale(S, S * 1.28);
      var sq = 1 + (moving ? Math.sin(cyc * 2) * 0.025 : 0);
      // Tail: strands that stream out behind and whip with the stride
      var tl = 20 + stream * 14;
      for (var t = 0; t < 9; t++) {
        var o = (t - 4) / 4, ex = -28 - tl + Math.abs(o) * 6, ey = o * (7 - stream * 3) + wind * (3 + Math.abs(o) * 2);
        ctx.strokeStyle = shade ? "#000" : t % 3 === 1 ? "#33363a" : "#0e0f10"; ctx.lineWidth = 2.2 - Math.abs(o) * 0.8; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-29, o * 1.6); ctx.bezierCurveTo(-38, o * 5 + wind2 * 3, -28 - tl * 0.7, o * 6 - wind * 4, ex, ey); ctx.stroke();
      }
      // Coat: quarters, barrel, shoulders in one outline
      ctx.beginPath(); ctx.moveTo(26, 0);
      ctx.bezierCurveTo(25, -8 * sq, 18, -10.5 * sq, 10, -9.6 * sq); ctx.bezierCurveTo(2, -8.6 * sq, -4, -9 * sq, -12, -11 * sq);
      ctx.bezierCurveTo(-24, -12.5 * sq, -31, -7, -31, 0); ctx.bezierCurveTo(-31, 7, -24, 12.5 * sq, -12, 11 * sq);
      ctx.bezierCurveTo(-4, 9 * sq, 2, 8.6 * sq, 10, 9.6 * sq); ctx.bezierCurveTo(18, 10.5 * sq, 25, 8 * sq, 26, 0); ctx.closePath();
      if (shade) { ctx.fillStyle = "#000"; ctx.fill(); }
      else {
        var g = ctx.createLinearGradient(0, -12, 0, 12); g.addColorStop(0, "#4d5155"); g.addColorStop(0.3, "#232527"); g.addColorStop(0.75, "#0d0e0f"); g.addColorStop(1, "#030303");
        ctx.fillStyle = g; ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.beginPath(); ctx.ellipse(-17, -5.5, 8, 2.4, 0.12, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(13, -5, 6, 2, -0.1, 0, TAU); ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-29, 0); ctx.lineTo(-10, 0); ctx.stroke();
        // Saddle cloth with the four chevrons, pointing forward
        ctx.fillStyle = "#0a0a0b"; ctx.beginPath(); ctx.moveTo(-9, -9.4 * sq); ctx.quadraticCurveTo(0, -8.4 * sq, 9, -9.4 * sq); ctx.lineTo(9, 9.4 * sq); ctx.quadraticCurveTo(0, 8.4 * sq, -9, 9.4 * sq); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = 0.5; ctx.stroke();
        ["#A98BFF", "#F2C14E", "#4C8DFF", "#F28C38"].forEach(function (c, i) {
          var x = -5.5 + i * 3.8; ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
          ctx.beginPath(); ctx.moveTo(x - 2, -5.4); ctx.lineTo(x + 1.2, 0); ctx.lineTo(x - 2, 5.4); ctx.stroke();
        });
      }
      // Neck and head, turning into the bend and reaching down to the phrase at a finding
      ctx.save(); ctx.translate(20, 0); ctx.rotate(neckA);
      ctx.beginPath(); ctx.moveTo(-3, -7.5); ctx.quadraticCurveTo(neckLen * 0.5, -5.4, neckLen, -3.8); ctx.lineTo(neckLen, 3.8); ctx.quadraticCurveTo(neckLen * 0.5, 5.4, -3, 7.5); ctx.closePath();
      if (shade) { ctx.fillStyle = "#000"; ctx.fill(); }
      else { var gn = ctx.createLinearGradient(0, -7, 0, 7); gn.addColorStop(0, "#474b4f"); gn.addColorStop(0.4, "#1d1f21"); gn.addColorStop(1, "#040404"); ctx.fillStyle = gn; ctx.fill(); }
      // Mane: strands off the crest, streaming back; every third one in a category colour
      if (!shade) for (var m = 0; m < 11; m++) {
        var mx = -1 + m * (neckLen - 1) / 10, len = 9 + (m % 3) * 2.5 + stream * 6, my = 3.5 + Math.sin(now / 130 + m * 0.9) * (1.2 + stream * 2.2);
        ctx.strokeStyle = m % 3 === 1 ? CATS[(m / 3 | 0) % 6] : "#0b0b0c"; ctx.lineWidth = m % 3 === 1 ? 1.1 : 1.9; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(mx, -0.5); ctx.quadraticCurveTo(mx - len * 0.35, my * 0.9, mx - len * (0.5 + stream * 0.5), my + 4 + (1 - stream) * 3); ctx.stroke();
      }
      ctx.translate(neckLen, 0); ctx.rotate(neckA * 0.6 + Math.sin(now / 520) * 0.04);
      // Ears, flicking
      [-1, 1].forEach(function (k) {
        var fl = Math.sin(now / 340 + k) > 0.92 ? 0.5 : 0;
        ctx.fillStyle = shade ? "#000" : "#151617"; ctx.beginPath(); ctx.moveTo(-1.5, k * 2.2); ctx.lineTo(-3.4 - fl, k * (6 + fl)); ctx.lineTo(1.8, k * 3.6); ctx.closePath(); ctx.fill();
      });
      // Skull tapering to the muzzle
      ctx.beginPath(); ctx.moveTo(-3, -4.6); ctx.bezierCurveTo(4, -5.2, 10, -3.4, 15, -2.6); ctx.quadraticCurveTo(18.5, 0, 15, 2.6); ctx.bezierCurveTo(10, 3.4, 4, 5.2, -3, 4.6); ctx.closePath();
      if (shade) { ctx.fillStyle = "#000"; ctx.fill(); ctx.restore(); ctx.restore(); return; }
      var gh = ctx.createLinearGradient(0, -5, 0, 5); gh.addColorStop(0, "#565a5e"); gh.addColorStop(0.45, "#1e2022"); gh.addColorStop(1, "#050505");
      ctx.fillStyle = gh; ctx.fill();
      // Blaze, forelock, nostrils
      ctx.fillStyle = "rgba(247,247,243,0.9)"; ctx.beginPath(); ctx.moveTo(1, 0); ctx.quadraticCurveTo(7, -1.5, 13, 0); ctx.quadraticCurveTo(7, 1.5, 1, 0); ctx.fill();
      ctx.strokeStyle = "#0b0b0c"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      [-1.6, 0, 1.6].forEach(function (o, i) { ctx.beginPath(); ctx.moveTo(-2.5, o); ctx.quadraticCurveTo(1, o + wind * 0.6, 4 - i % 2, o * 1.5 + wind); ctx.stroke(); });
      ctx.fillStyle = "#020202"; ctx.beginPath(); ctx.ellipse(15, -1.5, 0.9, 0.6, 0.5, 0, TAU); ctx.ellipse(15, 1.5, 0.9, 0.6, -0.5, 0, TAU); ctx.fill();
      // Eyes on the sides of the head, lit in the scan colour, with a pulsing halo
      var pulse = 0.5 + 0.5 * Math.sin(now / 300);
      [-1, 1].forEach(function (k) {
        ctx.fillStyle = rgba(cc, 0.22 + 0.25 * pulse); ctx.beginPath(); ctx.arc(3.6, k * 4.3, 2.6 + pulse, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(cc, 1); ctx.beginPath(); ctx.arc(3.6, k * 4.3, 1.5, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.beginPath(); ctx.arc(3.1, k * 4.3 - 0.5, 0.5, 0, TAU); ctx.fill();
      });
      ctx.restore(); ctx.restore();
    }
    // Shadow close under it: it stands on the page
    ctx.save(); ctx.filter = "blur(3px)"; ctx.translate(5 * S, 7 * S); ctx.globalAlpha = 0.16; legs(true); body(true); ctx.restore(); ctx.filter = "none";
    var hx = sp.x + Math.cos(sp.h + neckA) * (38 + neckLen) * S * 0.9, hy = sp.y + Math.sin(sp.h + neckA) * (38 + neckLen) * S * 0.9;
    if (!hold) cone(ctx, hx, hy, sp.h + neckA, 300, 0.42, cc, now, 1);
    // Breath: two puffs from the nostrils at a gallop
    if (gallop && Math.sin(cyc) > 0.95) H.dust.push({ x: hx, y: hy, vx: ch * 120 + (Math.random() - 0.5) * 60, vy: sh * 120 + (Math.random() - 0.5) * 60, t: 0 });
    legs(false); body(false);
  }


  // ---------- Horse, side view: Andra's horse in profile, galloping along the lines as on the logo. Legs run a
  // real gallop cycle (hind pair, then fore pair, a moment in the air), the body rocks and rises with it, mane and
  // tail stream; each hoof that lands rings the word under it and leaves a horseshoe in that word's colour. It
  // leans into climbs and drops between pages, turns to face where it goes, and at a finding it stops, lowers
  // its head to the phrase and paws the ground.
  function horseSide(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, hold = E.state === "mark", dt = 1 / 60, OY = 12;
    var H = sp._hs || (sp._hs = { px: sp.x, py: sp.y, ph: 0, v: 0, vx: 0, vy: 0, face: 1, fs: 1, g: 0, pitch: 0, nod: 0, last: [0, 0, 0, 0], prints: [], dust: [] });
    var dx = sp.x - H.px, dy = sp.y - H.py; H.px = sp.x; H.py = sp.y;
    H.vx += (dx * 60 - H.vx) * 0.2; H.vy += (dy * 60 - H.vy) * 0.2;
    var v = Math.hypot(H.vx, H.vy); H.v = v;
    if (hold && E.live) { var r0 = E.live.rects[0]; H.face = (r0.x + Math.min(r0.w, 200) / 2) < sp.x - 40 ? -1 : 1; }
    else if (Math.abs(H.vx) > 60) H.face = H.vx > 0 ? 1 : -1;
    H.fs += (H.face - H.fs) * 0.2;
    var gT = Math.min(1, v / 260); H.g += (gT - H.g) * 0.15; var g = H.g;
    var freq = 1.7 + Math.min(1.3, v / 1500);
    if (g > 0.05) H.ph += freq * dt;
    var c = H.ph * TAU, air = Math.max(0, Math.sin(c + 2.2));
    var pT = Math.max(-0.5, Math.min(0.5, Math.atan2(H.vy, Math.abs(H.vx) + 80))) * Math.min(1, v / 300);
    H.pitch += (pT - H.pitch) * 0.1;
    H.nod += ((hold ? 1 : 0) - H.nod) * 0.1;
    var rock = Math.sin(c + 0.6) * 0.075 * g, rot = H.pitch + rock, bob = -air * 5 * g * S;
    var stream = Math.min(1, v / 800), wave = Math.sin(now / 110), wave2 = Math.cos(now / 160);
    var fs = H.fs, cr = Math.cos(rot), sr = Math.sin(rot);
    function world(x, y) { y += OY; return [sp.x + (x * cr - y * sr) * fs * S, sp.y + bob + (x * sr + y * cr) * S]; }
    var paw = hold && E.live && E.live.t < 0.42 ? Math.abs(Math.sin(E.live.t * 15)) : 0;
    // Legs: [hip x, hip y, upper, lower, phase offset, fore?, far?]
    var LEG = [[-19, 3, 13, 15.5, 0.10, 0, 1], [15, 5, 12.5, 14.5, 0.60, 1, 1], [-18, 4, 13, 15.5, 0.0, 0, 0], [16, 6, 12.5, 14.5, 0.50, 1, 0]];
    var pts = LEG.map(function (L, i) {
      var k = c + L[4] * TAU, sw = Math.sin(k), fw = Math.max(0, Math.cos(k)), a1, a2;
      if (L[5]) { a1 = 0.95 * sw * g; a2 = a1 - 1.55 * fw * g; if (i === 3 && paw) { a1 = 0.55 * paw; a2 = a1 - 1.3 * paw; } }
      else { a1 = (0.18 + 0.85 * sw) * g + 0.12; a2 = a1 - 0.42 - 1.0 * fw * g; }
      var kn = [L[0] + Math.sin(a1) * L[2], L[1] + Math.cos(a1) * L[2]], hf = [kn[0] + Math.sin(a2) * L[3], kn[1] + Math.cos(a2) * L[3]];
      // Landing: the hoof comes down just after its furthest reach forward
      var fr = ((H.ph + L[4]) % 1 + 1) % 1;
      if (g > 0.4 && H.last[i] < 0.32 && fr >= 0.32) {
        var w = world(hf[0], hf[1] + 1.5), sn = E.snap(w[0], w[1]); if (Math.hypot(sn.x - w[0], sn.y - w[1]) > 60) sn = { x: w[0], y: w[1], cat: "" };
        E.ripple(sn.x, sn.y, sn.cat); H.prints.push({ x: sn.x, y: sn.y, cat: sn.cat, t0: now }); if (H.prints.length > 700) H.prints.shift();
        for (var d = 0; d < 3; d++) H.dust.push({ x: w[0], y: w[1], vx: -fs * (60 + Math.random() * 120), vy: -30 - Math.random() * 70, t: 0 });
      }
      H.last[i] = fr;
      return { hip: [L[0], L[1]], kn: kn, hf: hf, a2: a2, far: L[6], fore: L[5], i: i };
    });
    if (hold && E.live && E.live.t >= 0.42 && !H.stamped) { H.stamped = 1; var w2 = world(pts[3].hf[0], pts[3].hf[1]); E.ripple(w2[0], w2[1], E.live.f.category); E.ripple(w2[0], w2[1], E.live.f.category); H.prints.push({ x: w2[0], y: w2[1], cat: E.live.f.category, t0: now, big: 1 }); }
    if (!hold) H.stamped = 0;

    // Horseshoes left on the words: grey ones fade, coloured ones stay.
    for (var p = H.prints.length - 1; p >= 0; p--) {
      var P = H.prints[p], age = (now - P.t0) / 1000;
      if (!P.cat && age > 5) { H.prints.splice(p, 1); continue; }
      var col = P.cat ? hex(E.col[P.cat]) : [120, 124, 128], al = P.cat ? 0.95 : 0.55 * (1 - age / 5), pop = Math.min(1, age / 0.18), r = (P.big ? 15 : 9.5) * (0.5 + 0.5 * pop + Math.sin(pop * Math.PI) * 0.25);
      ctx.strokeStyle = rgba(col, al); ctx.lineWidth = P.big ? 5 : 3.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(P.x, P.y, r, Math.PI * 0.72, Math.PI * 0.28 + TAU); ctx.stroke();
      if (P.cat) { ctx.fillStyle = rgba(col, 0.18); ctx.beginPath(); ctx.arc(P.x, P.y, r + 3, 0, TAU); ctx.fill(); }
    }
    for (var q = H.dust.length - 1; q >= 0; q--) {
      var D = H.dust[q]; D.t += dt; if (D.t > 0.55) { H.dust.splice(q, 1); continue; }
      D.x += D.vx * dt; D.y += D.vy * dt; D.vy += 3;
      ctx.fillStyle = "rgba(120,124,128," + (0.32 * (1 - D.t / 0.55)) + ")"; ctx.beginPath(); ctx.arc(D.x, D.y, 3 + D.t * 26, 0, TAU); ctx.fill();
    }
    // Speed lines behind it at a full gallop
    if (v > 700) for (var sl = 0; sl < 5; sl++) {
      var ly = sp.y + (-14 + sl * 9 + OY) * S + bob, lx = sp.x - fs * (34 + (sl * 37 + now / 6) % 30) * S, ll = (10 + (sl * 13) % 17) * S * Math.min(1.6, v / 1200);
      ctx.strokeStyle = "rgba(60,62,66,0.28)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - fs * ll, ly); ctx.stroke();
    }
    // Ground shadow under the hooves; it shrinks while all four are in the air
    var gs = world(-1, 35 - OY + OY); ctx.fillStyle = "rgba(0,0,0," + (0.16 - air * 0.07 * g) + ")";
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y + (35 + OY) * S, (31 - air * 7 * g) * S, 3.2 * S, 0, 0, TAU); ctx.fill();

    ctx.save(); ctx.translate(sp.x, sp.y + bob); ctx.scale(fs * S, S); ctx.rotate(rot); ctx.translate(0, OY);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    function coat(x0, y0, x1, y1) { var gr = ctx.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, "#54585c"); gr.addColorStop(0.35, "#26282a"); gr.addColorStop(0.8, "#0e0f10"); gr.addColorStop(1, "#040404"); return gr; }
    function leg(P) {
      var far = P.far, c1 = far ? "#3b3e42" : "#1a1b1d", c2 = far ? "#34373a" : "#111213";
      ctx.strokeStyle = c1; ctx.lineWidth = P.fore ? 5.4 : 6.6; ctx.beginPath(); ctx.moveTo(P.hip[0], P.hip[1]); ctx.lineTo(P.kn[0], P.kn[1]); ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(P.kn[0], P.kn[1]); ctx.lineTo(P.hf[0], P.hf[1]); ctx.stroke();
      ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(P.kn[0], P.kn[1], 2.3, 0, TAU); ctx.fill();
      // Fetlock band, then the hoof
      var ux = Math.sin(P.a2), uy = Math.cos(P.a2), bx = P.hf[0] - ux * 3, by = P.hf[1] - uy * 3;
      ctx.strokeStyle = far ? "rgba(140,144,148,0.9)" : FET[P.i]; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx - uy * 2, by + ux * 2); ctx.lineTo(bx + uy * 2, by - ux * 2); ctx.stroke();
      ctx.save(); ctx.translate(P.hf[0], P.hf[1]); ctx.rotate(-P.a2);
      ctx.fillStyle = far ? "#2a2c2f" : "#050505"; ctx.beginPath(); ctx.moveTo(-1.8, -1.6); ctx.lineTo(1.9, -1.6); ctx.lineTo(3.2, 2.6); ctx.lineTo(-2.4, 2.6); ctx.closePath(); ctx.fill();
      if (!far) { ctx.fillStyle = "rgba(255,255,255,0.25)"; ctx.fillRect(-1.2, -1, 0.9, 2.6); }
      ctx.restore();
    }
    pts.filter(function (P) { return P.far; }).forEach(leg);
    // Tail: strands from the dock, hanging at rest, streaming flat at speed
    for (var t = 0; t < 10; t++) {
      var o = t / 9, ex = -27 - 6 - o * 6 - stream * (26 + o * 8), ey = -8 + (1 - stream) * (22 + o * 6) + stream * (o * 9 - 3) + wave * (1.5 + stream * 3) * (0.5 + o);
      ctx.strokeStyle = t % 4 === 1 ? "#3c3f43" : "#0d0e0f"; ctx.lineWidth = 2.4 - o * 1.1;
      ctx.beginPath(); ctx.moveTo(-25.5, -8 + o * 2); ctx.bezierCurveTo(-33 - stream * 6, -12 + o * 3 + wave2 * 2 * stream, ex + 8 + stream * 6, ey - 8 + wave2 * 3, ex, ey); ctx.stroke();
    }
    // Barrel, with the quarters and the shoulder over it
    ctx.beginPath(); ctx.moveTo(14, -11); ctx.quadraticCurveTo(-2, -8.6, -17, -12);
    ctx.bezierCurveTo(-25.5, -12.6, -28.5, -5, -25.5, 3); ctx.bezierCurveTo(-23, 8.5, -14, 10.6, -4, 10.4);
    ctx.bezierCurveTo(6, 10.2, 14, 11.2, 20, 7.4); ctx.bezierCurveTo(25, 3.4, 25, -4, 21, -9.4); ctx.closePath();
    ctx.fillStyle = coat(0, -13, 0, 12); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.13)"; ctx.beginPath(); ctx.ellipse(-16, -7, 8, 2.6, -0.1, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(3, -6.6, 9, 1.6, 0.05, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.beginPath(); ctx.ellipse(-17, 3.5, 7.5, 9.5, 0.25, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(15.5, 2.5, 6, 8.5, -0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.beginPath(); ctx.ellipse(-19, -1, 4.5, 6, 0.3, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(14, -2, 3.4, 5, -0.2, 0, TAU); ctx.fill();
    // Saddle cloth with the four chevrons, pointing the way it runs
    ctx.fillStyle = "#070708"; ctx.beginPath(); ctx.moveTo(-7.5, -9.9); ctx.quadraticCurveTo(1, -8.9, 9.5, -10.3); ctx.lineTo(9.5, 0.5); ctx.quadraticCurveTo(1, 2, -7.5, 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 0.5; ctx.stroke();
    ["#A98BFF", "#F2C14E", "#4C8DFF", "#F28C38"].forEach(function (cl, i) { var x = -4.2 + i * 3.6; ctx.strokeStyle = cl; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 1.8, -7.6); ctx.lineTo(x + 1.3, -4); ctx.lineTo(x - 1.8, -0.6); ctx.stroke(); });
    // Neck and head: they reach forward with each stride and come down to the phrase at a finding
    var na = Math.sin(c + 1.2) * 0.1 * g + stream * 0.22 + H.nod * 1.05 + Math.sin(now / 800) * 0.02 * (1 - g);
    ctx.save(); ctx.translate(17, -7); ctx.rotate(na);
    ctx.beginPath(); ctx.moveTo(-8, -3.5); ctx.quadraticCurveTo(-1, -15, 8.5, -23.5); ctx.lineTo(15.5, -18.5); ctx.quadraticCurveTo(9.5, -7, 7, 6); ctx.closePath();
    ctx.fillStyle = coat(-6, -14, 12, -2); ctx.fill();
    ctx.save(); ctx.translate(10.5, -21.5); ctx.rotate(0.12 - H.nod * 0.25 + Math.sin(c + 2) * 0.06 * g);
    // Ear
    var flick = Math.sin(now / 370) > 0.93 ? 0.35 : 0;
    ctx.fillStyle = "#151617"; ctx.beginPath(); ctx.moveTo(-1.8, -1.5); ctx.lineTo(-0.6 - flick * 3, -8.5); ctx.lineTo(2.6, -2.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#3a3d41"; ctx.beginPath(); ctx.moveTo(0.4, -2.2); ctx.lineTo(1 - flick * 2, -7); ctx.lineTo(2.9, -2.6); ctx.closePath(); ctx.fill();
    // Head
    ctx.beginPath(); ctx.moveTo(-2.6, -2.4); ctx.lineTo(4, -2.2); ctx.quadraticCurveTo(11, 2, 16.2, 7.6); ctx.bezierCurveTo(18.4, 10.4, 16.4, 13.4, 13.2, 12.6); ctx.quadraticCurveTo(8.5, 9.6, 4.6, 9.4); ctx.quadraticCurveTo(0.4, 8.6, -1.6, 4); ctx.closePath();
    ctx.fillStyle = coat(8, -2, 2, 10); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.beginPath(); ctx.arc(3.2, 4.2, 4.4, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.beginPath(); ctx.ellipse(9, 2.6, 5, 0.9, 0.78, 0, TAU); ctx.fill();
    // Halter in the scan colour
    ctx.strokeStyle = rgba(cc, 0.95); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(11.2, 3.4); ctx.lineTo(8.6, 10); ctx.moveTo(1.2, -2.2); ctx.lineTo(1.6, 7.6); ctx.lineTo(9.6, 6.4); ctx.stroke();
    // Eye, lit, with a pulsing halo; nostril; mouth
    var pulse = 0.5 + 0.5 * Math.sin(now / 300);
    ctx.fillStyle = rgba(cc, 0.22 + 0.25 * pulse); ctx.beginPath(); ctx.arc(5.4, 1.9, 2.5 + pulse * 0.9, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba(cc, 1); ctx.beginPath(); ctx.arc(5.4, 1.9, 1.35, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.beginPath(); ctx.arc(5, 1.5, 0.45, 0, TAU); ctx.fill();
    ctx.fillStyle = "#020202"; ctx.beginPath(); ctx.ellipse(15.2, 9.6, 1, 0.7, 0.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#020202"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(15.6, 12); ctx.lineTo(12.2, 10.6); ctx.stroke();
    // Forelock
    for (var f = 0; f < 4; f++) { ctx.strokeStyle = f === 1 ? CATS[2] : "#0a0a0b"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0.6, -2.4); ctx.quadraticCurveTo(2 - stream * 4, 0.5 + f, 3.4 - stream * 9 + f * 0.9, 3 + f * 0.7 + wave * stream * 1.5); ctx.stroke(); }
    ctx.restore();
    // Mane along the crest, streaming back; every third strand in a category colour
    for (var m = 0; m < 14; m++) {
      var u = m / 13, mx = -7 + u * 15.5, my = -4.5 - u * 19 - Math.sin(u * Math.PI) * 2.6, len = 7.5 + (m % 3) * 2 + stream * 7;
      var ex2 = mx - len * (0.35 + stream * 0.75), ey2 = my + len * (0.85 - stream * 0.75) + Math.sin(now / 120 + m * 0.8) * (0.8 + stream * 2.2);
      ctx.strokeStyle = m % 3 === 1 ? CATS[(m / 3 | 0) % 6] : "#0a0a0b"; ctx.lineWidth = m % 3 === 1 ? 1.1 : 2;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.quadraticCurveTo(mx - len * 0.2, my + len * 0.5, ex2, ey2); ctx.stroke();
    }
    ctx.restore();
    pts.filter(function (P) { return !P.far; }).forEach(leg);
    ctx.restore();

    // Scan cone from the eye, the way it faces
    if (!hold) { var e0 = world(40, -30), ha = fs > 0 ? rot * 0.6 + 0.15 : Math.PI - rot * 0.6 - 0.15; cone(ctx, e0[0], e0[1], ha, 300, 0.42, cc, now, 1); }
    // Breath at a gallop
    if (v > 600 && Math.sin(c) > 0.96) { var n0 = world(48, -22); H.dust.push({ x: n0[0], y: n0[1], vx: fs * 90, vy: -20, t: 0.2 }); }
  }


  // ---------- Mantis, from above, at the spider's size. Four long walking legs planted on the words, stepping in
  // diagonal pairs and leaving a ring at each step; the body sways from side to side as a mantis does. The
  // triangular head swivels to look where it is going, its eyes carry the scan colour, the antennae sweep. At a
  // finding the folded forelegs strike out and seize the phrase, and the wings flare open in the six colours.
  var M_HIP = [[3, -3.5], [3, 3.5], [-5, -3.5], [-5, 3.5]], M_REST = [[16, -36], [16, 36], [-36, -30], [-36, 30]];
  var M_KNEE = ["#F2C14E", "#F28C38", "#4C8DFF", "#A98BFF"];
  function mantis(ctx, sp, now, E) {
    var S = E.S, cc = E.cc, hold = E.state === "mark", dt = 1 / 60;
    var H = sp._m || (sp._m = { px: sp.x, py: sp.y, ph: 0, v: 0, legs: null, fl: 0, st: 0, look: 0 });
    var mvx = sp.x - H.px, mvy = sp.y - H.py; H.px = sp.x; H.py = sp.y;
    H.v += (Math.hypot(mvx, mvy) * 60 - H.v) * 0.25;
    var v = H.v, moving = v > 24, turn = bank(sp);
    var sway = (moving ? Math.sin(H.ph * TAU) * 2.2 : Math.sin(now / 520) * 1.3);
    var ch = Math.cos(sp.h), sh = Math.sin(sp.h);
    function W(p) { return [sp.x + (p[0] * ch - p[1] * sh) * S, sp.y + (p[0] * sh + p[1] * ch) * S]; }
    if (!H.legs) H.legs = M_REST.map(function (r) { var w = W(r); return { f: w, from: w, to: w, t: 1, dur: 0.14, cyc: -1, cat: "" }; });
    var freq = Math.max(1.6, Math.min(4.5, v / 300)), stride = Math.min(v / freq, 26 * S), reach = 50 * S, OFF = [0, 0.5, 0.5, 0];
    if (moving) H.ph += freq * dt;
    H.legs.forEach(function (L, i) {
      var rest = W(M_REST[i]), hip = W(M_HIP[i]);
      if (L.t >= 1) {
        var go = false, tx = rest[0], ty = rest[1], n = Math.hypot(mvx, mvy) || 1;
        var off = Math.hypot(L.f[0] - rest[0], L.f[1] - rest[1]);
        if (moving) { var c = Math.floor(H.ph - OFF[i]); if (c > L.cyc || off > 24 * S) { L.cyc = c; go = true; tx += mvx / n * stride * 0.5; ty += mvy / n * stride * 0.5; } }
        else if (Math.hypot(L.f[0] - rest[0], L.f[1] - rest[1]) > 9 * S && !H.legs.some(function (o) { return o.t < 1; })) go = true;
        if (go) { var sn = E.snap(tx, ty); L.from = L.f.slice(); L.to = [sn.x, sn.y]; L.cat = sn.cat; L.t = 0; L.dur = Math.min(0.2, 0.4 / freq); }
      }
      if (L.t < 1) {
        L.t = Math.min(1, L.t + dt / L.dur);
        var e = L.t < 0.5 ? 2 * L.t * L.t : 1 - Math.pow(-2 * L.t + 2, 2) / 2;
        L.f = [L.from[0] + (L.to[0] - L.from[0]) * e, L.from[1] + (L.to[1] - L.from[1]) * e];
        if (L.t >= 1) E.ripple(L.to[0], L.to[1], L.cat);
      }
      var dx = L.f[0] - hip[0], dy = L.f[1] - hip[1], dd = Math.hypot(dx, dy);
      if (dd > reach) { L.f = [hip[0] + dx / dd * reach, hip[1] + dy / dd * reach]; if (L.t < 1) L.to = L.f.slice(); }
    });
    // Strike and wing display at a finding
    var lt = hold && E.live ? E.live.t : 0, sT = hold ? Math.min(1, Math.max(0, (lt - 0.22) / 0.14)) : 0;
    H.st += (sT - H.st) * (sT > H.st ? 0.6 : 0.12); H.fl += ((hold && lt > 0.3 ? 1 : 0) - H.fl) * 0.16;
    if (hold && lt >= 0.4 && !H.hit) { H.hit = 1; var tip = W([74, 0]); E.ripple(tip[0], tip[1], E.live.f.category); E.ripple(tip[0], tip[1], E.live.f.category); }
    if (!hold) H.hit = 0;
    H.look += ((hold ? 0 : turn * 0.9 + Math.sin(now / 1300) * 0.25) - H.look) * 0.1;
    var st = H.st + (hold ? 0 : 0.06 + 0.05 * Math.sin(now / 400)), fl = H.fl, pulse = 0.5 + 0.5 * Math.sin(now / 300);

    function walkLegs(shade) {
      H.legs.forEach(function (L, i) {
        var hip = W([M_HIP[i][0], M_HIP[i][1] + sway * 0.6]), f = L.f, lift = L.t < 1 ? Math.sin(Math.PI * L.t) : 0;
        var dx = f[0] - hip[0], dy = f[1] - hip[1], d = Math.min(reach - 0.5, Math.hypot(dx, dy)) || 1, l1 = reach * 0.46, l2 = reach * 0.54;
        d *= 1 - 0.12 * lift;
        var a = Math.atan2(dy, dx), b = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
        var side = i % 2 ? 1 : -1, fwd = i < 2 ? -1 : 1, kA = a + b * side * fwd * (i < 2 ? 1 : -1) * -1;
        var kn = [hip[0] + Math.cos(kA) * l1, hip[1] + Math.sin(kA) * l1];
        var tb = [kn[0] + (f[0] - kn[0]) * 0.82, kn[1] + (f[1] - kn[1]) * 0.82];
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.strokeStyle = shade ? "#000" : "#1b1c1e"; ctx.lineWidth = 2.5 * S; ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(kn[0], kn[1]); ctx.stroke();
        ctx.strokeStyle = shade ? "#000" : "#131415"; ctx.lineWidth = 1.6 * S; ctx.beginPath(); ctx.moveTo(kn[0], kn[1]); ctx.lineTo(tb[0], tb[1]); ctx.stroke();
        ctx.lineWidth = 0.8 * S; ctx.beginPath(); ctx.moveTo(tb[0], tb[1]); ctx.lineTo(f[0], f[1]); ctx.stroke();
        if (shade) return;
        ctx.fillStyle = "#202224"; ctx.beginPath(); ctx.arc(kn[0], kn[1], 1.9 * S, 0, TAU); ctx.fill();
        ctx.strokeStyle = M_KNEE[i]; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(kn[0], kn[1], 2.3 * S, 0, TAU); ctx.stroke();
      });
    }
    function body(shade) {
      ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.h); ctx.scale(S, S); ctx.translate(0, sway);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      function coat(r) { if (shade) return "#000"; var g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, "#5c6064"); g.addColorStop(0.4, "#232527"); g.addColorStop(1, "#040404"); return g; }
      // Hind wings: fanned out in the six colours when it displays
      if (fl > 0.02) [-1, 1].forEach(function (k) {
        for (var w = 0; w < 6; w++) {
          var a0 = Math.PI - k * (0.12 + (w / 6) * 1.25 * fl), a1 = Math.PI - k * (0.12 + ((w + 1) / 6) * 1.25 * fl), R = 44 * (0.5 + 0.5 * fl);
          ctx.fillStyle = shade ? "#000" : rgba(hex(CATS[w]), 0.7 * fl); ctx.beginPath(); ctx.moveTo(-4, k * 2); ctx.arc(-4, k * 2, R, Math.min(a0, a1), Math.max(a0, a1)); ctx.closePath(); ctx.fill();
          if (!shade) { ctx.strokeStyle = "rgba(10,10,11," + 0.6 * fl + ")"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-4, k * 2); ctx.lineTo(-4 + Math.cos(a1) * R, k * 2 + Math.sin(a1) * R); ctx.stroke(); }
        }
      });
      // Abdomen: a long leaf, segmented
      ctx.beginPath(); ctx.moveTo(-5, -4.8); ctx.bezierCurveTo(-16, -9.5, -34, -8, -46, 0); ctx.bezierCurveTo(-34, 8, -16, 9.5, -5, 4.8); ctx.closePath(); ctx.fillStyle = coat(9); ctx.fill();
      if (!shade) { ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.lineWidth = 0.6; for (var sgi = 0; sgi < 7; sgi++) { var x = -11 - sgi * 4.6, w2 = 8.4 - Math.abs(sgi - 2) * 1.1; ctx.beginPath(); ctx.moveTo(x, -w2); ctx.quadraticCurveTo(x - 1.6, 0, x, w2); ctx.stroke(); } }
      // Fore wings folded over the back; they swing out with the display
      [-1, 1].forEach(function (k) {
        ctx.save(); ctx.translate(-3, k * 1.5); ctx.rotate(-k * fl * 1.05);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-10, k * 7.5, -30, k * 7, -42, k * 1); ctx.bezierCurveTo(-30, -k * 0.6, -12, -k * 0.6, 0, 0); ctx.closePath();
        if (shade) { ctx.fillStyle = "#000"; ctx.fill(); ctx.restore(); return; }
        var g = ctx.createLinearGradient(0, 0, -42, k * 6); g.addColorStop(0, "#34373a"); g.addColorStop(1, "#0c0d0e"); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = 0.45;
        for (var vn = 1; vn <= 5; vn++) { ctx.beginPath(); ctx.moveTo(-1, k * 0.4); ctx.quadraticCurveTo(-18, k * (0.6 + vn * 1.25), -38 + vn, k * (0.6 + vn * 0.9)); ctx.stroke(); }
        ctx.strokeStyle = rgba(cc, 0.9); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-3, k * 2.4); ctx.quadraticCurveTo(-16, k * 7, -32, k * 5.4); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.beginPath(); ctx.ellipse(-12, k * 3, 7, 1, k * 0.2, 0, TAU); ctx.fill();
        ctx.restore();
      });
      // Thorax, then the long prothorax with four chevrons along it
      ctx.fillStyle = coat(5); ctx.beginPath(); ctx.ellipse(0, 0, 8, 5, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4, -3.6); ctx.quadraticCurveTo(18, -4.6, 30, -2.6); ctx.lineTo(30, 2.6); ctx.quadraticCurveTo(18, 4.6, 4, 3.6); ctx.closePath(); ctx.fillStyle = coat(4.5); ctx.fill();
      if (!shade) ["#A98BFF", "#F2C14E", "#4C8DFF", "#F28C38"].forEach(function (c, i) { var x = 9 + i * 5; ctx.strokeStyle = c; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x - 1.6, -2.6); ctx.lineTo(x + 1, 0); ctx.lineTo(x - 1.6, 2.6); ctx.stroke(); });
      // Raptorial forelegs: folded in prayer, or thrown forward to seize the phrase
      [-1, 1].forEach(function (k) {
        function mix(a, b) { return [a[0] + (b[0] - a[0]) * st, k * (a[1] + (b[1] - a[1]) * st)]; }
        var B = [27, k * 2.6], C = mix([35, 8.5], [39, 6]), F = mix([49, 9.5], [58, 4.6]), T = mix([38.5, 12], [75, 1.2]);
        ctx.strokeStyle = shade ? "#000" : "#1b1c1e"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.stroke();
        ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(C[0], C[1]); ctx.lineTo(F[0], F[1]); ctx.stroke();
        ctx.strokeStyle = shade ? "#000" : "#101112"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(F[0], F[1]); ctx.lineTo(T[0], T[1]); ctx.stroke();
        if (shade) return;
        // Spines along femur and tibia, a coloured ring at each joint, a claw at the tip
        ctx.strokeStyle = "#0a0a0b"; ctx.lineWidth = 0.6;
        [[C, F, 6, 2.6], [F, T, 7, 2]].forEach(function (sg) {
          var ax = sg[1][0] - sg[0][0], ay = sg[1][1] - sg[0][1], n = Math.hypot(ax, ay) || 1, nx = -ay / n * k, ny = ax / n * k;
          for (var q = 1; q <= sg[2]; q++) { var u = q / (sg[2] + 1), px = sg[0][0] + ax * u, py = sg[0][1] + ay * u; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - nx * sg[3] + ax / n, py - ny * sg[3] + ay / n); ctx.stroke(); }
        });
        ctx.strokeStyle = k < 0 ? "#8FA3B8" : "#F29BB7"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(C[0], C[1], 2.3, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgba(cc, 1); ctx.beginPath(); ctx.arc(F[0], F[1], 2, 0, TAU); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.beginPath(); ctx.ellipse((C[0] + F[0]) / 2, (C[1] + F[1]) / 2 - 0.9, 5, 0.7, Math.atan2(F[1] - C[1], F[0] - C[0]), 0, TAU); ctx.fill();
      });
      // Head: a triangle on a thin neck that swivels; antennae; eyes with the dark spot that seems to follow you
      ctx.save(); ctx.translate(33, 0); ctx.rotate(H.look);
      if (!shade) { var aw = Math.sin(now / 260) * 4; ctx.strokeStyle = "#151617"; ctx.lineWidth = 0.6;
        [-1, 1].forEach(function (k) { ctx.beginPath(); ctx.moveTo(3, k * 1.6); ctx.bezierCurveTo(14, k * 5, 26, k * (13 + aw * k * 0.4), 40, k * (9 + aw * k)); ctx.stroke(); }); }
      ctx.beginPath(); ctx.moveTo(-2.4, -6.6); ctx.quadraticCurveTo(4, -5.4, 8.2, 0); ctx.quadraticCurveTo(4, 5.4, -2.4, 6.6); ctx.quadraticCurveTo(-4.2, 0, -2.4, -6.6); ctx.closePath(); ctx.fillStyle = coat(6.5); ctx.fill();
      if (shade) { ctx.restore(); ctx.restore(); return; }
      [-1, 1].forEach(function (k) {
        ctx.fillStyle = rgba(cc, 0.22 + 0.25 * pulse); ctx.beginPath(); ctx.ellipse(-0.6, k * 5.6, 4.2 + pulse, 3.6 + pulse, k * 0.5, 0, TAU); ctx.fill();
        var ge = ctx.createRadialGradient(-1.2, k * 5.2, 0.2, -0.6, k * 5.6, 3.4); ge.addColorStop(0, "#fff"); ge.addColorStop(0.3, rgba(cc, 1)); ge.addColorStop(1, rgba([cc[0] >> 1, cc[1] >> 1, cc[2] >> 1], 1));
        ctx.fillStyle = ge; ctx.beginPath(); ctx.ellipse(-0.6, k * 5.6, 3.3, 2.7, k * 0.5, 0, TAU); ctx.fill();
        ctx.fillStyle = "#050505"; ctx.beginPath(); ctx.arc(0.9 - H.look * 1.5, k * 5.4, 0.8, 0, TAU); ctx.fill();
      });
      ctx.fillStyle = "#8FA3B8"; [[2.2, 0], [1, -1.3], [1, 1.3]].forEach(function (o) { ctx.beginPath(); ctx.arc(o[0], o[1], 0.55, 0, TAU); ctx.fill(); });
      ctx.fillStyle = "#0a0a0b"; ctx.beginPath(); ctx.moveTo(7.4, -1.1); ctx.lineTo(9.8, 0); ctx.lineTo(7.4, 1.1); ctx.closePath(); ctx.fill();
      ctx.restore(); ctx.restore();
    }
    ctx.save(); ctx.filter = "blur(3px)"; ctx.translate(9 * 2, 13 * 2); ctx.globalAlpha = 0.15; walkLegs(true); body(true); ctx.restore(); ctx.filter = "none";
    var hx = sp.x + ch * 40 * S, hy = sp.y + sh * 40 * S;
    if (!hold) cone(ctx, hx, hy, sp.h + H.look, 300, 0.42, cc, now, 1);
    walkLegs(false); body(false);
  }

  window.CrawlerBugs = { drone: drone, butterfly: butterfly, ufo: ufo, bird: bird, horsetop: horse, horse: horseSide, mantis: mantis };
  window.CrawlerBugNames = { spider: "spider", drone: "drone", butterfly: "butterfly", ufo: "ufo", bird: "bird" };
})();
