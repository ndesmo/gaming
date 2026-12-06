import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// Sources kept in assets/ (registered, for tools) that the game never fetches: left out of the
// build. The full rig library is trimmed to the clips the game uses by tools/trim_rig.py.
const SOURCE_ONLY = ['models/ual/AnimationLibrary_Godot_Standard.gltf', 'models/ual/AnimationLibrary_Godot_Standard.bin'];
const dropSources = (): Plugin => {
  let outDir = 'dist';
  return {
    name: 'drop-source-assets',
    apply: 'build',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() { for (const f of SOURCE_ONLY) rmSync(resolve(outDir, f), { force: true }); },
  };
};

// Test hooks (window.__game: deterministic stepping, state inspection, scenario setup) exist in
// dev and in the `test` build only. The production build compiles them out entirely.
export default defineConfig(({ mode }) => ({
  base: './',               // served from a GitHub Pages sub-path
  publicDir: 'assets',
  plugins: [dropSources()],      // licensed assets, each registered in assets/registry.json
  define: { __TEST_HOOKS__: JSON.stringify(mode !== 'production') },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  server: { port: 5173 },
  preview: { port: 4173 },
}));
