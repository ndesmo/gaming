/**
 * Experiment (dream 2026-12-06-the-lying-down-city): can relief carved into the faces of
 * field-wall stones, with no colour difference at all (normal map only), be invisible under a
 * high sun and legible under a grazing one, or under a lighthouse beam sweeping low across the
 * fields at night? Isolated: imports from src/, nothing in src/ imports it.
 *
 * URL parameters: alt (sun altitude in degrees, default 50), mode (sun | overcast | beam),
 * az (sun azimuth relative to the wall face, degrees; 90 = light along the wall), depth
 * (relief strength, default 1). The page measures how many pixels change when the carving is
 * switched off, and reports it on window.__ready.
 */
import * as THREE from 'three';
import { makeStage } from '../../src/render/stage';
import { Rng } from '../../src/engine/rng';

const q = new URLSearchParams(location.search);
const altDeg = Number(q.get('alt') ?? 50);
const azDeg = Number(q.get('az') ?? 80);
const mode = q.get('mode') ?? 'sun';
const depth = Number(q.get('depth') ?? 1);

const canvas = document.getElementById('c') as HTMLCanvasElement;
const stage = makeStage({ canvas, shadowMapSize: 2048, pixelRatioCap: 1 });
const { scene, camera, sun, renderer } = stage;
scene.fog = new THREE.Fog(mode === 'beam' ? 0x0b1020 : 0xc8c2b4, 30, 120);

// --- The carving: a height field drawn on a canvas, turned into a tangent-space normal map. ---
function carvingNormalMap(): THREE.CanvasTexture {
  const N = 256;
  const h = new Float32Array(N * N);
  // A carved motif: a doorway arch over three steps with a ring above (a fragment of a facade).
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N - 0.5, v = y / N - 0.5;
    let d = 0;
    const r = Math.hypot(u, v + 0.18);
    if (Math.abs(r - 0.16) < 0.022) d = 1;                         // ring
    if (Math.abs(u) < 0.2 && v > -0.02 && v < 0.36 && Math.abs(Math.abs(u) - 0.18) < 0.025) d = 1; // jambs
    if (v > 0.36 && v < 0.4 && Math.abs(u) < 0.32) d = 1;           // lintel/step 1
    if (v > 0.43 && v < 0.46 && Math.abs(u) < 0.4) d = 1;           // step 2
    if (Math.abs(r - 0.26) < 0.015 && v + 0.18 > 0) d = 0.6;        // arch line (lower half)
    h[y * N + x] = -d; // cut into the stone
  }
  // Blur once so the cuts have sloped walls (sloped walls are what catch grazing light).
  const b = new Float32Array(N * N);
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += h[(y + j) * N + x + i]!;
    b[y * N + x] = s / 9;
  }
  const c = document.createElement('canvas'); c.width = c.height = N;
  const ctx = c.getContext('2d')!; const img = ctx.createImageData(N, N);
  const k = 6 * depth;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (xx: number, yy: number) => b[Math.min(N - 1, Math.max(0, yy)) * N + Math.min(N - 1, Math.max(0, xx))]!;
    const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k;
    const n = new THREE.Vector3(-dx, dy, 1).normalize();
    const o = (y * N + x) * 4;
    img.data[o] = (n.x * 0.5 + 0.5) * 255; img.data[o + 1] = (n.y * 0.5 + 0.5) * 255; img.data[o + 2] = (n.z * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
const carving = carvingNormalMap();

// --- A dry stone wall: courses of jittered stones, batter (it narrows as it rises), coping on top. ---
const rng = new Rng(7);
const plainMat = new THREE.MeshStandardMaterial({ color: 0x8a867c, roughness: 0.95, flatShading: true });
const carvedMat = new THREE.MeshStandardMaterial({ color: 0x8a867c, roughness: 0.95, normalMap: carving });
const carvedStones: THREE.Mesh[] = [];
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const LEN = 14;
for (let course = 0; course < 5; course++) {
  const y = 0.1 + course * 0.26, inset = course * 0.04;
  let x = -LEN / 2 + (course % 2) * 0.3;
  while (x < LEN / 2) {
    const w = 0.45 + rng.next() * 0.5, hgt = 0.22 + rng.next() * 0.06;
    const carved = course === 2 && Math.abs(x - 0.4) < 0.5; // one stone of the old city, built in at eye height
    const sw = carved ? 1.0 : w, sh = carved ? 0.5 : hgt;
    const g = new THREE.BoxGeometry(sw, sh, 0.5 - inset);
    const m = new THREE.Mesh(g, carved ? carvedMat : plainMat);
    m.position.set(x + sw / 2, y + (carved ? 0.12 : 0), 0);
    if (!carved) m.rotation.set((rng.next() - 0.5) * 0.12, (rng.next() - 0.5) * 0.1, (rng.next() - 0.5) * 0.12);
    m.castShadow = m.receiveShadow = true; scene.add(m);
    if (carved) carvedStones.push(m);
    x += sw + 0.02;
  }
}
for (let x = -LEN / 2; x < LEN / 2; x += 0.22) { // coping: stones on edge
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.38), plainMat);
  m.position.set(x, 1.5, 0); m.rotation.z = (rng.next() - 0.5) * 0.25; m.castShadow = m.receiveShadow = true; scene.add(m);
}

// --- Light. ---
const alt = (altDeg * Math.PI) / 180, az = (azDeg * Math.PI) / 180;
// az 0 = light straight onto the face (+z); az 90 = light raking along the wall (+x).
const dir = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)).normalize();
stage.sunDir.copy(dir);
const sc = sun.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
sun.target.position.set(0, 0, 0); sun.position.copy(dir.clone().multiplyScalar(60));
if (mode === 'overcast') sun.intensity = 0; // no direct light: sky and bounce only
if (mode === 'beam') {
  // Night: the sun is gone; a lighthouse lamp 40 m away along the wall, 6 m up, sweeps across.
  sun.intensity = 0;
  scene.traverse((o) => { if ((o as THREE.Light).isLight && o !== sun) (o as THREE.Light).intensity *= 0.08; });
  const beam = new THREE.SpotLight(0xfff1c8, 900, 120, 0.06, 0.4, 1.2);
  beam.position.set(40, 6, 3); beam.target.position.set(0.9, 0.85, 0.3);
  beam.castShadow = true; scene.add(beam, beam.target);
  scene.background = new THREE.Color(0x0b1020);
}

camera.position.set(0.9, 1.3, 3.2); camera.lookAt(0.9, 0.8, 0);
if (q.get('view') === 'wide') { camera.position.set(-2, 2.2, 9); camera.lookAt(1, 0.8, 0); }

// --- Measure: render with and without the carving; count pixels whose luma changes. ---
function luma(rt: THREE.WebGLRenderTarget, w: number, h: number): Uint8Array {
  const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); return px;
}
function measure(): object {
  const w = 640, h = 360;
  const rt = new THREE.WebGLRenderTarget(w, h);
  const aspect = camera.aspect; camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setRenderTarget(rt); renderer.render(scene, camera); const a = luma(rt, w, h);
  carvedMat.normalMap = null; carvedMat.needsUpdate = true;
  renderer.render(scene, camera); const b = luma(rt, w, h);
  carvedMat.normalMap = carving; carvedMat.needsUpdate = true;
  renderer.setRenderTarget(null); camera.aspect = aspect; camera.updateProjectionMatrix();
  let changed = 0, sum = 0, max = 0, stoneLuma = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) {
    const la = 0.2126 * a[i]! + 0.7152 * a[i + 1]! + 0.0722 * a[i + 2]!;
    const lb = 0.2126 * b[i]! + 0.7152 * b[i + 1]! + 0.0722 * b[i + 2]!;
    const d = Math.abs(la - lb);
    if (d > 0.5) { stoneLuma += lb; n++; }
    if (d > 8) { changed++; sum += d; max = Math.max(max, d); }
  }
  return { mode, altDeg, azDeg, depth, changedPx: changed, meanDelta: changed ? +(sum / changed).toFixed(1) : 0, maxDelta: +max.toFixed(1), stoneLuma: n ? +(stoneLuma / n).toFixed(1) : 0 };
}

let frames = 0;
renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  if (++frames === 3) (window as unknown as { __ready: object }).__ready = measure();
});
