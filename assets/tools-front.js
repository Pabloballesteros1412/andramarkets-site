/* Andra Markets: the Tools front (tools-map/; owner-approved mock, 10 Dec 2026). Mars rising from the
   bottom left corner, lit from the right and turning very slowly: one WebGL shader casts each pixel
   at the sphere and reads the planet's map (Solar System Scope, CC BY 4.0, from NASA imagery; credited
   in Sources). Between the Lab and Simulators, on wide screens only, the efficient frontier in light:
   a cloud of portfolios (risk across, return up) and the edge none of them passes, on a 2D canvas.
   With no WebGL the planet's canvas stays empty and the page is its two lists. */
(function () {
  "use strict";
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  (function mars() {
    var cv = document.querySelector(".ts__planet"); if (!cv) return;
    var gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, [
      "precision highp float; uniform sampler2D map; uniform vec3 c; uniform float rot;",   // c: centre x, y and radius, in device pixels
      "const vec3 L = vec3(.8386, -.1048, -.5451); const float PI = 3.14159265;",
      "vec3 lin(vec3 v){ return mix(v / 12.92, pow((v + .055) / 1.055, vec3(2.4)), step(.04045, v)); }",
      "vec3 enc(vec3 v){ v = clamp(v, 0., 1.); return mix(v * 12.92, 1.055 * pow(v, vec3(1. / 2.4)) - .055, step(.0031308, v)); }",
      "void main(){ vec2 p = (gl_FragCoord.xy - c.xy) / c.z; float d = length(p), px = 1.5 / c.z;",
      " if (d < 1.) { vec3 N = vec3(p, sqrt(1. - d * d)); float l = dot(N, L), lit = smoothstep(-.1, .25, l);",
      "  float cx = cos(.3), sx = sin(.3); vec3 o = vec3(N.x, N.y * cx + N.z * sx, N.z * cx - N.y * sx);",   // the planet's tilt, undone
      "  float cy = cos(rot), sy = sin(rot); o = vec3(o.x * cy - o.z * sy, o.y, o.z * cy + o.x * sy);",       // and its turn
      "  vec2 uv = vec2(fract(atan(o.z, -o.x) / (2. * PI)), 1. - acos(clamp(o.y, -1., 1.)) / PI);",
      "  vec3 col = lin(texture2D(map, uv).rgb) * (.006 + 1.25 * smoothstep(-.02, .7, l));",
      "  col += vec3(.95, .62, .42) * pow(1. - N.z, 4.) * lit * .35;",
      "  gl_FragColor = vec4(enc(col), 1.) * smoothstep(1., 1. - px, d); }",
      " else { float q = d / 1.02; if (q >= 1.) { gl_FragColor = vec4(0.); return; }",                        // the thin air at the edge
      "  float z = sqrt(1. - q * q), g = pow(clamp(z / .2, 0., 1.), 3.5) * .3 * smoothstep(-.2, .3, dot(vec3(p / 1.02, z), L));",
      "  vec3 a = enc(vec3(.9, .6, .45) * g) * g; gl_FragColor = vec4(a, max(a.r, a.g)); } }"
    ].join("\n")));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    var uc = gl.getUniformLocation(pr, "c"), ur = gl.getUniformLocation(pr, "rot"), ready = false, seen = true, raf = 0, t0 = performance.now(), last = 0;
    function size() {
      var r = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      cv.width = Math.round(w * r); cv.height = Math.round(h * r); gl.viewport(0, 0, cv.width, cv.height);
      var wide = w > h, rad = wide ? h * 0.74 : w * 0.88;                      // a little under a third of a wide screen
      gl.uniform3f(uc, (wide ? w * 0.06 : w * 0.02) * r, (wide ? -h * 0.2 : -rad * 0.3) * r, rad * r);
    }
    function draw(t) { gl.uniform1f(ur, 1.2 + (still ? 0 : (t - t0) / 1000 * 0.004)); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); }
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

  (function frontier() {
    var c = document.querySelector(".ts__fr"); if (!c) return;
    var seed = 7; function rnd() { return (seed = (seed * 16807) % 2147483647) / 2147483647; }
    var s0 = 0.16, k = 1.5, pts = [], i;                                       // m: return, about the least risky portfolio
    function sig(m) { return Math.sqrt(s0 * s0 + k * m * m); }
    for (i = 0; i < 2600; i++) { var m = (rnd() - 0.5) * 1.16, d = -Math.log(1 - rnd()) * 0.11; pts.push([sig(m) + d * (1 + rnd() * 0.6), m + (rnd() - 0.5) * 0.02, rnd()]); }
    function draw() {
      var r = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;   // not shown on phones
      c.width = w * r; c.height = h * r;
      var g = c.getContext("2d"); g.scale(r, r); g.clearRect(0, 0, w, h); g.globalCompositeOperation = "lighter";
      function X(s) { return w * (0.27 + (s - s0)); } function Y(m) { return h * (0.5 - m * 0.7); }
      [[0.26, 0.30], [0.12, 0.28]].forEach(function (a) {                      // the aura
        var cx = X(s0) + w * 0.05, gr = g.createRadialGradient(cx, Y(0), 0, cx, Y(0), w * a[0]);
        gr.addColorStop(0, "rgba(170,190,255," + a[1] + ")"); gr.addColorStop(0.45, "rgba(140,160,255," + a[1] * 0.3 + ")"); gr.addColorStop(1, "rgba(120,140,255,0)");
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      });
      pts.forEach(function (p) {
        var x = X(p[0]), y = Y(p[1]); if (x > w * 0.96) return;
        var near = Math.exp(-(p[0] - sig(p[1])) * 9), f = 1 - x / w;
        g.fillStyle = "rgba(225,232,255," + (0.10 + 0.6 * near * p[2]) * f + ")"; g.beginPath(); g.arc(x, y, 0.5 + 1.1 * p[2] * near, 0, 7); g.fill();
      });
      function stroke(m0, m1, al) {
        [[14, 44, 0.10], [5, 20, 0.34], [1.8, 8, 1]].forEach(function (q) {
          g.beginPath(); for (var j = 0; j <= 80; j++) { var m = m0 + (m1 - m0) * j / 80; g[j ? "lineTo" : "moveTo"](X(sig(m)), Y(m)); }
          var gr = g.createLinearGradient(X(s0), 0, w * 0.9, 0);
          gr.addColorStop(0, "rgba(255,255,255," + q[2] * al + ")"); gr.addColorStop(0.45, "rgba(235,240,255," + q[2] * al * 0.8 + ")"); gr.addColorStop(1, "rgba(200,212,255,0)");
          g.strokeStyle = gr; g.lineWidth = q[0]; g.lineCap = "round"; g.shadowColor = "rgba(170,190,255,.9)"; g.shadowBlur = q[1]; g.stroke();
        });
      }
      stroke(0, 0.6, 1); stroke(-0.6, 0, 0.38);                                // the efficient half brighter
      g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff";
      for (var n = 0; n < 3; n++) { g.beginPath(); g.arc(X(s0), Y(0), 3.2, 0, 7); g.fill(); }
    }
    draw(); addEventListener("resize", draw);
  })();
})();
