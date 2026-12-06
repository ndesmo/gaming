import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLIP_STRIKE, MOVE_SPLITS, RIG_CLIPS, RIG_POSES, RIG_URL, loopRate, oneShotLeadIn, oneShotRate, oneShotTime, poseFor } from '../../src/render/rig-clips';
import { TUNING } from '../../src/game/player';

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
