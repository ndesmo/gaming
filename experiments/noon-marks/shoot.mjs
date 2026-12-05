// Renders the experiment's views to PNGs: node experiments/noon-marks/shoot.mjs <outdir>
// Expects `npx vite` running on port 5173.
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? '.captures/noon-marks';
const shots = [['above', 6, 1], ['tip', 6, 1], ['tip', 6, 1.03], ['above', 30, 1.03]];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const [view, alt, grow] of shots) {
  await page.goto(`http://localhost:5173/experiments/noon-marks/index.html?view=${view}&alt=${alt}&grow=${grow}`);
  const info = await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  console.log(view, alt, JSON.stringify(await info.jsonValue()));
  await page.screenshot({ path: `${out}/${view}-alt${alt}-g${grow}.png` });
}
await browser.close();
