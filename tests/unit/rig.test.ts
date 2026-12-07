import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLIP_STRIKE, MOVE_SPLITS, RIG_CLIPS, RIG_POSES, RIG_URL, loopRate, oneShotLeadIn, oneShotRate, oneShotTime, poseFor } from '../../src/render/rig-clips';
import { Player, TUNING } from '../../src/game/player';
import { FOOT_IK, JOLT, LEAN, footPlant, joltCurve, leanStep, leanTarget, twoBoneIK } from '../../src/render/player-figure';
import * as THREE from 'three';
import { TICK } from '../../src/engine/loop';
import type { InputFrame } from '../../src/engine/input';

const gltfPath = join('assets', RIG_URL);
const gltf = JSON.parse(readFileSync(gltfPath, 'utf8')) as {
  animations: { name: string; samplers: { input: number }[] }[]; skins?: { joints: number[] }[];
  buffers: { uri?: string; byteLength: number }[]; accessors: { max?: number[] }[];
};
const clipLength = new Map(gltf.animations.map((a) =>
  [a.name, Math.max(...a.samplers.map((s) => gltf.accessors[s.input].max?.[0] ?? 0))]));

describe('shared rig', () => {
  it('has a skinned mannequin and its binary buffer at the declared size', () => {
    expect(gltf.skins?.[0]?.joints.length).toBeGreaterThan(40);
    for (const b of gltf.buffers) {
      expect(b.uri).toBeTruthy();
      expect(statSync(join(dirname(gltfPath), b.uri!)).size).toBe(b.byteLength);
    }
  });

  it('every clip the game asks for exists, and its marks fall inside it', () => {
    expect(Object.keys(RIG_CLIPS).sort()).toEqual([...RIG_POSES].sort());
    for (const [pose, s] of Object.entries(RIG_CLIPS)) {
      const len = clipLength.get(s.clip);
      expect(len, `${pose}:${s.clip}`).toBeDefined();
      const start = s.startAt ?? 0;
      for (const mark of [s.strikeAt, s.endAt]) {
        // A mark before the start plays the clip backwards (the second swing); either way it moves.
        if (mark !== undefined) { expect(Math.abs(mark - start)).toBeGreaterThan(0.05); expect(mark).toBeLessThanOrEqual(len! + 1e-3); }
      }
    }
  });

  it('player states map to the poses meant for them', () => {
    expect(poseFor('move', 0)).toBe('idle');
    expect(poseFor('move', 1.2)).toBe('walk');
    expect(poseFor('move', 3)).toBe('run');
    expect(poseFor('move', TUNING.runSpeed)).toBe('sprint');
    expect(poseFor('move', TUNING.guardSpeed, { guarding: true })).toBe('guard');
    expect(poseFor('move', 0, { guarding: true })).toBe('guard');
    expect(poseFor('move', TUNING.strafeSpeed, { lockedOn: true })).toBe('strafe');
    expect(poseFor('move', 0, { lockedOn: true })).toBe('idle');
    expect([0, 1, 2].map((combo) => poseFor('attack', 0, { combo }))).toEqual(['attack1', 'attack2', 'attack3']);
    expect(['dodge', 'hurt', 'down'].map((s) => poseFor(s as 'dodge', 0))).toEqual(['dodge', 'hurt', 'down']);
  });

  it('each swing lands its strike inside the active window, at a sane playback rate', () => {
    TUNING.attack.forEach((step, combo) => {
      const pose = poseFor('attack', 0, { combo });
      const s = RIG_CLIPS[pose];
      const rate = oneShotRate(pose);
      const strikeGameTime = (s.strikeAt! - (s.startAt ?? 0)) / rate;
      expect(strikeGameTime).toBeGreaterThanOrEqual(step.windup - 1e-9);
      expect(strikeGameTime).toBeLessThanOrEqual(step.windup + step.active);
      expect(Math.abs(rate)).toBeGreaterThan(0.5); expect(Math.abs(rate)).toBeLessThan(2.5);
      // The clip time at the strike tick is the strike, eased or not.
      expect(oneShotTime(pose, oneShotLeadIn(pose)!)).toBeCloseTo(s.strikeAt!, 6);
    });
    // Every step's hit window must cover the moment its clip's blow is most extended (the blade
    // crossing the front, the fist fully out), so the blow is seen while it hits.
    TUNING.attack.forEach((step, combo) => {
      const pose = poseFor('attack', 0, { combo });
      const a = oneShotTime(pose, step.windup)!, b = oneShotTime(pose, step.windup + step.active)!;
      const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
      const at = (CLIP_STRIKE as Record<string, number>)[RIG_CLIPS[pose].clip];
      // One source of truth: the table's strike is the clip's own.
      expect(RIG_CLIPS[pose].strikeAt, pose).toBe(at);
      expect(at, pose).toBeDefined();
      expect(lo, pose).toBeLessThanOrEqual(at + 0.01); expect(hi, pose).toBeGreaterThanOrEqual(at - 0.01);
    });
    expect(RIG_CLIPS.attack1.clip).toBe('Sword_Attack');
    // Three beats, not one: the middle step is a different blow from the swings around it.
    expect(RIG_CLIPS.attack2.clip).not.toBe(RIG_CLIPS.attack1.clip);
    // The finisher holds its wind-up: half-way through its lead-in, it is under half-way to the strike.
    const s3 = RIG_CLIPS.attack3;
    expect(oneShotTime('attack3', oneShotLeadIn('attack3')! / 2)! - s3.startAt!).toBeLessThan((s3.strikeAt! - s3.startAt!) / 2);
    for (const pose of ['dodge', 'hurt'] as const) {
      expect(oneShotRate(pose)).toBeGreaterThan(0.5); expect(oneShotRate(pose)).toBeLessThan(2.5);
    }
  });

  it('movement loops play near their authored speed across the game speeds', () => {
    for (let v = MOVE_SPLITS.idle; v <= TUNING.runSpeed; v += 0.1) {
      const pose = poseFor('move', v);
      if (pose === 'walk') continue; // walk starts from standstill; slow rates are expected
      const r = loopRate(pose, v);
      expect(r, `${pose} at ${v.toFixed(1)}`).toBeGreaterThan(0.6); expect(r).toBeLessThan(1.9);
    }
    expect(loopRate('strafe', TUNING.strafeSpeed)).toBeLessThan(1.9);
    expect(loopRate('walk', MOVE_SPLITS.walk - 0.01)).toBeLessThan(1.9);
  });
});

// #177: the lean is driven by the simulation's turn rate (Player.yawRate, set per tick and held
// between ticks), times speed, so a steady curve leans and holds it, a step turn leans while the
// facing swings, and the frame rate does not change it.
describe('lean into turns', () => {
  const noop = () => {};
  const off = new Proxy({}, { get: () => false }) as InputFrame['held'];
  const frame = (x: number, y: number): InputFrame => ({ move: { x, y }, look: { yaw: 0, pitch: 0 }, held: off, pressed: off });
  /**
   * Runs the player the way the game does: render frames of `fps` with a fixed-tick accumulator in
   * between (frames and ticks need not line up). `steer(tick)` gives the stick and the camera yaw.
   * Returns the peak lean (signed), the lean held over the last `hold` ticks, the speed and the yaw swung.
   */
  function drive(steer: (t: number) => { x: number; y: number; cam: number }, ticks: number, fps = 60, hold = 0) {
    const p = new Player({ swing: noop, hitWindow: noop, dodged: noop, hurt: noop, blocked: noop, warded: noop, down: noop });
    let lean = 0, peak = 0, acc = 0, t = 0, held = Infinity;
    const frameDt = 1 / fps, yaw0: number[] = [];
    while (t < ticks) {
      acc += frameDt;
      while (acc >= TICK && t < ticks) {
        const s = steer(t);
        p.update(TICK, frame(s.x, s.y), s.cam, false);
        acc -= TICK; t++;
        if (t === 60) yaw0.push(p.yaw);
      }
      lean = leanStep(lean, leanTarget(p.speed, p.yawRate), frameDt);
      if (t > 60 && Math.abs(lean) > Math.abs(peak)) peak = lean;
      if (t > ticks - hold) held = Math.min(held, Math.abs(lean));
    }
    return { peak, held, after: lean, speed: p.speed, swung: p.yaw - (yaw0[0] ?? 0) };
  }
  /** Run straight for a second, then steer `angle` radians to the side for 40 ticks. */
  const turn = (stick: number, angle: number, fps = 60) => drive(
    (t) => t < 60 ? { x: 0, y: stick, cam: 0 } : { x: -Math.sin(angle) * stick, y: Math.cos(angle) * stick, cam: 0 }, 100, fps);
  /** Run with forward held while the camera turns at `rate` rad/s: a steady curve. */
  const curve = (rate: number, fps = 60) => drive((t) => ({ x: 0, y: 1, cam: t < 60 ? 0 : (t - 60) * rate * TICK }), 180, fps, 60);

  it('leans into a step turn by how sharp it is and how fast the player goes, toward the inside', () => {
    const run90 = turn(1, Math.PI / 2), run45 = turn(1, Math.PI / 4), run180 = turn(1, Math.PI * 0.95);
    const walk90 = turn(0.28, Math.PI / 2), nudge = turn(1, 0.1);
    console.log(`step-turn lean peaks (rad): run 180 ${run180.peak.toFixed(3)}, run 90 ${run90.peak.toFixed(3)}, run 45 ${run45.peak.toFixed(3)}, ` +
      `walk ${walk90.speed.toFixed(2)} m/s 90 ${walk90.peak.toFixed(3)}, run 0.1 ${nudge.peak.toFixed(3)}`);
    expect(Math.sign(run90.peak)).toBe(Math.sign(run90.swung));
    expect(Math.abs(run90.swung)).toBeCloseTo(Math.PI / 2, 3);
    expect(Math.abs(run180.peak)).toBeLessThanOrEqual(LEAN.max);
    // A near-reversal brakes through low ground speed, so it leans less than a quarter turn, but
    // still more than a diagonal.
    expect(Math.abs(run180.peak)).toBeGreaterThan(Math.abs(run45.peak));
    expect(Math.abs(run90.peak)).toBeGreaterThan(Math.abs(run45.peak));
    expect(Math.abs(run45.peak)).toBeGreaterThan(0.08);
    expect(Math.abs(walk90.peak)).toBeLessThan(Math.abs(run90.peak) * 0.6);
    expect(Math.abs(nudge.peak)).toBeLessThan(0.04);
    expect(Math.abs(run90.after)).toBeLessThan(0.01);
  });
  it('leans into a steady curve at a run, and holds it while the curve lasts', () => {
    const c1 = curve(1), c2 = curve(2), c3 = curve(3);
    console.log(`steady-curve lean held (rad): 1 rad/s ${c1.held.toFixed(3)}, 2 rad/s ${c2.held.toFixed(3)}, 3 rad/s ${c3.held.toFixed(3)}`);
    expect(Math.sign(c2.peak)).toBe(Math.sign(c2.swung));
    expect(c1.held).toBeGreaterThan(0.05);
    expect(c2.held).toBeGreaterThan(0.08);
    expect(c3.held).toBeGreaterThan(c2.held);
    expect(c3.held).toBeLessThanOrEqual(LEAN.max);
  });
  it('leans the same whatever the frame rate, with frames and ticks interleaved as in the game', () => {
    const s60 = turn(1, Math.PI / 2).peak, c60 = curve(2).held;
    for (const fps of [30, 75, 144, 240]) {
      expect(Math.abs(turn(1, Math.PI / 2, fps).peak - s60)).toBeLessThan(0.1 * Math.abs(s60));
      expect(Math.abs(curve(2, fps).held - c60)).toBeLessThan(0.1 * c60);
    }
  });
});

// #148: foot IK on slopes. The plant sinks the hips to the lower foot's ground and lifts the other;
// the two-bone solve puts the ankle on its target whatever the leg's starting bend.
describe('foot IK', () => {
  it('sinks the hips to the lower foot and lifts the higher one by the difference', () => {
    expect(footPlant(0, 0)).toEqual([0, 0, 0]);
    const p = footPlant(0.04, -0.06);
    expect(p[0]).toBeCloseTo(0.06);
    expect(p[1]).toBeCloseTo(0.1);
    expect(p[2]).toBeCloseTo(0);
    // Ground higher than the origin under both feet: no sinking, both knees bend.
    expect(footPlant(0.05, 0.02)[0]).toBe(0);
    // A cliff edge is capped, not followed.
    const c = footPlant(0.9, -2);
    expect(c[0]).toBe(FOOT_IK.drop);
    expect(c[1]).toBe(FOOT_IK.raise);
  });

  it('puts the ankle on a reachable target, and keeps both bone lengths', () => {
    const rng = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const knee = new THREE.Quaternion(), swing = new THREE.Quaternion();
    const bend = new THREE.Vector3(1, 0, 0);
    for (let n = 0; n < 200; n++) {
      const a = new THREE.Vector3(0, 0.8, 0);
      const bent = n % 10 === 0 ? 0 : rng() * 1.2;   // every tenth leg straight
      const b = new THREE.Vector3(0, 0.8 - 0.4 * Math.cos(bent * 0.5), 0.4 * Math.sin(bent * 0.5));
      const c = new THREE.Vector3(0, b.y - 0.38 * Math.cos(bent * 0.5), b.z - 0.38 * Math.sin(bent * 0.5));
      const t = c.clone().add(new THREE.Vector3((rng() - 0.5) * 0.1, rng() * 0.3, (rng() - 0.5) * 0.1));
      if (t.distanceTo(a) > 0.77) continue;
      twoBoneIK(a, b, c, t, bend, knee, swing);
      const b1 = b.clone().sub(a).applyQuaternion(swing).add(a);
      const c1 = c.clone().sub(b).applyQuaternion(knee).add(b).sub(a).applyQuaternion(swing).add(a);
      expect(c1.distanceTo(t)).toBeLessThan(1e-4);
      expect(b1.distanceTo(a)).toBeCloseTo(0.4, 5);
      expect(c1.distanceTo(b1)).toBeCloseTo(0.38, 5);
      // The knee still bends forward (+z), not backward.
      const mid = a.clone().lerp(c1, 0.5);
      expect(b1.z - mid.z).toBeGreaterThan(-1e-6);
      // And visibly so whenever the target asks for a bend at all.
      if (t.distanceTo(a) < 0.75) expect(b1.z - mid.z).toBeGreaterThan(1e-3);
    }
  });

  it('reaches as far as the leg can toward a target out of reach, and no further', () => {
    const knee = new THREE.Quaternion(), swing = new THREE.Quaternion();
    const bend = new THREE.Vector3(1, 0, 0);
    for (const [ty, tz] of [[-0.2, 0], [-0.1, 0.3], [0, -0.4], [1.8, 0]]) {
      const a = new THREE.Vector3(0, 0.8, 0), b = new THREE.Vector3(0, 0.41, 0.06), c = new THREE.Vector3(0, 0.03, 0);
      const t = new THREE.Vector3(0, ty, tz);
      twoBoneIK(a, b, c, t, bend, knee, swing);
      const b1 = b.clone().sub(a).applyQuaternion(swing).add(a);
      const c1 = c.clone().sub(b).applyQuaternion(knee).add(b).sub(a).applyQuaternion(swing).add(a);
      const la = b.distanceTo(a), lb = c.distanceTo(b);
      expect(b1.distanceTo(a)).toBeCloseTo(la, 5);
      expect(c1.distanceTo(b1)).toBeCloseTo(lb, 5);
      // Nearly straight, at full reach, along the line toward the target.
      expect(c1.distanceTo(a)).toBeGreaterThan(la + lb - 2e-3);
      expect(c1.clone().sub(a).normalize().dot(t.clone().sub(a).normalize())).toBeGreaterThan(0.9999);
    }
  });
});

describe('hit reactions (#148)', () => {
  it('the jolt snaps in, peaks at JOLT.peak and settles within half a second', () => {
    expect(joltCurve(0)).toBe(0);
    expect(joltCurve(-0.1)).toBe(0);
    expect(joltCurve(Infinity)).toBe(0);   // before the first blow: not NaN, which would poison the bones
    expect(joltCurve(NaN)).toBe(0);
    expect(joltCurve(JOLT.peak)).toBeCloseTo(1, 6);
    for (const t of [0.01, 0.05, 0.1, 0.2]) expect(joltCurve(t)).toBeLessThanOrEqual(1);
    expect(joltCurve(JOLT.peak * 0.5)).toBeGreaterThan(0.8);   // fast in: most of the way in half the rise
    expect(joltCurve(0.5)).toBeLessThan(0.05);
  });
  it('a hurt jolts hardest, then a ward, a block, a parry', () => {
    expect(JOLT.hurt).toBeGreaterThan(JOLT.warded);
    expect(JOLT.warded).toBeGreaterThan(JOLT.blocked);
    // A jarred block tips the body like a block; it differs in shape (the sword arm's knock), not size.
    expect(JOLT.jarred).toBe(JOLT.blocked);
    expect(JOLT.knock).toBeGreaterThan(JOLT.hurt);
    expect(JOLT.blocked).toBeGreaterThan(JOLT.parried);
  });
  it('the simulation records each blow and its push, away from the attacker', () => {
    const noop = () => {};
    const p = new Player({ swing: noop, hitWindow: noop, dodged: noop, hurt: noop, blocked: noop, warded: noop, down: noop });
    p.x = 0; p.z = 0; p.yaw = 0;
    expect(p.receiveHit(3, 0, 1)).toBe('hurt');   // from the +x side
    expect(p.lastHit).toMatchObject({ n: 1, kind: 'hurt' });
    expect(p.lastHit.dx).toBeCloseTo(-1, 6);
    expect(p.lastHit.dz).toBeCloseTo(0, 6);
    expect(p.receiveHit(3, 0, 1)).toBe('ignored');   // invulnerable: not a blow
    expect(p.lastHit.n).toBe(1);
  });
});
