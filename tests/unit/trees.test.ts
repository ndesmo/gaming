import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import glade from '../../content/regions/glade.json';
import { Physics, initPhysics } from '../../src/engine/physics';
import { buildWorld } from '../../src/world/build';
import type { RegionDef } from '../../src/content/schema';

describe('tree crowns', () => {
  it('no crown instance is black: brightness jitter keeps each within ~12% of its palette colour', async () => {
    await initPhysics();
    const world = buildWorld(glade as unknown as RegionDef, new Physics());
    const crowns: THREE.InstancedMesh[] = [];
    world.group.traverse((o) => {
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh && im.instanceColor) crowns.push(im);
    });
    expect(crowns.length).toBeGreaterThan(0);
    const c = new THREE.Color();
    let n = 0, darkest = Infinity;
    for (const im of crowns) {
      for (let i = 0; i < im.count; i++) {
        im.getColorAt(i, c);
        darkest = Math.min(darkest, c.r + c.g + c.b);
        n++;
      }
    }
    expect(n).toBeGreaterThan(20);
    // The darkest leaf colour (needle 0x2a4238) sums to ~0.11 linear; x0.88 is ~0.10.
    expect(darkest).toBeGreaterThan(0.08);
  });
});
