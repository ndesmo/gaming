// Prototype only: nothing in src/ imports this. Night in the fort's bailey, looking at the
// seaward curtain wall, the lighthouse beyond it. The wall the player has always known (dark,
// mottled, lichened) is a skin of resting moths, each coloured like the stone it covers. Carry a
// lantern close and a few peel away; light the lighthouse and the whole wall lifts, from the tower
// end outward, and pours into the beam, leaving the pale whitewashed stone that was under it.
// Query: ?t=<s> simulate to t and freeze; ?lit=<s> light the lamp at that time; ?lx=<m> lantern x.
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const FREEZE = q.has('t') ? Number(q.get('t')) : null;
let litAt = q.has('lit') ? Number(q.get('lit')) : Infinity;
const lantern = new THREE.Vector3(q.has('lx') ? Number(q.get('lx')) : -30, 1.4, 1.3);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1020); scene.fog = new THREE.Fog(0x0a1020, 30, 80);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
camera.position.set(-2, 3.2, 21); camera.lookAt(2, 6, 0);
scene.add(new THREE.HemisphereLight(0x6a7aa8, 0x121218, 1.0));
const moon = new THREE.DirectionalLight(0xa8b8e0, 0.9); moon.position.set(-6, 12, 14); scene.add(moon);

// tiny deterministic hash/LCG (prototype; the game would use Rng)
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// What the player has always seen: the moth skin. Dark slate, brown, lichen blotches.
function skin(x: number, y: number, c: THREE.Color) {
  const row = Math.floor(y / 0.55), col = Math.floor(x / 1.1 + (row % 2) * 0.5);
  const v = 0.75 + 0.35 * hash(col, row) + 0.2 * (hash(x * 3.1, y * 2.7) - 0.5);
  const lichen = Math.max(0, Math.sin(x * 0.45 + 1.3) * Math.sin(y * 0.7 - x * 0.2) - 0.35);
  c.setRGB(0.24 * v, 0.22 * v, 0.2 * v).lerp(new THREE.Color(0.38, 0.4, 0.2), lichen * 1.4);
}
// What is under it: whitewash, faint courses, and a row of painted height marks by the steps.
function stone(x: number, y: number, c: THREE.Color) {
  const row = Math.floor(y / 0.55), col = Math.floor(x / 1.1 + (row % 2) * 0.5);
  const joint = (y % 0.55) < 0.05 || ((x / 1.1 + (row % 2) * 0.5) % 1) < 0.04;
  const v = 0.86 + 0.08 * hash(col, row) - (joint ? 0.16 : 0);
  c.setRGB(0.92 * v, 0.9 * v, 0.84 * v);
  const mark = x > -9 && x < -3 && y > 0.8 && y < 1.7 && Math.abs(((x + 9) % 0.6) - 0.3) < 0.03 && y < 0.9 + hash(Math.floor((x + 9) / 0.6), 3) * 0.8;
  if (mark) c.setRGB(0.35, 0.18, 0.12);
}

// the wall: inner face at z = 0, x from -20 to 20, 9 m high; faces coloured by centroid
const W0 = -20, W1 = 20, H = 9;
const wallGeo = new THREE.PlaneGeometry(W1 - W0, H, 200, 90).toNonIndexed();
wallGeo.translate((W0 + W1) / 2, H / 2, 0);
const pos = wallGeo.getAttribute('position'); const col = new Float32Array(pos.count * 3); const tmp = new THREE.Color();
for (let i = 0; i < pos.count; i += 3) {
  const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
  stone(cx, cy, tmp); for (let k = 0; k < 3; k++) tmp.toArray(col, (i + k) * 3);
}
wallGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
scene.add(new THREE.Mesh(wallGeo, new THREE.MeshLambertMaterial({ vertexColors: true })));
const coping = new THREE.Mesh(new THREE.BoxGeometry(W1 - W0, 0.5, 3), new THREE.MeshLambertMaterial({ color: 0x3a3c44 }));
coping.position.set(0, H + 0.25, -1.4); scene.add(coping);
for (let x = W0 + 1; x < W1; x += 2.4) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 0.6), coping.material); m.position.set(x, H + 1, -0.3); scene.add(m); }
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), new THREE.MeshLambertMaterial({ color: 0x2a2e2a }));
ground.rotation.x = -Math.PI / 2; ground.position.z = 10; scene.add(ground);

// the lighthouse beyond the wall, its lamp, and a beam that sweeps once lit
const LAMP = new THREE.Vector3(17, 19, -9);
const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 19, 10), new THREE.MeshLambertMaterial({ color: 0xbfb8a8 }));
tower.position.set(LAMP.x, 9.5, LAMP.z); scene.add(tower);
const lampMat = new THREE.MeshBasicMaterial({ color: 0x302820 });
const lampGlass = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), lampMat); lampGlass.position.copy(LAMP); scene.add(lampGlass);
const lampLight = new THREE.PointLight(0xffe2a8, 0, 60, 1.2); lampLight.position.copy(LAMP); scene.add(lampLight);
const beam = new THREE.Mesh(new THREE.ConeGeometry(5, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
beam.geometry.translate(0, -20, 0); beam.geometry.rotateX(-Math.PI / 2); const beamPivot = new THREE.Group(); beamPivot.position.copy(LAMP); beamPivot.add(beam); scene.add(beamPivot);
// the lantern the player carries
const lanternLight = new THREE.PointLight(0xffb860, 5, 6, 1.6); lanternLight.position.copy(lantern); scene.add(lanternLight);
const lanternMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12), new THREE.MeshBasicMaterial({ color: 0xffd080 })); scene.add(lanternMesh);

// the moths: a jittered grid that covers the wall, overlapping like scales
type Moth = { home: THREE.Vector3; p: THREE.Vector3; rest: THREE.Color; state: 0 | 1 | 2; liftAt: number; r: number; ph: number; w: number; y: number; flap: number; s: number };
const moths: Moth[] = [];
for (let y = 0.1; y < H - 0.05; y += 0.13) for (let x = W0 + 0.1; x < W1 - 0.05; x += 0.19) {
  const home = new THREE.Vector3(x + (rnd() - 0.5) * 0.12, y + (rnd() - 0.5) * 0.08, 0.02 + rnd() * 0.03);
  const rest = new THREE.Color(); skin(home.x, home.y, rest); rest.multiplyScalar(0.94 + rnd() * 0.1);
  moths.push({ home, p: home.clone(), rest, state: 0, liftAt: Infinity, r: 1.5 + rnd() * 7, ph: rnd() * 6.28, w: 0.4 + rnd() * 0.8, y: (rnd() - 0.5) * 6, flap: 14 + rnd() * 8, s: 0.85 + rnd() * 0.4 });
}
const wing = new THREE.BufferGeometry();
wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.11, 0, -0.24, 0.02, 0, 0, -0.1, 0, 0, 0.11, 0, 0, -0.1, 0, 0.24, 0.02, 0]), 3));
wing.computeVertexNormals();
const mesh = new THREE.InstancedMesh(wing, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), moths.length);
scene.add(mesh);
const PALE = new THREE.Color(1, 0.95, 0.82), o = new THREE.Object3D(), c = new THREE.Color(), target = new THREE.Vector3();

let t = 0;
function step(dt: number) {
  t += dt;
  const lit = t >= litAt;
  for (const m of moths) {
    if (m.state === 0) {
      if (lit && m.liftAt === Infinity) m.liftAt = litAt + 0.4 + (LAMP.x - m.home.x) * 0.22 + (H - m.home.y) * 0.05 + rnd() * 0.6; // peels from the tower end, top first
      if (m.home.distanceToSquared(lantern) < 1.6 * 1.6 && rnd() < dt * 0.8) m.liftAt = t;
      if (t >= m.liftAt) m.state = lit ? 2 : 1;
    } else if (m.state === 1 && lit) m.state = 2;
    if (m.state === 0) continue;
    const a = m.ph + t * m.w;
    if (m.state === 1) target.set(lantern.x + Math.cos(a) * 0.7, lantern.y + 0.4 + Math.sin(a * 1.7) * 0.4, lantern.z + Math.sin(a) * 0.7);
    else target.set(LAMP.x + Math.cos(a) * m.r, LAMP.y + m.y * 0.5 + Math.sin(a * 1.3) * 1.2, LAMP.z + Math.sin(a) * m.r);
    m.p.lerp(target, Math.min(1, dt * (m.state === 1 ? 2.5 : 0.9)));
    m.p.y += Math.sin(t * 9 + m.ph) * dt * 0.8;
  }
}
function draw() {
  const lit = t >= litAt;
  for (let i = 0; i < moths.length; i++) {
    const m = moths[i];
    o.position.copy(m.p);
    if (m.state === 0) { o.rotation.set(0, 0, (hash(i, 1) - 0.5) * 0.5); o.scale.setScalar(m.s); c.copy(m.rest); }
    else {
      o.rotation.set(-0.9 + Math.sin(t * 3 + m.ph) * 0.6, t * m.w + m.ph, 0);
      o.scale.set(m.s * (0.25 + 0.75 * Math.abs(Math.sin(t * m.flap + m.ph))), m.s, m.s);
      const near = m.state === 2 ? 1 - Math.min(1, m.p.distanceTo(LAMP) / 16) : 0.6;
      c.copy(m.rest).lerp(PALE, 0.35 + 0.65 * near); // the undersides are pale: they flash as they leave
    }
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c);
  }
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  const k = lit ? Math.min(1, (t - litAt) / 1.5) : 0;
  lampLight.intensity = 400 * k; lampMat.color.setRGB(0.19 + 0.8 * k, 0.16 + 0.78 * k, 0.12 + 0.6 * k);
  (beam.material as THREE.MeshBasicMaterial).opacity = 0.1 * k; beamPivot.rotation.y = lit ? 0.8 + (t - litAt) * 0.35 : 0;
  lanternLight.position.copy(lantern); lanternMesh.position.copy(lantern);
  renderer.render(scene, camera);
}

const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); if (e.key.toLowerCase() === 'l' && litAt === Infinity) litAt = t; });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
if (FREEZE !== null) { for (let s = 0; s < FREEZE * 60; s++) step(1 / 60); draw(); (window as any).__done = { moths: moths.length, flying: moths.filter((m) => m.state).length }; }
else {
  if (lantern.x < W0) lantern.x = -12;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    lantern.x += ((keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0)) * 3 * dt; step(dt); draw();
  });
}
