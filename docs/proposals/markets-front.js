/* Mock: the Markets front. Jupiter as the Tools front draws Mars, mirrored; and a price line in light. */
(function () {
  "use strict";
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  (function mars() {
    var cv = document.querySelector(".mf__planet"); if (!cv) return;
    var gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, [
      "precision highp float; uniform sampler2D map; uniform vec3 c; uniform float rot;",   // c: centre x, y and radius, in device pixels
      "const vec3 L = vec3(-.8386, .1048, -.5451); const float PI = 3.14159265;",
      "vec3 lin(vec3 v){ return mix(v / 12.92, pow((v + .055) / 1.055, vec3(2.4)), step(.04045, v)); }",
      "vec3 enc(vec3 v){ v = clamp(v, 0., 1.); return mix(v * 12.92, 1.055 * pow(v, vec3(1. / 2.4)) - .055, step(.0031308, v)); }",
      "void main(){ vec2 p = (gl_FragCoord.xy - c.xy) / c.z; float d = length(p), px = 1.5 / c.z;",
      " if (d < 1.) { vec3 N = vec3(p, sqrt(1. - d * d)); float l = dot(N, L), lit = smoothstep(-.1, .25, l);",
      "  float cx = cos(.75), sx = sin(.75); vec3 o = vec3(N.x, N.y * cx + N.z * sx, N.z * cx - N.y * sx);",   // the planet's tilt, undone
      "  float cy = cos(rot), sy = sin(rot); o = vec3(o.x * cy - o.z * sy, o.y, o.z * cy + o.x * sy);",       // and its turn
      "  vec2 uv = vec2(fract(atan(o.z, -o.x) / (2. * PI)), 1. - acos(clamp(o.y, -1., 1.)) / PI);",
      "  vec3 col = lin(texture2D(map, uv).rgb) * (.006 + 1.25 * smoothstep(-.02, .7, l));",
      "  col += vec3(.9, .8, .7) * pow(1. - N.z, 4.) * lit * .2;",
      "  gl_FragColor = vec4(enc(col), 1.) * smoothstep(1., 1. - px, d); }",
      " else { float q = d / 1.02; if (q >= 1.) { gl_FragColor = vec4(0.); return; }",                        // the thin air at the edge
      "  float z = sqrt(1. - q * q), g = pow(clamp(z / .2, 0., 1.), 3.5) * .3 * smoothstep(-.2, .3, dot(vec3(p / 1.02, z), L));",
      "  vec3 a = enc(vec3(.85, .8, .75) * g) * g; gl_FragColor = vec4(a, max(a.r, a.g)); } }"
    ].join("\n")));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    var uc = gl.getUniformLocation(pr, "c"), ur = gl.getUniformLocation(pr, "rot"), ready = false, seen = true, raf = 0, t0 = performance.now(), last = 0;
    function size() {
      var r = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      cv.width = Math.round(w * r); cv.height = Math.round(h * r); gl.viewport(0, 0, cv.width, cv.height);
      var wide = w > h, rad = wide ? h * 0.8 : w * 0.8;                      // a little under a third of a wide screen
      gl.uniform3f(uc, (wide ? w * 0.92 : w * 0.98) * r, (wide ? -h * 0.42 : -rad * 0.42) * r, rad * r);
    }
    function draw(t) { gl.uniform1f(ur, 1.2 + (still ? 0 : (t - t0) / 1000 * 0.012)); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    function frame(t) { raf = 0; if (!ready || !seen) return; if (t - last > 60) { last = t; draw(t); } if (!still) raf = requestAnimationFrame(frame); }
    function go() { if (!raf) raf = requestAnimationFrame(frame); }
    var img = new Image();
    img.onload = function () {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = true; size(); last = 0; draw(performance.now()); cv.classList.add("is-on"); go();
    };
    img.src = cv.getAttribute("data-tex");
    addEventListener("resize", function () { if (ready) { size(); draw(performance.now()); } });
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) go(); }).observe(cv);
  })();

  (function line() {
    var c = document.querySelector(".mf__line"); if (!c) return;
    var seed = 23; function rnd() { return (seed = (seed * 16807) % 2147483647) / 2147483647; }
    function gauss() { return (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; }
    var N = 220, v = [0], i, lo = 0, hi = 0;                                   // a walk with a drift and one fall in it
    for (i = 1; i < N; i++) { var d = 0.022 + gauss() * 0.075; if (i > 96 && i < 116) d -= 0.11; v.push(v[i - 1] + d); lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
    function draw() {
      var r = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;
      c.width = w * r; c.height = h * r; var g = c.getContext("2d"); g.scale(r, r); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
      function X(k) { return w * (0.06 + 0.8 * k / (N - 1)); } function Y(k) { return h * (0.86 - 0.7 * (v[k] - lo) / (hi - lo)); }
      var ex = X(N - 1), ey = Y(N - 1);
      [[0.3, 0.30], [0.13, 0.30]].forEach(function (a) { var gr = g.createRadialGradient(ex, ey, 0, ex, ey, Math.min(w * a[0], w - ex - 2, ey - 2) );
        gr.addColorStop(0, "rgba(170,190,255," + a[1] + ")"); gr.addColorStop(0.45, "rgba(140,160,255," + a[1] * 0.3 + ")"); gr.addColorStop(1, "rgba(120,140,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      for (i = 0; i < 1800; i++) { var k = Math.floor(rnd() * N), dep = -Math.log(1 - rnd()) * 0.09, q = rnd(), f = Math.pow(k / N, 1.5);   // dust under the line
        g.fillStyle = "rgba(225,232,255," + (0.08 + 0.5 * q * Math.exp(-dep * 9)) * f + ")"; g.beginPath(); g.arc(X(k), Y(k) + dep * h, 0.5 + q * Math.exp(-dep * 9), 0, 7); g.fill(); }
      [[14, 44, 0.10], [5, 20, 0.34], [1.8, 8, 1]].forEach(function (s) {
        g.beginPath(); for (i = 0; i < N; i++) g[i ? "lineTo" : "moveTo"](X(i), Y(i));
        var gr = g.createLinearGradient(X(0), 0, ex, 0); gr.addColorStop(0, "rgba(200,212,255,0)"); gr.addColorStop(0.55, "rgba(235,240,255," + s[2] * 0.7 + ")"); gr.addColorStop(1, "rgba(255,255,255," + s[2] + ")");
        g.strokeStyle = gr; g.lineWidth = s[0]; g.lineJoin = g.lineCap = "round"; g.shadowColor = "rgba(170,190,255,.9)"; g.shadowBlur = s[1]; g.stroke(); });
      g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff"; for (i = 0; i < 3; i++) { g.beginPath(); g.arc(ex, ey, 3.2, 0, 7); g.fill(); }
    }
    draw(); addEventListener("resize", draw);
  })();
})();
