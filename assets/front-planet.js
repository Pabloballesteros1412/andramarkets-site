/* Andra Markets: the planet of a group's front (tools-map/: Mars, bottom left; markets/: Jupiter, bottom right;
   owner-approved mocks, 10 Dec 2026). A planet rising from a corner of the first screen, lit from one side and
   turning very slowly: one WebGL shader casts each pixel at the sphere and reads the planet's map (Solar System
   Scope, CC BY 4.0, from NASA imagery; credited in Data sources). The canvas carries what differs in data-planet:
   the map, where the light comes from, the tilt, the colour of the rim and the air, the place and size on a wide
   and on a tall screen, the turn it starts at and its speed. With no WebGL the canvas stays empty. */
(function () {
  "use strict";
  var cv = document.querySelector(".front-planet"); if (!cv) return;
  var P = JSON.parse(cv.getAttribute("data-planet")), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return;
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }"));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, [
    "precision highp float; uniform sampler2D map; uniform vec3 c; uniform float rot; uniform vec3 L; uniform vec2 tilt; uniform vec4 rim; uniform vec3 air;",   // c: centre x, y and radius, in device pixels
    "const float PI = 3.14159265;",
    "vec3 lin(vec3 v){ return mix(v / 12.92, pow((v + .055) / 1.055, vec3(2.4)), step(.04045, v)); }",
    "vec3 enc(vec3 v){ v = clamp(v, 0., 1.); return mix(v * 12.92, 1.055 * pow(v, vec3(1. / 2.4)) - .055, step(.0031308, v)); }",
    "void main(){ vec2 p = (gl_FragCoord.xy - c.xy) / c.z; float d = length(p), px = 1.5 / c.z;",
    " if (d < 1.) { vec3 N = vec3(p, sqrt(1. - d * d)); float l = dot(N, L), lit = smoothstep(-.1, .25, l);",
    "  float cx = tilt.x, sx = tilt.y; vec3 o = vec3(N.x, N.y * cx + N.z * sx, N.z * cx - N.y * sx);",   // the planet's tilt, undone
    "  float cy = cos(rot), sy = sin(rot); o = vec3(o.x * cy - o.z * sy, o.y, o.z * cy + o.x * sy);",       // and its turn
    "  vec2 uv = vec2(fract(atan(o.z, -o.x) / (2. * PI)), 1. - acos(clamp(o.y, -1., 1.)) / PI);",
    "  vec3 col = lin(texture2D(map, uv).rgb) * (.006 + 1.25 * smoothstep(-.02, .7, l));",
    "  col += rim.rgb * pow(1. - N.z, 4.) * lit * rim.a;",
    "  gl_FragColor = vec4(enc(col), 1.) * smoothstep(1., 1. - px, d); }",
    " else { float q = d / 1.02; if (q >= 1.) { gl_FragColor = vec4(0.); return; }",                        // the thin air at the edge
    "  float z = sqrt(1. - q * q), g = pow(clamp(z / .2, 0., 1.), 3.5) * .3 * smoothstep(-.2, .3, dot(vec3(p / 1.02, z), L));",
    "  vec3 a = enc(air * g) * g; gl_FragColor = vec4(a, max(a.r, a.g)); } }"
  ].join("\n")));
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var a = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  function U(n) { return gl.getUniformLocation(pr, n); }
  var ll = Math.sqrt(P.light[0] * P.light[0] + P.light[1] * P.light[1] + P.light[2] * P.light[2]);
  gl.uniform3f(U("L"), P.light[0] / ll, P.light[1] / ll, P.light[2] / ll); gl.uniform2f(U("tilt"), Math.cos(P.tilt), Math.sin(P.tilt));
  gl.uniform4fv(U("rim"), P.rim); gl.uniform3fv(U("air"), P.air);
  var uc = U("c"), ur = gl.getUniformLocation(pr, "rot"), ready = false, seen = true, raf = 0, t0 = performance.now(), last = 0;
  function size() {
    var r = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    cv.width = Math.round(w * r); cv.height = Math.round(h * r); gl.viewport(0, 0, cv.width, cv.height);
    var p = w > h ? P.wide : P.tall, rad = (w > h ? h : w) * p[2];           // [centre x in widths, centre y in heights (wide) or radii (tall), radius]
    gl.uniform3f(uc, w * p[0] * r, (w > h ? h : rad) * p[1] * r, rad * r);
  }
  function draw(t) { gl.uniform1f(ur, P.turn + (still ? 0 : (t - t0) / 1000 * P.spin)); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function frame(t) { raf = 0; if (!ready || !seen) return; if (t - last > 60) { last = t; draw(t); } if (!still) raf = requestAnimationFrame(frame); }
  function go() { if (!raf) raf = requestAnimationFrame(frame); }
  var img = new Image();
  var up = function () {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    ready = true; size(); last = 0; draw(performance.now()); cv.classList.add("is-on"); go();
  };
  img.src = P.tex;   // decoded off the main thread where the browser can, then put on the GPU
  if (img.decode) img.decode().then(up, function () { if (img.complete && img.naturalWidth) up(); }); else img.onload = up;
  addEventListener("resize", function () { if (ready) { size(); draw(performance.now()); } });
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) go(); }).observe(cv);
})();
