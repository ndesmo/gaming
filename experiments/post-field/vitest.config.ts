import { defineConfig } from 'vitest/config';

// Run from the repo root: npx vitest run --config experiments/post-field/vitest.config.ts
export default defineConfig({ test: { include: ['experiments/post-field/*.test.ts'], environment: 'node' } });
