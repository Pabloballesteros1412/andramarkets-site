/* Filing Crawler (proposal): four flyers to stand in for the spider, chosen with ?bug=drone,
   butterfly, ufo or bird. Each one is drawn from above, as the spider is, at the same scale, with
   its own shadow on the page, the same turning scan cone in the six category colours, and its own
   way of reading a finding (hover and scan, settle on it, light it with a beam, peck it).
   crawler.js calls window.CrawlerBugs[kind](ctx, sp, now, env) every frame. */
(function () {
  "use strict";
  var TAU = Math.PI * 2;
  var CATS = ["#FFD600", "#FF2E88", "#17E0FF", "#9BFF3A", "#FF7A1A", "#B38FFF"];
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

  // ---------- Drone: a quadcopter. Rotors blur, it banks into turns, LEDs blink, the gimbal lens takes the scan colour.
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
        var on = 0.45 + 0.55 * (Math.sin(now / 160 + i * 1.7) > 0 ? 1 : 0.25), col = hex(q[0] > 0 ? "#17E0FF" : "#FF2E88");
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
      // Gimbal and lens at the nose
      ctx.fillStyle = "#0b0b0c"; ctx.beginPath(); ctx.arc(13, 0, 4.4, 0, TAU); ctx.fill();
      var gl = ctx.createRadialGradient(13.6, -0.6, 0.2, 13, 0, 3);
      gl.addColorStop(0, "#fff"); gl.addColorStop(0.35, rgba(cc, 1)); gl.addColorStop(1, "#05060a");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(13, 0, 2.8, 0, TAU); ctx.fill();
      ctx.restore();
    }
    shadow(ctx, sp, S, lift, body);
    // Scan: a cone ahead while flying; over a finding, a laser line sweeps it top to bottom.
    var ex = sp.x + Math.cos(sp.h) * 15 * S, ey = sp.y + Math.sin(sp.h) * 15 * S;
    if (!hold) cone(ctx, ex, ey, sp.h, 300, 0.42, cc, now, 1);
    if (hold && E.live) {
      var r = E.live.rects[0], u = (Math.sin(E.live.t * 14) + 1) / 2, ly2 = r.y + r.h * u;
      ctx.strokeStyle = rgba(cc, 0.55); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(r.x - 4, ly2); ctx.moveTo(ex, ey); ctx.lineTo(r.r + 4, ly2); ctx.stroke();
      ctx.fillStyle = rgba(cc, 0.18); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(r.x - 4, ly2); ctx.lineTo(r.r + 4, ly2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(cc, 0.95); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r.x - 4, ly2); ctx.lineTo(r.r + 4, ly2); ctx.stroke();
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
          gb.addColorStop(0, "#17E0FF"); gb.addColorStop(1, "#B38FFF");
          ctx.fillStyle = gb; ctx.beginPath(); ctx.ellipse(6, 22, 4.2, 13, -0.38, 0, TAU); ctx.fill();
          ctx.fillStyle = "#FFD600"; ctx.beginPath(); ctx.arc(12.5, 35, 2.2, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(247,247,243,0.9)";
          [[8, 40.5], [2, 41.5], [-3.5, 38]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0], d[1], 1.1, 0, TAU); ctx.fill(); });
        } else {
          // Hind wing: an eyespot, magenta inside a yellow ring, and a lime crescent at the edge
          ctx.fillStyle = "#FFD600"; ctx.beginPath(); ctx.arc(-18, 22, 5.6, 0, TAU); ctx.fill();
          ctx.fillStyle = "#FF2E88"; ctx.beginPath(); ctx.arc(-18, 22, 3.6, 0, TAU); ctx.fill();
          ctx.fillStyle = "#0a0a0b"; ctx.beginPath(); ctx.arc(-18, 22, 1.7, 0, TAU); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.beginPath(); ctx.arc(-18.7, 21.2, 0.7, 0, TAU); ctx.fill();
          ctx.strokeStyle = "#9BFF3A"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(-21, 24, 10.5, 0.7, 1.9); ctx.stroke();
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
        var gb = ctx.createLinearGradient(-6, 6, 4, 16); gb.addColorStop(0, "#17E0FF"); gb.addColorStop(0.5, rgba(cc, 1)); gb.addColorStop(1, "#B38FFF");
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
      ctx.fillStyle = "#FF7A1A"; ctx.beginPath(); ctx.ellipse(hx + 0.5, 0, 2.6, 3.4, 0, 0, TAU); ctx.fill();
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

  window.CrawlerBugs = { drone: drone, butterfly: butterfly, ufo: ufo, bird: bird };
  window.CrawlerBugNames = { spider: "spider", drone: "drone", butterfly: "butterfly", ufo: "ufo", bird: "bird" };
})();
