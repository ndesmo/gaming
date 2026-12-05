/**
 * Foliage lighting. Leaves are thin: a low sun behind a crown shines through it, and its edges
 * catch light that a solid would not. Standard materials render the crowns facing away from the
 * dawn sun as near-black blobs, so foliage adds three terms on top of the standard lighting:
 *
 * - wrap: warm sunlight that reaches a little past the terminator;
 * - transmission: light through the leaves when the camera looks toward the sun, strongest at
 *   the crown's silhouette;
 * - shade fill: a cool fill on faces the sun does not reach, weighted like a sky (upward faces
 *   get more), so shade is a deep blue-leaning green (palette rule) rather than black or gold.
 *
 * A crown's far side sits in its own shadow, so the transmission term ignores the shadow on faces
 * turned away from the sun (that is exactly where light comes *through*); faces toward the sun
 * still need the shadow test, so a crown under another crown's shadow does not glow on its lit side.
 * Landmark crowns (the dim ring) must read as dark shapes, so they get no fill and little
 * transmission, and keep the shadow gate everywhere.
 *
 * The sun terms reuse three.js's own directional light after its loop (`directLight`: view-space
 * direction, colour x intensity x shadow), so they follow the stage's one sun and its shadow and
 * nothing here keeps a second copy of the sun. ASSUMPTION: the stage has exactly one directional
 * light, the sun, and it casts shadows (tests/unit/foliage.test.ts checks the stage). A second
 * directional light would make `directionalLights[NUM_DIR_LIGHTS - 1]` and `directLight` refer to
 * whichever three.js sorted last. All terms carry the 1/pi of a Lambert diffuse, so
 * strengths below are fractions of the sun's own diffuse contribution.
 */
import * as THREE from 'three';
import { PALETTE } from './palette';

export const foliageLight = {
  /** Colour of light that has passed through leaves: the palette's sunlit leaf. */
  uThroughColor: { value: new THREE.Color(PALETTE.leafSun) },
  /** Colour of the shade fill: the palette's sky fill, pulled 40% toward the deep leaf (at the same
   *  brightness), so shade leans blue-green instead of cyan. */
  uShadeColor: { value: shadeColor(0.4) },
};

function shadeColor(towardLeaf: number): THREE.Color {
  const sky = new THREE.Color(PALETTE.ambientSky), leaf = new THREE.Color(PALETTE.leafDeep);
  const luma = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  leaf.multiplyScalar(luma(sky) / luma(leaf));
  return sky.lerp(leaf, towardLeaf);
}

/** Tuning, measured against the reference captures (see the PR for numbers). */
export const FOLIAGE = {
  /** How far past the terminator the wrap reaches (0 = plain Lambert). */
  wrap: 0.5,
  /** Wrap light, as a fraction of the sun's diffuse. Shadowed like the sun. */
  wrapStrength: 0.5,
  /** Transmitted light looking straight into the sun, fraction of the sun's diffuse. */
  transmission: 1.3,
  /** Share of transmission that survives when the sun's shadow test fails (a crown's own far side). */
  transmissionInShadow: 0.25,
  /** Share of transmission on a far-side face that does not depend on looking toward the sun. */
  throughFloor: 0.6,
  /** Cool fill on unlit faces, fraction of the sun's diffuse, before the sky weighting. */
  shadeFill: 1.0,
  /** Landmark crowns: transmission scale and fill (they must stay dark shapes). */
  landmarkTransmission: 0.3,
  landmarkFill: 0,
  /** Tip gradient: brightness at the bottom and at the top of a crown. */
  base: 0.72,
  tip: 1.1,
} as const;

/** Marker the shader injection carries, so a test can prove it landed. */
export const FOLIAGE_MARK = '// foliage-light';

const f = (x: number) => x.toFixed(3);

export type FoliageKind = 'tree' | 'landmark';

/** Patches a standard-material fragment shader with the foliage terms. Exported for the unit test. */
export function patchFoliageFragment(src: string, kind: FoliageKind = 'tree'): string {
  const lm = kind === 'landmark';
  const transmission = FOLIAGE.transmission * (lm ? FOLIAGE.landmarkTransmission : 1);
  const fill = lm ? FOLIAGE.landmarkFill : FOLIAGE.shadeFill;
  // Trees: the far side (ndl < 0) is open to transmission whatever its own shadow says.
  const gate = lm ? 'vis' : 'max(vis, step(ndl, 0.0))';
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
  float through = saturate(-ndl) * (${f(FOLIAGE.throughFloor)} + ${f(1 - FOLIAGE.throughFloor)} * toward * (0.35 + 0.65 * rim)) + 0.5 * toward * rim;
  float lit = 1.0 - vis * saturate(ndl);
  float unlit = lit * lit;
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float sky = 0.5 + 0.5 * dot(normal, upV);
  vec3 leafTone = mix(diffuseColor.rgb, uThroughColor, 0.3);
  reflectedLight.indirectDiffuse += RECIPROCAL_PI * (
    directLight.color * diffuseColor.rgb * ${f(FOLIAGE.wrapStrength)} * wrapped +
    sunOpen * leafTone * ${f(transmission)} * through * mix(${f(FOLIAGE.transmissionInShadow)}, 1.0, ${gate}) +
    sunI * uShadeColor * diffuseColor.rgb * ${f(fill)} * unlit * sky);
}
#endif`);
}

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** One shared material per colour and kind. Instance colours multiply on top (use 0xffffff for those). */
export function foliageMaterial(color: number, kind: FoliageKind = 'tree'): THREE.MeshStandardMaterial {
  const key = `${kind}:${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uThroughColor = foliageLight.uThroughColor;
    shader.uniforms.uShadeColor = foliageLight.uShadeColor;
    shader.fragmentShader = patchFoliageFragment(shader.fragmentShader, kind);
  };
  m.customProgramCacheKey = () => `foliage-v7-${kind}`;
  cache.set(key, m);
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
