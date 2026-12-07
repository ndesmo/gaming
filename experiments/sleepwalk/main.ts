// Prototype only: nothing in src/ imports this. Night; two headlands with a gap of sea between
// them where a bridge stood sixty years ago. An old woman walks across it in her sleep, holding a
// candle; the bridge is whole wherever she remembers it: in her candle's glow and in the boards
// her feet have just left. Follow her.
import * as THREE from 'three';
import { DEFAULTS, Sleepwalk, type Vec2 } from './logic.ts';
import { ROUTE, onGap } from './route.ts';

const P = { ...DEFAULTS, life: 2.2, glow: 1.5 };
const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1020); scene.fog = new THREE.Fog(0x0b1020, 18, 60);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
scene.add(new THREE.HemisphereLight(0x5a6a9a, 0x101018, 0.6));
const moon = new THREE.DirectionalLight(0x9fb0d8, 1.1); moon.position.set(-8, 14, -6); scene.add(moon);

// sea far below, two cliff tops
const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x2c5070, emissive: 0x0c1a2a }));
sea.rotation.x = -Math.PI / 2; sea.position.y = -14; scene.add(sea);
const rock = new THREE.MeshLambertMaterial({ color: 0x4a4a52 });
for (const [x0, x1] of [[-14, 0], [12, 26]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 14, 16), rock);
  m.position.set((x0 + x1) / 2, -7, 1); scene.add(m);
  // moonlit turf on top with a pale lip, so the edge of the drop reads at night
  const top = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.1, 16), new THREE.MeshLambertMaterial({ color: 0x5f6f58, emissive: 0x141a14 }));
  top.position.set((x0 + x1) / 2, -0.05, 1); scene.add(top);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 16), new THREE.MeshBasicMaterial({ color: 0xa8b4bc }));
  lip.position.set(x0 === -14 ? 0 : 12, 0, 1); scene.add(lip);
}
// the ruined pier stump the old bridge doglegged around
const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 13, 7), rock);
stump.position.set(5.2, -7.6, -1.2); scene.add(stump);
// faint ghost of the whole old bridge, barely there, so the player can guess the route ahead
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8fa6c8, transparent: true, opacity: 0.05, depthWrite: false });
for (let i = 0; i < ROUTE.length - 1; i++) {
  const a = ROUTE[i], b = ROUTE[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
  const g = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 1.4), ghostMat);
  g.position.set((a.x + b.x) / 2, -0.04, (a.z + b.z) / 2); g.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); scene.add(g);
}

// her: a stooped pale figure with a candle
const her = new THREE.Group();
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 8), new THREE.MeshLambertMaterial({ color: 0xd8d2c4 }));
body.position.y = 0.75; body.rotation.z = 0.12; her.add(body);
const flame = new THREE.Mesh(new THREE.SphereGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
flame.position.set(0.35, 1.15, 0); her.add(flame);
const candle = new THREE.PointLight(0xffc46a, 6, 7, 1.6); candle.position.copy(flame.position); her.add(candle);
scene.add(her);
// the whole floor in her glow: a warm disc of old boards
const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(P.glow, 32), new THREE.MeshLambertMaterial({ color: 0x9a7a50, transparent: true, opacity: 0.85 }));
glowDisc.rotation.x = -Math.PI / 2; glowDisc.position.y = 0.01; scene.add(glowDisc);

// you
const you = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.7, 4, 8), new THREE.MeshLambertMaterial({ color: 0x6a8a5a }));
scene.add(you);

const boardGeo = new THREE.BoxGeometry(0.5, 0.06, 1.3);
const boards: THREE.Mesh[] = [];
let walk: Sleepwalk, me: Vec2, fall = 0, crossed = false;
function reset(): void {
  walk = new Sleepwalk(ROUTE, P, onGap); me = { x: -4.5, z: 0 }; fall = 0; crossed = false;
}
reset();

const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); if (e.key.toLowerCase() === 'r') reset(); });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// scripted follower for captures: ?follow=<metres behind>
const follow = params.has('follow') ? Number(params.get('follow')) : null;
const startAt = Number(params.get('t') ?? 0);
for (let t = 0; t < startAt; t += 1 / 60) tick(1 / 60);

function tick(dt: number): void {
  walk.step(dt);
  if (fall > 0) { fall += dt; if (fall > 1.6) reset(); return; }
  if (follow !== null) {
    const d = walk.distance - follow;
    const s2 = new Sleepwalk(ROUTE, P, onGap); // position along route for the bot
    me = d <= 0 ? { x: -4.5 + Math.min(0, d), z: 0 } : (s2.t = d / P.sleeperSpeed, s2.sleeper);
  } else {
    const speed = keys.has('shift') ? 1.3 : 4.5;
    let dx = 0, dz = 0;
    if (keys.has('w')) dx += 1; if (keys.has('s')) dx -= 1; if (keys.has('a')) dz -= 1; if (keys.has('d')) dz += 1;
    const n = Math.hypot(dx, dz) || 1; me = { x: me.x + (dx / n) * speed * dt, z: me.z + (dz / n) * speed * dt };
  }
  if (!walk.supports(me)) fall = 0.0001;
  if (me.x > 12.5) crossed = true;
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (follow === null || !params.has('still')) tick(dt);
  const s = walk.sleeper;
  her.position.set(s.x, 0, s.z); glowDisc.position.set(s.x, 0.01, s.z);
  glowDisc.visible = onGap(s);
  candle.intensity = 5.5 + Math.sin(now * 0.013) * 0.6;
  you.position.set(me.x, 0.6 - (fall > 0 ? fall * fall * 6 : 0), me.z);
  while (boards.length < walk.planks.length) {
    const m = new THREE.Mesh(boardGeo, new THREE.MeshLambertMaterial({ color: 0xb08a5a, transparent: true, emissive: 0x3a2410 }));
    scene.add(m); boards.push(m);
  }
  boards.forEach((m, i) => {
    const k = walk.planks[i];
    m.visible = !!k;
    if (k) { m.position.set(k.x, 0, k.z); (m.material as THREE.MeshLambertMaterial).opacity = walk.solidity(k); }
  });
  camera.position.set(me.x - 5, 6.5, me.z + 8); camera.lookAt(me.x + 2.5, -1.5, me.z);
  document.title = crossed ? 'crossed' : fall > 0 ? 'falling' : 'sleepwalk';
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
