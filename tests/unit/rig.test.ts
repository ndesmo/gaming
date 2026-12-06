import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLIP_STRIKE, MOVE_SPLITS, RIG_CLIPS, RIG_POSES, RIG_URL, loopRate, oneShotLeadIn, oneShotRate, oneShotTime, poseFor } from '../../src/render/rig-clips';
import { Player, TUNING } from '../../src/game/player';
import { LEAN, leanStep, leanTarget } from '../../src/render/player-figure';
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

// #177: the lean is driven by the simulation's bend (how far the facing has to swing), per tick, so
// it grows with the sharpness of the turn and the speed, and does not depend on the frame rate.
describe('lean into turns', () => {
  const noop = () => {};
  const off = new Proxy({}, { get: () => false }) as InputFrame['held'];
  const frame = (x: number, y: number): InputFrame => ({ move: { x, y }, look: { yaw: 0, pitch: 0 }, held: off, pressed: off });
  /** Run straight, then steer `angle` radians to the side; returns the peak lean, signed, and the yaw swung. */
  function turn(stick: number, angle: number, framesPerTick = 1) {
    const p = new Player({ swing: noop, hitWindow: noop, dodged: noop, hurt: noop, blocked: noop, warded: noop, down: noop });
    let lean = 0, peak = 0;
    const tick = (x: number, y: number) => {
      p.update(TICK, frame(x, y), 0, false);
      for (let f = 0; f < framesPerTick; f++) {
        lean = leanStep(lean, leanTarget(p.speed, p.bend), TICK / framesPerTick);
        if (Math.abs(lean) > Math.abs(peak)) peak = lean;
      }
    };
    for (let i = 0; i < 60; i++) tick(0, stick);
    const straight = peak, yaw0 = p.yaw;
    for (let i = 0; i < 40; i++) tick(-Math.sin(angle) * stick, Math.cos(angle) * stick);
    return { straight, peak, speed: p.speed, swung: p.yaw - yaw0, after: lean };
  }
  it('leans by how sharp the turn is and how fast the player goes, toward the inside', () => {
    const run90 = turn(1, Math.PI / 2), run45 = turn(1, Math.PI / 4), run180 = turn(1, Math.PI * 0.95);
    const walk90 = turn(0.28, Math.PI / 2), nudge = turn(1, 0.1);
    console.log(`lean peaks (rad): run 180 ${run180.peak.toFixed(3)}, run 90 ${run90.peak.toFixed(3)}, run 45 ${run45.peak.toFixed(3)}, ` +
      `walk ${walk90.speed.toFixed(2)} m/s 90 ${walk90.peak.toFixed(3)}, run 0.1 ${nudge.peak.toFixed(3)}`);
    expect(run90.straight).toBe(0);
    expect(Math.sign(run90.peak)).toBe(Math.sign(run90.swung));
    expect(Math.abs(run90.swung)).toBeCloseTo(Math.PI / 2, 3);
    expect(Math.abs(run180.peak)).toBeLessThanOrEqual(LEAN.max);
    expect(Math.abs(run180.peak)).toBeGreaterThan(Math.abs(run90.peak));
    expect(Math.abs(run90.peak)).toBeGreaterThan(0.1);
    expect(Math.abs(run90.peak)).toBeGreaterThan(Math.abs(run45.peak) * 1.15);
    expect(Math.abs(walk90.peak)).toBeLessThan(Math.abs(run90.peak) * 0.6);
    expect(Math.abs(nudge.peak)).toBeLessThan(0.03);
    expect(Math.abs(run90.after)).toBeLessThan(0.01);
  });
  it('leans the same at 60, 120 and 240 frames per second', () => {
    const at60 = turn(1, Math.PI / 2, 1).peak;
    for (const n of [2, 4]) expect(Math.abs(turn(1, Math.PI / 2, n).peak - at60)).toBeLessThan(0.1 * Math.abs(at60));
  });
});
