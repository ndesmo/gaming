import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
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

// version.txt: which build this is. The commit, `+dirty` when tracked files had changes, and a
// nonce unique to this build. Playtests and captures compare the served stamp with the one on
// disk, so they never test another worktree's server by mistake (#70, tools/port.mjs).
const git = (cmd: string): string => { try { return execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
// Only test builds are stamped: the public site writes its own version.txt (pages.yml).
// Dirty means a tracked file changed, or an untracked file sits where the bundle reads from.
const stampBuild = (): Plugin => ({
  name: 'stamp-build',
  apply: (_config, env) => env.command === 'build' && env.mode !== 'production',
  generateBundle() {
    const sha = git('rev-parse HEAD') || 'unknown';
    const changed = git('status --porcelain --untracked-files=no') || git('status --porcelain --untracked-files=all -- src content assets index.html');
    const dirty = changed ? '+dirty' : '';
    this.emitFile({ type: 'asset', fileName: 'version.txt', source: `${sha}${dirty} ${randomUUID()}\n` });
  },
});

// Test hooks (window.__game: deterministic stepping, state inspection, scenario setup) exist in
// dev and in the `test` build only. The production build compiles them out entirely.
export default defineConfig(({ mode }) => ({
  base: './',               // served from a GitHub Pages sub-path
  publicDir: 'assets',      // licensed assets, each registered in assets/registry.json
  plugins: [dropSources(), stampBuild()],
  define: { __TEST_HOOKS__: JSON.stringify(mode !== 'production') },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  server: { port: 5173 },
  preview: { port: 4173 },
}));
