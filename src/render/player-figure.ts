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
 * (skin at the head and hands, tunic on the body, dark legs, wooden shoes), and given the people
 * bible's toy proportions on top of the clips: a head scaled up to 1.75 and hands to 1.35, a hair
 * cap, two dot eyes and a flared tunic skirt, parented to the head and hip bones so they move with
 * every clip (design/ART_DIRECTION.md: "large heads and hands, simple faces").
 *
 * The glTF loads after the first frame: until it arrives (or if it fails) the procedural figure
 * stands in, so the opening never waits on it.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE } from './palette';
import { RIG_CLIPS, RIG_POSES, RIG_URL, loopRate, oneShotTime, type RigPose } from './rig-clips';

/** The mannequin is 1.83 m; the player is a child of about 1.45 m (design/ART_DIRECTION.md). */
export const PLAYER_RIG_SCALE = 0.8;
/** Toy proportions on the mannequin's bones, re-applied after the mixer every frame. */
export const HEAD_SCALE = 1.75;
export const HAND_SCALE = 1.35;
/** Most the hips turn from the chest while strafing, radians, and how fast they get there (1/s). */
const LEG_TURN_MAX = 1.3;
const LEG_TURN_RATE = 12;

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
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const name = (Array.isArray(m.material) ? m.material[0] : m.material).name;
      paintByBone(m, name === 'M_Joints' ? 0.8 : 1);
      m.material = body;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;   // a skinned mesh's bind-pose bounds do not follow the clips
    });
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
    }
    // In the head bone's frame +y runs up through the skull and +z is the face (bind-pose bounds:
    // x +-0.087, y -0.016..0.26, z -0.123..0.110 m, before HEAD_SCALE).
    if (this.head) {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.128, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(PALETTE.hair));
      hair.position.set(0, 0.125, -0.012);
      hair.rotation.x = -0.3;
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
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.225, 0.27, 8, 1, true), mat(PALETTE.tunic, { side: THREE.DoubleSide }));
      skirt.position.set(0, 0.02, 0.03);
      skirt.castShadow = true;
      this.hips.add(skirt);
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 8), mat(PALETTE.tunicDark));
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
    const next = this.actions.get(pose)!;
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
      const back = Math.abs(travelYaw) > Math.PI * 0.56;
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
    this.applyLook();
  }

  /** The clips key every bone's scale and rotation, so the look goes on after the mixer. */
  private applyLook(): void {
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
  }

  /** Clip time of the current pose, for tests. */
  get clipTime(): number { return this.current?.time ?? 0; }
}

const _up = new THREE.Vector3(0, 1, 0);
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion();

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Vertex colours from the palette by the bone each vertex follows most; `shade` darkens. */
function paintByBone(mesh: THREE.SkinnedMesh, shade: number): void {
  const g = mesh.geometry, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const bones = mesh.skeleton.bones.map((b) => b.name);   // GLTFLoader drops the dots: DEF-handR
  const colours = new Float32Array(J.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < J.count; i++) {
    let best = 0, w = -1;
    for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > w) { w = W.getComponent(i, k); best = J.getComponent(i, k); }
    const n = bones[best];
    c.setHex(SKIN_BONES.test(n) ? PALETTE.skin : LEG_BONES.test(n) ? PALETTE.tunicDark
      : SHOE_BONES.test(n) ? PALETTE.woodDark : PALETTE.tunic).multiplyScalar(shade);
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
  // In the hand bone's frame +y runs along the fingers; the grip sits across the palm.
  g.position.set(0, 0.08, 0.02);
  g.rotation.set(Math.PI / 2, 0, 0);
  return g;
}
