/* Andra Markets: the Research Library as a universe (research/; owner-approved mock, 14 Dec 2026).
   A black hole in the centre and, around it, every document the site holds as a point of light: the library's
   reports, the filings read by the Filing Analyzer and the close notes, gathered in nine regions (the six topics
   of the reports, company filings, fund holdings and daily notes). A document sits between the regions it belongs
   to; thin lines tie it to its nearest relatives; a few bodies orbit the whole, each with its trail. Drag to turn,
   wheel or pinch to come closer, press a point to read what it is and open it.
   Drawn with WebGL and no library: the hole is one shader that bends each ray of sight round it through a thin
   disc of hot matter; the points, the lines and the trails add their light on top, so the site's sky shows through.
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

  fetch(site + "research/universe.json").then(function (r) { return r.json(); }).then(start).catch(function () { /* the list stays */ });

  function start(D) {
    var N = D.length; if (N < 3) return;
    var seed = 4242;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function gauss() { var u = 0; for (var i = 0; i < 6; i++) u += rnd(); return (u - 3) / 0.71; }
    function norm(v) { var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
    function dist2(a, b) { var x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return x * x + y * y + z * z; }
    function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

    // ---- the regions and where each document sits
    var DIRS = [[-0.82, 0.42, 0.38], [-0.3, -0.5, 0.82], [0.25, 0.72, 0.64], [0.3, 0.6, -0.74], [-0.72, 0.3, -0.62], [-0.78, -0.55, 0.1], [0.92, -0.05, 0.38], [0.7, -0.68, -0.2], [0.72, 0.62, -0.3]];
    var C = {}, CL = [];
    GROUPS.forEach(function (g, i) {
      var c = { k: g[0], name: g[1], unit: g[2], dir: norm(DIRS[i % DIRS.length]), n: D.filter(function (r) { return r.g.indexOf(g[0]) >= 0; }).length };
      if (c.n) { C[c.k] = c; CL.push(c); }
    });
    var R = D.map(function (r, i) {
      var g = r.g.filter(function (k) { return C[k]; }), dir = [0, 0, 0];
      g.forEach(function (k, j) { var w = 0.6 + rnd() + (j ? 0 : 0.4), d = C[k].dir; dir[0] += d[0] * w; dir[1] += d[1] * w; dir[2] += d[2] * w; });
      if (dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2] < 0.05) dir = [gauss(), gauss(), gauss()];
      var spread = g.length > 1 ? 0.2 : 0.18 + Math.min(1, (g[0] ? C[g[0]].n : 60) / 110) * 0.34;
      dir = norm(dir); dir = norm([dir[0] + gauss() * spread, dir[1] + gauss() * spread, dir[2] + gauss() * spread]);
      var rad = 1.75 + Math.pow(rnd(), 0.8), w = r.k === "w" ? 2 : r.k === "r" ? 1 : 0, y = 1 - i / (N - 1);
      return { r: r, i: i, g: g, w: w, pos: [dir[0] * rad, dir[1] * rad, dir[2] * rad], sx: 0, sy: 0, vis: false, near: [],
        size: [0.085, 0.11, 0.15][w] * (0.72 + y * 0.45), bright: (w ? 0.75 : 0.55) + y * y * 0.6, col: mixc([0.97, 0.98, 1], [0.74, 0.82, 1], Math.min(1, (1 - y) * 1.2)), phase: rnd() * 6.283 };
    });
    R.forEach(function (a) {   // its four nearest relatives: same region, the same company first
      var l = [];
      R.forEach(function (b) { if (b !== a && b.g.some(function (k) { return a.g.indexOf(k) >= 0; })) l.push([dist2(a.pos, b.pos) - (a.r.x && a.r.x === b.r.x ? 9 : 0), b]); });
      l.sort(function (p, q) { return p[0] - q[0]; }); a.near = l.slice(0, 4).map(function (p) { return p[1]; });
    });
    CL.forEach(function (c) {   // a region's name sits just beyond the middle of the documents that are only its own
      var s = [0, 0, 0], n = 0; R.forEach(function (p) { if (p.g.length === 1 && p.g[0] === c.k) { s[0] += p.pos[0]; s[1] += p.pos[1]; s[2] += p.pos[2]; n++; } });
      if (!n) { s = [c.dir[0] * 2.3, c.dir[1] * 2.3, c.dir[2] * 2.3]; n = 1; }
      c.pos = [s[0] / n * 1.16, s[1] / n * 1.16, s[2] / n * 1.16]; c.x = c.y = 0;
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

    // the black hole: each ray of sight bent by its gravity, through a thin disc of hot matter
    var BH = 0.125, HSIZE = BH * 38;
    var holeP = program(
      "attribute vec2 a; uniform vec3 uR, uU; uniform mat4 uVP; uniform float uSize; varying vec3 vW; void main(){ vW = (uR * a.x + uU * a.y) * uSize; gl_Position = uVP * vec4(vW, 1.); }",
      ["precision highp float; varying vec3 vW; uniform vec3 uCam; uniform float uS, uT, uIn; uniform mat3 uTilt;",
        "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
        // value noise that closes on itself every `per` steps of y, so the disc has no seam where its angle wraps
        "float pn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float y0 = mod(i.y, per), y1 = mod(i.y + 1., per);",
        "  return mix(mix(hash(vec2(i.x, y0)), hash(vec2(i.x + 1., y0)), f.x), mix(hash(vec2(i.x, y1)), hash(vec2(i.x + 1., y1)), f.x), f.y); }",
        "float streak(float rr, float ang, float t){ float u = fract((ang + t * 2.2 / pow(rr, 1.5)) / 6.2831853);",
        "  return .5 + .9 * pn(vec2(rr * 4.5, u * 34.), 34.) * (.4 + pn(vec2(rr * 1.3 + 7., u * 13.), 13.)); }",
        "void main(){",
        "  vec3 ro = uTilt * (uCam / uS), rd = uTilt * normalize(vW - uCam);",
        "  float b = dot(ro, rd), c = dot(ro, ro) - 324.; float disc0 = b * b - c; if (disc0 < 0.) discard;",
        "  vec3 p = ro + rd * (-b - sqrt(disc0)), v = rd; vec3 h = cross(p, v); float h2 = dot(h, h);",
        "  vec3 col = vec3(0.); float a = 0., minR = 99.;",
        // the matter turns faster the nearer it is, which would wind the pattern ever tighter: two copies, half a
        // cycle apart, each fading out as it winds and back in unwound
        "  float ph = fract(uT / 46.), w2 = abs(ph * 2. - 1.), t1 = ph * 46., t2 = fract(ph + .5) * 46.;",
        "  for (int i = 0; i < 110; i++) {",
        "    float r = length(p); minR = min(minR, r);",
        "    if (r < 1.) { a = 1.; break; }",
        "    float dt = clamp(r * .11, .03, .9);",
        "    v += -1.5 * h2 * p / pow(r, 5.) * dt; vec3 q = p + v * dt;",
        "    if (p.y * q.y < 0.) { float f = p.y / (p.y - q.y); vec3 x = mix(p, q, f); float rr = length(x.xz);",
        "      if (rr > 2.5 && rr < 15.) { float ang = atan(x.z, x.x);",
        "        float rings = .5 + .55 * pn(vec2(rr * 2.3, .5), 64.) + .3 * pn(vec2(rr * 6.1, 3.5), 64.);",
        "        float st = mix(streak(rr, ang, t1), streak(rr, ang + 2.4, t2), w2);",
        "        float I = pow(2.5 / rr, 1.75) * rings * st * smoothstep(2.5, 2.9, rr) * smoothstep(15., 7., rr);",
        "        float dop = 1. + .38 * dot(normalize(vec3(-x.z, 0., x.x)), -v);",
        "        I *= dop * dop * 4.4; vec3 dc = mix(vec3(1., .5, .2), vec3(1., .9, .72), clamp(I * .6, 0., 1.)) * I;",
        "        float da = clamp(I * 1.2, 0., .9); col += (1. - a) * dc; a += (1. - a) * da; } }",
        "    p = q; if (r > 18.5 && dot(p, v) > 0.) break; if (a > .98) break;",
        "  }",
        "  col += vec3(1., .8, .58) * (exp(-(minR - 1.5) * 2.3) * .3 * step(1., minR) + exp(-max(minR - 1.5, 0.) * .42) * .06);",
        "  col = 1. - exp(-col * 1.5);",
        "  float vis = max(a, max(col.r, max(col.g, col.b)));",
        "  gl_FragColor = vec4(col * uIn, clamp(vis, 0., 1.) * uIn); }"].join("\n"));
    // a point of light: a small hard core and a faint halo, never smaller than a couple of pixels; one behind the
    // hole's shadow is not seen
    var pointP = program(
      ["attribute vec3 aPos, aColor; attribute float aSize, aBright, aPhase, aDim; uniform mat4 uV, uP; uniform float uTime, uScale, uIn, uPR; varying vec3 vC; varying float vA, vS;",
        "void main(){ vec4 mv = uV * vec4(aPos, 1.); float tw = .9 + .1 * sin(uTime * 1.6 + aPhase) * sin(uTime * .53 + aPhase * 1.9);",
        "  float born = smoothstep(0., 1., uIn * 2.3 - aPhase * .2);",
        "  vec3 o = (uV * vec4(0., 0., 0., 1.)).xyz, d = normalize(mv.xyz); float t = dot(o, d), hid = t < length(mv.xyz) ? smoothstep(.3, .44, length(o - d * t)) : 1.;",
        "  float s = aSize * uScale / -mv.z; gl_PointSize = max(s, 2.2 * uPR); vS = gl_PointSize / uPR;",
        "  vA = aBright * tw * aDim * born * hid * min(1., s / (2.2 * uPR)); vC = aColor; gl_Position = uP * mv; }"].join("\n"),
      ["precision highp float; varying vec3 vC; varying float vA, vS;",
        "void main(){ vec2 p = (gl_PointCoord - .5) * 2.; float d = length(p); if (d > 1.) discard; float px = d * vS * .5, cr = .75 + vS * .07;",
        "  float core = exp(-px * px / (cr * cr)) * 1.7, halo = exp(-d * 5.) * .3 * (1. - d);",
        "  float a = (core + halo) * vA; gl_FragColor = vec4(mix(vC, vec3(1.), clamp(core * .7, 0., 1.)) * a, 0.); }"].join("\n"));
    var lineP = program(
      "attribute vec3 aPos; attribute float aA; uniform mat4 uVP; varying float vA; void main(){ vA = aA; gl_Position = uVP * vec4(aPos, 1.); }",
      "precision highp float; varying float vA; uniform float uK; void main(){ gl_FragColor = vec4(vec3(vA * uK), 0.); }");
    if (!holeP || !pointP || !lineP) return;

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

    // the hole's lean, and fine matter falling round it in the same plane
    var cx = Math.cos(0.05), sx = Math.sin(0.05), cz = Math.cos(-0.12), sz = Math.sin(-0.12);
    var TILT = [cz, -sz, 0, cx * sz, cx * cz, -sx, sx * sz, sx * cz, cx];   // rows of the lean = columns of its inverse
    function lean(v) { return [TILT[0] * v[0] + TILT[1] * v[1] + TILT[2] * v[2], TILT[3] * v[0] + TILT[4] * v[1] + TILT[5] * v[2], TILT[6] * v[0] + TILT[7] * v[1] + TILT[8] * v[2]]; }
    var WARM = [1, 0.9, 0.76], WHITE = [0.97, 0.98, 1], dustL = [];
    for (var i = 0; i < 2600; i++) {
      var rad = 0.6 + Math.pow(rnd(), 1.7), th = rnd() * 6.283 + rad * 3.2, band = 0.5 + 0.5 * Math.sin(rad * 46);
      dustL.push({ pos: lean([Math.cos(th) * rad, gauss() * 0.012 * (1 + rad * 2), Math.sin(th) * rad]), size: 0.007 + rnd() * 0.008, bright: (0.1 + rnd() * 0.3) * (0.35 + band * 0.65) * (1.5 - rad), col: mixc(WARM, WHITE, Math.min(1, rad)) });
    }
    var dust = cloud(dustL), stars = cloud(R);

    // the web between related documents, and the lines of the one in hand
    var seen = {}, seg = [];
    R.forEach(function (a) { a.near.slice(0, a.w ? 2 : 1).forEach(function (b) { var k = Math.min(a.i, b.i) + "-" + Math.max(a.i, b.i); if (!seen[k] && dist2(a.pos, b.pos) < 0.62 * 0.62) { seen[k] = 1; seg.push(a.pos[0], a.pos[1], a.pos[2], b.pos[0], b.pos[1], b.pos[2]); } }); });
    var webN = seg.length / 3, webB = buffer(new Float32Array(seg)), ones = new Float32Array(Math.max(webN, 8)); for (i = 0; i < ones.length; i++) ones[i] = 1;
    var onesB = buffer(ones), hotA = new Float32Array(24), hotB = buffer(hotA, true);

    // bodies in orbit, each with its trail
    var K = 44, comets = [], trailA = new Float32Array(9 * K * 3), alphaA = new Float32Array(9 * K), headL = [];
    for (i = 0; i < 9; i++) {
      var a1 = rnd() * 3.14, a2 = rnd() * 3.14, a3 = rnd() * 3.14, c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2), c3 = Math.cos(a3), s3 = Math.sin(a3);
      comets.push({ rad: 3.1 + rnd() * 1.5, span: 0.35 + rnd() * 0.5, ang: rnd() * 6.283, sp: (0.05 + rnd() * 0.06) * (rnd() < 0.5 ? -1 : 1),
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
    var HOME = { th: 0.5, ph: 1.455, dist: 10.6, cx: 0.5, cy: 0.585 };
    var st = { th: -0.4, ph: 1.15, dist: 17, tx: 0, ty: 0, tz: 0, cx: 0.5, cy: 0.56 }, go = { th: HOME.th, ph: HOME.ph, dist: HOME.dist, tx: 0, ty: 0, tz: 0, cx: HOME.cx, cy: HOME.cy };
    var FOV = 36 * Math.PI / 180, uScale = 1;
    function size() {
      W = window.innerWidth; H = window.innerHeight; var w = Math.round(W * PR), h = Math.round(H * PR);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); uScale = h / (2 * Math.tan(FOV / 2));
      HOME.dist = W < 900 ? 14.5 : 10.6; HOME.cy = W < 900 ? 0.5 : 0.585; if (!sel) { go.dist = HOME.dist; go.cy = HOME.cy; }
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
        go.tx = p.pos[0] * 0.8; go.ty = p.pos[1] * 0.8; go.tz = p.pos[2] * 0.8; go.dist = W > 900 ? 7.2 : 9.5; go.cx = W > 900 ? 0.36 : 0.5; go.cy = W > 900 ? 0.52 : 0.3;
        go.th = Math.atan2(p.pos[0], p.pos[2]) + 0.5; go.ph = 1.32;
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
    var t0 = performance.now(), last = t0, scr = [0, 0], tipFor = null;
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0);
    function frame(now) {
      if (listed) return;
      var t = (now - t0) / 1000, dtm = Math.min(0.05, Math.max(0, (now - last) / 1000)), tin = Math.min(1, t / (still ? 0.01 : 2.8)), k; last = now;
      if (!drag && !sel && !hot && !topic && !still) go.th += dtm * 0.035;
      for (k in st) st[k] += (go[k] - st[k]) * (still ? 1 : 1 - Math.exp(-dtm * (k === "dist" ? 2.4 : 3.6)));
      camera(); if (!still) orbit(dtm); else if (t < 1) orbit(0);
      var tt = still ? 0 : t;

      gl.clear(gl.COLOR_BUFFER_BIT);
      // dust and the web, under the hole
      gl.useProgram(pointP.p); additive();
      gl.uniformMatrix4fv(pointP.u.uV, false, Vm); gl.uniformMatrix4fv(pointP.u.uP, false, Pm); gl.uniform1f(pointP.u.uTime, tt); gl.uniform1f(pointP.u.uScale, uScale); gl.uniform1f(pointP.u.uIn, tin); gl.uniform1f(pointP.u.uPR, PR);
      drawCloud(dust);
      gl.useProgram(lineP.p); gl.uniformMatrix4fv(lineP.u.uVP, false, VPm);
      gl.uniform1f(lineP.u.uK, 0.15 * tin * (topic || sel ? 0.35 : 1)); attr(lineP, "aPos", webB, 3); attr(lineP, "aA", onesB, 1); gl.drawArrays(gl.LINES, 0, webN);
      // the hole: its shadow hides what is behind it
      gl.useProgram(holeP.p); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(holeP.u.uVP, false, VPm); gl.uniform3fv(holeP.u.uR, rt); gl.uniform3fv(holeP.u.uU, upv); gl.uniform3fv(holeP.u.uCam, eye);
      gl.uniform1f(holeP.u.uSize, HSIZE); gl.uniform1f(holeP.u.uS, BH); gl.uniform1f(holeP.u.uT, tt); gl.uniform1f(holeP.u.uIn, tin); gl.uniformMatrix3fv(holeP.u.uTilt, false, TILT);
      attr(holeP, "a", quad, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      // where every document is on the screen, and the one under the pointer
      R.forEach(function (p) { p.vis = project(p.pos, scr); p.sx = scr[0]; p.sy = scr[1]; });
      var best = (drag && moved > 5) || mx < 0 ? null : pick(mx, my, 18);
      if (best !== hot) { hot = best; setDim(); canvas.style.cursor = hot ? "pointer" : ""; }
      var show = sel || hot;
      // its lines, the documents, the orbits
      gl.useProgram(lineP.p); additive();
      if (show) { hotA.fill(0); show.near.forEach(function (b, n) { hotA.set(show.pos, n * 6); hotA.set(b.pos, n * 6 + 3); });
        gl.bindBuffer(gl.ARRAY_BUFFER, hotB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hotA);
        gl.uniform1f(lineP.u.uK, 0.5); attr(lineP, "aPos", hotB, 3); attr(lineP, "aA", onesB, 1); gl.drawArrays(gl.LINES, 0, 8); }
      gl.uniform1f(lineP.u.uK, 0.55 * tin * (sel ? 0.4 : 1)); attr(lineP, "aPos", trailB, 3); attr(lineP, "aA", alphaB, 1);
      for (k = 0; k < comets.length; k++) gl.drawArrays(gl.LINE_STRIP, k * K, K);
      gl.useProgram(pointP.p); drawCloud(stars); drawCloud(heads);

      if (hot && hot !== sel) {
        tip.style.transform = "translate(" + Math.round(hot.sx) + "px," + Math.round(Math.max(96, Math.min(H - 90, hot.sy))) + "px)"; tip.classList.toggle("is-left", hot.sx > W * 0.6);
        if (tipFor !== hot) { tipFor = hot; tip.querySelector("b").textContent = hot.r.t; tip.querySelector("em").textContent = (hot.w ? tags(hot) : kind(hot)) + " · " + fmt(hot.r.d); }
        tip.classList.add("is-on");
      } else tip.classList.remove("is-on");
      if (show && show.vis) { ring.style.transform = "translate(" + show.sx + "px," + show.sy + "px)"; ring.classList.add("is-on"); } else ring.classList.remove("is-on");
      // the names of the regions: nearer ones brighter, and none on top of another
      CL.forEach(function (c) { c.on = project(c.pos, scr); c.x = scr[0]; c.y = scr[1]; c.d = Math.sqrt(dist2(eye, c.pos)); });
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
    if (C[location.hash.slice(1)]) setPin(location.hash.slice(1)); else setDim();
    requestAnimationFrame(frame);
  }
})();
