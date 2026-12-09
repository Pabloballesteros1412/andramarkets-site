import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const canvas = document.querySelector(".ts__gl"), stage = canvas.parentElement;
const R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 2));
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .1, 500);
// What the satellite mirrors: black space, the Sun as one small disc, the Earth as a blue glow below.
const env = new THREE.Scene();
env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.BackSide })));
const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 58, 54) })); sunDisc.position.set(-28, 24, 26); env.add(sunDisc);
const earth = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, .27, .42) })); earth.position.set(10, -96, 0); env.add(earth);
const soft = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(.9, .9, .95) })); soft.position.set(38, 4, 24); env.add(soft);
scene.environment = new THREE.PMREMGenerator(R).fromScene(env, .02).texture; scene.environmentIntensity = 1.15;
const sun = new THREE.DirectionalLight(0xfff4e2, 5.2); sun.position.set(-10, 3.2, 4.4); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: .5, far: 40 }); scene.add(sun);
const shine = new THREE.DirectionalLight(0x9db4e8, .45); shine.position.set(3, -6, 2); scene.add(shine);
const rim = new THREE.DirectionalLight(0xf2f4ff, 1.3); rim.position.set(7, 2, -6); scene.add(rim); scene.add(new THREE.AmbientLight(0xa0a4ac, .3));
const rig = new THREE.Group(), spin = new THREE.Group(); rig.add(spin); scene.add(rig);
rig.rotation.set(.95, .1, -.62);
new GLTFLoader().load("/_s/glb/hubble.glb", g => {
  const m = g.scene; const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  m.position.sub(c); const k = 10.2 / Math.max(s.x, s.y, s.z); spin.scale.setScalar(k); spin.add(m);
  m.traverse(o => { if (o.isMesh) { const n = (o.material.name || ""); if (/logo/i.test(n)) o.visible = false; if (o.material.map) o.material.map.anisotropy = 16; o.castShadow = o.receiveShadow = true; o.material.side = THREE.DoubleSide; o.material.shadowSide = THREE.DoubleSide; if (/foil/i.test(n)) { o.material.metalness = 1; o.material.roughness = .32; o.material.color.set(0xdfe2e6); } if (/shiny/i.test(n)) { o.material.metalness = 1; o.material.roughness = .22; } } });
  window.__dims = [s.x, s.y, s.z].map(v => +v.toFixed(2)); window.__ready = true;
});
function size() { const w = stage.clientWidth, h = stage.clientHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.position.set(0, 0, w / h < 1 ? 44 : 31); cam.updateProjectionMatrix(); }
size(); addEventListener("resize", size);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches; let t0 = performance.now();
spin.rotation.y = window.__phase ?? 2.9;
// The planet: the Earth rising from the bottom right corner, about a third of the screen, lit by the same Sun.
const pc = document.querySelector(".ts__planet"), P = new THREE.WebGLRenderer({ canvas: pc, alpha: true, antialias: true });
P.setPixelRatio(Math.min(devicePixelRatio, 2));
const ps = new THREE.Scene(), pcam = new THREE.OrthographicCamera(0, 1, 1, 0, -5000, 5000), L = new THREE.Vector3(-.9, -.2, -.12).normalize();
const tl = new THREE.TextureLoader(), tex = n => { const x = tl.load("/_s/tex/" + n, () => left--); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 16; return x; }; let left = 3;
const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 192, 96), new THREE.ShaderMaterial({
  uniforms: { day: { value: tex("earth_daymap.jpg") }, night: { value: tex("earth_nightmap.jpg") }, clouds: { value: tex("earth_clouds.jpg") }, L: { value: L } },
  vertexShader: "varying vec2 u; varying vec3 n; void main(){ u = uv; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `uniform sampler2D day, night, clouds; uniform vec3 L; varying vec2 u; varying vec3 n;
   void main(){ vec3 N = normalize(n); float d = dot(N, L), lit = smoothstep(-.12, .3, d), c = texture2D(clouds, u).r;
    vec3 t = texture2D(day, u).rgb; t = mix(vec3(dot(t, vec3(.3, .59, .11))), t, .78); vec3 col = t * (.012 + 1.05 * max(d, 0.)); col = mix(col, vec3(1.) * (.01 + 1.0 * max(d, 0.)), c * .9);
    col += texture2D(night, u).rgb * vec3(1., .82, .6) * (1. - lit) * (1. - c * .7) * .9;
    float f = pow(1. - max(N.z, 0.), 3.2); col += vec3(.2, .45, 1.) * f * (.03 + lit) * 1.1;
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
   }` }));
const air = new THREE.Mesh(new THREE.SphereGeometry(1.045, 128, 64), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { L: { value: L } },
  vertexShader: "varying vec3 n; void main(){ n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: "uniform vec3 L; varying vec3 n; void main(){ vec3 N = normalize(n); float g = pow(clamp(-N.z / .3, 0., 1.), 3.5) * .75 * smoothstep(-.25, .3, dot(N * vec3(1., 1., -1.), L)); gl_FragColor = vec4(vec3(.3, .55, 1.) * g, g);\n#include <colorspace_fragment>\n }" }));
const world = new THREE.Group(); world.add(globe); world.add(air); ps.add(world); globe.rotation.set(.35, 3.9, 0);
function psize() { const w = pc.clientWidth, h = pc.clientHeight; P.setSize(w, h, false); pcam.right = w; pcam.top = h; pcam.updateProjectionMatrix();
  const wide = w > h, r = wide ? h * .86 : w * 1.02; world.scale.setScalar(r); world.position.set(wide ? w * .95 : w * 1.02, wide ? -h * .24 : -r * .3, 0); }
psize(); addEventListener("resize", psize);
(function frame(t) { if (!still) globe.rotation.y = 3.9 + (t - t0) / 1000 * .004; R.render(scene, cam); P.render(ps, pcam); if (left <= 0) window.__planet = true; requestAnimationFrame(frame); })(t0);
