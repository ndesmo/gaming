import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { FOLIAGE, FOLIAGE_MARK, foliageLight, foliageMaterial, patchFoliageFragment, setFoliageShadowCamera, withTipGradient } from '../../src/render/foliage';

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
    expect(tree).toContain('float g = mix(vis, crownVis, step(ndl, 0.0));');
    expect(lm).toContain('float g = vis;');
    // GLSL needs each name declared before use (a shader that fails to compile draws nothing)
    for (const out of [tree, lm]) {
      for (const name of ['vis', 'crownVis', 'ndl']) expect(out.indexOf(`float ${name} =`)).toBeLessThan(out.indexOf('float g ='));
    }
    expect(lm).toContain(`* ${FOLIAGE.landmarkFill.toFixed(3)} * unlit`);
    expect(foliageMaterial(0x2c4634, 'landmark')).not.toBe(foliageMaterial(0x2c4634));
  });

  it('warm transmission needs the camera to look toward the sun; nothing warm is view-independent', () => {
    const tree = patchFoliageFragment(THREE.ShaderLib.standard.fragmentShader, 'tree');
    expect(tree).toMatch(/float through = toward \* \(/);
    expect(tree).not.toContain('throughFloor');
    expect(tree).toContain(`max(${FOLIAGE.skyFloor.toFixed(3)}, 0.5 + 0.5 * dot(normal, upV))`);
  });

  it('the crown-deep shadow lookup reuses three.js getShadow, one crown depth toward the sun', () => {
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toMatch(/float getShadow\( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord \)/);
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('shadowCoord.z += shadowBias;');
    setFoliageShadowCamera(1, 161);
    expect(foliageLight.uCrownShadowBias.value).toBeCloseTo(-FOLIAGE.crownDepth / 160, 8);
  });

  it('the stage sun casts shadows and hands its shadow camera to foliage', () => {
    const stage = readFileSync('src/render/stage.ts', 'utf8');
    expect(stage).toMatch(/sun\.castShadow = true;/);
    expect(stage).toMatch(/setFoliageShadowCamera\(sc\.near, sc\.far\)/);
    expect(stage).toMatch(/scene\.add\(sun,/);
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
