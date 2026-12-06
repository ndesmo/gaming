// The shared rig (#146) is served by the built game at the URL the clip table names, with its
// binary buffer beside it; this guards the path and the deploy.
import { expect, test } from '@playwright/test';
import { begin, checkpoint, hold, open, state, step, tap } from './harness';
import { RIG_CLIPS, RIG_URL, oneShotLeadIn, oneShotTime } from '../../src/render/rig-clips';
import { TUNING } from '../../src/game/player';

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
  // Off by default: the procedural figure stays the player's look until the rig has a toy body.
  const s = await begin(page);
  expect(s.figure.rig).toBe(false);
});

// #147: the player moves with the rig. Real keys; the pose and clip time are read back from the
// mixer, and the swing's strike must land on the tick the simulation opens its hit window.
test('the player on the rig: walk, run, a three-step combo in step, a roll', async ({ page }, info) => {
  // Frames of each beat land in the test's output folder, for review.
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  let s = await begin(page);
  expect(s.figure.rig).toBe(true);
  // Every pose has its clip: a renamed clip would otherwise show only as a figure standing idle.
  expect(s.figure.missing).toEqual([]);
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
  const strikes: { pose: string; tip: number[]; clear: number; atStrike: number; windup: number[]; screen: number[] }[] = [];
  await tap(page, 'KeyJ', 0);
  for (const pose of ['attack1', 'attack2', 'attack3'] as const) {
    s = await state(page);
    for (let i = 0; i < 30 && s.figure.pose !== pose; i++) s = await step(page, 1);
    expect(s.figure.pose).toBe(pose);
    seen.add(pose);
    const lead = oneShotLeadIn(pose)!, opens = TUNING.attack[strikes.length].windup;
    // How far the tip shows clear of the body from the play camera, at best, between the hit
    // window opening and the strike: a sweep shows before it crosses the front, a thrust on it.
    // The wind-up as the camera sees it: the tip on screen two thirds of the way to the strike.
    let clear = -Infinity, windup: number[] | null = null;
    while (s.player.state === 'attack' && s.player.stateTime < lead) {
      s = await step(page, 1);
      if (s.player.stateTime >= opens - 1e-6) clear = Math.max(clear, s.figure.tipClear);
      if (!windup && s.player.stateTime >= lead * 0.66) {
        windup = s.figure.tipScreen;
        await shot(`2-${pose}-windup`);
      }
    }
    expect(s.figure.pose).toBe(pose);
    expect(Math.abs(s.figure.clipTime - oneShotTime(pose, s.player.stateTime)!)).toBeLessThan(0.01);
    expect(Math.abs(s.figure.clipTime - RIG_CLIPS[pose].strikeAt!)).toBeLessThan(0.08);
    strikes.push({ pose, tip: s.figure.tip, clear, atStrike: s.figure.tipClear, windup: windup!, screen: s.figure.tipScreen });
    await shot(`2-${pose}-strike`);
    if (pose !== 'attack3') await tap(page, 'KeyJ', 0);
  }
  expect([...seen]).toEqual(expect.arrayContaining(['attack1', 'attack2', 'attack3']));
  // Three beats, not one pose three times: on its strike tick each step's sword tip is somewhere
  // else (player frame, metres; +z ahead, +y up). The swing's tip crosses the front; the thrust's
  // points ahead, up and out to the sword side; the lunge carries the tip low and further forward.
  const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const [t1, t2, t3] = strikes.map((x) => x.tip);
  console.log('strike tips', JSON.stringify(strikes));
  expect(apart(t1, t2)).toBeGreaterThan(0.3);
  expect(apart(t2, t3)).toBeGreaterThan(0.3);
  expect(apart(t1, t3)).toBeGreaterThan(0.3);
  expect(Math.abs(t1[0])).toBeLessThan(0.3); expect(t1[2]).toBeGreaterThan(1);
  expect(t2[0]).toBeLessThan(-0.3); expect(t2[2]).toBeGreaterThan(0.6); expect(t2[1]).toBeGreaterThan(t1[1]);
  // From the play camera, behind the player, every blow's tip shows clear of the body's outline.
  // The thrust passes straight away from the camera, so it must angle clear on its strike tick.
  for (const x of strikes) expect(x.clear, x.pose).toBeGreaterThan(12);
  expect(strikes[1].atStrike).toBeGreaterThan(12);
  // The finisher's chop ends low and ahead, above the ground, not through it.
  expect(t3[1]).toBeLessThan(t1[1] - 0.3); expect(t3[1]).toBeGreaterThan(0.05); expect(t3[2]).toBeGreaterThan(1);
  // The finisher escalates where the player looks, from behind (screen pixels: [right of the
  // body's centre, above its top]). Through its wind-up the blade stands up over the head, well
  // above the first swing's coil; on the strike its tip is somewhere else on screen than the swing's.
  const px = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [w1, , w3] = strikes.map((x) => x.windup);
  expect(w3[1]).toBeGreaterThan(30);
  expect(w3[1] - w1[1]).toBeGreaterThan(40);
  expect(px(strikes[0].screen, strikes[2].screen)).toBeGreaterThan(40);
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
  const errors = await open(page, '&rig=1');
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

// The same three steps seen side-on, so the frames show each beat's silhouette: the swing across,
// the thrust straight out, the lunge low. Frames only; the timing is checked above.
test('the player on the rig: the combo from the side', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  await begin(page);
  await checkpoint(page, { at: [-6, 15, 2.8], camYaw: 2.8 + Math.PI / 2 });
  let s = await step(page, 20);
  await tap(page, 'KeyJ', 0);
  for (const pose of ['attack1', 'attack2', 'attack3'] as const) {
    s = await state(page);
    for (let i = 0; i < 30 && s.figure.pose !== pose; i++) s = await step(page, 1);
    expect(s.figure.pose).toBe(pose);
    const lead = oneShotLeadIn(pose)!;
    while (s.player.state === 'attack' && s.player.stateTime < lead) s = await step(page, 1);
    await shot(`7-side-${pose}`);
    if (pose !== 'attack3') await tap(page, 'KeyJ', 0);
  }
  expect(errors).toEqual([]);
});
