import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { Region } from '../../src/content/schema';
import { GROUND_DETAIL, groundColorField } from '../../src/world/ground';
import { makeTerrain } from '../../src/world/terrain';
import { PALETTE } from '../../src/render/palette';

const glade = Region.parse(JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'regions', 'glade.json'), 'utf8')));
const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const terrain = makeTerrain(glade);

function sample(step = 1.5) {
  const f = groundColorField(glade, terrain.waterLevel);
  const out: { x: number; z: number; c: THREE.Color }[] = [];
  for (let x = -60; x <= 60; x += step) for (let z = -60; z <= 60; z += step) out.push({ x, z, c: f(x, z, terrain.heightAt(x, z), 0, new THREE.Color()) });
  return out;
}

describe('ground colour', () => {
  it('is deterministic for a region', () => {
    const a = sample(7), b = sample(7);
    expect(a.map((s) => s.c.getHex())).toEqual(b.map((s) => s.c.getHex()));
  });

  it('varies at low frequency across the open grass, without darkening it', () => {
    const grass = sample().filter((s) => glade.terrain.flats.every((f) => Math.hypot(s.x - f.at.x, s.z - f.at.z) > f.radius));
    const l = grass.map((s) => lum(s.c));
    const mean = l.reduce((a, b) => a + b, 0) / l.length;
    // The unvaried field leans grass -> grassLight by 0.3 on average.
    const base = lum(new THREE.Color(PALETTE.grass).lerp(new THREE.Color(PALETTE.grassLight), 0.3));
    expect(Math.abs(mean - base) / base).toBeLessThan(0.06);
    // The variety must be large enough to see, not just present (critic on #81). Measured as
    // display (sRGB) hue over open grass above the low earthen margin. The previous version of
    // this change, whose patches could not be seen in the captures, measured p10 67 deg, p25 73 deg,
    // p90 95 deg; this one measures p10 49 deg, p25 53 deg, p90 94 deg.
    const hsl = { h: 0, s: 0, l: 0 };
    const hue = grass
      .filter((s) => terrain.heightAt(s.x, s.z) >= terrain.waterLevel + 0.15)
      .map((s) => (s.c.getHSL(hsl, THREE.SRGBColorSpace), hsl.h * 360))
      .sort((a, b) => a - b);
    const q = (p: number) => hue[Math.floor(p * (hue.length - 1))];
    expect(q(0.25)).toBeLessThan(60); // a quarter of the open grass reads gold (straw)
    expect(q(0.9) - q(0.1)).toBeGreaterThan(38); // and the field spans gold to cool green
  });

  it('keeps the trodden middle of a flat earthen, and breaks up its edge', () => {
    const f = groundColorField(glade, terrain.waterLevel);
    const flat = glade.terrain.flats[0];
    const at = (x: number, z: number) => f(x, z, terrain.heightAt(x, z), 0, new THREE.Color());
    const centre = at(flat.at.x, flat.at.z);
    expect(centre.r).toBeGreaterThan(centre.g * 0.95); // earth, not grass
    // Along a ring at 60% of the old hard radius, the earth share is no longer constant.
    const ring = Array.from({ length: 48 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2, r = flat.radius * 0.75 * 0.6;
      const c = at(flat.at.x + Math.cos(a) * r, flat.at.z + Math.sin(a) * r);
      return c.r / c.g;
    });
    expect(Math.max(...ring) - Math.min(...ring)).toBeGreaterThan(0.08);
  });

  it('breaks up the trodden earth faintly and smoothly, with no steps', () => {
    // Critic on #81: a +/-15% per-quad term drew a checkerboard. The breakup is now a smooth
    // per-vertex mottle: subtle, present, and with no jump between neighbouring samples.
    expect(GROUND_DETAIL).toBeLessThanOrEqual(0.06);
    const f = groundColorField(glade, terrain.waterLevel);
    const flat = glade.terrain.flats[0];
    const l = Array.from({ length: 40 }, (_, i) => {
      const x = flat.at.x - 2 + i * 0.1;
      return lum(f(x, flat.at.z, terrain.heightAt(x, flat.at.z), 0, new THREE.Color()));
    });
    const mean = l.reduce((a, b) => a + b, 0) / l.length;
    expect((Math.max(...l) - Math.min(...l)) / mean).toBeGreaterThan(0.01); // it is there
    for (let i = 1; i < l.length; i++) expect(Math.abs(l[i] - l[i - 1]) / mean).toBeLessThan(0.02); // no steps
  });
});
