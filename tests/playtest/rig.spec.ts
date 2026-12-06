// The shared rig (#146) is served by the built game at the URL the clip table names, with its
// binary buffer beside it; this guards the path and the deploy.
import { expect, test } from '@playwright/test';
import { begin, hold, open, state, step, tap } from './harness';
import { RIG_CLIPS, RIG_URL, oneShotLeadIn, oneShotRate } from '../../src/render/rig-clips';

test('the shared rig and its buffer are served by the build', async ({ page }) => {
  await open(page);
  const got = await page.evaluate(async (url) => {
    const g = await fetch(new URL(url, document.baseURI)).then((r) => r.json());
    const bin = await fetch(new URL(url.replace(/[^/]+$/, g.buffers[0].uri), document.baseURI));
    return { clips: g.animations.length, joints: g.skins[0].joints.length, status: bin.status,
      bytes: (await bin.arrayBuffer()).byteLength, declared: g.buffers[0].byteLength };
  }, RIG_URL);
  expect(got.clips).toBe(new Set(Object.values(RIG_CLIPS).map((c) => c.clip)).size);
  expect(got.joints).toBe(53);
  expect(got.status).toBe(200);
  expect(got.bytes).toBe(got.declared);
});

// #147: the player moves with the rig. Real keys; the pose and clip time are read back from the
// mixer, and the swing's strike must land on the tick the simulation opens its hit window.
test('the player on the rig: walk, run, a three-step combo in step, a roll', async ({ page }, info) => {
  // Frames of each beat land in the test's output folder, for review.
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page);
  let s = await begin(page);
  expect(s.figure.rig).toBe(true);
  s = await step(page, 10);
  expect(s.figure.pose).toBe('idle');
  await shot('0-idle');

  s = await hold(page, ['KeyW'], 40);
  expect(['run', 'sprint']).toContain(s.figure.pose);
  await shot('1-run');
  await step(page, 30);

  // The first swing: hold the frame on the strike and compare clip time with the table.
  await page.keyboard.down('KeyJ');
  s = await step(page, 1);
  await page.keyboard.up('KeyJ');
  expect(s.figure.pose).toBe('attack1');
  const a = RIG_CLIPS.attack1, lead = oneShotLeadIn('attack1')!;
  while (s.player.state === 'attack' && s.player.stateTime < lead) s = await step(page, 1);
  const want = a.startAt! + s.player.stateTime * oneShotRate('attack1');
  expect(Math.abs(s.figure.clipTime - want)).toBeLessThan(0.01);
  expect(Math.abs(s.figure.clipTime - a.strikeAt!)).toBeLessThan(0.08);
  await shot('2-attack1-strike');

  // Chain the second and third steps with real presses.
  const seen = new Set<string>([s.figure.pose]);
  for (let i = 0; i < 60 && s.player.state === 'attack'; i++) {
    if (i % 4 === 0) await page.keyboard.down('KeyJ');
    s = await step(page, 1);
    await page.keyboard.up('KeyJ');
    if (s.figure.pose && !seen.has(s.figure.pose)) { seen.add(s.figure.pose); s = await step(page, 6); await shot(`3-${s.figure.pose}`); }
  }
  expect([...seen]).toEqual(expect.arrayContaining(['attack1', 'attack2', 'attack3']));
  s = await step(page, 30);

  await page.keyboard.down('KeyW');
  await tap(page, 'Space', 1);
  s = await state(page);
  await page.keyboard.up('KeyW');
  expect(s.figure.pose).toBe('dodge');
  s = await step(page, 10);
  await shot('4-roll');
  s = await step(page, 60);
  expect(s.figure.pose).toBe('idle');
  expect(s.player.castsShadow).toBe(true);
  expect(errors).toEqual([]);
});
