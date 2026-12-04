/**
 * Builds a region's static world from its content definition: terrain, trees, landmarks, water,
 * grass and atmosphere, with matching colliders. Deterministic for a given definition.
 */
import * as THREE from 'three';
import type { RegionDef } from '../content/schema';
import { Rng } from '../engine/rng';
import type { Physics } from '../engine/physics';
import { PALETTE } from '../render/palette';
import { foliageMaterial, withTipGradient } from '../render/foliage';
import { makeTerrain, placeTrees, valueNoise, type Terrain } from './terrain';

export interface BuiltWorld {
  terrain: Terrain;
  group: THREE.Group;
  /** Called every rendered frame with total elapsed seconds (wind, water, motes). */
  animate(time: number, focus: THREE.Vector3): void;
  stats: { trees: number; grass: number };
}

const std = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, ...extra });

export function buildWorld(def: RegionDef, physics: Physics): BuiltWorld {
  const terrain = makeTerrain(def);
  const group = new THREE.Group();
  const rng = new Rng(def.seed);
  const windUniform = { value: 0 };
  const animators: ((t: number, focus: THREE.Vector3) => void)[] = [];

  // ---------- terrain ----------
  const { size, resolution } = def.terrain;
  const geo = new THREE.PlaneGeometry(size, size, resolution, resolution);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const tint = valueNoise(def.seed ^ 0x5151);
  const cGrass = new THREE.Color(PALETTE.grass), cLight = new THREE.Color(PALETTE.grassLight);
  const cEarth = new THREE.Color(PALETTE.earth), cRock = new THREE.Color(PALETTE.rock), cMoss = new THREE.Color(PALETTE.moss);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = terrain.heightAt(x, z);
    pos.setY(i, y);
    const e = 0.6;
    const slope = Math.hypot(terrain.heightAt(x + e, z) - terrain.heightAt(x - e, z), terrain.heightAt(x, z + e) - terrain.heightAt(x, z - e)) / (2 * e);
    tmp.copy(cGrass).lerp(cLight, THREE.MathUtils.clamp(tint(x / 9, z / 9) * 0.5 + 0.5, 0, 1) * 0.6);
    // Worn earth on the flats people walk (the paths between places).
    const worn = def.terrain.flats.reduce((w, f) => Math.max(w, 1 - Math.hypot(x - f.at.x, z - f.at.z) / (f.radius * 0.75)), 0);
    if (worn > 0) tmp.lerp(cEarth, Math.min(1, worn * 1.3) * 0.55);
    if (slope > 0.55) tmp.lerp(cRock, Math.min(1, (slope - 0.55) * 2.5));
    else if (slope > 0.35) tmp.lerp(cMoss, 0.4);
    if (y < terrain.waterLevel + 0.15) tmp.lerp(cEarth, 0.7);
    colors.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, std(0xffffff, { vertexColors: true }));
  ground.receiveShadow = true;
  ground.name = 'terrain';
  group.add(ground);
  physics.addTrimesh(new Float32Array(pos.array), new Uint32Array(geo.index!.array));

  // ---------- water ----------
  const pond = def.terrain.pond;
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(pond.radius + 0.6, 40).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: PALETTE.water, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.82 }),
  );
  water.position.set(pond.at.x, terrain.waterLevel, pond.at.z);
  water.receiveShadow = true;
  group.add(water);
  // Deep water is not walkable: a low ring wall keeps the player at the wading edge.
  physics.addCylinder({ x: pond.at.x, y: terrain.waterLevel, z: pond.at.z }, 1.2, pond.radius * 0.72);

  // ---------- trees ----------
  const trees = placeTrees(def, terrain);
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.2, 6).translate(0, 1.6, 0);
  const coniferGeo = withTipGradient(mergeCones());
  const broadGeo = withTipGradient(new THREE.IcosahedronGeometry(2.1, 0).scale(1, 0.85, 1).translate(0, 4.6, 0));
  const trunks = new THREE.InstancedMesh(trunkGeo, std(PALETTE.bark), trees.length);
  const conifers = new THREE.InstancedMesh(coniferGeo, foliageMaterial(0xffffff), trees.length);
  const broads = new THREE.InstancedMesh(broadGeo, foliageMaterial(0xffffff), trees.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let nc = 0, nb = 0;
  const leafColors = [PALETTE.needle, PALETTE.leafDeep, PALETTE.leaf];
  trees.forEach((t, i) => {
    const y = terrain.heightAt(t.x, t.z) - 0.15;
    q.setFromEuler(new THREE.Euler(t.lean, rng.range(0, Math.PI * 2), t.lean * 0.7));
    s.setScalar(t.scale);
    m4.compose(p.set(t.x, y, t.z), q, s);
    trunks.setMatrixAt(i, m4);
    const c = new THREE.Color(leafColors[t.variant]).offsetHSL(rng.range(-0.02, 0.02), rng.range(-0.05, 0.05), rng.range(-0.04, 0.04));
    if (t.variant === 0) { conifers.setMatrixAt(nc, m4); conifers.setColorAt(nc++, c); }
    else { broads.setMatrixAt(nb, m4); broads.setColorAt(nb++, c); }
    physics.addCylinder({ x: t.x, y: y + 1.5, z: t.z }, 1.5, 0.35 * t.scale);
  });
  conifers.count = nc; broads.count = nb;
  for (const im of [trunks, conifers, broads]) { im.castShadow = true; im.receiveShadow = true; group.add(im); }

  // ---------- landmarks ----------
  for (const lm of def.landmarks) {
    const y = terrain.heightAt(lm.at.x, lm.at.z);
    const g = new THREE.Group();
    g.position.set(lm.at.x, y, lm.at.z);
    g.scale.setScalar(lm.scale);
    if (lm.kind === 'great-tree') buildGreatTree(g, physics, lm.at, y);
    if (lm.kind === 'treehouse') buildTreehouse(g, physics, lm.at, y);
    if (lm.kind === 'canopy') buildCanopy(g, physics, lm.at, terrain);
    if (lm.kind === 'rocks') buildRocks(g, physics, lm.at, terrain, rng.fork('rocks'));
    group.add(g);
  }

  // ---------- grass ----------
  const grassCount = 16000;
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.07, 0, 0, 0.07, 0, 0, 0.01, 0.34, 0], 3));
  blade.computeVertexNormals();
  const grassMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uWind * 1.7 + wp.x * 0.35 + wp.z * 0.21) * 0.12 + sin(uWind * 3.1 + wp.z * 0.9) * 0.04;
        transformed.x += sway * position.y * 2.0;`);
    // Grass normals face up so it lights like the ground it grows from, from either side: three
    // flips a double-sided normal for back faces, which lit blades seen from behind as black.
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
  };
  const grass = new THREE.InstancedMesh(blade, grassMat, grassCount);
  const grassRng = rng.fork('grass');
  let ng = 0;
  for (let i = 0; i < grassCount * 3 && ng < grassCount; i++) {
    const x = grassRng.range(-terrain.half * 0.62, terrain.half * 0.62), z = grassRng.range(-terrain.half * 0.62, terrain.half * 0.62);
    const y = terrain.heightAt(x, z);
    if (y < terrain.waterLevel + 0.1) continue;
    const worn = def.terrain.flats.some((f) => Math.hypot(x - f.at.x, z - f.at.z) < f.radius * 0.45);
    if (worn && grassRng.next() < 0.85) continue;
    q.setFromEuler(new THREE.Euler(grassRng.range(-0.2, 0.2), grassRng.range(0, Math.PI), 0));
    s.set(1, grassRng.range(0.6, 1.5), 1);
    m4.compose(p.set(x, y - 0.02, z), q, s);
    grass.setMatrixAt(ng, m4);
    grass.setColorAt(ng++, new THREE.Color(PALETTE.grass).lerp(new THREE.Color(PALETTE.grassLight), grassRng.next() * 0.8));
  }
  grass.count = ng;
  grass.receiveShadow = true;
  group.add(grass);

  // ---------- motes: dust drifting in the low sun ----------
  const moteCount = 260;
  const motePos = new Float32Array(moteCount * 3);
  const moteRng = rng.fork('motes');
  for (let i = 0; i < moteCount; i++) motePos.set([moteRng.range(-18, 18), moteRng.range(0.3, 6), moteRng.range(-18, 18)], i * 3);
  const motesGeo = new THREE.BufferGeometry();
  motesGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(motesGeo, new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.06, transparent: true, opacity: 0.7, depthWrite: false }));
  group.add(motes);
  animators.push((t, focus) => {
    motes.position.set(Math.round(focus.x / 36) * 36, terrain.heightAt(focus.x, focus.z), Math.round(focus.z / 36) * 36);
    motes.rotation.y = t * 0.01;
    windUniform.value = t;
    (water.material as THREE.MeshStandardMaterial).opacity = 0.8 + Math.sin(t * 0.7) * 0.03;
  });

  return {
    terrain, group,
    animate: (t, focus) => animators.forEach((a) => a(t, focus)),
    stats: { trees: trees.length, grass: ng },
  };
}

function mergeCones(): THREE.BufferGeometry {
  // Three stacked cones, non-indexed so they merge into one geometry for instancing.
  const parts = [
    new THREE.ConeGeometry(1.7, 2.6, 7).translate(0, 3.6, 0),
    new THREE.ConeGeometry(1.35, 2.3, 7).translate(0, 4.9, 0),
    new THREE.ConeGeometry(0.9, 2.0, 7).translate(0, 6.1, 0),
  ].map((g) => g.toNonIndexed());
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const posArr = new Float32Array(total * 3), nrm = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    posArr.set(g.attributes.position.array as Float32Array, o * 3);
    nrm.set(g.attributes.normal.array as Float32Array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return out;
}

/** A crown of leaves: foliage lighting and a tip gradient. */
const crown = (geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) => mesh(withTipGradient(geo), color, x, y, z, foliageMaterial(color));

const mesh = (geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, mat: THREE.Material = std(color)) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};

function buildGreatTree(g: THREE.Group, physics: Physics, at: { x: number; z: number }, y: number): void {
  // The landmark visible from everywhere in the glade: an old tree far larger than the rest.
  g.add(mesh(new THREE.CylinderGeometry(2.6, 4.4, 26, 9).translate(0, 13, 0), PALETTE.barkOld));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const root = mesh(new THREE.CylinderGeometry(0.5, 1.3, 7, 5), PALETTE.barkOld, Math.cos(a) * 4.2, 1, Math.sin(a) * 4.2);
    root.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1);
    g.add(root);
  }
  const crowns: [number, number, number, number][] = [[0, 30, 0, 9], [-6, 26, 3, 6], [6, 27, -2, 6.5], [2, 33, 4, 5.5], [-3, 32, -5, 5]];
  for (const [x, cy, z, r] of crowns) g.add(crown(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.75, 1), PALETTE.leafDeep, x, cy, z));
  physics.addCylinder({ x: at.x, y: y + 13, z: at.z }, 13, 3.8);
}

function buildTreehouse(g: THREE.Group, physics: Physics, at: { x: number; z: number }, y: number): void {
  // The child's home: a hut on stilts in a lone tree, with a ladder down to the glade.
  g.add(mesh(new THREE.CylinderGeometry(0.7, 1.0, 9, 7).translate(0, 4.5, 0), PALETTE.bark));
  g.add(crown(new THREE.IcosahedronGeometry(4.2, 1).scale(1, 0.7, 1), PALETTE.leaf, 0, 10.2, 0));
  g.add(mesh(new THREE.BoxGeometry(5, 0.25, 5), PALETTE.woodDark, 0, 4.2, 0));
  g.add(mesh(new THREE.BoxGeometry(3.2, 2.2, 3.0), PALETTE.wood, 0.3, 5.4, 0.2));
  const roof = mesh(new THREE.ConeGeometry(2.9, 1.8, 4), PALETTE.thatch, 0.3, 7.4, 0.2);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  const lit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.05), new THREE.MeshStandardMaterial({ color: PALETTE.lantern, emissive: PALETTE.lantern, emissiveIntensity: 1.4 }));
  lit.position.set(0.3, 5.6, 1.72);
  g.add(lit);
  for (const [sx, sz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.15, 4.2, 5).translate(0, 2.1, 0), PALETTE.woodDark, sx, 0, sz));
    physics.addCylinder({ x: at.x + sx, y: y + 2.1, z: at.z + sz }, 2.1, 0.18);
  }
  // Ladder
  for (let i = 0; i < 9; i++) g.add(mesh(new THREE.BoxGeometry(0.8, 0.06, 0.08), PALETTE.wood, 1.2, 0.4 + i * 0.45, 2.75));
  g.add(mesh(new THREE.BoxGeometry(0.06, 4.2, 0.06), PALETTE.woodDark, 0.8, 2.1, 2.75));
  g.add(mesh(new THREE.BoxGeometry(0.06, 4.2, 0.06), PALETTE.woodDark, 1.6, 2.1, 2.75));
  physics.addCylinder({ x: at.x, y: y + 4.5, z: at.z }, 4.5, 0.9);
}

function buildCanopy(g: THREE.Group, physics: Physics, at: { x: number; z: number }, terrain: Terrain): void {
  // The dim ring: a ring of old trees whose joined crowns keep the sun off the stone beneath.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = 12.5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(a - Math.PI * 0.95) < 0.3) continue; // the way in, from the path (west)
    const ty = terrain.heightAt(at.x + x, at.z + z) - g.position.y;
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.8, 11, 6).translate(0, 5.5, 0), PALETTE.barkOld, x, ty, z));
    physics.addCylinder({ x: at.x + x, y: g.position.y + ty + 5.5, z: at.z + z }, 5.5, 0.75);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    g.add(crown(new THREE.IcosahedronGeometry(7, 1).scale(1, 0.32, 1), PALETTE.leafDeep, Math.cos(a) * 7, 11 + (i % 2), Math.sin(a) * 7));
  }
  g.add(crown(new THREE.IcosahedronGeometry(8, 1).scale(1, 0.3, 1), PALETTE.leafDeep, 0, 12.2, 0));
  // The dawn sun is low (about 19 degrees), so an overhead canopy's shadow lands 35 m away. What
  // keeps the ring dim is a wall of low, sweeping crowns on the sun's side (east and north).
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * 0.55 + (i / 7) * Math.PI * 0.75;
    const r = 13.5 + (i % 2);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const ty = terrain.heightAt(at.x + x, at.z + z) - g.position.y;
    g.add(crown(new THREE.IcosahedronGeometry(4.2, 1).scale(1.1, 1.25, 0.9), i % 3 ? PALETTE.leafDeep : PALETTE.needle, x, ty + 4.2 + (i % 3) * 0.7, z));
  }
}

function buildRocks(g: THREE.Group, physics: Physics, at: { x: number; z: number }, terrain: Terrain, rng: Rng): void {
  // A ring of boulders hiding the counting stone, with one narrow gap facing away from the pond.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    if (Math.abs(a - Math.PI * 1.25) < 0.35) continue; // the gap
    const r = rng.range(1.4, 2.3);
    const x = -2.5 + Math.cos(a) * 4.4, z = -4.5 + Math.sin(a) * 4.4;
    const ty = terrain.heightAt(at.x + x, at.z + z) - g.position.y;
    const rock = mesh(new THREE.DodecahedronGeometry(r, 0), rng.next() < 0.5 ? PALETTE.rock : PALETTE.rockDark, x, ty + r * 0.45, z);
    rock.rotation.set(rng.range(0, 3), rng.range(0, 3), 0);
    rock.scale.set(1, rng.range(0.9, 1.5), 1);
    g.add(rock);
    physics.addCylinder({ x: at.x + x, y: g.position.y + ty + r * 0.6, z: at.z + z }, r * 0.8, r * 0.85);
  }
  const slab = mesh(new THREE.BoxGeometry(1.6, 1.2, 0.35), PALETTE.stone, -2.5, terrain.heightAt(at.x - 2.5, at.z - 4.5) - g.position.y + 0.6, -4.5);
  slab.rotation.y = 0.6;
  g.add(slab);
}
