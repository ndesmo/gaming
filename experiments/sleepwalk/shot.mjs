import { chromium } from '@playwright/test';
const b = await chromium.launch({ args: ['--use-gl=angle'] });
const p = await b.newPage({ viewport: { width: 1100, height: 620 } });
for (const [name, q] of [['crossing', 'follow=1.2&t=7&still'], ['at-the-limit', 'follow=2.0&t=9.5&still']]) {
  await p.goto(`http://localhost:5199/experiments/sleepwalk/?${q}`); await p.waitForTimeout(1500);
  await p.screenshot({ path: `experiments/sleepwalk/${name}.png` });
}
await b.close();
