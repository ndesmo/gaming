/**
 * Foliage lighting. Leaves are thin: a low sun behind a crown shines through it, and its edges
 * catch light that a solid would not. Standard materials render the crowns facing away from the
 * dawn sun as near-black blobs, so foliage adds three terms on top of the standard lighting:
 *
 * - wrap: warm sunlight that reaches a little past the terminator;
 * - transmission: light through the leaves when the camera looks toward the sun, strongest at
 *   the crown's silhouette;
 * - shade fill: a cool, sky-tinted fill on faces the sun does not reach, so shade is a deep
 *   blue-leaning green (palette rule) rather than black or gold.
 *
 * The sun terms reuse three.js's own directional light after its loop (`directLight`: view-space
 * direction, colour x intensity x shadow), so they follow the stage's one sun and its shadow and
 * nothing here keeps a second copy of the sun. All terms carry the 1/pi of a Lambert diffuse, so
 * strengths below are fractions of the sun's own diffuse contribution.
 */
import * as THREE from 'three';
import { PALETTE } from './palette';

export const foliageLight = {
  /** Colour of light that has passed through leaves: the palette's sunlit leaf. */
  uThroughColor: { value: new THREE.Color(PALETTE.leafSun) },
  /** Colour of the shade fill: the palette's sky fill. */
  uShadeColor: { value: new THREE.Color(PALETTE.ambientSky) },
};

/** Tuning, measured against the reference captures (see the PR for numbers). */
export const FOLIAGE = {
  /** How far past the terminator the wrap reaches (0 = plain Lambert). */
  wrap: 0.5,
  /** Wrap light, as a fraction of the sun's diffuse. Shadowed like the sun. */
  wrapStrength: 0.5,
  /** Transmitted light looking straight into the sun, fraction of the sun's diffuse. */
  transmission: 0.9,
  /** Share of transmission that survives when the sun's shadow test fails (a crown's own far side). */
  transmissionInShadow: 0.25,
  /** Cool fill on unlit faces, fraction of the sun's diffuse (tinted by ambientSky). */
  shadeFill: 0.6,
  /** Tip gradient: brightness at the bottom and at the top of a crown. */
  base: 0.72,
  tip: 1.1,
} as const;

/** Marker the shader injection carries, so a test can prove it landed. */
export const FOLIAGE_MARK = '// foliage-light';

const f = (x: number) => x.toFixed(3);

/** Patches a standard-material fragment shader with the foliage terms. Exported for the unit test. */
export function patchFoliageFragment(src: string): string {
  return src
    .replace('#include <common>', `#include <common>
uniform vec3 uThroughColor;
uniform vec3 uShadeColor;`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${FOLIAGE_MARK}
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{
  vec3 sunOpen = directionalLights[ NUM_DIR_LIGHTS - 1 ].color;
  vec3 L = directLight.direction;
  float sunI = max(max(sunOpen.r, sunOpen.g), max(sunOpen.b, 1e-4));
  float vis = saturate(max(max(directLight.color.r, directLight.color.g), directLight.color.b) / sunI);
  vec3 V = geometryViewDir;
  float ndl = dot(normal, L);
  float wrapped = max(0.0, (ndl + ${f(FOLIAGE.wrap)}) / ${f(1 + FOLIAGE.wrap)}) - max(0.0, ndl);
  float toward = pow(saturate(dot(-V, L)), 2.0);
  float rim = pow(1.0 - saturate(dot(normal, V)), 2.0);
  float through = saturate(-ndl) * (0.15 + 0.85 * toward * (0.35 + 0.65 * rim)) + 0.5 * toward * rim;
  float unlit = 1.0 - vis * saturate(ndl);
  vec3 leafTone = mix(diffuseColor.rgb, uThroughColor, 0.3);
  reflectedLight.indirectDiffuse += RECIPROCAL_PI * (
    directLight.color * diffuseColor.rgb * ${f(FOLIAGE.wrapStrength)} * wrapped +
    sunOpen * leafTone * ${f(FOLIAGE.transmission)} * through * mix(${f(FOLIAGE.transmissionInShadow)}, 1.0, vis) +
    sunI * uShadeColor * diffuseColor.rgb * ${f(FOLIAGE.shadeFill)} * unlit);
}
#endif`);
}

const cache = new Map<number, THREE.MeshStandardMaterial>();

/** One shared material per colour. Instance colours multiply on top (use 0xffffff for those). */
export function foliageMaterial(color: number): THREE.MeshStandardMaterial {
  const hit = cache.get(color);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uThroughColor = foliageLight.uThroughColor;
    shader.uniforms.uShadeColor = foliageLight.uShadeColor;
    shader.fragmentShader = patchFoliageFragment(shader.fragmentShader);
  };
  m.customProgramCacheKey = () => 'foliage-v6';
  cache.set(color, m);
  return m;
}

/** Writes the tip gradient as vertex colours: FOLIAGE.base at the lowest vertex, FOLIAGE.tip at the highest. */
export function withTipGradient(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const span = hi - lo || 1;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - lo) / span;
    const k = FOLIAGE.base + (FOLIAGE.tip - FOLIAGE.base) * t * t * (3 - 2 * t);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
