/**
 * Experiment (dream 2026-12-05-the-evening-line): can a child's growth over one year be read,
 * without sound or text, from where the tip of their evening shadow falls among last years'
 * scratches on a strip of flagstones? Isolated: imports from src/, nothing in src/ imports it.
 *
 * URL parameters: alt (sun altitude in degrees, default 6), view (wide | tip | above).
 */
import * as THREE from 'three';
import { makeStage } from '../../src/render/stage';
import { makeChild, PLAYER_LOOK } from '../../src/render/figures';

const q = new URLSearchParams(location.search);
const altDeg = Number(q.get('alt') ?? 6);
const view = q.get('view') ?? 'wide';
const grow = Number(q.get('grow') ?? 1);
const alt = (altDeg * Math.PI) / 180;

const canvas = document.getElementById('c') as HTMLCanvasElement;
const stage = makeStage({ canvas, shadowMapSize: 4096 });
const { scene, camera, sun, renderer } = stage;

// Sun due "west" (-x), so shadows run along +x down the strip.
const sunDir = new THREE.Vector3(-Math.cos(alt), Math.sin(alt), 0).normalize();
stage.sunDir.copy(sunDir);
const sc = sun.shadow.camera;
sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 300;
sc.updateProjectionMatrix();
sun.target.position.set(8, 0, 0);
sun.position.set(8 + sunDir.x * 120, sunDir.y * 120, sunDir.z * 120);
sun.color.set(0xffb070);
sun.intensity = 3.4;

// Yard: dark cobbles, with a strip of pale flagstones (the line) running east from a foot-stone.
const cobble = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshStandardMaterial({ color: 0x5d5850, roughness: 1 }));
cobble.rotation.x = -Math.PI / 2; cobble.receiveShadow = true; scene.add(cobble);
const flagMat = new THREE.MeshStandardMaterial({ color: 0xb9ae98, roughness: 0.95 });
for (let i = 0; i < 24; i++) {
  const f = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 2.6), flagMat);
  f.position.set(0.5 + i, 0.0, 0); f.receiveShadow = true; scene.add(f);
}
const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0x8b867b, roughness: 0.9 }));
foot.position.set(0, 0.02, 0); foot.receiveShadow = true; scene.add(foot);

// The child, standing on the foot-stone, back to the sun.
const child = makeChild({ ...PLAYER_LOOK, sword: false });
child.root.rotation.y = Math.PI / 2;
child.root.scale.setScalar(grow);
scene.add(child.root);
child.root.updateMatrixWorld(true);
const H0 = new THREE.Box3().setFromObject(child.root).max.y / grow; // last year's height basis
const Hnow = new THREE.Box3().setFromObject(child.root).max.y;
const H = H0;
const tip = (h: number) => h / Math.tan(alt);

// Scratches: one lane per child across the strip's width. Lane 0 is the player; lane 1 a child
// taken in their fifth year whose later marks are chalk (someone guesses each year); lane 2 an
// older child grown and gone, marks running far.
const scratch = new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 1 });
const chalk = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 1, emissive: 0x222018 });
function mark(lane: number, x: number, m: THREE.Material, w = 0.035) {
  if (x > 23.8) return;
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, 0.62), m);
  s.position.set(x, 0.026, -0.85 + lane * 0.85); s.receiveShadow = true; scene.add(s);
}
const growth = [0.82, 0.86, 0.9, 0.94, 0.97, 1.0]; // fractions of this year's height, oldest first
for (const g of growth) mark(1, tip(H * g), scratch);           // the player's lane (middle)
const taken = [0.74, 0.78, 0.82, 0.86];
for (const g of taken) mark(0, tip(H * g), scratch);            // a taken child's lane
for (const g of [0.9, 0.94, 0.98, 1.02, 1.06]) mark(0, tip(H * g), chalk, 0.05); // chalk guesses
for (const g of [0.8, 0.86, 0.92, 0.98, 1.04, 1.1, 1.16]) mark(2, tip(H * g), scratch);

// Camera views.
const views: Record<string, [THREE.Vector3, THREE.Vector3]> = {
  wide: [new THREE.Vector3(-3.2, 4.2, 6.5), new THREE.Vector3(9, 0, 0)],
  tip: [new THREE.Vector3(tip(H) - 2.0, 3.6, 2.2), new THREE.Vector3(tip(H) + 0.2, 0, 0)],
  above: [new THREE.Vector3(9, 22, 0.01), new THREE.Vector3(9, 0, 0)],
};
const [eye, look] = views[view] ?? views.wide!;
camera.position.copy(eye); camera.lookAt(look);
scene.fog = new THREE.Fog(0xe0a878, 40, 160);

let frames = 0;
renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  if (++frames === 3) (window as unknown as { __ready: object }).__ready = { H, Hnow, tipNow: tip(Hnow), tipLen: tip(H), yearStep: tip(H) - tip(H * 0.97) };
});
