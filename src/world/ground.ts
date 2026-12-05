/**
 * Ground colour: what the clearing floor looks like before light touches it. Two layers:
 * - per-vertex (CPU, deterministic): broad patches of dry straw and damp cool grass, worn earth
 *   with ragged edges that varies between light and dark soil, rock on steep slopes;
 * - fine breakup (also per vertex): a faint brightness mottle from value noise a few metres
 *   across, so it follows the land rather than the mesh grid (an earlier per-facet shader term
 *   drew the quads as a checkerboard; critic on #81).
 * All hues come from the palette; noise only chooses between them.
 */
import * as THREE from 'three';
import type { RegionDef } from '../content/schema';
import { PALETTE } from '../render/palette';
import { valueNoise } from './terrain';

/** Fine breakup amplitude: albedo is multiplied by 1 +/- this. Subtle by design (#44). */
export const GROUND_DETAIL = 0.05;
/** Fine breakup scale in metres: about two terrain vertices (1.43 m apart) per noise cell. */
export const GROUND_DETAIL_SCALE = 2.7;

export function groundColorField(def: RegionDef, waterLevel: number) {
  const tint = valueNoise(def.seed ^ 0x5151);
  const patch = valueNoise(def.seed ^ 0x7a11);
  const edge = valueNoise(def.seed ^ 0x3e9d);
  const soil = valueNoise(def.seed ^ 0x2c07);
  const detail = valueNoise(def.seed ^ 0x6d2b);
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
    // Fine mottle, offset so its lattice does not line up with the mesh grid.
    return out.multiplyScalar(1 + GROUND_DETAIL * detail(x / GROUND_DETAIL_SCALE + 0.37, z / GROUND_DETAIL_SCALE + 0.61));
  };
}

/** The terrain material: vertex colours, flat-shaded, no shader patch. */
export function groundMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, flatShading: true });
}
