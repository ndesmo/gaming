// The shared rig (#146) is served by the built game at the URL the clip table names, with its
// binary buffer beside it; this guards the path and the deploy.
import { expect, test } from '@playwright/test';
import { begin, checkpoint, hold, open, state, step, tap } from './harness';
import { RIG_CLIPS, RIG_URL, oneShotLeadIn, oneShotTime } from '../../src/render/rig-clips';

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

  // Three swings, chained with real presses. Each step is held on its strike tick (the middle of
  // the simulation's hit window): the clip time there must be the table's strike, where the blade
  // crosses the front. The next press goes in only after the check, so the chain happens then.
  const seen = new Set<string>();
  await tap(page, 'KeyJ', 0);
  for (const pose of ['attack1', 'attack2', 'attack3'] as const) {
    s = await state(page);
    for (let i = 0; i < 30 && s.figure.pose !== pose; i++) s = await step(page, 1);
    expect(s.figure.pose).toBe(pose);
    seen.add(pose);
    const lead = oneShotLeadIn(pose)!;
    while (s.player.state === 'attack' && s.player.stateTime < lead) s = await step(page, 1);
    expect(s.figure.pose).toBe(pose);
    expect(Math.abs(s.figure.clipTime - oneShotTime(pose, s.player.stateTime)!)).toBeLessThan(0.01);
    expect(Math.abs(s.figure.clipTime - RIG_CLIPS[pose].strikeAt!)).toBeLessThan(0.08);
    await shot(`2-${pose}-strike`);
    if (pose !== 'attack3') await tap(page, 'KeyJ', 0);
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

// Locked on, the chest stays on the target while the hips turn toward the travel direction; moving
// away, the hips face the target again and the jog runs backwards (the free set has no strafe clip).
test('the player on the rig: strafing turns the legs where the body goes', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-pell'], at: [-6, 15, 2.8], camYaw: 2.8 });
  let s = await tap(page, 'KeyQ', 2);
  expect(s.lockTarget).toBeTruthy();
  s = await hold(page, ['KeyD'], 18);
  expect(s.figure.pose).toBe('strafe');
  expect(Math.abs(s.figure.legYaw)).toBeGreaterThan(0.9);
  await shot('5-strafe-side');
  s = await hold(page, ['KeyS'], 18);
  expect(s.figure.pose).toBe('strafe');
  expect(Math.abs(s.figure.legYaw)).toBeLessThan(0.5);
  await shot('6-strafe-back');
  expect(errors).toEqual([]);
});
