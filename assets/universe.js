/* Andra Markets: the Research Library as a universe (research/; owner-approved mock, 14 Dec 2026; the centre a
   galaxy, clean and moving, owner, 14 Dec 2026).
   A spiral galaxy made of points of light, and the documents the site holds are its brighter stars: the library's
   reports, the filings read by the Filing Analyzer and the close notes, all together and in no sections (owner,
   14 Dec 2026: the reports form the galaxy, the points coloured, not divided by sections). A few bodies orbit the
   whole, each with its trail. Drag to turn, wheel or pinch to come closer, press a star to read what it is and
   open it; lines then tie it to its nearest documents.
   Drawn with WebGL and no library. Every point's place and colour is read from a photograph of a real galaxy (ESO's
   NGC 1232, never drawn itself): a place is likelier where the photograph is brighter than the rest of its ring, so
   the arms stand out, and takes the colour it has there, gold at the core to blue in the outer arms. The whole
   turns slowly as one, each point drifting a little; it stops while a document is in hand.
   Everything adds its light over the site's sky, dimmed behind the picture so the points read clean.
   The documents come from research/universe.json (tools/build_site.py, universe_docs). Without WebGL the page
   keeps its plain list of every document, which is also one press away ("All documents as a list"). */
(function () {
  "use strict";
  var root = document.querySelector(".uni"); if (!root) return;
  var canvas = root.querySelector("canvas"), script = document.currentScript;
  var site = script ? script.src.replace(/assets\/[^/]*$/, "") : "../";   // the one English copy of the files
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) return;
  var GROUPS = JSON.parse(root.getAttribute("data-groups"));
  var KIND = { w: "Weekly market review", r: "Research", f: "Company filing", h: "Fund holdings", n: "Close note" };
  var OPEN = { w: "Open the PDF", r: "Open the PDF", f: "Open in the Filing Analyzer", h: "Open in the Filing Analyzer", n: "Read the note" };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // the documents, and the photograph whose light says where every point goes and what colour it is
  var photo = new Image(), data = fetch(site + "research/universe.json").then(function (r) { return r.json(); });
  photo.onload = function () { data.then(function (D) { start(D, photo); }).catch(function (e) { if (window.console) console.error(e); /* the list stays */ }); };
  photo.src = site + "assets/galaxy-ngc1232.webp";

  function start(D, photo) {
    var N = D.length; if (N < 3) return;
    var seed = 4242;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function gauss() { var u = 0; for (var i = 0; i < 6; i++) u += rnd(); return (u - 3) / 0.71; }
    function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
    function dist2(a, b) { var x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return x * x + y * y + z * z; }
    function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

    // ---- where every point goes: on the light of a real galaxy (ESO's photograph of NGC 1232), read here and never drawn.
    // A place is drawn at random, likelier where the photograph is brighter, and takes the colour it has there
    var C = {}, CL = [];
    GROUPS.forEach(function (g) { C[g[0]] = { k: g[0], name: g[1], unit: g[2] }; });
    var S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S;
    var cx2 = cv.getContext("2d"); cx2.drawImage(photo, 0, 0, S, S); var px = cx2.getImageData(0, 0, S, S).data;
    var lumA = new Float32Array(S * S), ringS = new Float32Array(72), ringN = new Float32Array(72), radA = new Float32Array(S * S);
    (function () { for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) { var o = (y * S + x) * 4, rr = Math.sqrt((x - S / 2) * (x - S / 2) + (y - S / 2) * (y - S / 2)) / (S / 2), l = (px[o] * 0.3 + px[o + 1] * 0.5 + px[o + 2] * 0.2) / 255;
      lumA[y * S + x] = l; radA[y * S + x] = rr; if (rr < 1) { ringS[Math.floor(rr * 71)] += l; ringN[Math.floor(rr * 71)]++; } } })();
    // pow sharpens the arms: each place is weighed against the mean light of its own ring, so an arm stands out at any radius
    function sampler(pow, rmin, rmax) {
      var cdf = new Float32Array(S * S), acc = 0, n, rr, mean, l;
      for (n = 0; n < S * S; n++) { rr = radA[n]; l = 0;
        if (rr >= rmin && rr <= rmax) { mean = ringS[Math.floor(rr * 71)] / Math.max(1, ringN[Math.floor(rr * 71)]) + 0.02; l = Math.pow(Math.min(2.2, lumA[n] / mean), pow) * Math.pow(mean, 0.85) * Math.max(0, lumA[n] - 0.05); }
        acc += l; cdf[n] = acc; }
      return function () {
        var u = rnd() * acc, lo = 0, hi = S * S - 1, mid; while (lo < hi) { mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid + 1; else hi = mid; }
        var o = lo * 4, r = px[o] / 255, g = px[o + 1] / 255, b = px[o + 2] / 255, m = Math.max(r, g, b, 0.02); r /= m; g /= m; b /= m;
        var a = (r + g + b) / 3, k = 1.75;   // its colour, made plain: full brightness, more than its own saturation
        var rr = radA[lo], pal = rr < 0.16 ? mixc([1, 0.74, 0.36], [1, 0.72, 0.6], rr / 0.16) : rr < 0.5 ? mixc([1, 0.72, 0.6], [0.62, 0.76, 1], (rr - 0.16) / 0.34) : mixc([0.62, 0.76, 1], [0.36, 0.56, 1], Math.min(1, (rr - 0.5) / 0.4));
        var c = mixc([Math.max(0, Math.min(1, a + (r - a) * k)), Math.max(0, Math.min(1, a + (g - a) * k)), Math.max(0, Math.min(1, a + (b - a) * k))], pal, rr < 0.16 ? 0.75 : 0.42);
        return { x: ((lo % S) + rnd()) / S * 2 - 1, z: (Math.floor(lo / S) + rnd()) / S * 2 - 1, col: c };
      };
    }
    var RG = 3.2, cx = Math.cos(0.05), sx = Math.sin(0.05), cz = Math.cos(-0.12), sz = Math.sin(-0.12);
    var LEAN = [cz, -sz, 0, cx * sz, cx * cz, -sx, sx * sz, sx * cz, cx], ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    var LEANM = new Float32Array([LEAN[0], LEAN[3], LEAN[6], LEAN[1], LEAN[4], LEAN[7], LEAN[2], LEAN[5], LEAN[8]]);
    function lean(v) { return [LEAN[0] * v[0] + LEAN[1] * v[1] + LEAN[2] * v[2], LEAN[3] * v[0] + LEAN[4] * v[1] + LEAN[5] * v[2], LEAN[6] * v[0] + LEAN[7] * v[1] + LEAN[8] * v[2]]; }
    // the documents: on the arms, clear of the core and of each other so each can be pointed at
    var docAt = sampler(3, 0.1, 0.9), taken = [];
    var R = D.map(function (r, i) {
      var q, gp, tries = 0, gap = 0.1, ok;
      do { q = docAt(); gp = [q.x * RG, gauss() * 0.025, q.z * RG]; ok = true;
        for (var n = 0; n < taken.length && ok; n++) if (dist2(taken[n], gp) < gap * gap) ok = false;
        if (++tries % 40 === 0) gap *= 0.85; } while (!ok);
      taken.push(gp);
      var w = r.k === "w" ? 2 : r.k === "r" ? 1 : 0, y = 1 - i / (N - 1);
      return { r: r, i: i, g: r.g.filter(function (k) { return C[k]; }), w: w, gp: gp, pos: lean(gp), sx: 0, sy: 0, vis: false, near: [],
        size: [0.062, 0.078, 0.098][w] * (0.8 + y * 0.35), bright: (w ? 0.85 : 0.7) + y * y * 0.4, col: mixc(q.col, [1, 1, 1], 0.12), phase: rnd() * 6.283 };
    });
    R.forEach(function (a) {   // its four nearest: the same company first
      var l = [];
      R.forEach(function (b) { if (b !== a) l.push([dist2(a.pos, b.pos) - (a.r.x && a.r.x === b.r.x ? 9 : 0), b]); });
      l.sort(function (p, q) { return p[0] - q[0]; }); a.near = l.slice(0, 4).map(function (p) { return p[1]; });
    });

    // ---- WebGL
    var PR = Math.min(2, window.devicePixelRatio || 1);
    function program(vs, fs) {
      function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
      var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      var o = { p: p, u: {}, a: {} }, i, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), x;
      for (i = 0; i < n; i++) { x = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ""); o.u[x] = gl.getUniformLocation(p, x); }
      n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
      for (i = 0; i < n; i++) { x = gl.getActiveAttrib(p, i).name; o.a[x] = gl.getAttribLocation(p, x); }
      return o;
    }
    function buffer(data, dynamic) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return b; }
    function attr(pg, name, buf, size) { var l = pg.a[name]; if (l === undefined || l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); }

    // the galaxy's own points. aA: radius, angle, height. aB: size, brightness, phase. aC: colour
    var galP = program(
      ["attribute vec4 aA; attribute vec3 aB, aC; uniform mat4 uV, uP; uniform mat3 uL; uniform float uT, uRot, uScale, uPR, uIn, uK, uGlow; varying float vA; varying vec3 vC;",
        "void main(){ float r = aA.x, ph = aB.z * 6.2831853;",
        "  float th = aA.y + uRot + .012 * cos(uT * (.35 + aB.z * .3) + ph) / max(r, .3);",
        "  r += .008 * sin(uT * (.35 + aB.z * .3) + ph);",
        "  vec4 mv = uV * vec4(uL * vec3(r * cos(th), aA.z, r * sin(th)), 1.);",
        "  float born = smoothstep(0., 1., uIn * 2.6 - aA.x * .4 - aB.z * .3);",   // it lights from the centre outwards
        "  float s = aB.x * uScale / -mv.z, m = 1.5 * uPR; gl_PointSize = max(s, m) * mix(1., 9., uGlow);",
        "  vA = aB.y * uK * mix(1., .05, uGlow) * born * min(1., s * s / (m * m)) * (.8 + .2 * sin(uT * 1.3 + ph * 3.));",
        "  vC = aC; gl_Position = uP * mv; }"].join("\n"),
      "precision highp float; varying float vA; varying vec3 vC; void main(){ vec2 p = (gl_PointCoord - .5) * 2.; float d = dot(p, p); if (d > 1.) discard; float a = exp(-d * 5.5) * vA; gl_FragColor = vec4(vC * a, 0.); }");
    var glowP = program(
      "attribute vec2 a; uniform vec3 uR, uU; uniform mat4 uVP; uniform float uSize; varying vec2 vP; void main(){ vP = a * 2.; gl_Position = uVP * vec4((uR * a.x + uU * a.y) * uSize, 1.); }",
      ["precision highp float; varying vec2 vP; uniform float uK;",
        "void main(){ float d = length(vP), e = 1. - smoothstep(.55, 1., d);",
        "  float heart = exp(-d * d * 900.) * 1.6 + exp(-d * d * 140.) * .7, bloom = exp(-d * d * 22.) * .34 + exp(-d * 4.) * .12;",
        "  float streak = exp(-abs(vP.y) * 150.) * exp(-abs(vP.x) * 3.4) * .85 + exp(-abs(vP.y) * 40.) * exp(-abs(vP.x) * 6.) * .22;",
        "  vec3 c = vec3(1., .96, .88) * heart + vec3(1., .72, .38) * bloom + vec3(1., .84, .6) * streak;",
        "  gl_FragColor = vec4(c * e * uK, 0.); }"].join("\n"));
    // a point of light: a small hard core and a faint halo, never smaller than a couple of pixels
    var pointP = program(
      ["attribute vec3 aPos, aColor; attribute float aSize, aBright, aPhase, aDim; uniform mat4 uV, uP, uM; uniform float uTime, uScale, uIn, uPR, uMin; varying vec3 vC; varying float vA, vS;",
        "void main(){ vec4 mv = uV * uM * vec4(aPos, 1.); float tw = .9 + .1 * sin(uTime * 1.6 + aPhase) * sin(uTime * .53 + aPhase * 1.9);",
        "  float born = smoothstep(0., 1., uIn * 2.3 - aPhase * .2);",
        "  float s = aSize * uScale / -mv.z, s0 = max(s, uMin * uPR); gl_PointSize = s0 * 3.; vS = s0 / uPR;",
        "  vA = aBright * tw * aDim * born * min(1., s / (uMin * uPR)); vC = aColor; gl_Position = uP * mv; }"].join("\n"),
      ["precision highp float; varying vec3 vC; varying float vA, vS;",
        "void main(){ vec2 p = (gl_PointCoord - .5) * 6.; float d = length(p); if (d > 3.) discard; float px = d * vS * .5, cr = .75 + vS * .07;",
        "  float core = exp(-px * px / (cr * cr)) * 1.7, halo = exp(-d * 4.) * .34;",
        "  vec2 q = abs(p); float ray = (exp(-q.y * vS * 1.3) * exp(-q.x * 1.5) + exp(-q.x * vS * 1.3) * exp(-q.y * 1.5)) * .5 * smoothstep(3., 1.2, d);",
        "  float a = (core + halo + ray) * vA; gl_FragColor = vec4(mix(vC, vec3(1.), clamp(core * .7 + ray * .5, 0., 1.)) * a, 0.); }"].join("\n"));
    var lineP = program(
      "attribute vec3 aPos; attribute float aA; uniform mat4 uVP; varying float vA; void main(){ vA = aA; gl_Position = uVP * vec4(aPos, 1.); }",
      "precision highp float; varying float vA; uniform float uK; void main(){ gl_FragColor = vec4(vec3(vA * uK), 0.); }");
    if (!galP || !glowP || !pointP || !lineP) return;

    function cloud(list, dynamic) {
      var n = list.length, o = { n: n, pos: new Float32Array(n * 3), col: new Float32Array(n * 3), size: new Float32Array(n), bright: new Float32Array(n), phase: new Float32Array(n), dim: new Float32Array(n) };
      list.forEach(function (p, i) { o.pos.set(p.pos, i * 3); o.col.set(p.col, i * 3); o.size[i] = p.size; o.bright[i] = p.bright; o.phase[i] = p.phase === undefined ? rnd() * 6.283 : p.phase; o.dim[i] = 1; });
      o.bPos = buffer(o.pos, dynamic); o.bCol = buffer(o.col); o.bSize = buffer(o.size, true); o.bBright = buffer(o.bright); o.bPhase = buffer(o.phase); o.bDim = buffer(o.dim, true);
      return o;
    }
    function drawCloud(o) {
      attr(pointP, "aPos", o.bPos, 3); attr(pointP, "aColor", o.bCol, 3); attr(pointP, "aSize", o.bSize, 1); attr(pointP, "aBright", o.bBright, 1); attr(pointP, "aPhase", o.bPhase, 1); attr(pointP, "aDim", o.bDim, 1);
      gl.drawArrays(gl.POINTS, 0, o.n);
    }
    var quad = buffer(new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]));

    // the galaxy's points: thicker at the core, a few of them larger
    var WHITE = [0.97, 0.98, 1], GN = window.innerWidth < 900 ? 80000 : 230000, gA = new Float32Array(GN * 4), gB = new Float32Array(GN * 3), gC = new Float32Array(GN * 3);
    (function () {
      var at = sampler(2.6, 0, 0.98);
      var GH = Math.floor(GN * 0.035);
      for (var n = 0; n < GN; n++) {
        if (n >= GN - GH) { var hx = gauss() * 1.7, hy = gauss() * 1.1, hz = gauss() * 1.7; gA.set([Math.sqrt(hx * hx + hz * hz), Math.atan2(hz, hx), hy, 0], n * 4); gB.set([0.012 + rnd() * 0.012, 0.25 + rnd() * 0.4, rnd()], n * 3); gC.set(mixc([1, 0.9, 0.78], [0.8, 0.88, 1], rnd()), n * 3); continue; }
        var q = at(), x = q.x * RG, z = q.z * RG, r = Math.sqrt(x * x + z * z), rn = r / RG, big = rnd() < 0.02, near = Math.min(1, rn / 0.2);
        gA.set([r, Math.atan2(z, x), gauss() * (0.018 + 0.13 * Math.exp(-rn * 10)), 0], n * 4);
        gB.set([big ? 0.02 + rnd() * 0.014 : 0.008 + rnd() * 0.006, (big ? 0.85 : 0.2 + rnd() * 0.3) * (0.8 + 0.2 * near), rnd()], n * 3); gC.set(q.col, n * 3);
      }
    })();
    var gAB = buffer(gA), gBB = buffer(gB), gCB = buffer(gC);
    var i, stars = cloud(R, true);
    R.forEach(function (p) { p.w = p.pos.slice(); p.f = [0.22 + rnd() * 0.3, 0.2 + rnd() * 0.3, 0.22 + rnd() * 0.3]; });

    // the web between related documents (drawn anew each frame, as they move), and the lines of the one in hand
    var seen = {}, links = [];
    R.forEach(function (a) { a.near.slice(0, 2).forEach(function (b) { var k = Math.min(a.i, b.i) + "-" + Math.max(a.i, b.i); if (!seen[k] && dist2(a.pos, b.pos) < 0.5 * 0.5) { seen[k] = 1; links.push(a, b); } }); });
    var webN = links.length, webA = new Float32Array(webN * 3), webB = buffer(webA, true), ones = new Float32Array(Math.max(webN, 8)); for (i = 0; i < ones.length; i++) ones[i] = 1;
    var onesB = buffer(ones), hotA = new Float32Array(24), hotB = buffer(hotA, true), docA = 0, docS = 0;
    function drift(t, dtm) {   // the documents turn with the galaxy; all of it stops while one is in hand
      var idle = !drag && !sel && !hot && !still; docS += ((idle ? 0.03 : 0) - docS) * Math.min(1, dtm * 3); docA += docS * dtm;
      var c = Math.cos(docA), s = Math.sin(docA), tw = still ? 0 : t, n, p, g;
      for (n = 0; n < R.length; n++) { p = R[n]; g = p.gp;
        p.w = lean([g[0] * c - g[2] * s, g[1] + Math.sin(tw * p.f[1] + p.phase) * 0.015, g[0] * s + g[2] * c]); stars.pos.set(p.w, n * 3); }
      for (n = 0; n < webN; n++) webA.set(links[n].w, n * 3);
      gl.bindBuffer(gl.ARRAY_BUFFER, stars.bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stars.pos);
      gl.bindBuffer(gl.ARRAY_BUFFER, webB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, webA);
    }

    // bodies in orbit, each with its trail
    var K = 72, comets = [], trailA = new Float32Array(9 * K * 3), alphaA = new Float32Array(9 * K), headL = [];
    for (i = 0; i < 9; i++) {
      var a1 = rnd() * 3.14, a2 = rnd() * 3.14, a3 = rnd() * 3.14, c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2), c3 = Math.cos(a3), s3 = Math.sin(a3);
      comets.push({ rad: 3.9 + rnd() * 2.2, span: 0.7 + rnd() * 0.9, ang: rnd() * 6.283, sp: (0.05 + rnd() * 0.06) * (rnd() < 0.5 ? -1 : 1),
        m: [c2 * c3, -c2 * s3, s2, c1 * s3 + s1 * s2 * c3, c1 * c3 - s1 * s2 * s3, -s1 * c2, s1 * s3 - c1 * s2 * c3, s1 * c3 + c1 * s2 * s3, c1 * c2] });
      for (var j = 0; j < K; j++) alphaA[i * K + j] = Math.pow(1 - j / (K - 1), 1.6);
      headL.push({ pos: [0, 0, 0], size: 0.1, bright: 1.1, col: WHITE });
    }
    var trailB = buffer(trailA, true), alphaB = buffer(alphaA), heads = cloud(headL, true);
    function orbit(dtm) {
      comets.forEach(function (c, n) {
        c.ang += c.sp * dtm; var m = c.m, d = c.sp < 0 ? -1 : 1;
        for (var j = 0; j < K; j++) { var a = c.ang - d * (j / (K - 1)) * c.span, x = Math.cos(a) * c.rad, z = Math.sin(a) * c.rad, o = (n * K + j) * 3;
          trailA[o] = m[0] * x + m[2] * z; trailA[o + 1] = m[3] * x + m[5] * z; trailA[o + 2] = m[6] * x + m[8] * z; }
        heads.pos[n * 3] = trailA[n * K * 3]; heads.pos[n * 3 + 1] = trailA[n * K * 3 + 1]; heads.pos[n * 3 + 2] = trailA[n * K * 3 + 2];
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, trailB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, trailA);
      gl.bindBuffer(gl.ARRAY_BUFFER, heads.bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, heads.pos);
    }

    // ---- the page round the picture
    function $(s) { return root.querySelector(s); }
    var tip = $(".uni__tip"), ring = $(".uni__ring"), panel = $(".uni__panel"), namesEl = $(".uni__names");
    var hot = null, sel = null, hover = "", pin = "", topic = "", mx = -99, my = -99, drag = null, moved = 0, W = 1, H = 1, fingers = {}, pinch = 0;
    CL.forEach(function (c) {
      var e = document.createElement("button"); e.type = "button"; e.className = "uni__name"; e.setAttribute("aria-pressed", "false");
      var b = document.createElement("b"), s = document.createElement("small"); b.textContent = c.name; s.textContent = c.n + " " + c.unit; e.appendChild(b); e.appendChild(s);
      namesEl.appendChild(e); c.el = e;
      function on() { hover = c.k; setDim(); } function off() { hover = ""; setDim(); }
      e.addEventListener("pointerenter", function (ev) { if (ev.pointerType === "mouse") on(); }); e.addEventListener("pointerleave", off); e.addEventListener("focus", on); e.addEventListener("blur", off);
      e.addEventListener("click", function () { setPin(pin === c.k ? "" : c.k); });
    });
    function setPin(k) { pin = C[k] ? k : ""; CL.forEach(function (c) { c.el.setAttribute("aria-pressed", pin === c.k ? "true" : "false"); }); setDim();
      try { history.replaceState(null, "", pin ? "#" + pin : location.pathname + location.search); } catch (e) { /* file: */ } }
    var HOME = { th: 0.5, ph: 0.98, dist: 10.6, cx: 0.5, cy: 0.585 };   // from above enough to see the spiral
    var st = { th: -0.4, ph: 0.7, dist: 17, tx: 0, ty: 0, tz: 0, cx: 0.5, cy: 0.56 }, go = { th: HOME.th, ph: HOME.ph, dist: HOME.dist, tx: 0, ty: 0, tz: 0, cx: HOME.cx, cy: HOME.cy };
    var FOV = 36 * Math.PI / 180, uScale = 1;
    function size() {
      W = window.innerWidth; H = window.innerHeight; var w = Math.round(W * PR), h = Math.round(H * PR);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); uScale = h / (2 * Math.tan(FOV / 2));
      HOME.dist = W < 900 ? 13.5 : 9.4; HOME.cy = W < 900 ? 0.5 : 0.585; if (!sel) { go.dist = HOME.dist; go.cy = HOME.cy; }
    }
    window.addEventListener("resize", size); size();
    function fmt(d, short) { var p = d.split("-"); return +p[2] + " " + MON[+p[1] - 1] + (short ? "" : " " + p[0]); }
    function kind(p) { return KIND[p.r.k] + (p.r.f ? " · " + p.r.f : ""); }
    function tags(p) { return p.g.map(function (k) { return C[k].name; }).join(" · "); }
    function setDim() {
      topic = hover || pin; var m = sel ? [sel].concat(sel.near) : null;
      R.forEach(function (p, i) {
        var hit = !topic || p.g.indexOf(topic) >= 0;
        stars.dim[i] = (hit ? (topic ? 1.35 : 1) : 0.12) * (m && m.indexOf(p) < 0 ? 0.4 : 1) * (p === hot || p === sel ? 1.7 : 1);
        stars.size[i] = p.size * (p === sel ? 2 : p === hot ? 1.7 : 1);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, stars.bDim); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stars.dim);
      gl.bindBuffer(gl.ARRAY_BUFFER, stars.bSize); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stars.size);
      CL.forEach(function (c) { c.el.classList.toggle("is-off", !!topic && topic !== c.k); });
    }
    function select(p) {
      sel = p; root.classList.toggle("has-sel", !!p);
      if (p) {
        var r = p.r, a = panel.querySelector(".btn"), file = /\.pdf$/.test(r.u);
        panel.querySelector(".k").textContent = kind(p) + (p.w ? " · " + tags(p) : "");
        panel.querySelector("h2").textContent = r.t; panel.querySelector(".s").textContent = r.s; panel.querySelector(".m").textContent = fmt(r.d) + (r.m ? " · " + r.m : "");
        a.textContent = OPEN[r.k]; a.href = file ? site + r.u : "../" + r.u;
        if (file) { a.target = "_blank"; a.rel = "noopener"; a.type = "application/pdf"; } else { a.removeAttribute("target"); a.removeAttribute("rel"); a.removeAttribute("type"); }
        var ol = panel.querySelector("ol"); ol.textContent = "";
        p.near.slice(0, 3).forEach(function (b) {
          var li = document.createElement("li"), bt = document.createElement("button"), d = document.createElement("span"), t = document.createElement("span");
          bt.type = "button"; bt.setAttribute("data-i", b.i); d.textContent = fmt(b.r.d, true); t.textContent = b.r.t; t.setAttribute("translate", "no"); bt.appendChild(d); bt.appendChild(t); li.appendChild(bt); ol.appendChild(li);
        });
        go.tx = p.w[0] * 0.45; go.ty = p.w[1] * 0.45; go.tz = p.w[2] * 0.45; go.dist = W > 900 ? 9.6 : 12; go.cx = W > 900 ? 0.33 : 0.5; go.cy = W > 900 ? 0.52 : 0.3;
        go.th = Math.atan2(p.w[0], p.w[2]) + 0.5; go.ph = 0.8;
        while (go.th - st.th > Math.PI) go.th -= 2 * Math.PI; while (st.th - go.th > Math.PI) go.th += 2 * Math.PI;
      } else { go.ph = HOME.ph; go.dist = HOME.dist; go.cx = HOME.cx; go.cy = HOME.cy; go.tx = go.ty = go.tz = 0; }
      setDim();
    }
    panel.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-i]"); if (b) select(R[+b.getAttribute("data-i")]);
      if (e.target.closest("[data-close]")) select(null);
    });
    window.addEventListener("keydown", function (e) { if (e.key === "Escape" && sel) select(null); });
    function pick(x, y, reach) {
      var best = null, bd = reach * reach;
      R.forEach(function (p, i) { if (!p.vis || (stars.dim[i] <= 0.2 && p !== hot)) return; var dx = p.sx - x, dy = p.sy - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = p; } });
      return best;
    }
    canvas.addEventListener("pointerdown", function (e) {
      fingers[e.pointerId] = [e.clientX, e.clientY]; var ids = Object.keys(fingers);
      if (ids.length === 2) { pinch = Math.hypot(fingers[ids[0]][0] - fingers[ids[1]][0], fingers[ids[0]][1] - fingers[ids[1]][1]) || 1; drag = null; moved = 99; return; }
      drag = { x: e.clientX, y: e.clientY, th: go.th, ph: go.ph, touch: e.pointerType !== "mouse" }; moved = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
    });
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "mouse") { mx = e.clientX; my = e.clientY; }
      if (fingers[e.pointerId]) fingers[e.pointerId] = [e.clientX, e.clientY];
      var ids = Object.keys(fingers);
      if (ids.length === 2) { var d = Math.hypot(fingers[ids[0]][0] - fingers[ids[1]][0], fingers[ids[0]][1] - fingers[ids[1]][1]) || 1; go.dist = Math.max(3, Math.min(16, go.dist * pinch / d)); pinch = d; return; }
      if (drag) { moved = Math.max(moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y)); if (moved > 5) { go.th = drag.th - (e.clientX - drag.x) * 0.005; go.ph = Math.max(0.3, Math.min(2.8, drag.ph - (e.clientY - drag.y) * 0.004)); } }
    });
    function up(e) {
      delete fingers[e.pointerId];
      if (drag && moved <= 5 && e.type === "pointerup") { var p = drag.touch ? pick(e.clientX, e.clientY, 28) : hot; if (p) select(p); else if (sel) select(null); }
      drag = null;
    }
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    document.addEventListener("pointerleave", function () { mx = my = -99; });
    canvas.addEventListener("wheel", function (e) { e.preventDefault(); go.dist = Math.max(3, Math.min(16, go.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });

    var copy = $(".uni__copy");
    if (copy) copy.addEventListener("click", function () {
      copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy"; }, 1600);
      if (navigator.clipboard) navigator.clipboard.writeText($(".uni__url").textContent).catch(function () { /* no clipboard */ });
    });

    // the plain list, one press away
    var listed = false, back = $(".uni__back");
    function setList(on) {
      listed = on; root.classList.toggle("is-list", on); document.documentElement.classList.toggle("uni-on", !on); if (back) back.hidden = !on;
      [].forEach.call(root.querySelectorAll("[data-uni-list]"), function (b) { if (b.hasAttribute("aria-expanded")) b.setAttribute("aria-expanded", on ? "true" : "false"); });
      if (on) { select(null); window.scrollTo(0, 0); } else { last = performance.now(); requestAnimationFrame(frame); }
    }
    [].forEach.call(root.querySelectorAll("[data-uni-list]"), function (b) { b.addEventListener("click", function () { setList(!listed); }); });

    // ---- each frame
    var Vm = new Float32Array(16), Pm = new Float32Array(16), VPm = new Float32Array(16), eye = [0, 0, 1], rt = [1, 0, 0], upv = [0, 1, 0];
    function camera() {
      var sp = Math.sin(st.ph); eye = [st.tx + sp * Math.sin(st.th) * st.dist, st.ty + Math.cos(st.ph) * st.dist, st.tz + sp * Math.cos(st.th) * st.dist];
      var f = norm([st.tx - eye[0], st.ty - eye[1], st.tz - eye[2]]); rt = norm([-f[2], 0, f[0]]);   // forward × up(0,1,0)
      upv = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
      Vm.set([rt[0], upv[0], -f[0], 0, rt[1], upv[1], -f[1], 0, rt[2], upv[2], -f[2], 0,
        -(rt[0] * eye[0] + rt[1] * eye[1] + rt[2] * eye[2]), -(upv[0] * eye[0] + upv[1] * eye[1] + upv[2] * eye[2]), f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2], 1]);
      var k = 1 / Math.tan(FOV / 2), n = 0.05, fa = 80;
      Pm.set([k / (W / H), 0, 0, 0, 0, k, 0, 0, -(st.cx - 0.5) * 2, -(0.5 - st.cy) * 2, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]);   // the centre of the picture at (cx, cy) of the screen
      for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) VPm[c * 4 + r] = Pm[r] * Vm[c * 4] + Pm[4 + r] * Vm[c * 4 + 1] + Pm[8 + r] * Vm[c * 4 + 2] + Pm[12 + r] * Vm[c * 4 + 3];
    }
    function project(p, out) {
      var w = VPm[3] * p[0] + VPm[7] * p[1] + VPm[11] * p[2] + VPm[15]; if (w <= 0.01) return false;
      out[0] = ((VPm[0] * p[0] + VPm[4] * p[1] + VPm[8] * p[2] + VPm[12]) / w * 0.5 + 0.5) * W; out[1] = (-(VPm[1] * p[0] + VPm[5] * p[1] + VPm[9] * p[2] + VPm[13]) / w * 0.5 + 0.5) * H; return true;
    }
    function additive() { gl.blendFunc(gl.ONE, gl.ONE); }
    var selK = 1, t0 = performance.now(), last = t0, scr = [0, 0], tipFor = null;
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
    function frame(now) {
      if (listed) return;
      var t = (now - t0) / 1000, dtm = Math.min(0.05, Math.max(0, (now - last) / 1000)), tin = Math.min(1, t / (still ? 0.01 : 2.8)), k; last = now;
      for (k in st) st[k] += (go[k] - st[k]) * (still ? 1 : 1 - Math.exp(-dtm * (k === "dist" ? 2.4 : 3.6)));
      camera(); drift(t, dtm); if (!still) orbit(dtm); else if (t < 1) orbit(0);
      var tt = still ? 0 : t;

      gl.clear(gl.COLOR_BUFFER_BIT);
      // the galaxy: its points, and a soft glow at the core
      gl.useProgram(galP.p); additive();
      gl.uniformMatrix4fv(galP.u.uV, false, Vm); gl.uniformMatrix4fv(galP.u.uP, false, Pm); gl.uniformMatrix3fv(galP.u.uL, false, LEANM);
      gl.uniform1f(galP.u.uT, still ? 0 : t); gl.uniform1f(galP.u.uScale, uScale); gl.uniform1f(galP.u.uPR, PR); gl.uniform1f(galP.u.uIn, tin);
      selK += ((sel ? 0.5 : 1) - selK) * Math.min(1, dtm * 4); gl.uniform1f(galP.u.uRot, docA); gl.uniform1f(galP.u.uK, selK); attr(galP, "aA", gAB, 4); attr(galP, "aB", gBB, 3); attr(galP, "aC", gCB, 3);
      gl.uniform1f(galP.u.uGlow, 1); gl.drawArrays(gl.POINTS, 0, Math.floor(GN / 7));   // a soft light of its own colours under the points
      gl.uniform1f(galP.u.uGlow, 0); gl.drawArrays(gl.POINTS, 0, GN);
      gl.useProgram(glowP.p);
      gl.uniformMatrix4fv(glowP.u.uVP, false, VPm); gl.uniform3fv(glowP.u.uR, rt); gl.uniform3fv(glowP.u.uU, upv); gl.uniform1f(glowP.u.uSize, 5.2); gl.uniform1f(glowP.u.uK, tin * (0.55 + 0.45 * selK));
      attr(glowP, "a", quad, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(pointP.p);
      gl.uniformMatrix4fv(pointP.u.uV, false, Vm); gl.uniformMatrix4fv(pointP.u.uP, false, Pm); gl.uniformMatrix4fv(pointP.u.uM, false, ID);
      gl.uniform1f(pointP.u.uTime, tt); gl.uniform1f(pointP.u.uScale, uScale); gl.uniform1f(pointP.u.uIn, tin); gl.uniform1f(pointP.u.uPR, PR); gl.uniform1f(pointP.u.uMin, W < 900 ? 1.2 : 1.7);
      // where every document is on the screen, and the one under the pointer
      R.forEach(function (p) { p.vis = project(p.w, scr); p.sx = scr[0]; p.sy = scr[1]; });
      var best = (drag && moved > 5) || mx < 0 ? null : pick(mx, my, 18);
      if (best !== hot) { hot = best; setDim(); canvas.style.cursor = hot ? "pointer" : ""; }
      var show = sel || hot;
      // its lines, the documents, the orbits
      gl.useProgram(lineP.p); additive(); gl.uniformMatrix4fv(lineP.u.uVP, false, VPm);
      gl.uniform1f(lineP.u.uK, 0.13 * tin * (sel ? 0.4 : 1)); attr(lineP, "aPos", webB, 3); attr(lineP, "aA", onesB, 1); gl.drawArrays(gl.LINES, 0, webN);
      if (show) { hotA.fill(0); show.near.forEach(function (b, n) { hotA.set(show.w, n * 6); hotA.set(b.w, n * 6 + 3); });
        gl.bindBuffer(gl.ARRAY_BUFFER, hotB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hotA);
        gl.uniform1f(lineP.u.uK, 0.5); attr(lineP, "aPos", hotB, 3); attr(lineP, "aA", onesB, 1); gl.drawArrays(gl.LINES, 0, 8); }
      gl.uniform1f(lineP.u.uK, 0.8 * tin * (sel ? 0.4 : 1)); attr(lineP, "aPos", trailB, 3); attr(lineP, "aA", alphaB, 1);
      for (k = 0; k < comets.length; k++) gl.drawArrays(gl.LINE_STRIP, k * K, K);
      gl.useProgram(pointP.p); drawCloud(stars); drawCloud(heads);

      if (hot && hot !== sel) {
        tip.style.transform = "translate(" + Math.round(hot.sx) + "px," + Math.round(Math.max(96, Math.min(H - 90, hot.sy))) + "px)"; tip.classList.toggle("is-left", hot.sx > W * (sel && W > 900 ? 0.38 : 0.6));
        if (tipFor !== hot) { tipFor = hot; tip.querySelector("b").textContent = hot.r.t; tip.querySelector("em").textContent = (hot.w ? tags(hot) : kind(hot)) + " · " + fmt(hot.r.d); }
        tip.classList.add("is-on");
      } else tip.classList.remove("is-on");
      if (show && show.vis) { ring.style.transform = "translate(" + show.sx + "px," + show.sy + "px)"; ring.classList.add("is-on"); } else ring.classList.remove("is-on");
      // the names of the regions: nearer ones brighter, and none on top of another
      CL.forEach(function (c) { c.on = project(c.w, scr); c.x = scr[0]; c.y = scr[1]; c.d = Math.sqrt(dist2(eye, c.w)); });
      for (var it = 0; it < 3; it++) for (var a = 0; a < CL.length; a++) for (var b = a + 1; b < CL.length; b++) {
        var A = CL[a], B = CL[b], dx = B.x - A.x, dy = B.y - A.y; if (Math.abs(dx) < 150 && Math.abs(dy) < 46) { var push = (46 - Math.abs(dy)) / 2 * (dy < 0 ? -1 : 1); A.y -= push; B.y += push; }
      }
      CL.forEach(function (c) {
        c.el.style.transform = "translate(" + c.x.toFixed(1) + "px," + c.y.toFixed(1) + "px) translate(-50%,-50%)";
        c.el.style.opacity = !c.on || sel ? 0 : tin * Math.max(0.42, Math.min(1, 1.6 - (c.d - st.dist + 2.6) / 3.4));
        c.el.style.visibility = !c.on || sel ? "hidden" : "";
      });
      requestAnimationFrame(frame);
    }
    root.classList.add("is-live"); document.documentElement.classList.add("uni-on"); window.scrollTo(0, 0);
    setDim();
    requestAnimationFrame(frame);
  }
})();
