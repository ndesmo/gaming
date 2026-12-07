import { defineConfig } from '@playwright/test';
import { worktreePort } from './tools/port.mjs';

// Playtests run the `test` build (hooks present, manual clock with ?test=1) in Chromium.
// Headless uses SwiftShader (software WebGL), so it is slow and pixels differ from a GPU: assert
// game state, and treat screenshots as evidence for reviewers, not pixel-exact baselines.
// STUDIO_GPU=1 uses the real GPU instead (needs a desktop session and full Chromium).
const gpu = process.env.STUDIO_GPU === '1';
const glArgs = gpu
  ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

// Each worktree serves on its own port (tools/port.mjs, #70), and never reuses a server it did not
// start unless STUDIO_REUSE_SERVER=1. The global setup then checks that the server serves this
// worktree's fresh build (its version.txt stamp), which only a build writes: so the reused server
// must be a `vite preview --outDir dist-test` of a fresh `npm run build:test`, never `npm run dev`.
const port = worktreePort();
const origin = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'tests/playtest',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './tests/playtest/global-setup.ts',
  use: {
    baseURL: origin,
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: glArgs },
    headless: !gpu,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build:test && npx vite preview --outDir dist-test --port ${port} --strictPort --bypass-lock`,
    url: origin,
    reuseExistingServer: process.env.STUDIO_REUSE_SERVER === '1',
    timeout: 120_000,
  },
});
