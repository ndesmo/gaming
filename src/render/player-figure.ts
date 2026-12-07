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
 * The look. Behind a flag, off by default (GameOptions.rigFigure): the mannequin's body is not
 * yet the people bible's carved toy; that body is #33/#149's, made with /model. Until then, only
 * recolouring and add-ons: each vertex takes a palette colour by the joint it follows most (skin
 * at the head and hands, tunic on the body, dark legs, wooden shoes); after the mixer the head
 * scales to 1.75 and the hands to 1.35; a hair cap, dot eyes and a tunic skirt ride on the bones.
 *
 * The three blows read from the play camera, behind the player:
 * - Step 1, the swing: the blade sweeps across the front.
 * - Step 2, the thrust: the cross punch with the legs held in the sword stance (Sword_Idle's first
 *   frame), and the sword angled out to the sword side and up, so the blade clears the body.
 * - Step 3, the overhead chop: through the held wind-up the blade stands up over the head (a tall,
 *   upright silhouette, where step 1 coils low behind the shoulder), then on the strike it chops
 *   down ahead while the hips drop and step in, the chest pitches over the blow and the feet spread.
 *
 * Procedural layers (#148), on top of the mixer:
 * - Lean into turns: while the legs run (walk, run, sprint), the whole figure rolls about its feet
 *   toward the inside of the turn, by ground speed times how fast the facing turns (the
 *   simulation's `yawRate`, set per tick), capped; it leans in quickly and straightens more slowly (LEAN).
 * - Head look-at: given a point (the locked-on briar, or someone near enough to talk to), the head
 *   turns and tips toward it within a neck's reach (LOOK), and lets go when the point is behind the
 *   shoulder. Off during swings, rolls and flinches, so the blows keep their own head.
 * - Foot IK on slopes: the hips sink to the lower foot's ground and each knee bends to put its
 *   ankle over its own ground, soles tipped to the slope (FOOT_IK). Off in the roll and when down.
 *
 * - Hit reactions: each blow that reaches the player (Player.lastHit) jolts the chest, and a beat
 *   later the head, in the direction it pushes, on top of whatever is playing: a hurt's flinch, the
 *   guard, a swing. It snaps in fast and settles (JOLT); a blow from behind or the side tips the
 *   body that way, where the flinch clip alone always rocks back. Strongest when it hurts, then a
 *   ward, a block, and least on a parry. A jarred block (a press too soon after letting go, the
 *   visible half of the duller `block-early` sound) tips the body only as much as a block: the
 *   mistake is in the guard, not the footing, so it differs in shape, not size. The sword arm is
 *   knocked out of line about the figure's forward axis (JOLT.knock), throwing the blade up and out
 *   beside the shoulder whichever way the blow pushed: a silhouette a plain block never makes. Only
 *   while the guard holds: leave it (a counter swing, a dodge) and the knock fades out at once (KNOCK_FADE).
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
/** Bigger head and hands on the mannequin's bones, re-applied after the mixer every frame. */
export const HEAD_SCALE = 1.75;
export const HAND_SCALE = 1.35;
/** Most the hips turn from the chest while strafing, radians, and how fast they get there (1/s). */
const LEG_TURN_MAX = 1.3;
const LEG_TURN_RATE = 12;

/** The thrust's blade direction in the player's frame: [toward the sword side, up, ahead]. */
const THRUST_DIR = [1, 0.15, 0.85] as const;
/**
 * Step 3's raised-blade finisher, blade directions in the player's frame (as THRUST_DIR): raised
 * above the head early in the wind-up, then brought down ahead, low and a little out to the sword
 * side. `raise` and `fall` are the spans of the lead-in (0..1) it turns up over and comes down
 * over; the lead-in ends on the tick the simulation resolves the hit, so the contact frame and the
 * hitstop hold the blade down, not overhead.
 */
const CHOP = { up: [0, 1, -0.12], down: [0.7, 0.12, 1], raise: [0, 0.35], fall: [0.45, 1] } as const;
/**
 * Step 3's lunge at full weight: hips down and forward (rig units, before PLAYER_RIG_SCALE), chest
 * pitch (radians), leg spread (radians); `ease` is how fast it lets go after the strike (1/s).
 */
const LUNGE = { drop: 0.13, step: 0.16, pitch: 0.42, spread: 0.32, ease: 6.5 } as const;

/**
 * Lean into turns. The wanted roll, radians, is `max * tanh(speed * yawRate / full)`: ground speed,
 * m/s, times how fast the facing turned on the last tick, rad/s (m/s times rad/s is the sideways
 * acceleration, m/s^2). A steady curve at a run leans and holds it; a walk or a slight correction
 * barely leans. The turn rate counts only up to `turn` (rad/s): on a step turn the facing swings at
 * the simulation's 14 rad/s, faster than a body could lean into, so a step turn leans like the
 * tightest curve for as long as the facing is still swinging, and a reversal leans longer, and so
 * further, than a diagonal. `rise` and `fall` are how fast the roll goes in and comes
 * back (1/s): the slower fall lets a short step turn's lean be seen after the facing has caught up.
 */
export const LEAN = { max: 0.2, full: 14, turn: 5, rise: 12, fall: 5 } as const;

/** The roll the lean heads for, radians (positive toward the figure's +x, the inside of a +yaw turn). */
export function leanTarget(speed: number, yawRate: number): number {
  const rate = Math.max(-LEAN.turn, Math.min(LEAN.turn, yawRate));
  return LEAN.max * Math.tanh(speed * rate / LEAN.full);
}

/** The lean after `dt` seconds following `want`: quick in, slower out. */
export function leanStep(lean: number, want: number, dt: number): number {
  const rate = Math.abs(want) > Math.abs(lean) || want * lean < 0 ? LEAN.rise : LEAN.fall;
  return lean + (want - lean) * (1 - Math.exp(-rate * dt));
}

/**
 * Head look-at: the most the head turns (yaw) and tips (pitch), radians; past `giveUp` of yaw the
 * point is behind the shoulder and the head lets go; `rate` is how fast it follows (1/s); `range`
 * is how near, metres, someone must be to be looked at.
 */
export const LOOK = { yawMax: 1.0, pitchMax: 0.45, giveUp: 1.9, rate: 6, range: 7 } as const;
/**
 * Foot IK on slopes. The clips are made on flat ground: on a slope one foot hangs in the air and
 * the other sinks. Under each ankle the ground's height is read against the figure's origin (the
 * player's feet); the hips sink by the lower foot's shortfall (up to `drop`, metres), and each leg
 * then bends at the knee to put its ankle back over its own ground (a lift of up to `raise`). The
 * soles tip toward the slope, up to `tilt` radians. Everything eases at `rate` (1/s), so a step
 * onto a slope or off a ledge settles rather than snaps. Off in the roll and when down.
 */
export const FOOT_IK = { drop: 0.3, raise: 0.35, tilt: 0.35, rate: 14, snap: 0.5 } as const;
const PLANTING: ReadonlySet<RigPose> = new Set(RIG_POSES.filter((p) => p !== 'dodge' && p !== 'down'));

/**
 * The plant for ground `dl`, `dr` metres above the figure's origin under the left and right ankle,
 * into `out`: [how far the hips sink, how far the left and the right ankle then rise relative to
 * where the sunk hips carry them].
 */
export function footPlant(dl: number, dr: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const drop = Math.min(FOOT_IK.drop, Math.max(0, -Math.min(dl, dr)));
  const lift = (d: number) => Math.max(-FOOT_IK.drop, Math.min(FOOT_IK.raise, d + drop));
  out[0] = drop; out[1] = lift(dl); out[2] = lift(dr);
  return out;
}

/**
 * Two-bone IK in world space: hip `a`, knee `b`, ankle `c`, target `t`. Writes `knee`, the world
 * rotation about the knee that sets the leg's reach to |t - a| (clamped to what the leg can do), and
 * `swing`, the world rotation about the hip that then carries the ankle onto the line to `t`. The
 * thigh's world rotation becomes swing * thigh, the shin's swing * knee * shin. `bend` is the axis a
 * straight leg bends about (the figure's side axis), used only when the knee gives no plane.
 */
export function twoBoneIK(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, t: THREE.Vector3,
  bend: THREE.Vector3, knee: THREE.Quaternion, swing: THREE.Quaternion): void {
  const lab = a.distanceTo(b), lbc = b.distanceTo(c);
  const reach = Math.max(Math.abs(lab - lbc) + 1e-3, Math.min(lab + lbc - 1e-3, a.distanceTo(t)));
  const ba = _k1.subVectors(a, b).normalize(), bc = _k2.subVectors(c, b).normalize();
  const now = Math.acos(clamp1(ba.dot(bc)));
  const want = Math.acos(clamp1((lab * lab + lbc * lbc - reach * reach) / (2 * lab * lbc)));
  const axis = _k3.crossVectors(ba, bc);
  // Turning bc about ba x bc by +d opens the knee; a straight leg opens about -bend (knee forward).
  if (axis.lengthSq() < 1e-8) axis.copy(bend).negate(); else axis.normalize();
  knee.setFromAxisAngle(axis, want - now);
  const c1 = _k4.subVectors(c, b).applyQuaternion(knee).add(b).sub(a).normalize();
  swing.setFromUnitVectors(c1, _k1.subVectors(t, a).normalize());
}

/**
 * Hit reactions: the tip of the chest at its peak, radians, by how the blow was taken; `peak` is
 * when it peaks, seconds after the blow; the head follows `lag` seconds later and goes `head` as
 * far again, relative to the chest (a whip, not a block of wood).
 */
export const JOLT = { hurt: 0.3, warded: 0.2, jarred: 0.14, blocked: 0.14, parried: 0.08, peak: 0.07, lag: 0.04, head: 0.5, knock: 0.7 } as const;
export type JoltKind = 'hurt' | 'warded' | 'jarred' | 'blocked' | 'parried';

/** Which way about the figure's forward axis throws the sword arm up (measured in rig.spec.ts). */
const KNOCK_SIGN = -1;
/** Once the pose leaves the guard, the knock fades with this time constant, seconds: it is a tell of the guard, not part of a counter swing. */
const KNOCK_FADE = 0.04;

/** The jolt's shape, `t` seconds after the blow: 0 before it, 1 at JOLT.peak, settled by about half a second. */
export function joltCurve(t: number): number {
  // Long after (or never: t is Infinity before the first blow), 0, not Infinity * 0.
  if (!(t > 0) || t > 20 * JOLT.peak) return 0;
  const u = t / JOLT.peak;
  return u * Math.exp(1 - u);
}

const LEANING: ReadonlySet<RigPose> = new Set(['walk', 'run', 'sprint']);
const LOOKING: ReadonlySet<RigPose> = new Set(['idle', 'walk', 'run', 'sprint', 'strafe', 'guard', 'talk']);

const SKIN_BONES = /^DEF-(head|neck|hand|f_|thumb)/;
const LEG_BONES = /^DEF-(thigh|shin)/;
const SHOE_BONES = /^DEF-(foot|toe)/;

export class PlayerFigure {
  /** Added to the player's root group; hidden until the rig has loaded. */
  readonly root = new THREE.Group();
  ready = false;
  pose: RigPose | null = null;
  /** Poses whose clip the glTF lacks (they fall back to the idle); tests assert it stays empty. */
  readonly missing: RigPose[] = [];
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<RigPose, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private head: THREE.Object3D | null = null;
  private hands: THREE.Object3D[] = [];
  private hips: THREE.Object3D | null = null;
  private spine: THREE.Object3D | null = null;
  /** The sword arm's upper bone, knocked out of line by a jarred block. */
  private swordArm: THREE.Object3D | null = null;
  private sword: THREE.Object3D | null = null;
  private swordTip: THREE.Object3D | null = null;
  private thighs: THREE.Object3D[] = [];
  /** Per leg [left, right]: thigh, shin and foot bones, for the foot IK. */
  private legs: { thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D }[] = [];
  /** The ground's height at a point (x, z), metres; until it is set the feet are not planted. */
  ground: ((x: number, z: number) => number) | null = null;
  /** Foot IK now, eased: how much is on (0..1) and the ground under each ankle against the origin, metres. */
  plantOn = 0;
  readonly plant: [number, number] = [0, 0];
  private readonly soleUp = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)];
  private readonly groundN = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)];
  private readonly kneeAhead: [number, number] = [0, 0];
  private readonly planted: [number, number, number] = [0, 0, 0];
  private meshes: THREE.SkinnedMesh[] = [];
  /** Step 3's lunge shape (0..1) on the last frame it was the pose, so an interrupted lunge fades out. */
  private lunge = 0;
  /** Step 3's chop on the last frame it was the pose: how far the blade is raised and how far down (0..1). */
  private chopUp = 0;
  private chopDown = 0;
  /** Back-pedalling while strafing (with hysteresis, so the legs do not whip at the boundary). */
  private back = false;
  /** Current hip turn from the chest while strafing, radians; 0 otherwise. */
  legYaw = 0;
  /** Current roll into the turn, radians (positive leans toward the figure's +x side). */
  lean = 0;
  /** Current head turn toward the look point, radians: [yaw (toward +x), pitch (up)]. */
  readonly look: [number, number] = [0, 0];
  /** The current hit reaction: the chest's tip now, radians, and the push it follows (world x z, unit). */
  jolt = 0;
  /** The sword arm's knock now, radians: only a jarred block knocks it (JOLT.knock). */
  knock = 0;
  private knockAmp = 0;
  readonly joltDir: [number, number] = [0, 1];
  private joltN = -1;
  private joltT = Infinity;
  private joltAmp = 0;
  /** The jolt put on the chest and head last frame (local, premultiplied), taken off before the mixer runs. */
  private readonly joltApplied = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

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
    this.meshes = meshes;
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
    this.swordArm = byName('DEF-upper_arm.R') ?? null;
    this.thighs = ['DEF-thigh.L', 'DEF-thigh.R'].map(byName).filter((h): h is THREE.Object3D => !!h);
    for (const side of ['L', 'R']) {
      const [thigh, shin, foot] = ['thigh', 'shin', 'foot'].map((b) => byName(`DEF-${b}.${side}`));
      if (thigh && shin && foot) this.legs.push({ thigh, shin, foot });
    }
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
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.25, 8, 1, true), mat(PALETTE.tunic, { side: THREE.DoubleSide }));
      skirt.position.set(0, 0.02, 0.03);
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
    // The thrust keeps its feet: Punch_Cross's legs and hip height give way to the sword stance's.
    const punch = clipsByName.get(RIG_CLIPS.attack2.clip), stance = clipsByName.get(RIG_CLIPS.guard.clip);
    if (punch && stance) clipsByName.set(punch.name, plantLegs(punch, stance));
    const used = new Set<string>();
    for (const pose of RIG_POSES) {
      const spec = RIG_CLIPS[pose];
      const src = clipsByName.get(spec.clip);
      if (!src) { this.missing.push(pose); continue; }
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
   * ahead, positive toward +x); `dt` is the frame's duration; `yawRate` is how fast the facing turned on
   * the last tick, rad/s (Player.yawRate), for the lean; `lookAt` is a world point for the head to turn toward, or null.
   */
  update(requested: RigPose, speed: number, stateTime: number, dt: number, travelYaw = 0,
    yawRate = 0, lookAt: THREE.Vector3 | null = null,
    hit: { readonly n: number; readonly dx: number; readonly dz: number; readonly kind: JoltKind } | null = null,
    grounded = true): void {
    if (!this.mixer) return;
    if (hit && hit.n !== this.joltN) {
      // The first sight of the counter is not a blow (the figure loaded after it), only a later change.
      if (this.joltN >= 0) { this.joltT = 0; this.joltAmp = JOLT[hit.kind]; this.knockAmp = hit.kind === 'jarred' ? JOLT.knock : 0; this.joltDir[0] = hit.dx; this.joltDir[1] = hit.dz; }
      this.joltN = hit.n;
    } else if (dt > 0) this.joltT += dt;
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
    if (pose !== 'guard' && dt > 0) this.knockAmp *= Math.exp(-dt / KNOCK_FADE);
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
    // Lean: from the simulation's turn rate, which holds between ticks, so the frame rate does not change it.
    if (dt > 0) this.lean = leanStep(this.lean, LEANING.has(pose) ? leanTarget(speed, yawRate) : 0, dt);
    // Rolling about the forward axis by -lean tips the head toward +x; the root's origin is the feet.
    this.root.rotation.z = -this.lean;
    // Some clips (the guard) hold the spine still and carry no track for it, so the mixer does not
    // rewrite it: take off last frame's jolt first, or it piles up frame on frame.
    [this.spine, this.head, this.swordArm].forEach((bone, i) => { bone?.quaternion.premultiply(_q1.copy(this.joltApplied[i]).invert()); this.joltApplied[i].identity(); });
    this.mixer.update(dt);
    this.applyLook(clipTime === null ? 0 : stateTime);
    this.aimHead(LOOKING.has(pose) ? lookAt : null, dt);
    this.applyJolt();
    // Last, after every layer that moves the hips or legs (the lunge's spread included).
    // Not in the air: off a drop the ground under the feet is far below, and the hips would sink to it.
    this.plantFeet(PLANTING.has(pose) && grounded, dt);
  }

  /** Foot IK (FOOT_IK): sink the hips to the lower foot's ground, bend each knee to its own. */
  private plantFeet(on: boolean, dt: number): void {
    if (!this.ground || !this.hips || this.legs.length !== 2) return;
    this.root.updateWorldMatrix(true, true);
    const rootY = this.root.getWorldPosition(_v1).y;
    const k = dt > 0 ? 1 - Math.exp(-FOOT_IK.rate * dt) : 0;
    this.plantOn += ((on ? 1 : 0) - this.plantOn) * k;
    for (let i = 0; i < 2; i++) {
      const f = this.legs[i].foot.getWorldPosition(_v2);
      const d = Math.max(-1, Math.min(1, this.ground(f.x, f.z) - rootY));
      // A jump in the ground reading (a teleport, a respawn) is taken at once, not eased across.
      this.plant[i] = Math.abs(d - this.plant[i]) > FOOT_IK.snap ? d : this.plant[i] + (d - this.plant[i]) * k;
    }
    const w = this.plantOn;
    if (w < 1e-3) return;
    const [drop, liftL, liftR] = footPlant(this.plant[0], this.plant[1], this.planted);
    // Sink the hips straight down in world terms.
    const hp = this.hips.parent!;
    const at = this.hips.getWorldPosition(_v1);
    at.y -= drop * w;
    this.hips.position.copy(hp.worldToLocal(at));
    this.hips.updateWorldMatrix(false, true);
    const rootQ = this.root.getWorldQuaternion(_q1);
    const bend = _v3.set(1, 0, 0).applyQuaternion(rootQ);
    for (let i = 0; i < 2; i++) {
      const { thigh, shin, foot } = this.legs[i];
      const a = thigh.getWorldPosition(_p1), b = shin.getWorldPosition(_p2), c = foot.getWorldPosition(_p3);
      const footQ = foot.getWorldQuaternion(_q5);
      // The sole tips toward the slope: the ground's normal under the ankle, capped.
      const e = 0.15, g = this.ground;
      const n = _v2.set(g(c.x - e, c.z) - g(c.x + e, c.z), 2 * e, g(c.x, c.z - e) - g(c.x, c.z + e)).normalize();
      const tiltQ = _q6.setFromUnitVectors(_up, n);
      const ang = 2 * Math.acos(Math.min(1, Math.abs(tiltQ.w)));
      // From no turn toward the full one: capped, then weighted. (Not slerpQuaternions(_, tiltQ, _),
      // which copies its first argument into tiltQ before reading it, so the tilt was always none.)
      const f = (ang > FOOT_IK.tilt ? FOOT_IK.tilt / ang : 1) * w;
      tiltQ.copy(_q0.identity().slerp(tiltQ, f));
      const t = _p4.copy(c);
      t.y += (i === 0 ? liftL : liftR) * w;
      const knee = _q2, swing = _q3;
      twoBoneIK(a, b, c, t, bend, knee, swing);
      const thighW = thigh.getWorldQuaternion(_q4), shinW = shin.getWorldQuaternion(_q7);
      // thigh' = P^-1 * swing * P * thigh;  shin' = shin * S^-1 * knee * S (S the shin's old world rotation)
      const P = thighW.multiply(_q8.copy(thigh.quaternion).invert());
      thigh.quaternion.premultiply(_q8.copy(P).invert().multiply(swing).multiply(P));
      shin.quaternion.multiply(_q8.copy(shinW).invert().multiply(knee).multiply(shinW));
      // The foot keeps its old world rotation, tipped to the slope.
      shin.updateWorldMatrix(true, false);
      foot.quaternion.copy(shin.getWorldQuaternion(_q8).invert().multiply(tiltQ.multiply(footQ)));
      foot.updateWorldMatrix(false, true);
      // For the probe: the sole's turn applied to up, against the ground's normal and the knee's bend.
      this.soleUp[i].set(0, 1, 0).applyQuaternion(foot.getWorldQuaternion(_q8).multiply(footQ.invert()));
      this.groundN[i].copy(n);
      const ka = thigh.getWorldPosition(_p1), kb = shin.getWorldPosition(_p2), kc = foot.getWorldPosition(_p3);
      const fwd = _v3.set(0, 0, 1).applyQuaternion(rootQ);
      // How far the knee stands ahead of the hip-ankle line, along the figure's forward.
      const s = Math.max(0, Math.min(1, (ka.y - kb.y) / Math.max(1e-6, ka.y - kc.y)));
      this.kneeAhead[i] = kb.sub(ka.lerp(kc, s)).dot(fwd);
      bend.set(1, 0, 0).applyQuaternion(rootQ);
    }
  }

  /**
   * For tests: per foot [left, right], how high the ankle stands over the ground under it, metres,
   * and the ground's height under each ankle against the figure's origin.
   */
  feetProbe(): number[] {
    if (!this.ground || this.legs.length !== 2) return [];
    this.root.updateWorldMatrix(true, true);
    const rootY = this.root.getWorldPosition(_v1).y;
    const out: number[] = [];
    for (const l of this.legs) { const f = l.foot.getWorldPosition(_v2); out.push(f.y - this.ground(f.x, f.z)); }
    for (const l of this.legs) { const f = l.foot.getWorldPosition(_v2); out.push(this.ground(f.x, f.z) - rootY); }
    return out;
  }

  /**
   * For tests, per foot [left, right], from the last plant: the sole's tilt from upright and from
   * the ground's normal under it, and the ground's slope there, radians; the knee ahead of the
   * hip-ankle line along the figure's forward, metres.
   */
  poseProbe(): number[] {
    const out: number[] = [];
    for (let i = 0; i < 2; i++) out.push(this.soleUp[i].angleTo(_up), this.soleUp[i].angleTo(this.groundN[i]), this.groundN[i].angleTo(_up));
    out.push(this.kneeAhead[0], this.kneeAhead[1]);
    return out;
  }

  /** Tip the chest, then the head, along the last blow's push (world), after the look; before the feet plant. */
  private applyJolt(): void {
    this.jolt = this.joltAmp * joltCurve(this.joltT);
    const head = this.joltAmp * JOLT.head * joltCurve(this.joltT - JOLT.lag);
    this.knock = this.knockAmp * joltCurve(this.joltT);
    if (!(this.jolt >= 1e-3 || head >= 1e-3 || this.knock >= 1e-3)) return;
    // About the ground axis across the push (up x push), a positive turn carries the top along the push.
    const axis = _v1.set(this.joltDir[1], 0, -this.joltDir[0]);
    // The sword arm is knocked about the figure's own forward axis instead (KNOCK_SIGN), which
    // throws the blade up and out beside the shoulder whichever way the blow pushed.
    const fwd = _v3.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(_q4));
    for (const [i, bone, angle] of [[0, this.spine, this.jolt], [1, this.head, head], [2, this.swordArm, this.knock]] as const) {
      if (!bone) continue;
      const parent = bone.parent!;
      parent.updateWorldMatrix(true, false);
      const p = parent.getWorldQuaternion(_q1);
      const tip = i === 2 ? _q2.setFromAxisAngle(fwd, KNOCK_SIGN * angle) : _q2.setFromAxisAngle(axis, angle);
      const local = this.joltApplied[i].copy(p).invert().multiply(tip).multiply(p);
      bone.quaternion.premultiply(local);
    }
  }

  /** Turn the head toward `at` (world), within LOOK's reach, eased; null lets it go. */
  private aimHead(at: THREE.Vector3 | null, dt: number): void {
    if (!this.head) return;
    let yaw = 0, pitch = 0;
    if (at) {
      this.root.updateWorldMatrix(true, true);
      const from = this.root.worldToLocal(this.head.getWorldPosition(_v1));
      const to = this.root.worldToLocal(_v2.copy(at)).sub(from);
      const y = Math.atan2(to.x, to.z);
      if (Math.abs(y) < LOOK.giveUp) {
        yaw = Math.max(-LOOK.yawMax, Math.min(LOOK.yawMax, y));
        pitch = Math.max(-LOOK.pitchMax, Math.min(LOOK.pitchMax, Math.atan2(to.y, Math.hypot(to.x, to.z))));
      }
    }
    if (dt > 0) {
      const k = 1 - Math.exp(-LOOK.rate * dt);
      this.look[0] += (yaw - this.look[0]) * k;
      this.look[1] += (pitch - this.look[1]) * k;
    }
    if (Math.abs(this.look[0]) < 1e-3 && Math.abs(this.look[1]) < 1e-3) return;
    // In world terms: tip about the figure's side axis, then turn about its up axis; the head's
    // rotation becomes P^-1 * turn * P * head, P its parent's world rotation.
    const r = this.root.getWorldQuaternion(_q1);
    const turn = _q2.setFromAxisAngle(_v1.set(0, 1, 0).applyQuaternion(r), this.look[0])
      .multiply(_q3.setFromAxisAngle(_v2.set(1, 0, 0).applyQuaternion(r), -this.look[1]));
    const parent = this.head.parent!;
    parent.updateWorldMatrix(true, false);
    const p = parent.getWorldQuaternion(_q3);
    this.head.quaternion.premultiply(_q4.copy(p).invert().multiply(turn).multiply(p));
  }

  /** The clips key every bone's scale and rotation, so the look goes on after the mixer. */
  private applyLook(stateTime: number): void {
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
    // The finisher: the blade goes up over the head early in the wind-up (a tall, upright
    // silhouette from behind, where the first swing coils low behind the shoulder), then chops
    // down ahead, landing on the hit tick. Cut short, it holds and fades out with the clip's weight.
    const w3 = this.weight('attack3');
    if (this.pose === 'attack3') {
      const lead = oneShotLeadIn('attack3')!, u = stateTime / lead;
      this.chopUp = smoothstep(CHOP.raise[0], CHOP.raise[1], u);
      this.chopDown = smoothstep(CHOP.fall[0], CHOP.fall[1], u);
      // The finisher's lunge rises through its wind-up, peaks on the strike and eases off in
      // recovery. Cut short (a roll, a hit), the shape it had holds and fades out with the weight.
      this.lunge = u <= 1 ? smoothstep(0.35, 1, u) : Math.max(0, 1 - (stateTime - lead) * LUNGE.ease);
    }
    // The thrust: the sword turns from the swing grip (across the fist) to point out along
    // THRUST_DIR, mirrored to whichever side the sword hand is on.
    const thrust = this.weight('attack2');
    if (this.sword) {
      this.sword.quaternion.setFromEuler(_e.set(Math.PI / 2, 0, 0));
      const hand = this.sword.parent;
      if (thrust > 0 && hand) this.pointSword(hand, THRUST_DIR, thrust);
      if (w3 > 0 && hand && this.chopUp > 0) {
        const t = this.chopDown;
        const d = [0, 1, 2].map((i) => CHOP.up[i] * (1 - t) + CHOP.down[i] * t) as [number, number, number];
        this.pointSword(hand, d, w3 * this.chopUp);
      }
    }
    if (w3 > 0 && this.hips && this.spine) {
      const k = w3 * this.lunge;
      this.hips.position.z -= LUNGE.drop * k;
      this.hips.position.y -= LUNGE.step * k;   // the hips' parent frame has -y forward
      // Pitch the chest forward about the figure's own side axis (world), over the hips.
      this.hips.updateWorldMatrix(true, false);
      const h = this.hips.getWorldQuaternion(_q3);
      const side = _v1.set(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(_q1));
      const pitch = _q2.setFromAxisAngle(side, LUNGE.pitch * k);
      this.spine.quaternion.premultiply(_q4.copy(h).invert().multiply(pitch).multiply(h));
      // The feet spread to carry the dropped hips, so the lunge reads from behind as well.
      const fwd = _v1.set(0, 0, 1).applyQuaternion(this.root.getWorldQuaternion(_q1));
      for (const t of this.thighs) {
        const out = Math.sign(this.root.worldToLocal(t.getWorldPosition(_v2)).x) || 1;
        t.parent!.updateWorldMatrix(true, false);
        const p = t.parent!.getWorldQuaternion(_q3);
        const tilt = _q2.setFromAxisAngle(fwd, out * LUNGE.spread * k);
        t.quaternion.premultiply(_q4.copy(p).invert().multiply(tilt).multiply(p));
      }
    }
  }

  /**
   * Turn the sword toward `d` (player's frame: [toward the sword side, up, ahead]; x mirrored to
   * whichever side the sword hand is on), by `amount` from where it is now.
   */
  private pointSword(hand: THREE.Object3D, d: readonly number[], amount: number): void {
    this.root.updateWorldMatrix(true, true);
    const side = Math.sign(this.root.worldToLocal(hand.getWorldPosition(_v1)).x) || -1;
    const dir = _v1.set(d[0] * side, d[1], d[2]).normalize();
    // sword (in hand) = hand^-1 * root * (blade +y onto dir)
    const want = _q2.setFromUnitVectors(_up, dir).premultiply(this.root.getWorldQuaternion(_q1));
    want.premultiply(hand.getWorldQuaternion(_q3).invert());
    this.sword!.quaternion.slerp(want, Math.min(1, amount));
  }

  /** How much of a pose's action is showing now, 0..1. */
  private weight(pose: RigPose): number {
    const a = this.actions.get(pose);
    return a && a.isScheduled() ? a.getEffectiveWeight() : 0;
  }

  /**
   * For tests, the rendered pose in world terms: the head's offset from the feet (metres, x y z) and
   * the face's forward direction on the ground (x z, unit), from the head bone's +z.
   */
  headProbe(): number[] {
    if (!this.head) return [0, 0, 0, 0, 0];
    this.root.updateWorldMatrix(true, true);
    const off = this.head.getWorldPosition(_v1).sub(this.root.getWorldPosition(_v2));
    const f = _v2.set(0, 0, 1).applyQuaternion(this.head.getWorldQuaternion(_q1)).setY(0).normalize();
    return [off.x, off.y, off.z, f.x, f.z];
  }

  /** The sword's tip in the player's frame (metres; +z ahead, +y up), for tests. */
  tipLocal(out = new THREE.Vector3()): THREE.Vector3 {
    if (!this.swordTip) return out.set(0, 0, 0);
    this.root.updateWorldMatrix(true, true);
    this.swordTip.getWorldPosition(out);
    return this.root.worldToLocal(out);
  }

  /** For tests: how high the sword's tip is over the ground under it, metres. */
  tipOverGround(): number {
    if (!this.swordTip || !this.ground) return 0;
    this.root.updateWorldMatrix(true, true);
    const t = this.swordTip.getWorldPosition(_v1);
    return t.y - this.ground(t.x, t.z);
  }

  /**
   * For tests: how far the sword's tip lies outside the body's screen rectangle, in pixels (the
   * skinned body only, as posed now; negative when the tip is over the body). Slow: tests only.
   */
  tipClearance(camera: THREE.Camera, width: number, height: number): number {
    if (!this.swordTip || !this.meshes.length) return 0;
    const [x0, y0, x1, y1] = this.bodyRect(camera);
    const t = this.swordTip.getWorldPosition(_v1).project(camera);
    const dx = Math.max(x0 - t.x, t.x - x1) * width / 2, dy = Math.max(y0 - t.y, t.y - y1) * height / 2;
    return dx > 0 || dy > 0 ? Math.hypot(Math.max(0, dx), Math.max(0, dy)) : Math.max(dx, dy);
  }

  /**
   * For tests: the sword's tip on screen against the body's screen rectangle, in pixels:
   * [right of the body's centre, above the body's top]. Slow: tests only.
   */
  tipScreen(camera: THREE.Camera, width: number, height: number): [number, number] {
    if (!this.swordTip || !this.meshes.length) return [0, 0];
    const [x0, , x1, y1] = this.bodyRect(camera);
    const t = this.swordTip.getWorldPosition(_v1).project(camera);
    return [(t.x - (x0 + x1) / 2) * width / 2, (t.y - y1) * height / 2];
  }

  /** The skinned body's screen rectangle as posed now, normalised device coordinates [x0, y0, x1, y1]. */
  private bodyRect(camera: THREE.Camera): [number, number, number, number] {
    this.root.updateWorldMatrix(true, true);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const v = _v1;
    for (const m of this.meshes) {
      m.skeleton.update();
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i += 2) {
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).project(camera);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
    }
    return [x0, y0, x1, y1];
  }

  /** Clip time of the current pose, for tests. */
  get clipTime(): number { return this.current?.time ?? 0; }
}

const _up = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3(), _p4 = new THREE.Vector3();
const _k1 = new THREE.Vector3(), _k2 = new THREE.Vector3(), _k3 = new THREE.Vector3(), _k4 = new THREE.Vector3();
const _q0 = new THREE.Quaternion(), _q5 = new THREE.Quaternion(), _q6 = new THREE.Quaternion(), _q7 = new THREE.Quaternion(), _q8 = new THREE.Quaternion();
const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));
const _e = new THREE.Euler();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion();

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}



/**
 * A copy of `clip` whose legs and hip height hold `stance`'s first frame: the upper body plays the
 * blow, the feet stay planted. Track names are `<bone>.<property>`, dots dropped from bone names.
 */
function plantLegs(clip: THREE.AnimationClip, stance: THREE.AnimationClip): THREE.AnimationClip {
  const planted = (n: string) => /^DEF-(thigh|shin|foot|toe)/.test(n) || n === 'DEF-hips.position';
  const held = stance.tracks.filter((t) => planted(t.name)).map((t) => {
    const size = t.getValueSize();
    const T = t.constructor as new (name: string, times: number[], values: number[]) => THREE.KeyframeTrack;
    return new T(t.name, [0], Array.from(t.values.slice(0, size)));
  });
  const names = new Set(held.map((t) => t.name));
  return new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks.filter((t) => !names.has(t.name)), ...held]);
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
