/**
 * The region's ground as a pure function of its content definition. Rendering, collision, enemy
 * movement and tests all read heights from here, so they can never disagree about the ground.
 */
import { Rng, hashString } from '../engine/rng';
import type { RegionDef } from '../content/schema';

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** Smooth 2D value noise in [-1, 1], seeded. */
export function valueNoise(seed: number) {
  const h = (ix: number, iz: number) => {
    let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295 * 2 - 1;
  };
  return (x: number, z: number) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = smooth(x - ix), fz = smooth(z - iz);
    const a = h(ix, iz), b = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}

export interface Terrain {
  heightAt(x: number, z: number): number;
  waterLevel: number;
  half: number;
}

export function makeTerrain(def: RegionDef): Terrain {
  const t = def.terrain;
  const half = t.size / 2;
  const n1 = valueNoise(hashString(`${def.seed}:a`));
  const n2 = valueNoise(hashString(`${def.seed}:b`));

  const base = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    const rim = t.rimHeight * smooth(clamp01((r - half * 0.58) / (half * 0.4)));
    const rough = t.roughness * (n1(x / 14, z / 14) * 1.0 + n2(x / 5, z / 5) * 0.25);
    // Hills grow rougher toward the rim, so the glade floor stays walkable and readable.
    return rim + rough * (0.5 + 1.5 * smooth(clamp01(r / half)));
  };

  const pond = t.pond;
  const pondBase = base(pond.at.x, pond.at.z);

  const heightAt = (x: number, z: number) => {
    let y = base(x, z);
    for (const f of t.flats) {
      const d = Math.hypot(x - f.at.x, z - f.at.z);
      const w = 1 - smooth(clamp01((d - f.radius * 0.6) / (f.radius * 0.4)));
      y += (f.height - y) * w;
    }
    const dp = Math.hypot(x - pond.at.x, z - pond.at.z);
    if (dp < pond.radius) y = Math.min(y, pondBase - pond.depth * (1 - (dp / pond.radius) ** 2));
    return y;
  };

  return { heightAt, waterLevel: pondBase - pond.depth * 0.3, half };
}

export interface TreeSpot { x: number; z: number; scale: number; lean: number; variant: number }

/** Deterministic tree placement: denser toward the rim, never in keep-clear circles or water. */
export function placeTrees(def: RegionDef, terrain: Terrain): TreeSpot[] {
  const rng = new Rng(def.seed).fork('trees');
  const out: TreeSpot[] = [];
  const half = terrain.half;
  let guard = 0;
  while (out.length < def.trees.count && guard++ < def.trees.count * 40) {
    const x = rng.range(-half * 0.95, half * 0.95);
    const z = rng.range(-half * 0.95, half * 0.95);
    const r = Math.hypot(x, z) / half;
    if (r > 0.95 || rng.next() > 0.25 + r * 0.9) continue;
    if (def.trees.keepClear.some((c) => Math.hypot(x - c.at.x, z - c.at.z) < c.radius)) continue;
    const p = def.terrain.pond;
    if (Math.hypot(x - p.at.x, z - p.at.z) < p.radius + 2) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 3.2)) continue;
    out.push({ x, z, scale: rng.range(0.8, 1.35) * (0.85 + r * 0.4), lean: rng.range(-0.06, 0.06), variant: rng.int(0, 2) });
  }
  return out;
}
