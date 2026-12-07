// Renders and measures the experiment: node experiments/raking-light/shoot.mjs <outdir>
// Expects `npx vite` running on port 5173.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? '.captures/raking-light';
mkdirSync(out, { recursive: true });
const shots = [
  'mode=sun&alt=60&az=20', 'mode=sun&alt=60&az=80', 'mode=sun&alt=30&az=80',
  'mode=sun&alt=12&az=80', 'mode=sun&alt=4&az=85', 'mode=sun&alt=4&az=20',
  'mode=beam', 'mode=beam&depth=0.5', 'mode=sun&alt=60&az=20&depth=2',
  'mode=sun&alt=5&az=0', 'mode=sun&alt=15&az=0', 'mode=overcast', 'mode=sun&alt=60&az=20&depth=0.3', 'mode=beam&depth=0.3', 'mode=beam&view=wide', 'mode=sun&alt=60&az=20&view=wide',
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const s of shots) {
  await page.goto(`http://localhost:5173/experiments/raking-light/index.html?${s}`);
  const info = await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  console.log(JSON.stringify(await info.jsonValue()));
  await page.screenshot({ path: `${out}/${s.replace(/[&=]/g, '_')}.png` });
}
await browser.close();
