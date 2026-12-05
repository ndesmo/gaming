/**
 * Touch: a phone in landscape, driven by real touch events (CDP touch input, the same path a
 * finger takes). Issue #92, part of #88.
 */
import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { checkpoint, events, open, state, step } from './harness';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

type P = { x: number; y: number; id?: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: P[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });

async function centre(page: Page, sel: string): Promise<P> {
  const b = await page.locator(sel).boundingBox();
  expect(b, sel).not.toBeNull();
  return { x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 };
}

test('a phone player can wake, move, turn, strike, guard, roll and pause by touch', async ({ page }) => {
  const errors = await open(page);
  const cdp = await page.context().newCDPSession(page);

  // No touch yet: no touch layout.
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(false);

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

  // Pause in the corner.
  const pause = await centre(page, '.tbtn.pause');
  await page.touchscreen.tap(pause.x, pause.y);
  s = await step(page, 2);
  expect(s.mode).toBe('paused');

  // A key press hands the screen back to the keyboard layout.
  await page.keyboard.press('Escape');
  s = await step(page, 2);
  expect(s.mode).toBe('play');
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(false);
  expect(errors).toEqual([]);
});
