/**
 * Dream probe (dreams/2026-12-06-the-post-field.md): can the current region schema and terrain,
 * unchanged, make a place that reads as a salt marsh? Imports from src/, nothing imports this.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Region } from '../../src/content/schema';
import { makeTerrain } from '../../src/world/terrain';

const def = Region.parse(JSON.parse(readFileSync('experiments/post-field/marsh.json', 'utf8')));
const terrain = makeTerrain(def);

describe('a salt marsh from existing systems only', () => {
  it('parses against the unchanged Region schema', () => {
    expect(def.id).toBe('post-field');
  });

  it('maps the floor: water, mud (the ground shader browns ground near the water level), grass', () => {
    const half = terrain.half, step = 4;
    let water = 0, mud = 0, grass = 0, n = 0;
    const rows: string[] = [];
    for (let z = -half + 2; z < half; z += step) {
      let row = '';
      for (let x = -half + 2; x < half; x += step * 0.5) {
        const r = Math.hypot(x, z);
        if (r > half * 0.95) { row += ' '; continue; }
        const y = terrain.heightAt(x, z);
        const p = def.terrain.pond;
        const inWater = Math.hypot(x - p.at.x, z - p.at.z) < p.radius && y < terrain.waterLevel;
        const post = def.landmarks.some((l) => Math.hypot(l.at.x - x, l.at.z - z) < 1.6);
        let ch = inWater ? '~' : y < terrain.waterLevel + 0.15 ? ',' : y > terrain.waterLevel + 1.5 ? '^' : '.';
        if (post) ch = 'I';
        if (r <= half * 0.8) { n++; if (ch === '~') water++; else if (ch === ',') mud++; else if (ch !== 'I') grass++; }
        row += ch;
      }
      rows.push(row);
    }
    // eslint-disable-next-line no-console
    console.log(`\n${rows.join('\n')}\n~ water  , mud  . grass  ^ bank  I post\n` +
      `inner floor: water ${(100 * water / n).toFixed(0)}%, mud ${(100 * mud / n).toFixed(0)}%, grass ${(100 * grass / n).toFixed(0)}%`);
    expect(n).toBeGreaterThan(0);
  });

  it('cannot make a creek: water exists only inside the single pond circle', () => {
    // Everything outside the pond is never under the water plane, whatever the flats say.
    const half = terrain.half, p = def.terrain.pond;
    let outsideUnder = 0;
    for (let x = -half; x < half; x += 2) for (let z = -half; z < half; z += 2) {
      if (Math.hypot(x - p.at.x, z - p.at.z) < p.radius + 0.6) continue;
      if (terrain.heightAt(x, z) < terrain.waterLevel) outsideUnder++;
    }
    // eslint-disable-next-line no-console
    console.log(`ground below the water level outside the pond (would be dry hollows, no water drawn): ${outsideUnder} samples`);
  });
});
