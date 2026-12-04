import { defineConfig } from '@playwright/test';

// Playtests run the `test` build (hooks present, manual clock with ?test=1) in Chromium.
// Headless uses SwiftShader (software WebGL), so it is slow and pixels differ from a GPU: assert
// game state, and treat screenshots as evidence for reviewers, not pixel-exact baselines.
// STUDIO_GPU=1 uses the real GPU instead (needs a desktop session and full Chromium).
const gpu = process.env.STUDIO_GPU === '1';
const glArgs = gpu
  ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/playtest',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4174',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: glArgs },
    headless: !gpu,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build:test && npx vite preview --outDir dist-test --port 4174 --strictPort --bypass-lock',
    url: 'http://localhost:4174',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
