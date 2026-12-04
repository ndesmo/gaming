/**
 * Foliage lighting. Leaves are thin: a low sun behind a crown shines through it, and its edges
 * catch light that a solid would not. Standard materials render the crowns facing away from the
 * dawn sun as near-black blobs, so foliage adds two terms on top of the standard lighting:
 *
 * - wrap: diffuse light that reaches a little past the terminator, so the shaded side of a crown
 *   is a deep green rather than black;
 * - transmission: light through the leaves when the camera looks toward the sun, strongest at
 *   the crown's silhouette.
 *
 * Crown geometry also carries a vertex gradient, darker inside and low, lighter at the tips.
 * The sun is shared with the stage (stage.ts writes `foliageLight`), so there is one sun.
 */
import * as THREE from 'three';
import { PALETTE } from './palette';

export const foliageLight = {
  uSunDir: { value: new THREE.Vector3(0.62, 0.32, -0.72).normalize() },
  uSunColor: { value: new THREE.Color(1, 1, 1) },
  /** Colour of light that has passed through leaves: the palette's sunlit leaf. */
  uThroughColor: { value: new THREE.Color(PALETTE.leafSun) },
};

/** Tuning, measured against the reference captures (see the PR for numbers). */
export const FOLIAGE = {
  /** How far past the terminator the wrap reaches (0 = plain Lambert). */
  wrap: 0.55,
  /** Wrap light relative to the sun. */
  wrapStrength: 0.45,
  /** Transmitted light relative to the sun, looking straight into it (tinted toward leafSun). */
  transmission: 0.3,
  /** Tip gradient: brightness at the bottom and at the top of a crown. */
  base: 0.72,
  tip: 1.28,
} as const;

const cache = new Map<number, THREE.MeshStandardMaterial>();

/** One shared material per colour. Instance colours multiply on top (use 0xffffff for those). */
export function foliageMaterial(color: number): THREE.MeshStandardMaterial {
  const hit = cache.get(color);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = foliageLight.uSunDir;
    shader.uniforms.uSunColor = foliageLight.uSunColor;
    shader.uniforms.uThroughColor = foliageLight.uThroughColor;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uThroughColor;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  vec3 L = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  vec3 V = geometryViewDir;
  float ndl = dot(normal, L);
  float wrapped = max(0.0, (ndl + ${FOLIAGE.wrap.toFixed(3)}) / ${(1 + FOLIAGE.wrap).toFixed(3)}) - max(0.0, ndl);
  float toward = pow(saturate(dot(-V, L)), 2.0);
  float rim = pow(1.0 - saturate(dot(normal, V)), 2.0);
  float through = saturate(-ndl) * (0.18 + 0.82 * toward * (0.35 + 0.65 * rim)) + 0.5 * toward * rim;
  reflectedLight.indirectDiffuse += uSunColor * (
    diffuseColor.rgb * ${FOLIAGE.wrapStrength.toFixed(3)} * wrapped +
    mix(diffuseColor.rgb, uThroughColor, 0.3) * ${FOLIAGE.transmission.toFixed(3)} * through);
}`);
  };
  m.customProgramCacheKey = () => 'foliage-v5';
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
