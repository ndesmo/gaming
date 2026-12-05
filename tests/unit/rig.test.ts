import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { RIG_CLIPS, RIG_URL, poseFor } from '../../src/render/rig-clips';
import type { PlayerState } from '../../src/game/player';

const gltfPath = join('assets', RIG_URL);
const gltf = JSON.parse(readFileSync(gltfPath, 'utf8')) as {
  animations: { name: string }[]; skins?: { joints: number[] }[]; buffers: { uri?: string; byteLength: number }[];
};

describe('shared rig', () => {
  it('has a skinned mannequin and its binary buffer at the declared size', () => {
    expect(gltf.skins?.[0]?.joints.length).toBeGreaterThan(40);
    for (const b of gltf.buffers) {
      expect(b.uri).toBeTruthy();
      expect(statSync(join(dirname(gltfPath), b.uri!)).size).toBe(b.byteLength);
    }
  });

  it('every clip the game asks for exists in the file', () => {
    const names = new Set(gltf.animations.map((a) => a.name));
    const missing = Object.entries(RIG_CLIPS).filter(([, s]) => !names.has(s.clip)).map(([p, s]) => `${p}:${s.clip}`);
    expect(missing).toEqual([]);
  });

  it('every player state maps to a pose with a clip', () => {
    const states: PlayerState[] = ['move', 'attack', 'dodge', 'hurt', 'down'];
    for (const s of states) for (const combo of [0, 1, 2]) for (const speed of [0, 2, 6]) {
      expect(RIG_CLIPS[poseFor(s, speed, combo)]).toBeDefined();
    }
    expect([poseFor('move', 0), poseFor('move', 2), poseFor('move', 6)]).toEqual(['idle', 'walk', 'run']);
  });
});
