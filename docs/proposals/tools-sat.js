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
const sun = new THREE.DirectionalLight(0xfff4e2, 5.2); sun.position.set(-9, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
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
function size() { const w = stage.clientWidth, h = stage.clientHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.position.set(0, 0, w / h < 1 ? 29 : 31); cam.updateProjectionMatrix(); }
size(); addEventListener("resize", size);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches; let t0 = performance.now();
(function frame(t) { if (!still) spin.rotation.y = (t - t0) / 1000 * .12 + (window.__phase || 0); R.render(scene, cam); requestAnimationFrame(frame); })(t0);
