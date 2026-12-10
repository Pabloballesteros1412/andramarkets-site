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
