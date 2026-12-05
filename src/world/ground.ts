/**
 * Ground colour: what the clearing floor looks like before light touches it. Two layers:
 * - per-vertex (CPU, deterministic): broad patches of dry straw and damp cool grass, worn earth
 *   with ragged edges that varies between light and dark soil, rock on steep slopes;
 * - per-facet (GPU): each flat-shaded triangle gets one faint brightness offset, hashed from a
 *   vertex position, so the breakup follows the shapes (ART_DIRECTION pillar 6) instead of
 *   drifting across them as haze.
 * All hues come from the palette; noise only chooses between them.
 */
import * as THREE from 'three';
import type { RegionDef } from '../content/schema';
import { PALETTE } from '../render/palette';
import { valueNoise } from './terrain';

/** Ground breakup amplitude: the per-pixel term multiplies albedo by 1 ± this. */
export const GROUND_DETAIL = 0.15;

export function groundColorField(def: RegionDef, waterLevel: number) {
  const tint = valueNoise(def.seed ^ 0x5151);
  const patch = valueNoise(def.seed ^ 0x7a11);
  const edge = valueNoise(def.seed ^ 0x3e9d);
  const soil = valueNoise(def.seed ^ 0x2c07);
  const c = (n: number) => new THREE.Color(n);
  const cGrass = c(PALETTE.grass), cLight = c(PALETTE.grassLight), cDry = c(PALETTE.grassDry), cDamp = c(PALETTE.grassDamp);
  const cEarth = c(PALETTE.earth), cEarthDark = c(PALETTE.earthDark), cEarthDust = c(PALETTE.earthDust), cRock = c(PALETTE.rock), cMoss = c(PALETTE.moss);
  const tmpEarth = new THREE.Color();
  const flats = def.terrain.flats;

  /** Writes the albedo at (x, z) into `out`. `slope` is |gradient| of the height field. */
  return (x: number, z: number, y: number, slope: number, out: THREE.Color): THREE.Color => {
    out.copy(cGrass).lerp(cLight, THREE.MathUtils.clamp(tint(x / 9, z / 9) * 0.5 + 0.5, 0, 1) * 0.6);
    // Broad patches, ten to twenty metres across: dry straw on some rises, damp cool grass in others.
    const p = patch(x / 18, z / 18) * 0.7 + patch(x / 8 + 40, z / 8) * 0.3;
    // Straw is the stronger, wider side: dawn should read warm (#29), damp is the accent.
    if (p > 0.05) out.lerp(cDry, Math.min(1, (p - 0.05) * 3) * 0.8);
    else if (p < -0.2) out.lerp(cDamp, Math.min(1, (-p - 0.2) * 3) * 0.6);
    // Earth: soil varies both ways around PALETTE.earth (darker damp soil, paler trodden dust),
    // so its mean stays where it was. Used for worn flats and for low ground near the water
    // level (which includes the sunken glade floor).
    const sv = soil(x / 5, z / 5);
    tmpEarth.copy(cEarth).lerp(sv > 0 ? cEarthDark : cEarthDust, Math.abs(sv) * 0.65);
    // Worn earth on the flats people walk; the edge wanders, and grass creeps in at the rim.
    const wobble = 1 + 0.28 * edge(x / 4.5, z / 4.5) + 0.12 * edge(x / 1.6 + 17, z / 1.6);
    const worn = flats.reduce((w, f) => Math.max(w, 1 - Math.hypot(x - f.at.x, z - f.at.z) / (f.radius * 0.75 * wobble)), 0);
    if (worn > 0) {
      // Grass islands only near the rim; the trodden middle stays clean earth.
      const island = Math.max(0, soil(x / 3.2 + 91, z / 3.2)) * THREE.MathUtils.clamp((0.6 - worn) / 0.3, 0, 1);
      out.lerp(tmpEarth, THREE.MathUtils.clamp(worn * 1.3 - island * 0.7, 0, 1) * 0.55);
    }
    if (slope > 0.55) out.lerp(cRock, Math.min(1, (slope - 0.55) * 2.5));
    else if (slope > 0.35) out.lerp(cMoss, 0.4);
    if (y < waterLevel + 0.15) out.lerp(tmpEarth, 0.7);
    return out;
  };
}

/** The terrain material: vertex colours plus the per-facet breakup. */
export function groundMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, flatShading: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.groundDetail = { value: GROUND_DETAIL };
    // One value per triangle: a flat varying takes the provoking vertex's hash. The hash runs in
    // the vertex shader (highp) on a wrapped, quantised world position, so it does not band far
    // from the origin or on mediump fragment hardware.
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float groundDetail;
flat varying float vFacet;
float gHash(vec2 p) { p = mod(floor(p * 4.0), 289.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vFacet = 1.0 + groundDetail * (gHash((modelMatrix * vec4(transformed, 1.0)).xz) * 2.0 - 1.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
flat varying float vFacet;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  diffuseColor.rgb *= vFacet;`);
  };
  // Bump this key by hand whenever the shader text above changes, or three reuses the old program.
  m.customProgramCacheKey = () => 'ground-v2';
  return m;
}
