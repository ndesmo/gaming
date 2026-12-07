import { chromium } from '@playwright/test';
const b = await chromium.launch({ args: ['--use-gl=angle'] });
const p = await b.newPage({ viewport: { width: 1100, height: 620 } });
for (const [name, q] of [['1-the-wall', 't=1'], ['2-lantern', 't=6&lx=-6'], ['3-lifting', 'lit=0&t=4.5'], ['4-lifting', 'lit=0&t=8'], ['5-after', 'lit=0&t=16']]) {
  await p.goto(`http://localhost:5199/experiments/moth-wall/?${q}`);
  await p.waitForFunction(() => window.__done, null, { timeout: 60000 });
  console.log(name, JSON.stringify(await p.evaluate(() => window.__done)));
  await p.screenshot({ path: `experiments/moth-wall/${name}.png` });
}
await b.close();
