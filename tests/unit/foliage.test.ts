import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { FOLIAGE, FOLIAGE_MARK, foliageMaterial, patchFoliageFragment, withTipGradient } from '../../src/render/foliage';

describe('foliage', () => {
  it('tip gradient runs from base at the lowest vertex to tip at the highest', () => {
    const geo = withTipGradient(new THREE.IcosahedronGeometry(2, 1).translate(0, 5, 0));
    const pos = geo.attributes.position, col = geo.attributes.color;
    let lo = 0, hi = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < pos.getY(lo)) lo = i;
      if (pos.getY(i) > pos.getY(hi)) hi = i;
    }
    expect(col.getX(lo)).toBeCloseTo(FOLIAGE.base, 5);
    expect(col.getX(hi)).toBeCloseTo(FOLIAGE.tip, 5);
    expect(col.getX(hi)).toBe(col.getY(hi)); // grey: it scales the leaf colour, never tints it
  });

  it('shares one material per colour', () => {
    expect(foliageMaterial(0x3d5c38)).toBe(foliageMaterial(0x3d5c38));
    expect(foliageMaterial(0x3d5c38)).not.toBe(foliageMaterial(0x2c4634));
    expect(foliageMaterial(0xffffff).vertexColors).toBe(true);
  });

  it('injects its lighting into the real standard shader (fails if three renames the chunks)', () => {
    const src = THREE.ShaderLib.standard.fragmentShader;
    expect(src).toContain('#include <common>');
    expect(src).toContain('#include <lights_fragment_end>');
    const out = patchFoliageFragment(src);
    expect(out).toContain(FOLIAGE_MARK);
    expect(out).toContain('uniform vec3 uShadeColor;');
    expect(out).toContain('RECIPROCAL_PI');
    // the material runs the same patch at compile time
    const shader = { uniforms: {}, fragmentShader: src, vertexShader: '' } as unknown as THREE.WebGLProgramParametersWithUniforms;
    foliageMaterial(0x3d5c38).onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain(FOLIAGE_MARK);
  });

  it('reads the sun from three.js, not from a copy', () => {
    const lightsBegin = THREE.ShaderChunk.lights_fragment_begin;
    expect(lightsBegin).toContain('IncidentLight directLight;');
    expect(lightsBegin).toMatch(/getDirectionalLightInfo\( directionalLight, directLight \)/);
  });

  it('landmark crowns get no shade fill and keep the shadow gate', () => {
    const src = THREE.ShaderLib.standard.fragmentShader;
    const tree = patchFoliageFragment(src, 'tree'), lm = patchFoliageFragment(src, 'landmark');
    expect(tree).toContain('max(vis, step(ndl, 0.0))');
    expect(lm).not.toContain('step(ndl, 0.0)');
    expect(lm).toContain(`* ${FOLIAGE.landmarkFill.toFixed(3)} * unlit`);
    expect(foliageMaterial(0x2c4634, 'landmark')).not.toBe(foliageMaterial(0x2c4634));
  });

  it('the game has exactly one directional light, which the foliage shader treats as the sun', () => {
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((n) => {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p);
    });
    walk('src');
    const count = files.reduce((k, p) => k + (readFileSync(p, 'utf8').match(/new THREE\.DirectionalLight\(/g)?.length ?? 0), 0);
    expect(count).toBe(1);
  });
});
