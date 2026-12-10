import * as THREE from "three";
// Mars rising from the bottom left corner, a little under a third of the screen, lit from the right.
const pc = document.querySelector(".ts__planet"), P = new THREE.WebGLRenderer({ canvas: pc, alpha: true, antialias: true });
P.setPixelRatio(Math.min(devicePixelRatio, 2));
const ps = new THREE.Scene(), pcam = new THREE.OrthographicCamera(0, 1, 1, 0, -5000, 5000), L = new THREE.Vector3(.8, -.1, -.52).normalize();
const map = new THREE.TextureLoader().load("/_s/tex/mars.jpg", () => { window.__planet = window.__ready = window.__sat = true; }); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), new THREE.ShaderMaterial({
  uniforms: { map: { value: map }, L: { value: L } },
  vertexShader: "varying vec2 u; varying vec3 n; void main(){ u = uv; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform sampler2D map; uniform vec3 L; varying vec2 u; varying vec3 n;
   void main(){ vec3 N = normalize(n); float d = dot(N, L), lit = smoothstep(-.1, .25, d);
    vec3 col = texture2D(map, u).rgb * (.006 + 1.25 * smoothstep(-.02, .7, d));
    float f = pow(1. - max(N.z, 0.), 4.); col += vec3(.95, .62, .42) * f * lit * .35;
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
   }` }));
const air = new THREE.Mesh(new THREE.SphereGeometry(1.02, 128, 64), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { L: { value: L } },
  vertexShader: "varying vec3 n; void main(){ n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: "uniform vec3 L; varying vec3 n; void main(){ vec3 N = normalize(n); float g = pow(clamp(-N.z / .2, 0., 1.), 3.5) * .3 * smoothstep(-.2, .3, dot(N * vec3(1., 1., -1.), L)); gl_FragColor = vec4(vec3(.9, .6, .45) * g, g);\n#include <colorspace_fragment>\n }" }));
const world = new THREE.Group(); world.add(globe); world.add(air); ps.add(world); const y0 = window.__phase ?? 1.2; globe.rotation.set(.3, y0, 0);
function psize() { const w = pc.clientWidth, h = pc.clientHeight; P.setSize(w, h, false); pcam.right = w; pcam.top = h; pcam.updateProjectionMatrix();
  const wide = w > h, r = wide ? h * .74 : w * .88; world.scale.setScalar(r); world.position.set(wide ? w * .06 : w * .02, wide ? -h * .2 : -r * .3, 0); }
psize(); addEventListener("resize", psize);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches, t0 = performance.now();
(function frame(t) { if (!still) globe.rotation.y = y0 + (t - t0) / 1000 * .004; P.render(ps, pcam); requestAnimationFrame(frame); })(t0);

// The efficient frontier, in light: a cloud of portfolios (risk across, return up) and the edge none of them passes.
(function () {
  const c = document.querySelector(".ts__fr"); if (!c) return;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const s0 = .16, k = 1.5, sig = m => Math.sqrt(s0 * s0 + k * m * m);        // m: return, from -.5 to .5 about the least risky portfolio
  const pts = []; for (let i = 0; i < 2600; i++) { const m = (rnd() - .5) * 1.16, d = -Math.log(1 - rnd()) * .11; pts.push([sig(m) + d * (1 + rnd() * .6), m + (rnd() - .5) * .02, rnd()]); }
  function draw() {
    const r = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; c.width = w * r; c.height = h * r;
    const g = c.getContext("2d"); g.scale(r, r); g.clearRect(0, 0, w, h);
    const X = s => w * (.27 + (s - s0) * 1.0), Y = m => h * (.5 - m * .7);
    g.globalCompositeOperation = "lighter";
    for (const [rad, al] of [[.31, .5], [.2, .45], [.09, .6]]) { const cx = X(s0) + w * .05, a = g.createRadialGradient(cx, Y(0), 0, cx, Y(0), w * rad);          // the aura
      a.addColorStop(0, "rgba(170,190,255," + al + ")"); a.addColorStop(.45, "rgba(140,160,255," + al * .3 + ")"); a.addColorStop(1, "rgba(120,140,255,0)"); g.fillStyle = a; g.fillRect(0, 0, w, h); }
    for (const [s, m, q] of pts) { const x = X(s), y = Y(m); if (x > w * .96) continue; const near = Math.exp(-(s - sig(m)) * 9), f = 1 - x / w;
      g.fillStyle = "rgba(225,232,255," + (.14 + .8 * near * q) * f + ")"; g.beginPath(); g.arc(x, y, .5 + 1.1 * q * near, 0, 7); g.fill(); }
    for (let i = 0; i < 9; i++) { const m = (i / 8 - .5) * .9, cx = X(sig(m) + .07), cy = Y(m), rr = w * (.16 - Math.abs(m) * .12), a = g.createRadialGradient(cx, cy, 0, cx, cy, rr), al = .16 * (1 - Math.abs(m) * 1.5);   // gas inside the curve
      a.addColorStop(0, "rgba(150,172,255," + al + ")"); a.addColorStop(1, "rgba(120,140,255,0)"); g.fillStyle = a; g.fillRect(0, 0, w, h); }
    const path = (m0, m1) => { g.beginPath(); for (let i = 0; i <= 80; i++) { const m = m0 + (m1 - m0) * i / 80; g[i ? "lineTo" : "moveTo"](X(sig(m)), Y(m)); } };
    const stroke = (m0, m1, al) => { for (const [lw, bl, o] of [[46, 90, .07], [22, 60, .12], [8, 28, .4], [2.2, 10, 1]]) { path(m0, m1);
      const gr = g.createLinearGradient(X(s0), 0, w * .9, 0); gr.addColorStop(0, "rgba(255,255,255," + o * al + ")"); gr.addColorStop(.45, "rgba(235,240,255," + o * al * .8 + ")"); gr.addColorStop(1, "rgba(200,212,255,0)");
      g.strokeStyle = gr; g.lineWidth = lw; g.lineCap = "round"; g.shadowColor = "rgba(170,190,255,.9)"; g.shadowBlur = bl; g.stroke(); } };
    stroke(0, .6, 1); stroke(-.6, 0, .38);
    g.shadowBlur = 30; g.shadowColor = "#cfd9ff"; g.fillStyle = "#fff"; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(X(s0), Y(0), 3.6, 0, 7); g.fill(); }
    g.shadowBlur = 0; for (const [dx, dy, len] of [[1, 0, .2], [0, 1, .13]]) { const L = w * len, x = X(s0), y = Y(0), gr = g.createLinearGradient(x - dx * L, y - dy * L, x + dx * L, y + dy * L);   // the star at the turn
      gr.addColorStop(0, "rgba(200,212,255,0)"); gr.addColorStop(.5, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(200,212,255,0)"); g.strokeStyle = gr; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - dx * L, y - dy * L); g.lineTo(x + dx * L, y + dy * L); g.stroke(); }
  }
  draw(); addEventListener("resize", draw);
})();
