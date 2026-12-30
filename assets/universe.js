/* Andra Markets: the Research Library as a universe (research/; owner-approved mock, 14 Dec 2026; the centre a
   galaxy, clean and moving, owner, 14 Dec 2026).
   A spiral galaxy made of points of light, and the documents the site holds are its brighter stars: the library's
   reports, the filings read by the Filing Analyzer and the close notes, all together and in no sections (owner,
   14 Dec 2026: the reports form the galaxy, the points coloured, not divided by sections). The whole turns slowly and
   its disc rises and falls in a long, slow wave. Drag to move over the disc, right-drag to turn; wheel, pinch or double press to come closer to the place under the pointer, as near as among the
   stars; right drag, shift drag, two fingers or the arrow keys to move through it; 0 to see the whole again; press a star to read what it is and
   open it; lines then tie it to its nearest documents.
   Drawn with WebGL and no library. Every point's place and colour is read from a photograph of a real galaxy (ESO's
   NGC 1232, never drawn itself): a place is likelier where the photograph is brighter than the rest of its ring, so
   the arms stand out, and takes the colour it has there, gold at the core to blue in the outer arms. The whole
   turns slowly as one, each point drifting a little; it stops while a document is in hand.
   Everything adds its light over the site's sky, dimmed behind the picture so the points read clean.
   The documents come from the data block in the page (#uni-data; tools/build_site.py, universe_docs). Without WebGL the page
   keeps its plain list of every document. */
(function () {
  "use strict";
  // as the galaxy's worker (universe.js started as a Worker by the page): build its points and send them back
  if (typeof document === "undefined") {
    self.onmessage = function (e) {
      var m = e.data; make(kit(m.px, m.S, m.seed), m, function (o) { self.postMessage(o, [o.gA.buffer, o.gB.buffer, o.gC.buffer]); });
    };
    return;
  }
  var root = document.querySelector(".uni"); if (!root) return;
  var canvas = root.querySelector("canvas"), script = document.currentScript;
  var site = script ? script.src.replace(/assets\/[^/]*$/, "") : "../";   // the one English copy of the files
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) { root.classList.remove("is-live", "is-flat"); document.documentElement.classList.remove("uni-on"); return; }   // the plain list
  var GROUPS = JSON.parse(root.getAttribute("data-groups"));
  var KIND = { w: "Weekly market review", r: "Research", f: "Company filing", h: "Fund holdings", n: "Close note", m: "Your note" };
  var OPEN = { w: "Open the PDF", r: "Open the PDF", f: "Open in the Filing Analyzer", h: "Open in the Filing Analyzer", n: "Read the note" };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // the photograph whose light says where every point goes and what colour it is, decoded off the main thread first
  // (decode()), so reading its light does not stop the page to decode it
  var photo = new Image(), pictured = new Promise(function (ok, no) {
    photo.onload = function () { (photo.decode ? photo.decode().then(null, function () {}) : Promise.resolve()).then(ok); };
    photo.onerror = function () { no(new Error("no photograph")); };
  });
  photo.src = site + "assets/galaxy-ngc1232.webp";

  // ---- the galaxy's generator: a seeded random sequence and the photograph's light. Shared by the page and its
  // worker (this same file, above), which places the documents and the galaxy's 650,000 points off the main thread.
  function kit(px, S, seed) {
    // the same sequence as seed * 16807 % 2147483647 (the product is an exact integer below 2^53, so floor of
    // the quotient is exact), without the slow floating-point remainder: it runs some ten million times
    function rnd() { var x = seed * 16807; seed = x - Math.floor(x / 2147483647) * 2147483647; return seed / 2147483647; }
    function gauss() { var u = 0; for (var i = 0; i < 6; i++) u += rnd(); return (u - 3) / 0.71; }
    function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    var lumA = new Float32Array(S * S), ringS = new Float32Array(72), ringN = new Float32Array(72), radA = new Float32Array(S * S);
    (function () { for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) { var o = (y * S + x) * 4, rr = Math.sqrt((x - S / 2) * (x - S / 2) + (y - S / 2) * (y - S / 2)) / (S / 2), l = (px[o] * 0.3 + px[o + 1] * 0.5 + px[o + 2] * 0.2) / 255;
      lumA[y * S + x] = l; radA[y * S + x] = rr; if (rr < 1) { ringS[Math.floor(rr * 71)] += l; ringN[Math.floor(rr * 71)]++; } } })();
    // pow sharpens the arms: each place is weighed against the mean light of its own ring, so an arm stands out at any radius
    function sampler(pow, rmin, rmax) {
      var cdf = new Float32Array(S * S), acc = 0, n, rr, mean, l;
      for (n = 0; n < S * S; n++) { rr = radA[n]; l = 0;
        if (rr >= rmin && rr <= rmax) { mean = ringS[Math.floor(rr * 71)] / Math.max(1, ringN[Math.floor(rr * 71)]) + 0.02; l = Math.pow(Math.min(1.35, lumA[n] / mean), pow) * Math.pow(mean, 0.8) * Math.max(0, lumA[n] - 0.07); }
        acc += l; cdf[n] = acc; }
      return function () {
        var u = rnd() * acc, lo = 0, hi = S * S - 1, mid; while (lo < hi) { mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid + 1; else hi = mid; }
        var o = lo * 4, r = px[o] / 255, g = px[o + 1] / 255, b = px[o + 2] / 255, m = Math.max(r, g, b, 0.02); r /= m; g /= m; b /= m;
        var a = (r + g + b) / 3, k = 3.4;   // its colour, made plain: full brightness, more than its own saturation
        var rr = radA[lo], pal = rr < 0.16 ? mixc([0.92, 0.62, 1], [1, 0.28, 0.72], rr / 0.16) : rr < 0.36 ? mixc([1, 0.28, 0.72], [0.58, 0.3, 1], (rr - 0.16) / 0.2) : rr < 0.6 ? mixc([0.58, 0.3, 1], [0.16, 0.48, 1], (rr - 0.36) / 0.24) : mixc([0.16, 0.48, 1], [0.08, 0.78, 1], Math.min(1, (rr - 0.6) / 0.35));
        var c = mixc([Math.max(0, Math.min(1, a + (r - a) * k)), Math.max(0, Math.min(1, a + (g - a) * k)), Math.max(0, Math.min(1, a + (b - a) * k))], pal, rr < 0.3 ? 1 : 0.76 + 0.24 * Math.max(0, (0.45 - rr) / 0.15));
        return { x: ((lo % S) + 0.5 + gauss() * 0.75) / S * 2 - 1, z: (Math.floor(lo / S) + 0.5 + gauss() * 0.75) / S * 2 - 1, col: c };   // spread past its own cell, so no grid shows close in
      };
    }
    return { rnd: rnd, gauss: gauss, mixc: mixc, sampler: sampler };
  }
  function dist2(a, b) { var x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return x * x + y * y + z * z; }
  // all of it, handed over as it is ready: the documents with the galaxy's main points, then the finer ones
  function make(G, m, give) {
    var docs = places(G, m.N, m.NP, m.RG), at = G.sampler(4.2, 0, 0.98), o = points(G, at, 0, m.GB, m.GB, m.RG);
    o.docs = docs; give(o); give(points(G, at, m.GB, m.GN, m.GB, m.RG));
  }
  // the documents: on the arms, clear of the core and of each other so each can be pointed at
  function places(G, N, NP, RG) {
    var docAt = G.sampler(3, 0.1, 0.9), gps = [], cols = [], phases = [], i, n;
    for (i = 0; i < N; i++) {
      var q, gp, tries = 0, gap = 0.1, ok;
      do { q = docAt(); gp = [q.x * RG, G.gauss() * 0.045, q.z * RG]; ok = true;
        for (n = 0; n < gps.length && ok; n++) if (dist2(gps[n], gp) < gap * gap) ok = false;
        if (++tries % 40 === 0) gap *= 0.85; } while (!ok);
      gps.push(gp); cols.push(G.mixc(q.col, [1, 1, 1], 0.12)); phases.push(G.rnd() * 6.283);
    }
    for (i = 0; i < NP; i++) phases.push(G.rnd() * 6.283);   // the reader's own notes
    return { gp: gps, col: cols, phase: phases };
  }
  // the galaxy's points from one to another (finer from GB on): thicker at the core, a few of them larger
  function points(G, at, from, to, GB, RG) {
    var rnd = G.rnd, gauss = G.gauss, mixc = G.mixc, N = to - from, gA = new Float32Array(N * 4), gB = new Float32Array(N * 3), gC = new Float32Array(N * 3);
    for (var n = from; n < to; n++) {
      var n3 = (n - from) * 3, n4 = (n - from) * 4, col;   // written in place, in the same order of draws as before
      var fine = n >= GB, q = at(), x = q.x * RG, z = q.z * RG, r = Math.sqrt(x * x + z * z), rn = r / RG, big = !fine && rnd() < 0.012, near = Math.min(1, rn / 0.2);
      var bul = rnd() < (fine ? 0.045 : 0.065), by = 0;
      if (bul) {   // the bulge: a ball of old gold stars about the core, flatter than it is wide
        var bs = rnd() < 0.28 ? 0.6 : 0.3; x = gauss() * bs; z = gauss() * bs; by = gauss() * bs * 0.72; r = Math.sqrt(x * x + z * z); rn = r / RG; near = Math.min(1, rn / 0.2);
        var br = Math.min(1, Math.sqrt(r * r + by * by * 2.8) / 0.95); q = { col: mixc(mixc([0.9, 0.66, 1], [1, 0.3, 0.72], br), [1, 0.95, 1], rnd() * 0.18) };
      }
      gA[n4] = r; gA[n4 + 1] = Math.atan2(z, x); gA[n4 + 2] = bul ? by : gauss() * (0.03 + 0.012 * rn + 0.16 * Math.exp(-rn * 8)); gA[n4 + 3] = 0;
      gB[n3] = big ? 0.017 + rnd() * 0.01 : fine ? 0.002 + rnd() * 0.0022 : 0.0075 + rnd() * 0.0045; gB[n3 + 1] = (big ? 0.8 : fine ? 0.2 + rnd() * 0.3 : 0.115 + rnd() * 0.15) * (0.8 + 0.2 * near); gB[n3 + 2] = rnd();
      col = q.col; gC[n3] = col[0]; gC[n3 + 1] = col[1]; gC[n3 + 2] = col[2];
    }
    return { gA: gA, gB: gB, gC: gC };
  }

  // The page answers at once, its search and its list included; the galaxy is made meanwhile and lights up when ready
  // (owner, 28 Dec 2026: it used to open on the plain list and freeze until the galaxy was made).
  function start(D) {
    var N = D.length;
    function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

    // ---- where every point goes: on the light of a real galaxy (ESO's photograph of NGC 1232), read here and never drawn.
    // A place is drawn at random, likelier where the photograph is brighter, and takes the colour it has there
    var C = {}, CL = [];
    GROUPS.forEach(function (g) { C[g[0]] = { k: g[0], name: g[1], unit: g[2] }; });
    var RG = 3.2, cx = Math.cos(0.05), sx = Math.sin(0.05), cz = Math.cos(-0.12), sz = Math.sin(-0.12);
    var LEAN = [cz, -sz, 0, cx * sz, cx * cz, -sx, sx * sz, sx * cz, cx], ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    var LEANM = new Float32Array([LEAN[0], LEAN[3], LEAN[6], LEAN[1], LEAN[4], LEAN[7], LEAN[2], LEAN[5], LEAN[8]]);
    function lean(v) { return [LEAN[0] * v[0] + LEAN[1] * v[1] + LEAN[2] * v[2], LEAN[3] * v[0] + LEAN[4] * v[1] + LEAN[5] * v[2], LEAN[6] * v[0] + LEAN[7] * v[1] + LEAN[8] * v[2]]; }
    // the documents; places() says where each one sits (settle, below)
    var R = D.map(function (r, i) {
      var w = r.k === "w" ? 2 : r.k === "r" ? 1 : 0, y = 1 - i / Math.max(1, N - 1);
      return { r: r, i: i, g: r.g.filter(function (k) { return C[k]; }), w: [0, 0, 0], gp: [0, 0, 0], pos: [0, 0, 0], sx: 0, sy: 0, vis: false, near: [],
        size: [0.062, 0.078, 0.098][w] * (0.8 + y * 0.35) * (window.innerWidth < 900 ? 0.62 : 1), bright: (w ? 0.85 : 0.7) + y * y * 0.4, col: [1, 1, 1], phase: 0 };
    });

    // the stars a reader's own notes take (Your mind): kept dark until a note needs one
    var POOL = [];
    for (var pn = 0; pn < 240; pn++) { var po = { r: { t: "", d: "2026-01-01", k: "m", u: "", g: [] }, i: R.length, g: [], w: [0, 0, 0], gp: [0, 0, 0], pos: [0, 0, 0], sx: 0, sy: 0, vis: false, near: [], note: true, off: true,
      size: 0.092 * (window.innerWidth < 900 ? 0.62 : 1), bright: 1.15, col: [1, 1, 1], phase: 0 }; R.push(po); POOL.push(po); }

    // ---- WebGL
    var DPR = window.devicePixelRatio || 1, PRMAX = Math.max(1, Math.min(3, DPR)), PR = PRMAX;   // one point of the picture for each of the screen's, up to three to a CSS pixel: drawn finer and brought down it only goes soft
    function program(vs, fs) {
      function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
      var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      return { p: p, u: {}, a: {} };
    }
    // the driver compiles them while the points are made; asking sooner would stop the page to wait for it
    function compiled(o) {
      var p = o.p, i, n, x; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false; n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (i = 0; i < n; i++) { x = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ""); o.u[x] = gl.getUniformLocation(p, x); }
      n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
      for (i = 0; i < n; i++) { x = gl.getActiveAttrib(p, i).name; o.a[x] = gl.getAttribLocation(p, x); }
      return true;
    }
    function buffer(data, dynamic) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return b; }
    function attr(pg, name, buf, size) { var l = pg.a[name]; if (l === undefined || l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); }

    // the galaxy's own points. aA: radius, angle, height. aB: size, brightness, phase. aC: colour
    var galP = program(
      ["attribute vec4 aA; attribute vec3 aB, aC; uniform mat4 uV, uP; uniform mat3 uL; uniform float uT, uRot, uScale, uPR, uIn, uK, uGlow, uAsp, uMK, uPT; uniform vec2 uMouse, uPulse; varying float vA, vS; varying vec3 vC;",
        "void main(){ float r = aA.x, ph = aB.z * 6.2831853;",
        "  float th = aA.y + uRot + .022 * cos(uT * (.16 + aB.z * .14) + ph) / max(r, .3);",
        "  r += .014 * sin(uT * (.16 + aB.z * .14) + ph);",
        "  float wv = .07 * smoothstep(.3, 1.6, r) * sin(1.7 * r - .45 * uT);",   // a long slow wave through the disc
        "  vec4 mv = uV * vec4(uL * vec3(r * cos(th), aA.z + wv, r * sin(th)), 1.);",
        "  float born = smoothstep(0., 1., uIn * 2.6 - aA.x * .4 - aB.z * .3);",   // it lights from the centre outwards
        "  float s = aB.x * uScale / -mv.z, m = .95 * uPR, c = 1.5 * uPR; s = s > c ? c * pow(s / c, .4) : s; s = min(s, (aB.x > .015 ? 4.4 : 2.5) * uPR); gl_PointSize = max(s, m); vS = gl_PointSize / uPR;",   // near, a star stays a point: more of them show, none swells
        "  vA = aB.y * uK * uGlow * born * min(1., s * s / (m * m)) * (mv.z > -.12 ? 0. : 1.) * (.84 + .16 * sin(uT * .55 + ph * 3.));",
        "  vC = aC; vec4 cp = uP * mv; vec2 nd = cp.xy / cp.w, dm = (nd - uMouse) * vec2(uAsp, 1.); float dl = length(dm) + 1e-4;",
        "  float f = exp(-dl * dl / .013) * uMK;",   // under the pointer the points part a little and light up
        "  vec2 dq = (nd - uPulse) * vec2(uAsp, 1.); float ql = length(dq) + 1e-4, ring = exp(-pow((ql - uPT * 1.5) / .045, 2.)) * max(0., 1. - uPT) * max(0., 1. - uPT) * step(0., uPT);",   // a press sends a ring of light out through them
        "  nd += (dm / dl * f * .03 + dq / ql * ring * .014) / vec2(uAsp, 1.); vA *= 1. + .8 * f + 1.7 * ring; vC = mix(vC, vec3(1.), min(1., .15 * f + .4 * ring));",
        "  gl_Position = vec4(nd * cp.w, cp.zw); }"].join("\n"),
      "precision highp float; varying float vA, vS; varying vec3 vC; void main(){ vec2 p = (gl_PointCoord - .5) * 2.; float d = dot(p, p); if (d > 1.) discard; float k = smoothstep(2.2, 4.2, vS);"
      + " float a = mix(smoothstep(1., .55, d), smoothstep(1., .1, d) * (.55 + .9 * exp(-d * 7.)), k) * vA; gl_FragColor = vec4(mix(vC, vec3(1.), k * exp(-d * 7.) * .6) * a, 0.); }");
    var glowP = program(
      "attribute vec2 a; uniform vec3 uR, uU; uniform mat4 uVP; uniform float uSize; varying vec2 vP; void main(){ vP = a * 2.; gl_Position = uVP * vec4((uR * a.x + uU * a.y) * uSize, 1.); }",
      ["precision highp float; varying vec2 vP; uniform float uK;",
        "void main(){ float d = length(vP), e = 1. - smoothstep(.55, 1., d);",
        "  float heart = exp(-d * d * 1600.) * 1.6 + exp(-d * d * 300.) * .5, bloom = exp(-d * d * 60.) * .1 + exp(-d * 7.) * .02;",
        "  float streak = exp(-abs(vP.y) * 220.) * exp(-abs(vP.x) * 4.5) * .7;",
        "  vec3 c = vec3(1.) * heart + vec3(.86, .9, 1.) * bloom + vec3(.92, .95, 1.) * streak;",
        "  gl_FragColor = vec4(c * e * uK, 0.); }"].join("\n"));
    // a point of light: a small hard core and a faint halo, never smaller than a couple of pixels
    var pointP = program(
      ["attribute vec3 aPos, aColor; attribute float aSize, aBright, aPhase, aDim; uniform mat4 uV, uP, uM; uniform float uTime, uScale, uIn, uPR, uMin; varying vec3 vC; varying float vA, vS;",
        "void main(){ vec4 mv = uV * uM * vec4(aPos, 1.); float tw = .9 + .1 * sin(uTime * 1.6 + aPhase) * sin(uTime * .53 + aPhase * 1.9);",
        "  float born = smoothstep(0., 1., uIn * 2.3 - aPhase * .2);",
        "  float s = aSize * uScale / -mv.z, c = 3.2 * uPR; s = s > c ? c * pow(s / c, .45) : s; float s0 = max(s, uMin * uPR); gl_PointSize = s0 * 3.; vS = s0 / uPR;",
        "  vA = aBright * tw * aDim * born * min(1., s / (uMin * uPR)); vC = aColor; gl_Position = uP * mv; }"].join("\n"),
      ["precision highp float; varying vec3 vC; varying float vA, vS;",
        "void main(){ vec2 p = (gl_PointCoord - .5) * 6.; float d = length(p); if (d > 3.) discard; float px = d * vS * .5, cr = .75 + vS * .07;",
        "  float core = exp(-px * px / (cr * cr)) * 1.7, halo = exp(-d * 6.) * .07;",
        "  vec2 q = abs(p); float ray = (exp(-q.y * vS * 1.3) * exp(-q.x * 1.5) + exp(-q.x * vS * 1.3) * exp(-q.y * 1.5)) * .5 * smoothstep(3., 1.2, d);",
        "  float a = (core + halo + ray) * vA; gl_FragColor = vec4(mix(vC, vec3(1.), clamp(core * .7 + ray * .5, 0., 1.)) * a, 0.); }"].join("\n"));
    var lineP = program(
      "attribute vec3 aPos; attribute float aA; uniform mat4 uVP; varying float vA; void main(){ vA = aA; gl_Position = uVP * vec4(aPos, 1.); }",
      "precision highp float; varying float vA; uniform float uK; void main(){ gl_FragColor = vec4(vec3(vA * uK), 0.); }");

    function cloud(list, dynamic) {
      var n = list.length, o = { n: n, pos: new Float32Array(n * 3), col: new Float32Array(n * 3), size: new Float32Array(n), bright: new Float32Array(n), phase: new Float32Array(n), dim: new Float32Array(n) };
      list.forEach(function (p, i) { o.pos.set(p.pos, i * 3); o.col.set(p.col, i * 3); o.size[i] = p.size; o.bright[i] = p.bright; o.phase[i] = p.phase; o.dim[i] = 1; });
      o.bPos = buffer(o.pos, dynamic); o.bCol = buffer(o.col); o.bSize = buffer(o.size, true); o.bBright = buffer(o.bright); o.bPhase = buffer(o.phase); o.bDim = buffer(o.dim, true);
      return o;
    }
    function drawCloud(o) {
      attr(pointP, "aPos", o.bPos, 3); attr(pointP, "aColor", o.bCol, 3); attr(pointP, "aSize", o.bSize, 1); attr(pointP, "aBright", o.bBright, 1); attr(pointP, "aPhase", o.bPhase, 1); attr(pointP, "aDim", o.bDim, 1);
      gl.drawArrays(gl.POINTS, 0, o.n);
    }
    var quad = buffer(new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]));

    var WHITE = [0.97, 0.98, 1], GB = window.innerWidth < 900 ? 120000 : 230000, GN = GB + (window.innerWidth < 900 ? 130000 : 420000), GR = 0;   // GR: the points handed over so far
    var gAB, gBB, gCB, i, stars = null, links = [], webN = 0, webA, webB, onesB;
    // the web between related documents (drawn anew each frame, as they move), and the lines of the one in hand
    function settle(o) {
      R.forEach(function (p, n) { p.phase = o.phase[n]; if (!p.note) { p.gp = o.gp[n]; p.col = o.col[n]; p.pos = lean(p.gp); } });
      R.forEach(function (a) {   // its four nearest: the same company first
        if (a.note) return; var ds = [], l = [], b, d, k, n;
        for (n = 0; n < N; n++) { b = R[n]; if (b === a) continue; d = dist2(a.pos, b.pos) - (a.r.x && a.r.x === b.r.x ? 9 : 0);
          if (l.length === 4 && d >= ds[3]) continue; for (k = l.length; k && ds[k - 1] > d; k--); ds.splice(k, 0, d); l.splice(k, 0, b); if (l.length > 4) { l.pop(); ds.pop(); } }
        a.near = l;
      });
      if (mind.ok) layout();
      R.forEach(function (p) { p.w = p.pos.slice(); p.f = [0.22 + Math.random() * 0.3, 0.2 + Math.random() * 0.3, 0.22 + Math.random() * 0.3]; });
      var seen = {};
      R.forEach(function (a) { if (!a.note) a.near.slice(0, 2).forEach(function (b) { var k = Math.min(a.i, b.i) + "-" + Math.max(a.i, b.i); if (!seen[k] && dist2(a.pos, b.pos) < 0.5 * 0.5) { seen[k] = 1; links.push(a, b); } }); });
      webN = links.length; webA = new Float32Array(webN * 3); webB = buffer(webA, true); var ones = new Float32Array(Math.max(webN, 8)); for (i = 0; i < ones.length; i++) ones[i] = 1; onesB = buffer(ones);
      stars = cloud(R, true);
    }
    function room(n) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, n * 4, gl.STATIC_DRAW); return b; }
    function put(b, a, at) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, at * 4, a); }
    function take(o) {
      if (!GR) {
        if (![galP, glowP, pointP, lineP].every(compiled)) { unlit(); return; }
        gAB = room(GN * 4); gBB = room(GN * 3); gCB = room(GN * 3); settle(o.docs); setDim();
      }
      put(gAB, o.gA, GR * 4); put(gBB, o.gB, GR * 3); put(gCB, o.gC, GR * 3);
      var first = !GR; GR += o.gB.length / 3; if (first) { if (sel) select(sel); t0 = performance.now(); run(); }
    }
    // no galaxy to show (no photograph, or its drawing refused): the list alone
    function unlit() { root.classList.add("is-unlit"); setFlat(true); }
    function build() {
      var S = 512, cv = document.createElement("canvas"), cx2, wk = null; cv.width = cv.height = S;
      cx2 = cv.getContext("2d"); cx2.drawImage(photo, 0, 0, S, S);
      var m = { px: cx2.getImageData(0, 0, S, S).data, S: S, seed: 4242, N: N, NP: POOL.length, GB: GB, GN: GN, RG: RG };
      function here() { make(kit(m.px, S, m.seed), m, take); }   // where there is no worker, on the page; the same points
      try { if (window.Worker && script && script.src) wk = new Worker(script.src); } catch (e) { wk = null; }
      if (!wk) { here(); return; }
      wk.onmessage = function (e) { take(e.data); if (GR >= GN) wk.terminate(); };
      wk.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); if (!GR) here(); };
      wk.postMessage(m);
    }
    var mindA = new Float32Array(1200 * 3), mindB2 = buffer(mindA, true), mindOnes = new Float32Array(1200), mindN = 0; for (i = 0; i < 1200; i++) mindOnes[i] = 1; var mindOB = buffer(mindOnes);
    var hotA = new Float32Array(24), hotB = buffer(hotA, true), docA = 0, docS = 0, swA = 0, swB = 0, swK = 0, mt = 0, mr = 1;
    function drift(t, dtm) {   // the documents turn with the galaxy; all of it stops while one is in hand
      var idle = !drag && !sel && !hot && !still && !keyN; docS += ((idle ? 0.03 * Math.max(0, Math.min(1, (go.dist - 2.5) / 4)) : 0) - docS) * Math.min(1, dtm * 3); docA += docS * dtm;
      var c = Math.cos(docA), s = Math.sin(docA), tw = still ? 0 : t, n, p, g;
      for (n = 0; n < R.length; n++) { p = R[n]; g = p.gp; var gr = Math.sqrt(g[0] * g[0] + g[2] * g[2]), wv = 0.07 * Math.min(1, Math.max(0, (gr - 0.3) / 1.3)); wv = wv * wv / 0.07 * (3 - 2 * wv / 0.07) * Math.sin(1.7 * gr - 0.45 * tw);
        p.w = lean([g[0] * c - g[2] * s, g[1] + wv + Math.sin(tw * p.f[1] + p.phase) * 0.015, g[0] * s + g[2] * c]); stars.pos.set(p.w, n * 3); }
      for (n = 0; n < webN; n++) webA.set(links[n].w, n * 3);
      gl.bindBuffer(gl.ARRAY_BUFFER, stars.bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stars.pos);
      gl.bindBuffer(gl.ARRAY_BUFFER, webB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, webA);
    }

    // ---- the page round the picture
    function $(s) { return root.querySelector(s); }
    var tip = $(".uni__tip"), ring = $(".uni__ring"), panel = $(".uni__panel"), namesEl = $(".uni__names");
    var hot = null, sel = null, hover = "", pin = "", topic = "", mx = -99, my = -99, drag = null, moved = 0, W = 1, H = 1, fingers = {}, pinch = 0, pang = 0, pmid = [0, 0], keys = {}, keyN = 0, saved = null, nav = false, labs = [], labT = 0, fly = null, selF = 0.45, found = null, aim = null;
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
      W = window.innerWidth; H = window.innerHeight; PR = Math.max(1, Math.min(PRMAX, Math.sqrt(9e6 / (W * H)))); var w = Math.round(W * PR), h = Math.round(H * PR);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); uScale = h / (2 * Math.tan(FOV / 2));
      HOME.dist = W < 900 ? 12.5 : 7.4; HOME.cy = W < 900 ? 0.5 : 0.53; if (typeof FAR === "number") FAR = HOME.dist * 1.25; if (!sel) { if (!nav) go.dist = HOME.dist; go.cy = HOME.cy; }
      if (typeof place === "function" && find !== undefined) place();
    }
    // the search: the documents that match stay lit, and choosing one flies there
    var find = $(".uni__find"), qEl = find && find.querySelector("input"), outEl = find && find.querySelector("ol"), hits = [], act = 0, titleEl = $(".page__title");
    function place() { if (!find) return; root.classList.toggle("is-find", !!found); if (!sel) go.cx = found && W >= 900 ? 0.62 : HOME.cx; }
    function fold(x) { return x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
    function showHits() {
      outEl.textContent = ""; outEl.hidden = !qEl.value.trim(); qEl.setAttribute("aria-expanded", outEl.hidden ? "false" : "true");
      if (outEl.hidden) { aim = null; return; }
      if (!hits.length) { var no = document.createElement("li"); no.className = "is-none"; no.textContent = "No document matches"; outEl.appendChild(no); aim = null; return; }
      hits.slice(0, 7).forEach(function (p, n) {
        var li = document.createElement("li"), d = document.createElement("span"), b = document.createElement("b"), e = document.createElement("em");
        li.setAttribute("role", "option"); li.id = "uni-hit-" + n; li.setAttribute("data-i", p.i); li.setAttribute("aria-selected", n === act ? "true" : "false");
        d.textContent = fmt(p.r.d); b.textContent = p.r.t; b.setAttribute("translate", "no"); e.textContent = kind(p); li.appendChild(d); li.appendChild(b); li.appendChild(e); outEl.appendChild(li);
      });
      if (hits.length > 7) { var more = document.createElement("li"); more.className = "is-none"; more.textContent = hits.length + " documents match, lit in the galaxy"; outEl.appendChild(more); }
      aim = hits[act] || null; qEl.setAttribute("aria-activedescendant", "uni-hit-" + act);
    }
    function search() {
      var words = fold(qEl.value).split(/\s+/).filter(Boolean); act = 0;
      if (!words.length) { found = null; hits = []; R.forEach(function (p) { p.fd = false; }); }
      else {
        hits = R.filter(function (p) {
          if (p.note && (p.off || !mind.on)) { p.fd = false; return false; }
          if (!p.hay) { p.ht = fold(p.r.t); p.hay = p.ht + " " + fold((p.r.x || "") + " " + (p.r.f || "") + " " + tags(p) + " " + KIND[p.r.k]); }
          p.fd = words.every(function (w) { return p.hay.indexOf(w) >= 0; });
          if (p.fd) p.rank = (p.ht.indexOf(words[0]) === 0 ? 0 : (" " + p.ht).indexOf(" " + words[0]) >= 0 ? 1 : p.ht.indexOf(words[0]) >= 0 ? 2 : 3);
          return p.fd;
        }).sort(function (a, b) { return a.rank - b.rank || (a.r.d < b.r.d ? 1 : -1); });
        found = true;
      }
      showHits(); setDim(); place();
      if (flat) rows(); else if (words.length && W < 900 && !linking && !mind.on) setFlat(true);
    }
    function choose(p) { qEl.value = ""; search(); qEl.blur(); mx = my = -99; if (linking) { var from = linking; linkEnd(); mindLink(from, p); } else select(p, true); }
    if (find) {
      qEl.addEventListener("input", search);
      qEl.addEventListener("keydown", function (e) {
        var n = Math.min(7, hits.length);
        if (e.key === "ArrowDown" && n) { act = (act + 1) % n; showHits(); e.preventDefault(); }
        else if (e.key === "ArrowUp" && n) { act = (act + n - 1) % n; showHits(); e.preventDefault(); }
        else if (e.key === "Enter" && flat) { e.preventDefault(); qEl.blur(); }
        else if (e.key === "Enter" && hits[act]) { e.preventDefault(); choose(hits[act]); }
        else if (e.key === "Escape") { e.stopPropagation(); if (qEl.value) { qEl.value = ""; search(); } else { qEl.blur(); if (linking) linkEnd(); } }
      });
      outEl.addEventListener("pointermove", function (e) { var li = e.target.closest("li[data-i]"); if (li) { var n = [].indexOf.call(outEl.children, li); if (n !== act) { act = n; [].forEach.call(outEl.children, function (c, m) { if (c.hasAttribute("data-i")) c.setAttribute("aria-selected", m === act ? "true" : "false"); }); aim = hits[act]; } } });
      outEl.addEventListener("pointerdown", function (e) { e.preventDefault(); });
      outEl.addEventListener("click", function (e) { var li = e.target.closest("li[data-i]"); if (li) choose(R[+li.getAttribute("data-i")]); });
    }
    window.addEventListener("resize", size); size(); place();
    function fmt(d, short) { var p = d.split("-"); return +p[2] + " " + MON[+p[1] - 1] + (short ? "" : " " + p[0]); }
    function kind(p) { return KIND[p.r.k] + (p.r.f ? " · " + p.r.f : ""); }
    function tags(p) { return p.g.map(function (k) { return C[k].name; }).join(" · "); }
    function setDim() {
      if (!stars) return; topic = hover || pin; var m = sel ? [sel].concat(sel.near) : null;
      R.forEach(function (p, i) {
        var gone = p.note && (p.off || !mind.on), hit = (!topic || p.g.indexOf(topic) >= 0) && (!found || p.fd) && (!mind.on || found || p.mine);
        stars.dim[i] = gone ? 0 : (hit ? (mind.on && !found ? 2.2 : topic || found ? 1.35 : 1) : mind.on && !found ? 0.05 : 0.12) * (m && m.indexOf(p) < 0 ? 0.4 : 1) * (p === hot || p === sel ? 1.7 : 1);
        stars.size[i] = p.size * (p === sel ? 2 : p === hot ? 1.7 : mind.on && p.mine && !found ? (p.note ? 2.1 : 1.7) : 1);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, stars.bDim); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stars.dim);
      gl.bindBuffer(gl.ARRAY_BUFFER, stars.bSize); gl.bufferSubData(gl.ARRAY_BUFFER, 0, stars.size);
      CL.forEach(function (c) { c.el.classList.toggle("is-off", !!topic && topic !== c.k); });
    }
    function select(p, close) {
      if (sel && sel !== p) mindFlush();
      if (p && !sel) saved = { th: go.th, ph: go.ph, dist: go.dist, tx: go.tx, ty: go.ty, tz: go.tz };
      sel = p; root.classList.toggle("has-sel", !!p);
      if (p) {
        var r = p.r, a = panel.querySelector(".btn"), file = /\.pdf$/.test(r.u);
        panel.classList.toggle("is-note", !!p.note); a.hidden = !!p.note; panel.querySelector("h2").hidden = !!p.note;
        panel.querySelector(".k").textContent = p.note ? "Your note" : kind(p) + (tags(p) ? " · " + tags(p) : "");
        panel.querySelector("h2").textContent = r.t; panel.querySelector(".m").textContent = fmt(r.d) + (r.m ? " · " + r.m : "");
        a.textContent = OPEN[r.k]; a.href = file ? site + r.u : "../" + r.u;
        if (file) { a.target = "_blank"; a.rel = "noopener"; a.type = "application/pdf"; } else { a.removeAttribute("target"); a.removeAttribute("rel"); a.removeAttribute("type"); }
        go.dist = W > 900 ? (close ? 4.2 : Math.max(3, Math.min(st.dist, 9.6))) : (close ? 5.5 : 12); selF = W > 900 ? 0.45 + 0.4 * Math.max(0, Math.min(1, (9.6 - go.dist) / 5.4)) : (close ? 0.8 : 0.45);
        go.tx = p.w[0] * selF; go.ty = p.w[1] * selF; go.tz = p.w[2] * selF; go.cx = W > 900 ? 0.33 : 0.5; go.cy = W > 900 ? (close ? 0.6 : 0.52) : 0.3;
        go.th = Math.atan2(p.w[0], p.w[2]) + (close ? 0.22 : 0.5); go.ph = close ? 0.92 : 0.8;
        while (go.th - st.th > Math.PI) go.th -= 2 * Math.PI; while (st.th - go.th > Math.PI) go.th += 2 * Math.PI;
      } else { var v = saved || { th: go.th, ph: HOME.ph, dist: HOME.dist, tx: 0, ty: 0, tz: 0 }; saved = null; go.th = v.th; go.ph = v.ph; go.dist = v.dist; go.tx = v.tx; go.ty = v.ty; go.tz = v.tz; go.cx = HOME.cx; go.cy = HOME.cy; }
      mindPanel(); setDim(); place(); flyTo();
    }

    // ---- Your mind: what a signed-in reader keeps in the galaxy. They save documents and write notes of
    // their own; each note is a star, and links join them. Kept in their account (Supabase, docs/mind.sql).
    // It will be a paid feature (owner, 15 Dec 2026): nothing of it shows unless mind_access() says yes.
    var API = root.getAttribute("data-api"), KEY = root.getAttribute("data-key"), STORE = "andra-session";
    var mind = { on: false, ok: false, items: {}, links: [], pairs: [] }, linking = null, mineEl = panel.querySelector(".uni__mine"), mindBt = $("[data-uni-mind]"), noteBt = $("[data-uni-note]"), saveT = 0, dirty = null;
    var DOC = {}; R.forEach(function (p) { if (!p.note) DOC[docKey(p)] = p; });
    function docKey(p) { return p.r.u + (p.r.f ? "|" + p.r.f + "|" + p.r.d : ""); }
    function session() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
    function token() {
      var s = session(); if (!s || !s.access_token) return Promise.resolve(null);
      if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s.access_token);
      return fetch(API + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }) })
        .then(function (r) { if (!r.ok) return null; return r.json().then(function (j) {
          try { localStorage.setItem(STORE, JSON.stringify({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), email: (j.user && j.user.email) || s.email || "" })); } catch (e) { /* private mode */ }
          return j.access_token; }); }, function () { return null; });
    }
    function db(method, path, body) {
      return token().then(function (t) {
        if (!t) return Promise.reject(new Error("signed out"));
        return fetch(API + "/rest/v1/" + path, { method: method, headers: { apikey: KEY, Authorization: "Bearer " + t, "Content-Type": "application/json", Prefer: "return=representation" }, body: body ? JSON.stringify(body) : undefined });
      }).then(function (r) { if (!r.ok) return Promise.reject(new Error("refused " + r.status)); return r.status === 204 ? null : r.json(); });
    }
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
    function hash3(id) { var h = 2166136261, o = []; for (var n = 0; n < 3; n++) { for (var c = 0; c < id.length; c++) { h ^= id.charCodeAt(c) + n * 131; h = Math.imul(h, 16777619); } o.push(((h >>> 0) % 100000) / 100000); } return o; }
    function noteTitle(it) { return it.title || (it.body || "").split("\n")[0].slice(0, 60) || "Untitled note"; }
    function adopt(it) {   // a row of the reader's mind takes its star
      var p = it.kind === "doc" ? DOC[it.doc] : POOL.filter(function (x) { return x.off; })[0]; if (!p) return null;
      mind.items[it.id] = it; it.p = p; p.mine = it;
      if (p.note) { p.off = false; p.r = { t: noteTitle(it), d: (it.created_at || "2026-01-01").slice(0, 10), k: "m", u: "", g: [] }; p.hay = null; }
      return p;
    }
    function linked(p) { var o = []; mind.links.forEach(function (l) { var a = mind.items[l.a], b = mind.items[l.b]; if (!a || !b) return; if (a.p === p) o.push({ p: b.p, l: l }); else if (b.p === p) o.push({ p: a.p, l: l }); }); return o; }
    function layout() {   // a note sits just above what it is linked to; one linked to nothing floats over the disc
      var notes = POOL.filter(function (p) { return !p.off; });
      notes.forEach(function (p) { p.set = false; });
      for (var pass = 0; pass < 3; pass++) notes.forEach(function (p) {
        if (p.set) return; var h = hash3(p.mine.id), to = linked(p).map(function (x) { return x.p; }).filter(function (q) { return !q.note || q.set; });
        if (!to.length && pass < 2) return;
        if (to.length) { var c = [0, 0, 0]; to.forEach(function (q) { c[0] += q.gp[0] / to.length; c[1] += q.gp[1] / to.length; c[2] += q.gp[2] / to.length; });
          p.gp = [c[0] + (h[0] - 0.5) * 0.3, c[1] + 0.17 + h[1] * 0.12, c[2] + (h[2] - 0.5) * 0.3]; }
        else { var an = h[0] * 6.283, rr = 0.7 + h[1] * 2; p.gp = [Math.cos(an) * rr, 0.42 + h[2] * 0.3, Math.sin(an) * rr]; }
        p.set = true; p.pos = lean(p.gp);
      });
      notes.forEach(function (p) { p.near = linked(p).map(function (x) { return x.p; }); });
      mind.pairs = []; mind.links.forEach(function (l) { var a = mind.items[l.a], b = mind.items[l.b]; if (a && b && mind.pairs.length < 1198) mind.pairs.push(a.p, b.p); }); mindN = mind.pairs.length;
    }
    function mindSet(on) {
      mind.on = !!on && mind.ok; root.classList.toggle("is-mind", mind.on); if (mindBt) { mindBt.setAttribute("aria-pressed", mind.on ? "true" : "false"); mindBt.textContent = mind.on ? "The whole library" : "Your mind"; }
      if (noteBt) noteBt.hidden = !mind.on; if (!mind.on && sel && sel.note) select(null); if (qEl && qEl.value) { qEl.value = ""; search(); }
      setDim();
    }
    function mindFlush() {   // what was typed in a note goes to the account
      clearTimeout(saveT); var it = dirty; dirty = null; if (!it) return Promise.resolve();
      var st8 = mineEl && mineEl.querySelector("[data-state]"); if (st8) st8.textContent = "Saving";
      return db("PATCH", "mind_items?id=eq." + it.id, { title: it.title, body: it.body }).then(function () { if (st8 && !dirty) st8.textContent = "Saved"; }, function () { if (st8) st8.textContent = "Not saved: no connection"; });
    }
    function mindSave(p) { return db("POST", "mind_items", { kind: "doc", doc: docKey(p), title: p.r.t.slice(0, 160) }).then(function (rows) { adopt(rows[0]); layout(); setDim(); return p; }); }
    function mindDrop(p) {
      var it = p.mine; if (!it) return Promise.resolve();
      return db("DELETE", "mind_items?id=eq." + it.id).then(function () {
        delete mind.items[it.id]; p.mine = null; mind.links = mind.links.filter(function (l) { return l.a !== it.id && l.b !== it.id; });
        if (p.note) { p.off = true; p.near = []; } layout(); setDim();
      });
    }
    function mindLink(from, to) {   // from one of the reader's stars to another, saving a document first if it is not theirs yet
      if (from === to) return select(from);
      (to.mine ? Promise.resolve(to) : mindSave(to)).then(function () {
        var a = from.mine.id, b = to.mine.id, lo = a < b ? a : b, hi = a < b ? b : a;
        if (mind.links.some(function (l) { return l.a === lo && l.b === hi; })) return null;
        return db("POST", "mind_links", { a: lo, b: hi }).then(function (rows) { mind.links.push(rows[0]); });
      }).then(function () { layout(); select(from); }, function () { select(from); mindSay("Not linked: no connection"); });
    }
    function mindNote(about) {
      (about && !about.mine ? mindSave(about) : Promise.resolve()).then(function () { return db("POST", "mind_items", { kind: "note" }); }).then(function (rows) {
        var p = adopt(rows[0]); if (!p) { mindSay("Your mind holds 240 notes at most for now"); return null; }
        if (!about) return p;
        var a = rows[0].id, b = about.mine.id; return db("POST", "mind_links", { a: a < b ? a : b, b: a < b ? b : a }).then(function (l) { mind.links.push(l[0]); return p; });
      }).then(function (p) { if (!p) return; layout(); if (!mind.on) mindSet(true); select(p, true); var ti = mineEl.querySelector("input"); if (ti) ti.focus(); }, function () { mindSay("Not saved: no connection"); });
    }
    function mindSay(t) { var e = mineEl && mineEl.querySelector("[data-state]"); if (e) e.textContent = t; }
    function linkEnd() { linking = null; root.classList.remove("is-linking"); if (qEl) qEl.placeholder = qEl.getAttribute("data-ph"); }
    function mindPanel() {   // the part of the record that is the reader's own
      if (!mineEl) return; mineEl.textContent = ""; mineEl.hidden = !mind.ok || !sel; if (mineEl.hidden) return;
      var p = sel, it = p.mine, row = el("p", "uni__mine-a"), bt, list = linked(p);
      function button(text, fn, cls) { var b = el("button", cls || "", text); b.type = "button"; b.addEventListener("click", fn); return b; }
      if (p.note) {
        var ti = el("input"), ta = el("textarea"); ti.type = "text"; ti.maxLength = 160; ti.placeholder = "Title"; ti.value = it.title || ""; ti.setAttribute("aria-label", "Title of the note");
        ta.maxLength = 20000; ta.rows = 7; ta.placeholder = "Write what you think"; ta.value = it.body || ""; ta.setAttribute("aria-label", "The note");
        var typed = function () { it.title = ti.value; it.body = ta.value; p.r.t = noteTitle(it); p.hay = null; dirty = it; mindSay("…"); clearTimeout(saveT); saveT = setTimeout(mindFlush, 700); };
        ti.addEventListener("input", typed); ta.addEventListener("input", typed); mineEl.appendChild(ti); mineEl.appendChild(ta);
        row.appendChild(button("Link it to a document", function () { linking = p; root.classList.add("is-linking"); qEl.placeholder = "Link this note to…"; qEl.focus(); }));
        var armed = false; bt = button("Delete", function () { if (!armed) { armed = true; bt.textContent = "Delete this note?"; return; } dirty = null; clearTimeout(saveT); mindDrop(p).then(function () { select(null); }, function () { mindSay("Not deleted: no connection"); }); }); row.appendChild(bt);
      } else {
        row.appendChild(button(it ? "In your mind · Remove" : "Save to your mind", function () { (it ? mindDrop(p) : mindSave(p)).then(mindPanel, function () { mindSay("Not saved: no connection"); }); }));
        row.appendChild(button("Write a note on it", function () { mindNote(p); }));
      }
      mineEl.appendChild(row);
      if (list.length) {
        var ol = el("ol"); list.forEach(function (x) {
          var li = el("li"), open = button(x.p.r.t, function () { select(x.p); }), k = el("span", "", x.p.note ? "Note" : fmt(x.p.r.d, true)); open.insertBefore(k, open.firstChild); open.setAttribute("translate", "no"); li.appendChild(open);
          if (p.note) li.appendChild(button("Unlink", function () { db("DELETE", "mind_links?id=eq." + x.l.id).then(function () { mind.links = mind.links.filter(function (l) { return l !== x.l; }); layout(); mindPanel(); }, function () { mindSay("Not unlinked: no connection"); }); }, "x"));
          ol.appendChild(li);
        });
        mineEl.appendChild(el("h3", "", p.note ? "Linked to" : "Your notes on it")); mineEl.appendChild(ol);
      }
      var state = el("p", "uni__mine-s"); state.setAttribute("data-state", ""); state.setAttribute("role", "status"); state.textContent = p.note ? "Saved" : ""; mineEl.appendChild(state);
    }
    if (qEl) qEl.setAttribute("data-ph", qEl.placeholder);
    if (mindBt) mindBt.addEventListener("click", function () { mindSet(!mind.on); });
    if (noteBt) noteBt.addEventListener("click", function () { mindNote(null); });
    window.addEventListener("pagehide", function () { mindFlush(); });
    if (API && KEY && mineEl && session()) db("POST", "rpc/mind_access", {}).then(function (ok) {
      if (ok !== true) return null;
      return Promise.all([db("GET", "mind_items?select=id,kind,doc,title,body,created_at&order=created_at"), db("GET", "mind_links?select=id,a,b")]).then(function (a) {
        a[0].forEach(adopt); mind.links = a[1].filter(function (l) { return mind.items[l.a] && mind.items[l.b]; });
        mind.ok = true; layout(); if (mindBt) mindBt.hidden = false; var soon = $("[data-uni-soon]"); if (soon) soon.hidden = true; mindPanel(); setDim();
      });
    }).catch(function () { /* signed out, not a member or no connection: the library alone */ });
    panel.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) select(null);
    });
    window.addEventListener("keydown", function (e) { if (e.key === "Escape" && sel) select(null); });
    function pick(x, y, reach) {
      var best = null, bd = reach * reach;
      R.forEach(function (p, i) { if (!p.vis || (stars.dim[i] <= 0.2 && p !== hot)) return; var dx = p.sx - x, dy = p.sy - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = p; } });
      return best;
    }
    // a flight of the view: it leaves gently, rises a little when the way is long, and arrives gently
    function flyTo() {
      var dx = go.tx - st.tx, dy = go.ty - st.ty, dz = go.tz - st.tz, way = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var tr = way + Math.abs(go.th - st.th) * 1.2 + Math.abs(go.ph - st.ph) + Math.abs(Math.log(go.dist / st.dist)) * 1.4;
      fly = { from: { th: st.th, ph: st.ph, dist: st.dist, tx: st.tx, ty: st.ty, tz: st.tz, cx: st.cx, cy: st.cy }, u: 0, dur: Math.max(1.2, Math.min(2.8, 1 + tr * 0.3)),
        arc: Math.max(0, Math.min(HOME.dist * 0.75 - Math.max(st.dist, go.dist), way * 0.6)) };
    }
    // moving through the galaxy as over a map: the place taken under the pointer stays under it, the wheel comes closer to the place under the pointer, and a throw glides on
    var NEAR = 0.8, FAR = HOME.dist * 1.25, TF = Math.tan(FOV / 2), quick = false, tilted = false, vel = [0, 0], glide = false;
    function hold() { var r = Math.sqrt(go.tx * go.tx + go.tz * go.tz), m = RG * 1.5; if (r > m) { go.tx *= m / r; go.tz *= m / r; } go.ty = 0; }
    function ground(x, y, S) {   // where the line of sight through a place of the screen meets the plane of the disc
      var sp = Math.sin(S.ph), e = [S.tx + sp * Math.sin(S.th) * S.dist, Math.cos(S.ph) * S.dist, S.tz + sp * Math.cos(S.th) * S.dist];
      var f = norm([S.tx - e[0], -e[1], S.tz - e[2]]), r = norm([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      var dx = (x - S.cx * W) / (H / 2) * TF, dy = -(y - S.cy * H) / (H / 2) * TF, d = [f[0] + r[0] * dx + u[0] * dy, f[1] + r[1] * dx + u[1] * dy, f[2] + r[2] * dx + u[2] * dy];
      if (Math.abs(d[1]) < 1e-4) return null; var t = -e[1] / d[1]; if (t <= 0 || t > S.dist * 5) return null;
      return [e[0] + d[0] * t, e[2] + d[2] * t];
    }
    function tilt(d) { var u = Math.max(0, Math.min(1, Math.log(HOME.dist / d) / Math.log(HOME.dist / 1.2))); return HOME.ph + (1.2 - HOME.ph) * u * u * (3 - 2 * u); }   // closer, the view comes down among the stars
    function zoomAt(f, x, y) {
      fly = null; quick = true; glide = false;
      var nd = Math.max(NEAR, Math.min(FAR, go.dist * f)), od = go.dist; if (sel) { go.dist = nd; return; }
      var a = nd < od ? ground(x, y, go) : null; go.dist = nd; if (!tilted) go.ph = tilt(nd);
      if (a) { var b = ground(x, y, go); if (b) { go.tx += a[0] - b[0]; go.tz += a[1] - b[1]; } }
      else if (nd > od) { var k = od < HOME.dist ? Math.max(0, Math.min(1, (HOME.dist - nd) / (HOME.dist - od))) : 0; go.tx *= k; go.tz *= k; }   // and away, back to the centre by the time the whole is in view
      hold();
    }
    function pan(dx, dy) {   // by pixels of the screen, along the disc
      if (sel) return; fly = null; quick = true; var k = 2 * TF * go.dist / H, fk = k / Math.max(0.35, Math.cos(go.ph));
      go.tx += -rt[0] * dx * k + rt[2] * dy * fk; go.tz += -rt[2] * dx * k - rt[0] * dy * fk; hold();
    }
    function carry(a, x, y) { var b = a && ground(x, y, go); if (!b) return false; go.tx += a[0] - b[0]; go.tz += a[1] - b[1]; hold(); return true; }
    function home() { if (sel) select(null); saved = null; tilted = false; glide = false; go.th = HOME.th; go.ph = HOME.ph; go.dist = HOME.dist; go.tx = go.ty = go.tz = 0; flyTo(); }
    canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    canvas.addEventListener("dblclick", function (e) { if (!hot && !sel) { zoomAt(0.42, e.clientX, e.clientY); flyTo(); } });
    window.addEventListener("keydown", function (e) {
      if (listed || sel || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;
      var k = e.key;
      if (k === "+" || k === "=") zoomAt(0.75, st.cx * W, st.cy * H); else if (k === "-" || k === "_") zoomAt(1 / 0.75, st.cx * W, st.cy * H);
      else if (k === "0" || k === "Home") home(); else if (/^Arrow/.test(k) || /^[wasd]$/i.test(k)) { keys[{ w: "ArrowUp", a: "ArrowLeft", s: "ArrowDown", d: "ArrowRight" }[k.toLowerCase()] || k] = 1; e.preventDefault(); }
    });
    window.addEventListener("keyup", function (e) { delete keys[e.key]; delete keys[{ w: "ArrowUp", a: "ArrowLeft", s: "ArrowDown", d: "ArrowRight" }[(e.key || "").toLowerCase()]]; }); window.addEventListener("blur", function () { keys = {}; });
    var homeB = $("[data-uni-home]"); if (homeB) homeB.addEventListener("click", home);
    for (i = 0; i < 9; i++) { var le = document.createElement("span"); le.className = "uni__lab"; le.setAttribute("translate", "no"); namesEl.appendChild(le); labs.push({ el: le, p: null }); }
    canvas.addEventListener("pointerdown", function (e) {
      if (!still && !e.button && !sel) { pulse.x = e.clientX / W * 2 - 1; pulse.y = 1 - e.clientY / H * 2; pulse.t = 0; }
      fingers[e.pointerId] = [e.clientX, e.clientY]; var ids = Object.keys(fingers);
      if (ids.length === 2) { var f0 = fingers[ids[0]], f1 = fingers[ids[1]]; pinch = Math.hypot(f0[0] - f1[0], f0[1] - f1[1]) || 1; pang = Math.atan2(f1[1] - f0[1], f1[0] - f0[0]); pmid = [(f0[0] + f1[0]) / 2, (f0[1] + f1[1]) / 2]; drag = null; moved = 99; glide = false; return; }
      drag = { x: e.clientX, y: e.clientY, th: go.th, ph: go.ph, touch: e.pointerType !== "mouse", turn: e.button === 2 || e.button === 1 || e.shiftKey || e.ctrlKey || e.altKey, lx: e.clientX, ly: e.clientY, a: sel ? null : ground(e.clientX, e.clientY, go), t: performance.now() };
      moved = 0; fly = null; glide = false; vel[0] = vel[1] = 0; if (e.button === 1) e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* gone */ }
    });
    window.addEventListener("pointermove", function (e) {
      if (e.pointerType === "mouse") { var off = e.target.closest && e.target.closest(".uni__find,.uni__panel,.site-header"); mx = off ? -99 : e.clientX; my = off ? -99 : e.clientY; }
      if (fingers[e.pointerId]) fingers[e.pointerId] = [e.clientX, e.clientY];
      var ids = Object.keys(fingers);
      if (ids.length === 2) {   // two fingers: the place between them stays between them while they spread, close and turn
        var f0 = fingers[ids[0]], f1 = fingers[ids[1]], d = Math.hypot(f0[0] - f1[0], f0[1] - f1[1]) || 1, an = Math.atan2(f1[1] - f0[1], f1[0] - f0[0]), mxy = [(f0[0] + f1[0]) / 2, (f0[1] + f1[1]) / 2];
        if (sel) { zoomAt(pinch / d, mxy[0], mxy[1]); pinch = d; return; }
        fly = null; quick = true; var a0 = ground(pmid[0], pmid[1], go), da = an - pang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        go.dist = Math.max(NEAR, Math.min(FAR, go.dist * pinch / d)); go.th += da; if (!tilted) go.ph = tilt(go.dist);
        if (!carry(a0, mxy[0], mxy[1])) pan(mxy[0] - pmid[0], mxy[1] - pmid[1]);
        pinch = d; pang = an; pmid = mxy; return;
      }
      if (drag) {
        moved = Math.max(moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y));
        if (drag.turn) { if (moved > 5 && !sel) { quick = true; tilted = true; go.th = drag.th - (e.clientX - drag.x) * 0.005; go.ph = Math.max(0.12, Math.min(1.45, drag.ph - (e.clientY - drag.y) * 0.004)); } }
        else if (sel) { if (moved > 5) { go.th = drag.th - (e.clientX - drag.x) * 0.005; go.ph = Math.max(0.3, Math.min(1.45, drag.ph - (e.clientY - drag.y) * 0.004)); } }
        else if (moved > 5) {
          var ox = go.tx, oz = go.tz, now = performance.now(), dt = (now - drag.t) / 1000; quick = true;
          if (!carry(drag.a, e.clientX, e.clientY)) pan(e.clientX - drag.lx, e.clientY - drag.ly);
          if (dt > 0.001) { var w = Math.min(1, dt / 0.06); vel[0] += ((go.tx - ox) / dt - vel[0]) * w; vel[1] += ((go.tz - oz) / dt - vel[1]) * w; drag.t = now; }
        }
        drag.lx = e.clientX; drag.ly = e.clientY;
      }
    });
    function up(e) {
      delete fingers[e.pointerId];
      if (drag && !drag.turn && moved <= 5 && e.type === "pointerup") { var p = drag.touch ? pick(e.clientX, e.clientY, 28) : hot; if (p) select(p); else if (sel) select(null); }
      else if (drag && !drag.turn && !sel && performance.now() - drag.t < 90) { var sp = Math.sqrt(vel[0] * vel[0] + vel[1] * vel[1]), cap = go.dist * 2.5; if (sp > cap) { vel[0] *= cap / sp; vel[1] *= cap / sp; } glide = sp > go.dist * 0.05; }
      drag = null;
    }
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    document.addEventListener("pointerleave", function () { mx = my = -99; });
    canvas.addEventListener("wheel", function (e) { e.preventDefault(); zoomAt(Math.exp(Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : e.ctrlKey ? 6 : 1))) * 0.0016), e.clientX, e.clientY); }, { passive: false });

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
      if (on) { select(null); window.scrollTo(0, 0); } else { run(); }
    }
    [].forEach.call(root.querySelectorAll("[data-uni-list]"), function (b) { b.addEventListener("click", function () { setList(!listed); }); });

    // The list (phones, owner, 24 Dec 2026; every screen, owner, 28 Dec 2026): the same documents by name, by topic and
    // date, newest first, one press from the galaxy. On phones, writing in the search goes to it. The address keeps #list, so coming back from a document finds the list again.
    var flat = false, flatEl = $(".uni__flat"), rowsEl = $(".uni__rows"), dateEl = $(".uni__meta select"), flatTopic = "";
    var MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    function rows() {
      var days = +dateEl.value, t = new Date(), from = "", month = "", n = 0, box = document.createDocumentFragment();
      if (days) { t.setDate(t.getDate() - days); from = t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-" + ("0" + t.getDate()).slice(-2); }
      R.filter(function (p) { return !p.note && (!found || p.fd) && (!flatTopic || (flatTopic === "reports" ? p.r.k === "w" || p.r.k === "r" : p.g.indexOf(flatTopic) >= 0)) && p.r.d >= from; })
        .sort(function (a, b) { return a.r.d < b.r.d ? 1 : a.r.d > b.r.d ? -1 : a.i - b.i; }).forEach(function (p) {
          var d = p.r.d.split("-"), m = MONTH[+d[1] - 1] + " " + d[0], file = /\.pdf$/.test(p.r.u), h, a = document.createElement("a"), b = document.createElement("b"), s = document.createElement("span");
          if (m !== month) { month = m; h = document.createElement("h2"); h.textContent = m; box.appendChild(h); }
          a.href = file ? site + p.r.u : "../" + p.r.u; if (file) { a.target = "_blank"; a.rel = "noopener"; a.type = "application/pdf"; }
          b.textContent = p.r.t; b.setAttribute("translate", "no"); a.appendChild(b);
          [fmt(p.r.d, true), kind(p), p.r.m].filter(Boolean).forEach(function (x) { var i = document.createElement("i"); i.textContent = x; s.appendChild(i); });
          a.appendChild(s); box.appendChild(a); n++;
        });
      if (!n) { var no = document.createElement("p"); no.textContent = "No document matches"; box.appendChild(no); }
      rowsEl.textContent = ""; rowsEl.appendChild(box); rowsEl.scrollTop = 0; $(".uni__n").textContent = n + (n === 1 ? " document" : " documents");
    }
    function setFlat(on) {
      if (on === flat || !flatEl) return; flat = listed = on; root.classList.toggle("is-flat", on);
      [].forEach.call(root.querySelectorAll("[data-view]"), function (b) { b.setAttribute("aria-pressed", (b.getAttribute("data-view") === "list") === on ? "true" : "false"); });
      try { history.replaceState(history.state, "", on ? "#list" : location.pathname + location.search); } catch (e) { /* no history */ }
      if (on) { select(null); rows(); } else { if (qEl.value) { qEl.value = ""; search(); } run(); }
    }
    if (flatEl) {
      [].forEach.call(root.querySelectorAll("[data-view]"), function (b) { b.addEventListener("click", function () { setFlat(b.getAttribute("data-view") === "list"); }); });
      [].forEach.call(root.querySelectorAll("[data-topic]"), function (b) { b.addEventListener("click", function () { flatTopic = b.getAttribute("data-topic");
        [].forEach.call(root.querySelectorAll("[data-topic]"), function (c) { c.setAttribute("aria-pressed", c === b ? "true" : "false"); }); rows(); }); });
      dateEl.addEventListener("change", rows);
    }

    // ---- each frame
    var Vm = new Float32Array(16), Pm = new Float32Array(16), VPm = new Float32Array(16), eye = [0, 0, 1], rt = [1, 0, 0], upv = [0, 1, 0];
    function camera() {
      var th = st.th + swA, ph = st.ph + swB, sp = Math.sin(ph); eye = [st.tx + sp * Math.sin(th) * st.dist, st.ty + Math.cos(ph) * st.dist, st.tz + sp * Math.cos(th) * st.dist];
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
    // how many of the galaxy's points are drawn: it opens with the main ones and takes the finer ones while the frames
    // stay quick (GTOP: where taking more slowed them); a machine that cannot keep up draws fewer
    var GD = GB, GTOP = GN, GWAS = 0, slowT = 0, slowN = 0, last0 = 0, raf = 0;
    function run() { if (!GR) return; last = performance.now(); last0 = 0; slowT = slowN = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
    var ptK = 0, ptX = 0, ptY = 0, pulse = { x: 0, y: 0, t: -1 };
    var selK = 1, t0 = performance.now(), last = t0, scr = [0, 0], tipFor = null;
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
    function frame(now) {
      if (listed) return;
      var t = (now - t0) / 1000, dtm = Math.min(0.05, Math.max(0, (now - last) / 1000)), tin = Math.min(1, t / (still ? 0.01 : 2.8)), k; last = now;
      if (t > 0.4 && last0) { slowT += Math.min(100, now - last0); if (++slowN === 12) { var ms = slowT / 12; slowT = slowN = 0;
        if (GWAS && ms > 22 && ms > GWAS * 1.2) { GD = GTOP = Math.max(Math.floor(GB * 0.5), Math.floor(GD / 1.15)); GWAS = 0; }
        else if (ms > 40) { GWAS = 0; if (PRMAX > Math.max(1, Math.min(2, DPR))) { PRMAX = Math.max(1, Math.min(2, DPR)); size(); } else if (GD > GB * 0.5) GD = GTOP = Math.max(Math.floor(GB * 0.5), Math.floor(GD * 0.72)); }
        else if (ms < 36 && GD < Math.min(GTOP, GR)) { GWAS = ms; GD = Math.min(GTOP, GR, Math.floor(GD * 1.15)); } else GWAS = 0; } }
      last0 = now;
      if (sel) { go.tx = sel.w[0] * selF; go.ty = sel.w[1] * selF; go.tz = sel.w[2] * selF; }
      if (fly && !still) {
        fly.u = Math.min(1, fly.u + dtm / fly.dur); var fu = fly.u, fe = fu * fu * fu * (fu * (fu * 6 - 15) + 10);
        for (k in st) st[k] = fly.from[k] + (go[k] - fly.from[k]) * fe;
        st.dist += fly.arc * Math.sin(Math.PI * fe); if (fu >= 1) fly = null;
      } else for (k in st) st[k] += (go[k] - st[k]) * (still ? 1 : 1 - Math.exp(-dtm * (quick && !sel && k !== "cx" && k !== "cy" ? 14 : k === "dist" ? 2.4 : 3.6)));
      if (glide && !drag && !sel && !fly) { go.tx += vel[0] * dtm; go.tz += vel[1] * dtm; hold(); var dk = Math.exp(-dtm * 3.2); vel[0] *= dk; vel[1] *= dk; if (vel[0] * vel[0] + vel[1] * vel[1] < go.dist * go.dist * 0.0004) glide = false; }
      keyN = 0; if (!sel) { var kx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), ky = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
        if (kx || ky) { keyN = 1; quick = true; glide = false; var sp2 = go.dist * 0.7 * dtm; go.tx += (rt[0] * kx + rt[2] * ky) * sp2; go.tz += (rt[2] * kx - rt[0] * ky) * sp2; hold(); } }
      var nv = !sel && (go.dist < HOME.dist * 0.85 || go.dist > HOME.dist * 1.2 || go.tx * go.tx + go.tz * go.tz > 0.04 || tilted); if (nv !== nav) { nav = nv; root.classList.toggle("is-nav", nav); if (homeB) homeB.hidden = !nav; place(); }
      swK += ((still || drag || sel ? 0 : Math.max(0, Math.min(1, (go.dist - 2.5) / 4))) - swK) * Math.min(1, dtm * 1.5); swA = 0.07 * swK * Math.sin(t * 0.11); swB = 0.035 * swK * Math.sin(t * 0.16 + 1);
      mr += ((hot || sel ? 0 : 1) - mr) * Math.min(1, dtm * 6); mt += mr * dtm;   // the wave and the drift hold still while a document is in hand
      camera(); drift(mt, dtm); 
      var tt = still ? 0 : t;

      gl.clear(gl.COLOR_BUFFER_BIT);
      // the galaxy: its points, and a soft glow at the core
      gl.useProgram(galP.p); additive();
      gl.uniformMatrix4fv(galP.u.uV, false, Vm); gl.uniformMatrix4fv(galP.u.uP, false, Pm); gl.uniformMatrix3fv(galP.u.uL, false, LEANM);
      gl.uniform1f(galP.u.uT, still ? 0 : mt); gl.uniform1f(galP.u.uScale, uScale); gl.uniform1f(galP.u.uPR, PR); gl.uniform1f(galP.u.uIn, tin);
      ptK += ((mx >= 0 && !still && !sel && !(drag && moved > 5) ? 1 : 0) - ptK) * Math.min(1, dtm * 5); if (mx >= 0) { var pmx = mx / W * 2 - 1, pmy = 1 - my / H * 2, pe = ptK < 0.05 ? 1 : Math.min(1, dtm * 14); ptX += (pmx - ptX) * pe; ptY += (pmy - ptY) * pe; }
      if (pulse.t >= 0) { pulse.t += dtm / 1.5; if (pulse.t > 1) pulse.t = -1; }
      gl.uniform1f(galP.u.uAsp, W / H); gl.uniform1f(galP.u.uMK, ptK); gl.uniform2f(galP.u.uMouse, ptX, ptY); gl.uniform2f(galP.u.uPulse, pulse.x, pulse.y); gl.uniform1f(galP.u.uPT, pulse.t);
      selK += ((mind.on ? 0.3 : sel ? (go.dist < 5 ? 0.7 : 0.5) : 1) - selK) * Math.min(1, dtm * 4); gl.uniform1f(galP.u.uRot, docA); gl.uniform1f(galP.u.uK, selK); attr(galP, "aA", gAB, 4); attr(galP, "aB", gBB, 3); attr(galP, "aC", gCB, 3);
      var dn = Math.min(GD, GR), full = Math.min(2.4, 1.45 / (dn < GB ? dn / GB : 1 + 0.45 * (dn - GB) / (GN - GB)));   // seen whole, fewer points give the light of all of them
      var cl = Math.max(0, Math.min(1, (st.dist - 0.8) / 6)); var edge = Math.min(1, Math.abs(Math.cos(st.ph + swB)) / 0.62); edge = 0.42 + 0.58 * edge * edge * (3 - 2 * edge);   // seen edge on, its stars pile up along the line of sight: less light, so the colour holds
      gl.uniform1f(galP.u.uGlow, (1.3 - 0.3 * cl) * 0.88 * (W < 900 ? 1.5 : 1) * edge * (1 + (full - 1) * cl)); gl.drawArrays(gl.POINTS, 0, dn);
      gl.useProgram(glowP.p);
      gl.uniformMatrix4fv(glowP.u.uVP, false, VPm); gl.uniform3fv(glowP.u.uR, rt); gl.uniform3fv(glowP.u.uU, upv); gl.uniform1f(glowP.u.uSize, 5.2 * Math.pow(Math.min(1, st.dist / HOME.dist), 0.7)); gl.uniform1f(glowP.u.uK, tin * (0.55 + 0.45 * selK) * (0.6 + 0.4 * Math.min(1, st.dist / 5)));
      attr(glowP, "a", quad, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(pointP.p);
      gl.uniformMatrix4fv(pointP.u.uV, false, Vm); gl.uniformMatrix4fv(pointP.u.uP, false, Pm); gl.uniformMatrix4fv(pointP.u.uM, false, ID);
      gl.uniform1f(pointP.u.uTime, tt); gl.uniform1f(pointP.u.uScale, uScale); gl.uniform1f(pointP.u.uIn, tin); gl.uniform1f(pointP.u.uPR, PR); gl.uniform1f(pointP.u.uMin, W < 900 ? 0.95 : 1.7);
      // where every document is on the screen, and the one under the pointer
      R.forEach(function (p) { p.vis = project(p.w, scr); p.sx = scr[0]; p.sy = scr[1]; });
      var best = (drag && moved > 5) || mx < 0 || fly ? null : pick(mx, my, 18);
      if (!best && hot && hot.vis && mx >= 0 && !(drag && moved > 5) && (hot.sx - mx) * (hot.sx - mx) + (hot.sy - my) * (hot.sy - my) < 900) best = hot;   // it keeps hold a little further out than it takes hold
      if (best !== hot) { hot = best; setDim(); canvas.style.cursor = hot ? "pointer" : ""; }
      var show = sel || hot || aim; if (show && !show.near) show = null;
      // its lines and the documents
      gl.useProgram(lineP.p); additive(); gl.uniformMatrix4fv(lineP.u.uVP, false, VPm);
      gl.uniform1f(lineP.u.uK, (W < 900 ? 0.07 : 0.13) * tin * (sel ? 0.4 : 1) * (mind.on ? 0 : 1)); attr(lineP, "aPos", webB, 3); attr(lineP, "aA", onesB, 1); gl.drawArrays(gl.LINES, 0, webN);
      if (mind.on && mindN) { for (var ml = 0; ml < mindN; ml++) mindA.set(mind.pairs[ml].w, ml * 3);
        gl.bindBuffer(gl.ARRAY_BUFFER, mindB2); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mindA.subarray(0, mindN * 3));
        gl.uniform1f(lineP.u.uK, 0.7 * tin); attr(lineP, "aPos", mindB2, 3); attr(lineP, "aA", mindOB, 1); gl.drawArrays(gl.LINES, 0, mindN); }
      if (show) { hotA.fill(0); show.near.slice(0, 4).forEach(function (b, n) { hotA.set(show.w, n * 6); hotA.set(b.w, n * 6 + 3); });
        gl.bindBuffer(gl.ARRAY_BUFFER, hotB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hotA);
        gl.uniform1f(lineP.u.uK, 0.5); attr(lineP, "aPos", hotB, 3); attr(lineP, "aA", onesB, 1); gl.drawArrays(gl.LINES, 0, 8); }
      gl.useProgram(pointP.p); drawCloud(stars);

      if (hot && hot !== sel) {
        tip.style.transform = "translate(" + Math.round(hot.sx) + "px," + Math.round(Math.max(96, Math.min(H - 90, hot.sy))) + "px)"; tip.classList.toggle("is-left", hot.sx > W * (sel && W > 900 ? 0.38 : 0.6));
        if (tipFor !== hot) { tipFor = hot; tip.querySelector("b").textContent = hot.r.t; tip.querySelector("em").textContent = (hot.note ? "Your note" : tags(hot) || kind(hot)) + " · " + fmt(hot.r.d); }
        tip.classList.add("is-on");
      } else tip.classList.remove("is-on");
      if (show && show.vis) { ring.style.transform = "translate(" + show.sx + "px," + show.sy + "px)"; ring.classList.add("is-on"); } else ring.classList.remove("is-on");
      // close in, the nearest documents carry their titles
      if (++labT % 8 === 0) {
        var cand = [], used = [];
        if (!sel && st.dist < 4.6) R.forEach(function (p) { if (p.vis && p !== hot && stars.dim[p.i] > 0.2 && p.sx > 30 && p.sx < W - 200 && p.sy > 90 && p.sy < H - 110) { p.ed = (p.sx - W * 0.45) * (p.sx - W * 0.45) + (p.sy - H * 0.5) * (p.sy - H * 0.5) * 2.2 - p.size * 9e5; cand.push(p); } });
        cand.sort(function (a, b) { return a.ed - b.ed; });
        var keep = []; cand.some(function (p) { if (!keep.some(function (q) { return Math.abs(q.sx - p.sx) < 230 && Math.abs(q.sy - p.sy) < 26; })) keep.push(p); return keep.length >= labs.length; });
        labs.forEach(function (l) { if (l.p && keep.indexOf(l.p) < 0) { l.p = null; l.el.classList.remove("is-on"); } else if (l.p) used.push(l.p); });
        keep.forEach(function (p) { if (used.indexOf(p) >= 0) return; var l = labs.filter(function (x) { return !x.p; })[0]; if (l) { l.p = p; l.el.textContent = p.r.t; l.el.classList.add("is-on"); } });
      }
      labs.forEach(function (l) { if (l.p) { if (l.p === hot || !l.p.vis || l.p.sy > H - 100 || l.p.sy < 84 || l.p.sx < 24 || l.p.sx > W - 120 || (hot && Math.abs(l.p.sy - hot.sy - 20) < 70 && (tip.classList.contains("is-left") ? l.p.sx < hot.sx + 20 && l.p.sx > hot.sx - 560 : l.p.sx > hot.sx - 250 && l.p.sx < hot.sx + 330))) l.el.classList.remove("is-on"); else { l.el.classList.add("is-on"); l.el.style.transform = "translate(" + Math.round(l.p.sx + 12) + "px," + Math.round(l.p.sy - 9) + "px)"; } } });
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
      raf = requestAnimationFrame(frame);
    }
    root.classList.add("is-live"); document.documentElement.classList.add("uni-on"); window.scrollTo(0, 0);
    root.setAttribute("data-ready", "");
    if (location.hash === "#list") setFlat(true);
    pictured.then(build).catch(function (e) { if (window.console) console.error(e); if (!GR) unlit(); });
  }

  start(JSON.parse(document.getElementById("uni-data").textContent));
})();
