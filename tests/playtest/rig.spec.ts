// The shared rig (#146) is served by the built game at the URL the clip table names, with its
// binary buffer beside it. Nothing plays it yet (#147); this guards the path and the deploy.
import { expect, test } from '@playwright/test';
import { open } from './harness';
import { RIG_URL } from '../../src/render/rig-clips';

test('the shared rig and its buffer are served by the build', async ({ page }) => {
  await open(page);
  const got = await page.evaluate(async (url) => {
    const g = await fetch(new URL(url, document.baseURI)).then((r) => r.json());
    const bin = await fetch(new URL(url.replace(/[^/]+$/, g.buffers[0].uri), document.baseURI));
    return { clips: g.animations.length, joints: g.skins[0].joints.length, status: bin.status,
      bytes: (await bin.arrayBuffer()).byteLength, declared: g.buffers[0].byteLength };
  }, RIG_URL);
  expect(got.clips).toBe(46);
  expect(got.joints).toBe(53);
  expect(got.status).toBe(200);
  expect(got.bytes).toBe(got.declared);
});
