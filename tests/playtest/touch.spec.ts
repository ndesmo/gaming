/**
 * Touch: a phone in landscape, driven by real touch events (CDP touch input, the same path a
 * finger takes). Issue #92, part of #88.
 */
import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { checkpoint, events, open, state, step } from './harness';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

type P = { x: number; y: number; id?: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', pts: P[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });

async function centre(page: Page, sel: string): Promise<P> {
  const b = await page.locator(sel).boundingBox();
  expect(b, sel).not.toBeNull();
  return { x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 };
}

test('a phone player can wake, move, turn, strike, guard, roll and pause by touch', async ({ page }) => {
  const errors = await open(page);
  const cdp = await page.context().newCDPSession(page);
  // Fingers must never reach the mouse path (Input.onMouseDown: sword swing, pointer lock).
  await page.evaluate(() => {
    const w = window as unknown as { mouseDowns: number };
    w.mouseDowns = 0;
    document.getElementById('game')!.addEventListener('mousedown', () => { w.mouseDowns++; });
  });

  // A phone (only a coarse pointer): the touch layout is on before any touch, so the title asks
  // for a tap, not a key.
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.card')!, '::after').content)).toBe('"tap to wake"');

  // A tap on the title wakes the game; the touch layout appears.
  await page.touchscreen.tap(600, 200);
  let s = await step(page, 2);
  expect(s.mode).toBe('play');
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true);
  for (const sel of ['.tbtn.strike', '.tbtn.guard', '.tbtn.roll', '.tbtn.pause']) {
    const b = await page.locator(sel).boundingBox();
    expect(b, sel).not.toBeNull();
    expect(Math.min(b!.width, b!.height), `${sel} is a 48 px target`).toBeGreaterThanOrEqual(48);
  }
  // Room for a thumb between Strike and its neighbours.
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const [st, gu, ro] = [await box('.tbtn.strike'), await box('.tbtn.guard'), await box('.tbtn.roll')];
  expect(st.x - (gu.x + gu.width), 'gap guard | strike').toBeGreaterThanOrEqual(24);
  expect(st.y - (ro.y + ro.height), 'gap roll / strike').toBeGreaterThanOrEqual(24);

  await checkpoint(page, { at: [-6, 18, 2.4], camYaw: 2.4 });
  s = await state(page);
  const from = { x: s.player.x, z: s.player.z, yaw: s.camera.yaw };

  // Left thumb lands and pushes up: the player walks away from the camera.
  await touch(cdp, 'touchStart', [{ x: 160, y: 280 }]);
  await touch(cdp, 'touchMove', [{ x: 160, y: 240 }]);
  await touch(cdp, 'touchMove', [{ x: 160, y: 200 }]);
  await step(page, 40);
  await page.screenshot({ path: test.info().outputPath('touch-hud-stick.png') });
  await touch(cdp, 'touchEnd', []);
  s = await step(page, 10);
  const fwd = (s.player.x - from.x) * Math.sin(from.yaw) + (s.player.z - from.z) * Math.cos(from.yaw);
  expect(fwd, 'walked forward').toBeGreaterThan(1.5);
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();

  // Right thumb drags sideways: the camera turns.
  const yaw0 = s.camera.yaw;
  await touch(cdp, 'touchStart', [{ x: 520, y: 180 }]);
  for (let x = 540; x <= 640; x += 20) { await touch(cdp, 'touchMove', [{ x, y: 180 }]); await step(page, 1); }
  await touch(cdp, 'touchEnd', []);
  s = await step(page, 2);
  expect(Math.abs(s.camera.yaw - yaw0), 'camera turned').toBeGreaterThan(0.4);
  expect(s.mode).toBe('play');

  // Strike and roll are taps on their buttons.
  let since = (await events(page)).length;
  const strike = await centre(page, '.tbtn.strike');
  await page.touchscreen.tap(strike.x, strike.y);
  await step(page, 30);
  expect((await events(page)).slice(since).map((e) => e.type)).toContain('swing');

  since = (await events(page)).length;
  const roll = await centre(page, '.tbtn.roll');
  await page.touchscreen.tap(roll.x, roll.y);
  await step(page, 40);
  expect((await events(page)).slice(since).map((e) => e.type)).toContain('dodge');

  // Guard is held for as long as the thumb stays on it.
  const guard = await centre(page, '.tbtn.guard');
  await touch(cdp, 'touchStart', [guard]);
  s = await step(page, 10);
  expect(s.player.guarding).toBe(true);
  await touch(cdp, 'touchEnd', []);
  s = await step(page, 10);
  expect(s.player.guarding).toBe(false);

  // Both thumbs at once: the left drives the stick, the right holds guard, and a third finger on
  // the right half turns the camera, since the stick is taken.
  const yaw1 = s.camera.yaw;
  await touch(cdp, 'touchStart', [{ x: 160, y: 280, id: 0 }, { ...guard, id: 1 }]);
  await touch(cdp, 'touchMove', [{ x: 160, y: 220, id: 0 }, { ...guard, id: 1 }]);
  await touch(cdp, 'touchStart', [{ x: 160, y: 220, id: 0 }, { ...guard, id: 1 }, { x: 480, y: 120, id: 2 }]);
  for (let x = 500; x <= 600; x += 20) {
    await touch(cdp, 'touchMove', [{ x: 160, y: 220, id: 0 }, { ...guard, id: 1 }, { x, y: 120, id: 2 }]);
    await step(page, 1);
  }
  s = await step(page, 10);
  expect(s.player.guarding, 'guard held beside the stick').toBe(true);
  expect(Math.abs(s.camera.yaw - yaw1), 'third finger turned the camera').toBeGreaterThan(0.3);
  await touch(cdp, 'touchEnd', []);
  s = await step(page, 10);
  expect(s.player.guarding).toBe(false);

  // Pause in the corner, resume by touch, pause again.
  const pause = await centre(page, '.tbtn.pause');
  await page.touchscreen.tap(pause.x, pause.y);
  s = await step(page, 2);
  expect(s.mode).toBe('paused');
  const resume = await page.getByRole('button', { name: 'Resume' }).boundingBox();
  expect(resume).not.toBeNull();
  await page.touchscreen.tap(resume!.x + resume!.width / 2, resume!.y + resume!.height / 2);
  s = await step(page, 2);
  expect(s.mode, 'resumed by touch').toBe('play');
  expect(s.player.guarding).toBe(false);
  await page.touchscreen.tap(pause.x, pause.y);
  s = await step(page, 2);
  expect(s.mode).toBe('paused');

  // A key press hands the screen back to the keyboard layout.
  await page.keyboard.press('Escape');
  s = await step(page, 2);
  expect(s.mode).toBe('play');
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(false);

  // A touch brings the layout back; moving a mouse hands it back again.
  await page.touchscreen.tap(600, 200);
  await step(page, 2);
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true);
  await page.mouse.move(300, 150);
  await page.mouse.move(340, 170);
  expect(await page.evaluate(() => document.body.classList.contains('touch')), 'mouse use hides the touch layout').toBe(false);
  expect(await page.evaluate(() => (window as unknown as { mouseDowns: number }).mouseDowns), 'no touch made a mousedown').toBe(0);

  // Control: the counter above can fail. On an element that does not cancel the touch, the same
  // CDP touch path does make a mousedown, so a zero on #game means the game's cancels worked.
  await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.id = 'probe';
    probe.style.cssText = 'position:fixed;left:0;top:0;width:120px;height:120px;z-index:99999;background:#000';
    const w = window as unknown as { probeDowns: number };
    w.probeDowns = 0;
    probe.addEventListener('mousedown', () => { w.probeDowns++; });
    document.body.appendChild(probe);
  });
  await touch(cdp, 'touchStart', [{ x: 60, y: 60 }]);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(() => page.evaluate(() => (window as unknown as { probeDowns: number }).probeDowns),
    { message: 'an uncancelled touch makes a mousedown (the counter can fail)', timeout: 2000 }).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a touch the browser cancels is not a tap', async ({ page }) => {
  const errors = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, 'touchStart', [{ x: 600, y: 200 }]);
  await touch(cdp, 'touchCancel', []);
  const s = await step(page, 5);
  expect(s.mode, 'the title stays up').toBe('title');
  expect(errors).toEqual([]);
});

test('on the title a slow, drifting press still wakes the game', async ({ page }) => {
  const errors = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, 'touchStart', [{ x: 600, y: 200 }]);
  for (let i = 1; i <= 5; i++) { await touch(cdp, 'touchMove', [{ x: 600 + i * 8, y: 200 + i * 4 }]); await page.waitForTimeout(80); }
  await touch(cdp, 'touchEnd', []);
  const s = await step(page, 5);
  expect(s.mode, 'a 400 ms press that drifted 40 px wakes the title').toBe('play');
  expect(errors).toEqual([]);
});
