import { defineConfig } from 'vite';

// Test hooks (window.__game: deterministic stepping, state inspection, scenario setup) exist in
// dev and in the `test` build only. The production build compiles them out entirely.
export default defineConfig(({ mode }) => ({
  base: './',               // served from a GitHub Pages sub-path
  publicDir: 'assets',      // licensed assets, each registered in assets/registry.json
  define: { __TEST_HOOKS__: JSON.stringify(mode !== 'production') },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  server: { port: 5173 },
  preview: { port: 4173 },
}));
