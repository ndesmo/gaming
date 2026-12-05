/**
 * Procedural low-poly figures with simple hierarchical rigs (no skeletons yet). Proportions follow
 * design/ART_DIRECTION.md: children are about 4.5 heads tall, with large heads and hands, so they
 * read at gameplay camera distance.
 */
import * as THREE from 'three';
import { PALETTE } from './palette';

const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });

function part(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface ChildRig {
  root: THREE.Group;
  body: THREE.Group;   // everything above the feet, for leaning and rolling
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  sword: THREE.Group | null;
  materials: THREE.MeshStandardMaterial[];
}

export interface ChildLook {
  tunic: number; tunicDark: number; hair: number; skin: number; coatLength: number; sword: boolean;
  /** A deep hood in place of hair (drawn in tunicDark). */
  hood?: boolean;
  /** Head size relative to a child's: under 1 gives adult proportions (about six heads tall). */
  headScale?: number;
  /** A ring of keys at the belt. */
  keys?: boolean;
}

export const PLAYER_LOOK: ChildLook = { tunic: PALETTE.tunic, tunicDark: PALETTE.tunicDark, hair: PALETTE.hair, skin: PALETTE.skin, coatLength: 0.42, sword: true };
// The keeper: a grown, hooded post-keeper in a long undyed coat, not a child, nothing in hand.
export const KEEPER_LOOK: ChildLook = { tunic: PALETTE.keeperCoat, tunicDark: PALETTE.keeperHood, hair: PALETTE.keeperHood, skin: 0xc79671, coatLength: 1.0, sword: false, hood: true, headScale: 0.74, keys: true };
/** The keeper is drawn at adult height. */
export const KEEPER_SCALE = 1.45;

export function makeChild(look: ChildLook): ChildRig {
  const materials: THREE.MeshStandardMaterial[] = [];
  const m = (c: number) => { const x = mat(c); materials.push(x); return x; };
  const skin = m(look.skin), tunic = m(look.tunic), dark = m(look.tunicDark), hair = m(look.hair);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Legs pivot at the hips (y 0.55).
  const leg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.55, 0);
    g.add(part(new THREE.BoxGeometry(0.13, 0.5, 0.14), dark, 0, -0.27, 0));
    g.add(part(new THREE.BoxGeometry(0.15, 0.08, 0.22), m(PALETTE.woodDark), 0, -0.52, 0.03));
    body.add(g);
    return g;
  };
  const legL = leg(-0.1), legR = leg(0.1);

  // Tunic or coat: a flared, eight-sided cone.
  const torso = part(new THREE.CylinderGeometry(0.17, 0.27 + look.coatLength * 0.12, 0.55 + look.coatLength * 0.25, 8), tunic, 0, 0.83 - look.coatLength * 0.1, 0);
  body.add(torso);
  body.add(part(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 8), dark, 0, 0.72, 0)); // belt

  const head = new THREE.Group();
  head.position.set(0, 1.2, 0);
  head.add(part(new THREE.IcosahedronGeometry(0.21, 1), skin, 0, 0.1, 0));
  if (look.hood) {
    // A hood, not hair and not a hat: a rounded cowl that wraps the head and falls below the chin,
    // open only at the face (+z is the front), with its tail (a liripipe) hanging down the back,
    // below the crown. A capelet covers the shoulders (below).
    const gap = 1.0;                             // half-width of the face opening, radians
    const cowl = part(new THREE.SphereGeometry(0.28, 12, 8, Math.PI / 2 + gap, Math.PI * 2 - 2 * gap, 0, Math.PI * 0.78), hair, 0, 0.11, -0.01);
    cowl.material = (cowl.material as THREE.MeshStandardMaterial).clone();
    (cowl.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;   // the inside shows at the face
    materials.push(cowl.material as THREE.MeshStandardMaterial);
    head.add(cowl);
    const tail = part(new THREE.ConeGeometry(0.11, 0.5, 6), hair, 0, 0.0, -0.31);
    tail.rotation.x = Math.PI + 0.45;            // apex down and a little out from the back
    head.add(tail);
  } else {
    const cap = part(new THREE.SphereGeometry(0.225, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.13, -0.02);
    cap.rotation.x = -0.25;
    head.add(cap);
  }
  const eyeM = m(0x1a1410);
  head.add(part(new THREE.SphereGeometry(0.025, 6, 4), eyeM, -0.075, 0.1, 0.19));
  head.add(part(new THREE.SphereGeometry(0.025, 6, 4), eyeM, 0.075, 0.1, 0.19));
  head.scale.setScalar(look.headScale ?? 1);
  body.add(head);

  // Arms pivot at the shoulders.
  const arm = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 1.05, 0);
    g.add(part(new THREE.BoxGeometry(0.1, 0.42, 0.11), tunic, 0, -0.2, 0));
    g.add(part(new THREE.IcosahedronGeometry(0.065, 0), skin, 0, -0.44, 0));
    body.add(g);
    return g;
  };
  const armL = arm(-0.27), armR = arm(0.27);

  let sword: THREE.Group | null = null;
  if (look.sword) {
    sword = new THREE.Group();
    sword.position.set(0, -0.45, 0.02);
    sword.add(part(new THREE.BoxGeometry(0.05, 0.12, 0.05), m(PALETTE.woodDark), 0, 0, 0));
    sword.add(part(new THREE.BoxGeometry(0.2, 0.04, 0.05), m(PALETTE.woodDark), 0, 0.07, 0));
    sword.add(part(new THREE.BoxGeometry(0.06, 0.62, 0.025), m(PALETTE.wood), 0, 0.4, 0));
    sword.rotation.x = Math.PI / 2;
    armR.add(sword);
  }
  if (look.hood) {
    // The hood's capelet: drapes from the neck over the shoulders and upper arms.
    body.add(part(new THREE.CylinderGeometry(0.26, 0.47, 0.42, 8), hair, 0, 1.0, 0));
  }
  if (look.keys) {
    // Worn on the hip, where the approach path sees it, in warm brass so it reads against the coat.
    const brass = m(PALETTE.brass);
    // A small ring at the hip edge with three keys fanned below it, each separate.
    const ring = part(new THREE.TorusGeometry(0.055, 0.013, 5, 12), brass, 0.37, 0.64, 0);
    ring.rotation.y = Math.PI / 2;
    body.add(ring);
    for (let i = 0; i < 3; i++) {
      const key = new THREE.Group();
      key.position.set(0.38, 0.6, 0);
      key.rotation.x = (i - 1) * 0.45;
      key.add(part(new THREE.BoxGeometry(0.022, 0.12, 0.022), brass, 0, -0.07, 0));        // shank
      key.add(part(new THREE.BoxGeometry(0.022, 0.03, 0.045), brass, 0, -0.12, 0.015));    // bit
      body.add(key);
    }
  }
  return { root, body, head, armL, armR, legL, legR, sword, materials };
}

export interface BriarRig { root: THREE.Group; body: THREE.Group; eyes: THREE.MeshStandardMaterial; thorns: THREE.Group }

export function makeBriar(seed: number): BriarRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const core = part(new THREE.IcosahedronGeometry(0.55, 0), mat(PALETTE.briar), 0, 0.55, 0);
  core.scale.set(1, 0.8, 1.15);
  body.add(core);
  const thorns = new THREE.Group();
  const thornM = mat(PALETTE.briarThorn);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 18; i++) {
    const t = part(new THREE.ConeGeometry(0.06, 0.45 + rnd() * 0.35, 4), thornM);
    const a = rnd() * Math.PI * 2, e = rnd() * 1.2 - 0.1;
    t.position.set(Math.cos(a) * Math.cos(e) * 0.5, 0.55 + Math.sin(e) * 0.45, Math.sin(a) * Math.cos(e) * 0.58);
    t.lookAt(t.position.clone().multiplyScalar(3).setY(t.position.y * 2.2));
    t.rotateX(Math.PI / 2);
    thorns.add(t);
  }
  body.add(thorns);
  const eyes = new THREE.MeshStandardMaterial({ color: PALETTE.briarEye, emissive: PALETTE.briarEye, emissiveIntensity: 1.2, flatShading: true });
  body.add(part(new THREE.IcosahedronGeometry(0.07, 0), eyes, -0.17, 0.72, 0.52));
  body.add(part(new THREE.IcosahedronGeometry(0.07, 0), eyes, 0.17, 0.72, 0.52));
  return { root, body, eyes, thorns };
}
