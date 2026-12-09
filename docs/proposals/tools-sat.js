import * as THREE from "three";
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
// The satellite: drawn for this page. A slim silver body in foil, two long wings of solar cells, one dish. It holds still, lit by the same Sun as the planet.
const sc = document.querySelector(".ts__gl"), S = new THREE.WebGLRenderer({ canvas: sc, alpha: true, antialias: true });
S.setPixelRatio(Math.min(devicePixelRatio, 2)); S.toneMapping = THREE.ACESFilmicToneMapping; S.toneMappingExposure = 1.0; S.shadowMap.enabled = true; S.shadowMap.type = THREE.PCFSoftShadowMap;
const ss = new THREE.Scene(), scam = new THREE.PerspectiveCamera(22, 1, .1, 500); scam.position.set(0, 0, 40);
const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.BackSide })));
const blob = (r, c, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); env.add(m); };
blob(4, new THREE.Color(46, 45, 43), 34, 12, 22); blob(40, new THREE.Color(.3, .15, .09), -52, -52, 4); blob(18, new THREE.Color(.8, .82, .86), -10, 36, 30); blob(10, new THREE.Color(.22, .23, .26), 30, -30, 20);
ss.environment = new THREE.PMREMGenerator(S).fromScene(env, .04).texture; ss.environmentIntensity = 1.1;
const sun = new THREE.DirectionalLight(0xfff6ea, 4.2); sun.position.set(9, 4, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .02;
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 }); ss.add(sun);
const bounce = new THREE.DirectionalLight(0xd0744a, .22); bounce.position.set(-6, -6, 3); ss.add(bounce); ss.add(new THREE.AmbientLight(0x9a9ca0, .12));
const cv = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 16; return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// crinkled foil: many soft facets, used as a bump
const foilBump = cv(512, 512, (g, w, h) => { g.fillStyle = "#808080"; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const x = rnd() * w, y = rnd() * h, r = 8 + rnd() * 34, v = 70 + rnd() * 120 | 0; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.beginPath(); g.moveTo(x + r * (rnd() - .5), y + r * (rnd() - .5)); for (let k = 0; k < 3; k++) g.lineTo(x + r * (rnd() - .5) * 2, y + r * (rnd() - .5) * 2); g.fill(); } });
foilBump.wrapS = foilBump.wrapT = THREE.RepeatWrapping; foilBump.repeat.set(2, 2);
// solar cells: graphite cells, fine silver lines
const cells = cv(768, 1024, (g, w, h) => { g.fillStyle = "#5d6269"; g.fillRect(0, 0, w, h); const cx = 6, cy = 10, gp = 4, cw = (w - gp * (cx + 1)) / cx, ch = (h - gp * (cy + 1)) / cy;
  for (let i = 0; i < cx; i++) for (let j = 0; j < cy; j++) { const x = gp + i * (cw + gp), y = gp + j * (ch + gp), v = 13 + rnd() * 7 | 0; g.fillStyle = `rgb(${v},${v + 1},${v + 4})`; g.fillRect(x, y, cw, ch); g.strokeStyle = "rgba(150,156,166,.16)"; g.lineWidth = 1; for (let k = 1; k < 8; k++) { g.beginPath(); g.moveTo(x, y + ch * k / 8); g.lineTo(x + cw, y + ch * k / 8); g.stroke(); } g.strokeStyle = "rgba(170,176,186,.5)"; g.lineWidth = 2; for (const q of [.3, .7]) { g.beginPath(); g.moveTo(x + cw * q, y); g.lineTo(x + cw * q, y + ch); g.stroke(); } } });
const M = o => new THREE.MeshStandardMaterial(o);
const foil = M({ color: 0xd6d8dc, metalness: 1, roughness: .3, bumpMap: foilBump, bumpScale: 1.6 }), steel = M({ color: 0xb9bcc1, metalness: 1, roughness: .38 }), dark = M({ color: 0x15161a, metalness: .6, roughness: .5 }),
  white = M({ color: 0xe9eaec, metalness: .15, roughness: .55, side: THREE.DoubleSide }), cell = M({ map: cells, metalness: .1, roughness: .4, envMapIntensity: .12 }), back = M({ color: 0x9a9da3, metalness: .7, roughness: .5 }), glass = M({ color: 0x05070c, metalness: 1, roughness: .08 });
const sat = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0, par = sat) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
const cyl = (r1, r2, h, n = 48) => new THREE.CylinderGeometry(r1, r2, h, n), rod = (a, b, r, mat, par = sat) => { const d = new THREE.Vector3().subVectors(b, a), m = add(cyl(r, r, d.length(), 10), mat, 0, 0, 0, par); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); return m; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// body: an eight-sided drum in foil, steel collars, a dark service band
add(cyl(1.05, 1.05, 3, 8), foil); for (const y of [-1.5, 1.5]) add(cyl(1.1, 1.1, .12, 8), steel, 0, y, 0); add(cyl(1.07, 1.07, .34, 8), dark, 0, -.55, 0); add(cyl(1.08, 1.08, .04, 8), steel, 0, .55, 0);
add(cyl(.78, 1.0, .3, 8), steel, 0, 1.7, 0); add(cyl(.5, .9, .34, 32), dark, 0, -1.72, 0); add(cyl(.34, .5, .5, 32, 1, true), steel, 0, -2.1, 0).material = M({ color: 0x8d9096, metalness: 1, roughness: .3, side: THREE.DoubleSide });
// camera barrel looking down the front, with a glass eye
const cam2 = add(cyl(.36, .36, .9, 32), steel, 0, -.1, 1.25); cam2.rotation.x = Math.PI / 2; const hood = add(cyl(.42, .42, .3, 32), dark, 0, -.1, 1.72); hood.rotation.x = Math.PI / 2; const eye = add(new THREE.CircleGeometry(.33, 32), glass, 0, -.1, 1.875);
add(new THREE.BoxGeometry(.5, .36, .3), steel, .55, .95, .95); add(new THREE.BoxGeometry(.3, .5, .25), dark, -.6, .8, .95);
// dish on a short mast, feed on three thin legs
const dish = new THREE.Group(); dish.position.set(0, 2.55, 0); dish.rotation.set(-.5, 0, .28); sat.add(dish); rod(V(0, 1.8, 0), V(0, 2.5, 0), .1, steel);
const prof = []; for (let i = 0; i <= 24; i++) { const r = 1.55 * i / 24; prof.push(new THREE.Vector2(r, .26 * r * r)); } add(new THREE.LatheGeometry(prof, 72), white, 0, 0, 0, dish); add(new THREE.TorusGeometry(1.55, .028, 8, 72), steel, 0, .26 * 1.55 * 1.55, 0, dish).rotation.x = Math.PI / 2;
for (let k = 0; k < 3; k++) { const a = k * 2.094 + .5; rod(V(Math.cos(a) * 1.45, .55, Math.sin(a) * 1.45), V(0, 1.5, 0), .022, steel, dish); } add(cyl(.1, .16, .3, 24), steel, 0, 1.45, 0, dish);
// wings: a yoke, then three panels each side, cells to the Sun
for (const sgn of [-1, 1]) { const w = new THREE.Group(); w.position.x = sgn * 1.05; w.rotation.x = -1.05; sat.add(w); rod(V(0, 0, 0), V(sgn * 1.0, 0, 0), .07, steel, w); rod(V(sgn * .55, 0, 0), V(sgn * 1.25, .95, 0), .035, steel, w); rod(V(sgn * .55, 0, 0), V(sgn * 1.25, -.95, 0), .035, steel, w);
  for (let i = 0; i < 3; i++) { const x = sgn * (1.25 + 1.05 + i * 2.16); add(new THREE.BoxGeometry(2.08, 2.9, .045), back, x, 0, -.012, w); const f = add(new THREE.PlaneGeometry(2.0, 2.82), cell, x, 0, .013, w); f.castShadow = false; if (i < 2) for (const y of [-1.1, 1.1]) add(cyl(.035, .035, .16, 10), steel, x + sgn * 1.08, y, 0, w); } }
// two whip aerials and four small thrusters
rod(V(.7, -1.5, -.6), V(1.5, -3.3, -1.3), .016, steel); rod(V(-.7, -1.5, -.6), V(-1.5, -3.3, -1.3), .016, steel); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; add(cyl(.05, .1, .2, 16), dark, Math.cos(a) * .95, -1.66, Math.sin(a) * .95); }
const rig = new THREE.Group(); ss.add(rig); rig.add(sat); const r = window.__rot || [.5, -.5, .35]; rig.rotation.set(r[0], r[1], r[2]); rig.scale.setScalar(window.__k || 1.05); window.__sat = true;
function ssize() { const w = sc.clientWidth, h = sc.clientHeight; S.setSize(w, h, false); scam.aspect = w / h; scam.position.z = w / h < 1.1 ? 52 : 40; scam.updateProjectionMatrix(); }
ssize(); addEventListener("resize", ssize);
(function frame(t) { if (!still) globe.rotation.y = y0 + (t - t0) / 1000 * .004; P.render(ps, pcam); S.render(ss, scam); requestAnimationFrame(frame); })(t0);
