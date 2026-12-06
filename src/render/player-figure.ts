/**
 * The player on the shared rig (issue #32, sub-issue #147): the UAL mannequin driven by a
 * THREE.AnimationMixer from the clip table in rig-clips.ts.
 *
 * Presentation only. Nothing here feeds back into the simulation, so determinism is untouched.
 * - Loops (idle, walk, run...) run on the mixer's clock, scaled by `loopRate` so the feet keep pace
 *   with the ground speed.
 * - Timed one-shots (the three swings, the roll, the flinch) do not run on their own clock: every
 *   frame their clip time is set from the player's `stateTime`, so the strike lands on the tick the
 *   simulation opens its hit window, and a hit pause freezes the pose with the simulation.
 * - Cross-fade times come from the table (`blendIn`).
 * - Locked on and moving, the hips turn toward the travel direction while the chest stays on the
 *   target, so the jog's legs run where the body goes (the free set has no strafe clip).
 *
 * The look. The mannequin is recoloured from the palette by the joint each vertex follows most
 * (skin at the head and hands, tunic on the body, dark legs, wooden shoes), and reshaped to the
 * people bible's carved-toy child (design/ART_DIRECTION.md: "large heads and hands, simple faces"):
 * - Once, at load, the mannequin's sculpted muscle is smoothed away (`smoothBody`, below the
 *   head and hands), so the body reads as carved wood, not anatomy.
 * - Once, at load, the body is rebuilt in its bind pose (`reshape`): legs and arms shorter and
 *   thicker, hips and chest wider. Each bone scales its own vertices in its own frame, and its
 *   children's offsets move with it; the bind matrices are rebuilt to match. No bone carries a
 *   scale, so nothing shears when a knee or an elbow bends.
 * - Every frame, after the mixer (the clips key every bone's offset): the shortened offsets go back
 *   on, the hips come down by what the legs lost, and the head (2.4) and hands (1.35) scale up.
 * - A hair cap, two dot eyes and a flared tunic skirt ride on the head and hip bones.
 *
 * The glTF loads after the first frame: until it arrives (or if it fails) the procedural figure
 * stands in, so the opening never waits on it.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE } from './palette';
import { RIG_CLIPS, RIG_POSES, RIG_URL, loopRate, oneShotLeadIn, oneShotTime, type RigPose } from './rig-clips';

/** The mannequin is 1.83 m; the player is a child of about 1.45 m (design/ART_DIRECTION.md). */
export const PLAYER_RIG_SCALE = 0.8;
/** Toy proportions on the mannequin's bones, re-applied after the mixer every frame. */
export const HEAD_SCALE = 2.4;
export const HAND_SCALE = 1.35;
/** Most the hips turn from the chest while strafing, radians, and how fast they get there (1/s). */
const LEG_TURN_MAX = 1.3;
const LEG_TURN_RATE = 12;

/**
 * Bind-pose reshaping, per bone, in the bone's own frame: [across, along the bone, across]. The
 * mannequin is about 1:7.5 head to height; with these and HEAD_SCALE the child is about 1:3.3.
 */
const SHAPES: readonly [RegExp, readonly [number, number, number]][] = [
  [/^DEF-(thigh|shin)/, [1.25, 0.76, 1.25]],
  [/^DEF-(upper_arm|forearm)/, [1.2, 0.86, 1.2]],
  [/^DEF-spine/, [1.22, 1, 1.15]],
  [/^DEF-hips$/, [1.15, 1, 1.15]],
];
/** How far the sword turns (radians about the hand's x) from the swing grip to the thrust's. */
const THRUST_GRIP = 1.8;
/** Step 3's lunge at full weight: hips down and forward (rig units, before PLAYER_RIG_SCALE), chest pitch (radians). */
const LUNGE = { drop: 0.13, step: 0.16, pitch: 0.42 } as const;

const SKIN_BONES = /^DEF-(head|neck|hand|f_|thumb)/;
const LEG_BONES = /^DEF-(thigh|shin)/;
const SHOE_BONES = /^DEF-(foot|toe)/;

export class PlayerFigure {
  /** Added to the player's root group; hidden until the rig has loaded. */
  readonly root = new THREE.Group();
  ready = false;
  pose: RigPose | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<RigPose, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private head: THREE.Object3D | null = null;
  private hands: THREE.Object3D[] = [];
  private hips: THREE.Object3D | null = null;
  private spine: THREE.Object3D | null = null;
  private sword: THREE.Object3D | null = null;
  private swordTip: THREE.Object3D | null = null;
  /** Bones whose offsets the reshape shortened, with the parent's shape to re-apply after the mixer. */
  private shaped: [THREE.Object3D, THREE.Vector3][] = [];
  /** The hips' height in the clips is scaled by this, so the shorter legs still reach the ground. */
  private hipDrop = 1;
  /** Back-pedalling while strafing (with hysteresis, so the legs do not whip at the boundary). */
  private back = false;
  /** Current hip turn from the chest while strafing, radians; 0 otherwise. */
  legYaw = 0;

  constructor() {
    this.root.visible = false;
  }

  /** Resolves once the rig is ready or has failed; never rejects. */
  load(baseUrl: string): Promise<void> {
    return new GLTFLoader().loadAsync(new URL(RIG_URL, baseUrl).href)
      .then((gltf) => this.build(gltf.scene, gltf.animations))
      .catch((e) => { console.warn('rig: kept the procedural figure', e); });
  }

  private build(scene: THREE.Object3D, clips: THREE.AnimationClip[]): void {
    const mat = (c: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true, ...extra });
    const body = mat(0xffffff, { vertexColors: true });
    const byName = (n: string) => scene.getObjectByName(n) ?? scene.getObjectByName(n.replace('.', ''));
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    smoothBody(meshes);
    const r = reshape(meshes);
    this.shaped = r.shaped;
    this.hipDrop = r.hipDrop;
    for (const m of meshes) {
      paintByBone(m);
      m.material = body;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;   // a skinned mesh's bind-pose bounds do not follow the clips
    }
    this.head = byName('DEF-head') ?? null;
    this.hips = byName('DEF-hips') ?? null;
    this.spine = byName('DEF-spine.001') ?? null;
    this.hands = ['DEF-hand.L', 'DEF-hand.R'].map(byName).filter((h): h is THREE.Object3D => !!h);
    const hand = byName('DEF-hand.R');
    if (hand) {
      const sword = makeSword();
      sword.scale.setScalar(1 / HAND_SCALE);
      sword.position.multiplyScalar(1 / HAND_SCALE);
      hand.add(sword);
      this.sword = sword;
      this.swordTip = sword.getObjectByName('tip') ?? null;
    }
    // In the head bone's frame +y runs up through the skull and +z is the face (bind-pose bounds:
    // x +-0.087, y -0.016..0.26, z -0.123..0.110 m, before HEAD_SCALE).
    if (this.head) {
      // A bowl cut: the cap sits low and level enough that no scalp shows through its crown.
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), mat(PALETTE.hair));
      hair.position.set(0, 0.112, -0.01);
      hair.rotation.x = -0.12;
      hair.castShadow = true;
      this.head.add(hair);
      const eye = mat(0x1a1410);
      for (const x of [-0.036, 0.036]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), eye);
        e.position.set(x, 0.105, 0.104);
        this.head.add(e);
      }
    }
    // The tunic's skirt and belt, on the hips (bind-pose bounds x +-0.137, y -0.06..0.16, z -0.08..0.15).
    if (this.hips) {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.25, 8, 1, true), mat(PALETTE.tunic, { side: THREE.DoubleSide }));
      skirt.position.set(0, 0.03, 0.03);
      skirt.castShadow = true;
      this.hips.add(skirt);
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.045, 8), mat(PALETTE.tunicDark));
      belt.position.set(0, 0.14, 0.03);
      this.hips.add(belt);
    }
    scene.scale.setScalar(PLAYER_RIG_SCALE);
    this.root.add(scene);

    this.mixer = new THREE.AnimationMixer(scene);
    const clipsByName = new Map(clips.map((c) => [c.name, c]));
    const used = new Set<string>();
    for (const pose of RIG_POSES) {
      const spec = RIG_CLIPS[pose];
      const src = clipsByName.get(spec.clip);
      if (!src) continue;
      // Two poses may share a clip (run and strafe; the first and third swings): each gets its own
      // action, so their weights and times stay separate during a cross-fade.
      const clip = used.has(spec.clip) ? src.clone() : src;
      if (clip !== src) clip.name = `${spec.clip}#${pose}`;
      used.add(spec.clip);
      const a = this.mixer.clipAction(clip);
      a.setLoop(spec.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      a.clampWhenFinished = !spec.loop;
      this.actions.set(pose, a);
    }
    this.ready = true;
    this.root.visible = true;
  }

  /**
   * Pose for this frame. `stateTime` is the simulation's time in the current state; `speed` is
   * ground speed, m/s; `travelYaw` is the direction of travel relative to facing, radians (0
   * ahead, positive toward +x); `dt` is the frame's duration.
   */
  update(requested: RigPose, speed: number, stateTime: number, dt: number, travelYaw = 0): void {
    if (!this.mixer) return;
    // A pose whose clip is missing falls back to the idle, with the idle's own timing.
    const pose = this.actions.has(requested) ? requested : 'idle';
    const next = this.actions.get(pose);
    if (!next) return;
    const spec = RIG_CLIPS[pose];
    if (pose !== this.pose) {
      next.reset();
      next.time = spec.startAt ?? 0;
      next.play();
      if (this.current && this.current !== next) this.current.crossFadeTo(next, spec.blendIn, false);
      else next.fadeIn(spec.blendIn);
      this.current = next;
      this.pose = pose;
    }
    // Strafing: turn the legs toward the travel direction; moving away from the target, toward
    // the opposite direction, with the jog played backwards.
    let legTarget = 0, dir = 1;
    if (pose === 'strafe') {
      const a = Math.abs(travelYaw);
      if (a > Math.PI * 0.6) this.back = true;
      else if (a < Math.PI * 0.52) this.back = false;
      const back = this.back;
      legTarget = back ? wrapAngle(travelYaw + Math.PI) : travelYaw;
      legTarget = Math.max(-LEG_TURN_MAX, Math.min(LEG_TURN_MAX, legTarget));
      dir = back ? -1 : 1;
    }
    this.legYaw += (legTarget - this.legYaw) * Math.min(1, LEG_TURN_RATE * dt);
    const clipTime = oneShotTime(pose, stateTime);
    if (clipTime !== null) {
      next.timeScale = 0;
      next.time = Math.max(0, Math.min(next.getClip().duration, clipTime));
    } else {
      next.timeScale = spec.loop ? dir * Math.max(0.4, loopRate(pose, speed)) : 1;
    }
    this.mixer.update(dt);
    this.applyLook(clipTime === null ? 0 : stateTime);
  }

  /** The clips key every bone's scale and rotation, so the look goes on after the mixer. */
  private applyLook(stateTime: number): void {
    for (const [bone, s] of this.shaped) bone.position.multiply(s);
    if (this.hips) this.hips.position.z *= this.hipDrop;   // the hips' parent frame has z up
    this.head?.scale.setScalar(HEAD_SCALE);
    for (const h of this.hands) h.scale.setScalar(HAND_SCALE);
    if (this.hips && this.spine && Math.abs(this.legYaw) > 1e-3) {
      // Turn the hips by legYaw about the world vertical, and the spine back by the same, so the
      // chest keeps facing the target.
      const parent = this.hips.parent!;
      parent.updateWorldMatrix(true, false);
      const p = parent.getWorldQuaternion(_q1);
      const turn = _q2.setFromAxisAngle(_up, this.legYaw);
      const hipsWorld = _q3.copy(p).multiply(this.hips.quaternion);
      // hips' = P^-1 * turn * P * hips;  spine' = H^-1 * turn^-1 * H * spine
      this.hips.quaternion.premultiply(_q4.copy(p).invert().multiply(turn).multiply(p));
      const h = hipsWorld;
      this.spine.quaternion.premultiply(_q4.copy(h).invert().multiply(turn.invert()).multiply(h));
    }
    // The thrust: the sword turns from across the fist to along it while step 2 plays.
    const thrust = this.weight('attack2');
    if (this.sword) this.sword.rotation.x = Math.PI / 2 - THRUST_GRIP * thrust;
    // The finisher's lunge rises through its wind-up, peaks on the strike and eases off in recovery.
    const w3 = this.weight('attack3');
    if (w3 > 0 && this.hips && this.spine) {
      const lead = oneShotLeadIn('attack3')!, u = stateTime / lead;
      const k = w3 * (u <= 1 ? smoothstep(0.35, 1, u) : Math.max(0, 1 - (u - 1) * 1.2));
      this.hips.position.z -= LUNGE.drop * k;
      this.hips.position.y -= LUNGE.step * k;   // the hips' parent frame has -y forward
      // Pitch the chest forward about the figure's own side axis (world), over the hips.
      this.hips.updateWorldMatrix(true, false);
      const h = this.hips.getWorldQuaternion(_q3);
      const side = _v1.set(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(_q1));
      const pitch = _q2.setFromAxisAngle(side, LUNGE.pitch * k);
      this.spine.quaternion.premultiply(_q4.copy(h).invert().multiply(pitch).multiply(h));
    }
  }

  /** How much of a pose's action is showing now, 0..1. */
  private weight(pose: RigPose): number {
    const a = this.actions.get(pose);
    return a && a.isScheduled() ? a.getEffectiveWeight() : 0;
  }

  /** The sword's tip in the player's frame (metres; +z ahead, +y up), for tests. */
  tipLocal(out = new THREE.Vector3()): THREE.Vector3 {
    if (!this.swordTip) return out.set(0, 0, 0);
    this.root.updateWorldMatrix(true, true);
    this.swordTip.getWorldPosition(out);
    return this.root.worldToLocal(out);
  }

  /** Clip time of the current pose, for tests. */
  get clipTime(): number { return this.current?.time ?? 0; }
}

const _up = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion();

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Rebuilds the skinned meshes in their bind pose to the toy proportions in SHAPES. Each bone scales
 * the vertices it carries in its own frame, about its head; each child's offset from its parent
 * scales by the parent's shape, so a shortened shin carries the foot up with it. The meshes' bind
 * matrices are rebuilt to match. Returns the bones whose offsets must be re-scaled after the mixer
 * (the clips key every offset), and the factor for the hips' height.
 */
function reshape(meshes: THREE.SkinnedMesh[]): { shaped: [THREE.Object3D, THREE.Vector3][]; hipDrop: number } {
  const first = meshes[0];
  if (!first) return { shaped: [], hipDrop: 1 };
  const shapeOf = (b: THREE.Object3D) => {
    const hit = SHAPES.find(([re]) => re.test(b.name));
    return hit ? new THREE.Vector3(...hit[1]) : null;
  };
  // Bind (old) and reshaped (new) world matrices of every bone, in the skin's bind space.
  const bones = first.skeleton.bones;
  const oldBind = new Map<THREE.Object3D, THREE.Matrix4>();
  bones.forEach((b, i) => oldBind.set(b, first.skeleton.boneInverses[i].clone().invert()));
  const hips = bones.find((b) => /^DEF-hips$/.test(b.name));
  const legBones = bones.filter((b) => /^DEF-(shin|foot)[.]?L$/.test(b.name));
  const legLost = legBones.reduce((s, b) => {
    const ps = b.parent && shapeOf(b.parent);
    return s + b.position.length() * (ps ? 1 - ps.y : 0);
  }, 0);
  const hipDrop = hips && hips.position.z > 0.1 ? (hips.position.z - legLost) / hips.position.z : 1;
  const newBind = new Map<THREE.Object3D, THREE.Matrix4>();
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
  const local = new THREE.Matrix4();
  const shaped: [THREE.Object3D, THREE.Vector3][] = [];
  const visit = (b: THREE.Object3D): THREE.Matrix4 => {
    const have = newBind.get(b);
    if (have) return have;
    const old = oldBind.get(b)!;
    const parent = b.parent && oldBind.has(b.parent) ? b.parent : null;
    let m: THREE.Matrix4;
    if (!parent) m = old.clone();
    else {
      local.copy(oldBind.get(parent)!).invert().multiply(old).decompose(pos, quat, scl);
      const ps = shapeOf(parent);
      if (ps) { pos.multiply(ps); shaped.push([b, ps]); }
      if (b === hips) pos.z *= hipDrop;
      m = visit(parent).clone().multiply(local.compose(pos, quat, scl));
    }
    newBind.set(b, m);
    return m;
  };
  bones.forEach(visit);
  // Per bone, the bind-space map from old vertex to new: newBind * shape * oldBind^-1.
  const remap = new Map<THREE.Object3D, THREE.Matrix4>();
  for (const b of bones) {
    const s = shapeOf(b);
    const m = newBind.get(b)!.clone();
    if (s) m.multiply(new THREE.Matrix4().makeScale(s.x, s.y, s.z));
    remap.set(b, m.multiply(oldBind.get(b)!.clone().invert()));
  }
  const v = new THREE.Vector3(), acc = new THREE.Vector3(), t = new THREE.Vector3();
  for (const mesh of meshes) {
    const g = mesh.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
    const mats = mesh.skeleton.bones.map((b) => remap.get(b) ?? new THREE.Matrix4());
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix);
      acc.set(0, 0, 0);
      let wsum = 0;
      for (let k = 0; k < 4; k++) {
        const w = W.getComponent(i, k);
        if (w <= 0) continue;
        acc.addScaledVector(t.copy(v).applyMatrix4(mats[J.getComponent(i, k)]), w);
        wsum += w;
      }
      if (wsum > 0) P.setXYZ(i, ...acc.multiplyScalar(1 / wsum).applyMatrix4(mesh.bindMatrixInverse).toArray());
    }
    P.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    mesh.skeleton.boneInverses = mesh.skeleton.bones.map((b) => (newBind.get(b) ?? new THREE.Matrix4()).clone().invert());
  }
  return { shaped, hipDrop };
}

/**
 * Taubin smoothing (a shrink step, then an inflate step, so the limbs keep their girth) of every
 * vertex not carried mostly by the head or hands. Vertices at the same place, in any of the
 * meshes (the body and its joint panels), move together, so no seam opens.
 */
function smoothBody(meshes: THREE.SkinnedMesh[], iterations = 30): void {
  const key = (x: number, y: number, z: number) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  const ids = new Map<string, number>();
  const slot: Int32Array[] = [];
  const pts: number[] = [];
  const free: boolean[] = [];
  for (const mesh of meshes) {
    const g = mesh.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
    const bones = mesh.skeleton.bones.map((b) => b.name);
    const s = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const k = key(P.getX(i), P.getY(i), P.getZ(i));
      let id = ids.get(k);
      if (id === undefined) { id = free.length; ids.set(k, id); pts.push(P.getX(i), P.getY(i), P.getZ(i)); free.push(true); }
      let best = 0, w = -1;
      for (let c = 0; c < 4; c++) if (W.getComponent(i, c) > w) { w = W.getComponent(i, c); best = J.getComponent(i, c); }
      if (SKIN_BONES.test(bones[best]) || SHOE_BONES.test(bones[best])) free[id] = false;
      s[i] = id;
    }
    slot.push(s);
  }
  // Neighbours as flat arrays (edges of every triangle, both ways, duplicates harmless).
  const n = free.length;
  const deg = new Int32Array(n + 1);
  const tris: number[] = [];
  meshes.forEach((mesh, m) => {
    const idx = mesh.geometry.index;
    if (!idx) return;
    for (let f = 0; f < idx.count; f++) tris.push(slot[m][idx.getX(f)]);
  });
  for (let f = 0; f < tris.length; f += 3) for (let e = 0; e < 3; e++) deg[tris[f + e]] += 2;
  const start = new Int32Array(n + 1);
  for (let v = 0; v < n; v++) start[v + 1] = start[v] + deg[v];
  const adj = new Int32Array(start[n]), fill = start.slice(0, n);
  for (let f = 0; f < tris.length; f += 3) {
    for (let e = 0; e < 3; e++) {
      const v = tris[f + e];
      adj[fill[v]++] = tris[f + (e + 1) % 3];
      adj[fill[v]++] = tris[f + (e + 2) % 3];
    }
  }
  const p = Float64Array.from(pts), next = new Float64Array(p.length);
  for (let it = 0; it < iterations * 2; it++) {
    const f = it % 2 === 0 ? 0.5 : -0.53;
    for (let v = 0; v < n; v++) {
      const o = v * 3, s0 = start[v], s1 = start[v + 1];
      next[o] = p[o]; next[o + 1] = p[o + 1]; next[o + 2] = p[o + 2];
      if (!free[v] || s1 === s0) continue;
      let x = 0, y = 0, z = 0;
      for (let j = s0; j < s1; j++) { const u = adj[j] * 3; x += p[u]; y += p[u + 1]; z += p[u + 2]; }
      const k = 1 / (s1 - s0);
      next[o] += f * (x * k - p[o]); next[o + 1] += f * (y * k - p[o + 1]); next[o + 2] += f * (z * k - p[o + 2]);
    }
    p.set(next);
  }
  meshes.forEach((mesh, m) => {
    const P = mesh.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { const o = slot[m][i] * 3; P.setXYZ(i, p[o], p[o + 1], p[o + 2]); }
    P.needsUpdate = true;
  });
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Vertex colours from the palette by the bone each vertex follows most. */
function paintByBone(mesh: THREE.SkinnedMesh): void {
  const g = mesh.geometry, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const bones = mesh.skeleton.bones.map((b) => b.name);   // GLTFLoader drops the dots: DEF-handR
  const colours = new Float32Array(J.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < J.count; i++) {
    let best = 0, w = -1;
    for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > w) { w = W.getComponent(i, k); best = J.getComponent(i, k); }
    const n = bones[best];
    c.setHex(SKIN_BONES.test(n) ? PALETTE.skin : LEG_BONES.test(n) ? PALETTE.tunicDark
      : SHOE_BONES.test(n) ? PALETTE.woodDark : PALETTE.tunic);
    c.toArray(colours, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

/** The wooden practice sword, held in the right fist; the blade points out of the thumb side. */
function makeSword(): THREE.Group {
  const m = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true });
  const box = (w: number, h: number, d: number, mat: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.y = y;
    mesh.castShadow = true;
    return mesh;
  };
  const g = new THREE.Group();
  const dark = m(PALETTE.woodDark);
  g.add(box(0.05, 0.14, 0.05, dark, 0));
  g.add(box(0.22, 0.045, 0.055, dark, 0.08));
  g.add(box(0.065, 0.72, 0.03, m(PALETTE.wood), 0.46));
  const tip = new THREE.Object3D();
  tip.name = 'tip';
  tip.position.y = 0.82;
  g.add(tip);
  // In the hand bone's frame +y runs along the fingers; the grip sits across the palm.
  g.position.set(0, 0.08, 0.02);
  g.rotation.set(Math.PI / 2, 0, 0);
  return g;
}
