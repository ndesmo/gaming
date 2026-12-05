/**
 * Foliage lighting. Leaves are thin: a low sun behind a crown shines through it, and its edges
 * catch light that a solid would not. Standard materials render the crowns facing away from the
 * dawn sun as near-black blobs, so foliage adds three terms on top of the standard lighting:
 *
 * - wrap: warm sunlight that reaches a little past the terminator;
 * - transmission: warm light through the leaves, only where the camera looks toward the sun,
 *   strongest at the crown's silhouette;
 * - shade fill: a cool fill on faces the sun does not reach, weighted like a sky but never below
 *   half (crown undersides get it too), so shade is a deep blue-leaning green (palette rule).
 *
 * A crown's far side sits in its own shadow, so on faces turned away from the sun the sun terms use
 * a second shadow lookup pushed one crown depth toward the sun: the crown's own leaves stop
 * counting, while a hill or another tree further off still shades it. Faces toward the sun use the
 * ordinary shadow. Landmark crowns (the dim ring) must read as dark shapes, so they get no fill and
 * little transmission, and keep the ordinary shadow everywhere.
 *
 * The sun terms reuse three.js's own directional light after its loop (`directLight`: view-space
 * direction, colour x intensity x shadow), so they follow the stage's one sun and its shadow and
 * nothing here keeps a second copy of the sun. ASSUMPTION: the stage has exactly one directional
 * light, the sun, and it casts shadows (tests/unit/foliage.test.ts checks the stage), and its
 * shadow camera is orthographic (the crown-depth offset is linear in metres). A second
 * directional light would make `directionalLights[NUM_DIR_LIGHTS - 1]` and `directLight` refer to
 * whichever three.js sorted last. All terms carry the 1/pi of a Lambert diffuse, so
 * strengths below are fractions of the sun's own diffuse contribution.
 */
import * as THREE from 'three';
import { PALETTE } from './palette';

export const foliageLight = {
  /** Tint of light that has passed through leaves: a multiplier on the leaf's own colour, 30% of the
   *  way from white to the palette's sunlit-leaf/leaf ratio. It scales with the albedo, so a dark
   *  crown stays a dark green in backlight (never mustard) and the tip gradient carries through. */
  uThroughTint: { value: throughTint(0.3) },
  /** Colour of the shade fill: the palette's sky fill, pulled 38% toward the deep leaf (at the same
   *  brightness), so shade leans blue-green instead of cyan. */
  uShadeColor: { value: shadeColor(0.38) },
  /** Shadow-depth offset of one crown depth toward the sun; the stage sets it from its shadow camera. */
  uCrownShadowBias: { value: 0 },
};

/** The stage calls this with its sun's shadow camera (orthographic: depth is linear in metres). */
export function setFoliageShadowCamera(near: number, far: number): void {
  foliageLight.uCrownShadowBias.value = -FOLIAGE.crownDepth / (far - near);
}

function throughTint(k: number): THREE.Color {
  const sun = new THREE.Color(PALETTE.leafSun), leaf = new THREE.Color(PALETTE.leaf);
  return new THREE.Color(1 + k * (sun.r / leaf.r - 1), 1 + k * (sun.g / leaf.g - 1), 1 + k * (sun.b / leaf.b - 1));
}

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
  /** How deep a crown is, in metres along the sun: occluders nearer than this are the crown itself. */
  crownDepth: 5,
  /** Cool fill on unlit faces, fraction of the sun's diffuse, before the sky weighting. */
  shadeFill: 1.4,
  /** Least sky weight, so downward faces (crown undersides) still get the cool fill. */
  skyFloor: 0.5,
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
  // Trees: a face turned away from the sun is gated by the crown-deep shadow test (only an occluder
  // beyond the crown itself counts); a face toward the sun by the ordinary one. Landmarks: always
  // the ordinary one, so their far sides stay dark.
  const gate = lm ? 'vis' : 'mix(vis, crownVis, step(ndl, 0.0))';
  return src
    .replace('#include <common>', `#include <common>
uniform vec3 uThroughTint;
uniform vec3 uShadeColor;
uniform float uCrownShadowBias;`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${FOLIAGE_MARK}
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{
  vec3 sunOpen = directionalLights[ NUM_DIR_LIGHTS - 1 ].color;
  vec3 L = directLight.direction;
  float sunI = max(max(sunOpen.r, sunOpen.g), max(sunOpen.b, 1e-4));
  float vis = saturate(max(max(directLight.color.r, directLight.color.g), directLight.color.b) / sunI);
  float crownVis = 1.0;
  #if defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 )
  // The sun's own shadow lookup, moved a crown's depth toward the sun: the crown's own leaves no
  // longer count as occluders, but a hill, a building or another tree further off still does.
  crownVis = receiveShadow ? getShadow( directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS - 1 ],
    directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS - 1 ].shadowMapSize,
    directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS - 1 ].shadowIntensity,
    directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS - 1 ].shadowBias + uCrownShadowBias,
    directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS - 1 ].shadowRadius,
    vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS - 1 ] ) : 1.0;
  #endif
  vec3 V = geometryViewDir;
  float ndl = dot(normal, L);
  float g = ${gate};
  float wrapped = max(0.0, (ndl + ${f(FOLIAGE.wrap)}) / ${f(1 + FOLIAGE.wrap)}) - max(0.0, ndl);
  float toward = pow(saturate(dot(-V, L)), 2.0);
  float rim = pow(1.0 - saturate(dot(normal, V)), 2.0);
  // Warm light through the leaves only where the camera looks toward the sun.
  float through = toward * (saturate(-ndl) * (0.35 + 0.65 * rim) + 0.5 * rim);
  float lit = 1.0 - vis * saturate(ndl);
  float unlit = lit * lit;
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float sky = max(${f(FOLIAGE.skyFloor)}, 0.5 + 0.5 * dot(normal, upV));
  vec3 leafTone = diffuseColor.rgb * uThroughTint;
  reflectedLight.indirectDiffuse += RECIPROCAL_PI * (
    sunOpen * diffuseColor.rgb * ${f(FOLIAGE.wrapStrength)} * wrapped * g +
    sunOpen * leafTone * ${f(transmission)} * through * mix(${f(FOLIAGE.transmissionInShadow)}, 1.0, g) +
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
    shader.uniforms.uThroughTint = foliageLight.uThroughTint;
    shader.uniforms.uShadeColor = foliageLight.uShadeColor;
    shader.uniforms.uCrownShadowBias = foliageLight.uCrownShadowBias;
    shader.fragmentShader = patchFoliageFragment(shader.fragmentShader, kind);
  };
  m.customProgramCacheKey = () => `foliage-v8-${kind}`;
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
