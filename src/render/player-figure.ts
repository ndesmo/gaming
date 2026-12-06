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
 *
 * The glTF loads after the first frame: until it arrives (or if it fails) the procedural figure
 * stands in, so the opening never waits on it.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PALETTE } from './palette';
import { RIG_CLIPS, RIG_POSES, RIG_URL, loopRate, oneShotRate, type RigPose } from './rig-clips';

/** The mannequin is 1.83 m; the player is a child of about 1.45 m (design/ART_DIRECTION.md). */
export const PLAYER_RIG_SCALE = 0.8;

export class PlayerFigure {
  /** Added to the player's root group; hidden until the rig has loaded. */
  readonly root = new THREE.Group();
  ready = false;
  pose: RigPose | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<RigPose, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;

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
    const main = new THREE.MeshStandardMaterial({ color: PALETTE.tunic, roughness: 0.9, flatShading: true });
    const joints = new THREE.MeshStandardMaterial({ color: PALETTE.tunicDark, roughness: 0.9, flatShading: true });
    let hand: THREE.Object3D | null = null;
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        const name = (Array.isArray(m.material) ? m.material[0] : m.material).name;
        m.material = name === 'M_Joints' ? joints : main;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;   // a skinned mesh's bind-pose bounds do not follow the clips
      }
      if (o.name === 'DEF-handR' || o.name === 'DEF-hand.R') hand = o;
    });
    if (hand) (hand as THREE.Object3D).add(makeSword());
    scene.scale.setScalar(PLAYER_RIG_SCALE);
    this.root.add(scene);

    this.mixer = new THREE.AnimationMixer(scene);
    const byName = new Map(clips.map((c) => [c.name, c]));
    const used = new Set<string>();
    for (const pose of RIG_POSES) {
      const spec = RIG_CLIPS[pose];
      const src = byName.get(spec.clip);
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
   * ground speed, m/s; `dt` is the frame's duration.
   */
  update(pose: RigPose, speed: number, stateTime: number, dt: number): void {
    if (!this.mixer) return;
    const next = this.actions.get(pose) ?? this.actions.get('idle')!;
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
    const timed = !spec.loop && oneShotRate(pose) !== 1;
    if (timed) {
      next.timeScale = 0;
      next.time = Math.min(next.getClip().duration, (spec.startAt ?? 0) + stateTime * oneShotRate(pose));
    } else {
      next.timeScale = spec.loop ? Math.max(0.4, loopRate(pose, speed)) : 1;
    }
    this.mixer.update(dt);
  }

  /** Clip time of the current pose, for tests. */
  get clipTime(): number { return this.current?.time ?? 0; }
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
