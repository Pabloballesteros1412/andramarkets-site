import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
// Mars rising from the bottom left corner, a little under a third of the screen, lit from the right.
const pc = document.querySelector(".ts__planet"), P = new THREE.WebGLRenderer({ canvas: pc, alpha: true, antialias: true });
P.setPixelRatio(Math.min(devicePixelRatio, 2));
const ps = new THREE.Scene(), pcam = new THREE.OrthographicCamera(0, 1, 1, 0, -5000, 5000), L = new THREE.Vector3(.8, -.1, -.52).normalize();
const map = new THREE.TextureLoader().load("/_s/tex/mars.jpg", () => { window.__planet = window.__ready = true; }); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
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
// The orbiter: holding still above the planet, lit by the same Sun from the right, with the planet's warm light from below left.
const sc = document.querySelector(".ts__gl"), S = new THREE.WebGLRenderer({ canvas: sc, alpha: true, antialias: true });
S.setPixelRatio(Math.min(devicePixelRatio, 2)); S.toneMapping = THREE.ACESFilmicToneMapping; S.toneMappingExposure = 1.05;
const ss = new THREE.Scene(), scam = new THREE.PerspectiveCamera(22, 1, .1, 500); scam.position.set(0, 0, 34);
const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x030303, side: THREE.BackSide })));
const sd = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(50, 49, 47) })); sd.position.set(36, 8, 18); env.add(sd);
const mg = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, .22, .12) })); mg.position.set(-50, -50, 0); env.add(mg);
ss.environment = new THREE.PMREMGenerator(S).fromScene(env, .03).texture; ss.environmentIntensity = 1.0;
const sun = new THREE.DirectionalLight(0xfff6ea, 4.6); sun.position.set(8, 2.2, 5); ss.add(sun);
const bounce = new THREE.DirectionalLight(0xd0744a, .7); bounce.position.set(-6, -6, 3); ss.add(bounce); ss.add(new THREE.AmbientLight(0x9a9ca0, .18));
const rig = new THREE.Group(); ss.add(rig); const r = window.__rot || [-1.45, .25, .45]; rig.rotation.set(r[0], r[1], r[2]);
new GLTFLoader().load("/_s/glb/" + (window.__model || "mro") + ".glb", g => { const m = g.scene, box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3());
  m.position.sub(c); rig.scale.setScalar(12 / Math.max(z.x, z.y, z.z)); rig.add(m); m.traverse(o => { if (o.isMesh) { o.material.side = THREE.DoubleSide; if (o.material.map) o.material.map.anisotropy = 16; const n = o.material.name || ""; if (/panel/i.test(n)) { o.material.metalness = .5; o.material.roughness = .36; o.material.color.setScalar(1.6); } if (/gold/i.test(n)) o.material.color.set(0xd4d6d9); } }); window.__sat = true; });
function ssize() { const w = sc.clientWidth, h = sc.clientHeight; S.setSize(w, h, false); scam.aspect = w / h; scam.updateProjectionMatrix(); }
ssize(); addEventListener("resize", ssize);
(function frame(t) { if (!still) globe.rotation.y = y0 + (t - t0) / 1000 * .004; P.render(ps, pcam); S.render(ss, scam); requestAnimationFrame(frame); })(t0);
