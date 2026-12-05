/**
 * Touch: a phone in landscape, driven by real touch events (CDP touch input, the same path a
 * finger takes). Issue #92, part of #88.
 */
import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { checkpoint, events, face, open, state, step, walkTo } from './harness';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

type P = { x: number; y: number; id?: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', pts: P[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });

type Box = { x: number; y: number; width: number; height: number };
/** Clear space between two boxes (negative when they overlap). */
const gap = (a: Box, b: Box) => Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), b.y - (a.y + a.height), a.y - (b.y + b.height));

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

test('sound starts inside the tap itself, not on a later tick', async ({ page }) => {
  const errors = await open(page);
  // WebKit on iOS starts audio only from inside a gesture's handler. Time moves only through
  // step(), so an AudioContext that exists right after the tap, before any tick, was made in it.
  await page.evaluate(() => {
    const w = window as unknown as { made: number; AudioContext: typeof AudioContext };
    w.made = 0;
    const Real = w.AudioContext;
    w.AudioContext = class extends Real { constructor(o?: AudioContextOptions) { super(o); w.made++; } };
  });
  await page.touchscreen.tap(600, 200);
  expect(await page.evaluate(() => (window as unknown as { made: number }).made), 'context made in the tap').toBe(1);
  const s = await step(page, 2);
  expect(s.mode).toBe('play');
  expect(errors).toEqual([]);
});

test('by touch: Talk opens dialogue, taps advance it and skip a cutscene, and a guard held through a pause lets go', async ({ page }) => {
  const errors = await open(page);
  const cdp = await page.context().newCDPSession(page);
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  await page.touchscreen.tap(600, 200);
  let s = await step(page, 2);
  expect(s.mode).toBe('play');

  // Guard held while another finger pauses: the controls hide, the guard thumb lifts while paused,
  // and after resuming the player is not still guarding.
  const guard = await centre(page, '.tbtn.guard');
  const pause = await centre(page, '.tbtn.pause');
  await touch(cdp, 'touchStart', [{ ...guard, id: 0 }]);
  s = await step(page, 5);
  expect(s.player.guarding).toBe(true);
  await touch(cdp, 'touchStart', [{ ...guard, id: 0 }, { ...pause, id: 1 }]);
  await touch(cdp, 'touchEnd', [{ ...guard, id: 0 }]);
  s = await step(page, 2);
  expect(s.mode).toBe('paused');
  expect(await page.locator('.tbtn.guard').isVisible(), 'controls hidden while paused').toBe(false);
  await touch(cdp, 'touchEnd', []);
  const resume = (await page.getByRole('button', { name: 'Resume' }).boundingBox())!;
  await page.touchscreen.tap(resume.x + resume.width / 2, resume.y + resume.height / 2);
  s = await step(page, 5);
  expect(s.mode).toBe('play');
  expect(s.player.guarding, 'guard let go after a lift during the pause').toBe(false);

  // The stick held while the window loses focus is let go.
  await touch(cdp, 'touchStart', [{ x: 160, y: 280 }]);
  await touch(cdp, 'touchMove', [{ x: 160, y: 200 }]);
  s = await step(page, 5);
  const a = { x: s.player.x, z: s.player.z };
  s = await step(page, 10);
  expect(Math.hypot(s.player.x - a.x, s.player.z - a.z), 'the stick is walking').toBeGreaterThan(0.3);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  s = await step(page, 5);
  const c = { x: s.player.x, z: s.player.z };
  s = await step(page, 20);
  expect(Math.hypot(s.player.x - c.x, s.player.z - c.z), 'no walking after blur, thumb still down').toBeLessThan(0.3);
  await touch(cdp, 'touchEnd', []);

  // Nothing in reach: no action button. (After the blur the layout is still the touch one.)
  expect(await page.locator('.tbtn.act').isVisible(), 'no action button with nothing in reach').toBe(false);

  // Dialogue: opened with the touch Talk button (#93), then read to the end by taps alone.
  await walkTo(page, -20.8, 32.4, { within: 0.6 });
  await face(page, -20, 31);
  await page.touchscreen.tap(600, 200); // walkTo used keys, which hand the screen to the keyboard
  s = await step(page, 2);
  const act = page.locator('.tbtn.act');
  await expect(act, 'the action button appears in reach').toBeVisible();
  const talk = (await act.textContent()) ?? '';
  expect(talk).toBe(s.prompt.replace(/^E\s+/, ''));
  expect(talk).toMatch(/^Talk to /);
  expect(await page.locator('.prompt').isVisible(), 'no keyed prompt on touch').toBe(false);
  const ab = (await act.boundingBox())!;
  expect(Math.min(ab.width, ab.height), 'action is a 48 px target').toBeGreaterThanOrEqual(48);
  for (const n of ['guard', 'roll', 'strike']) expect(gap(ab, await box(`.tbtn.${n}`)), `gap act / ${n}`).toBeGreaterThanOrEqual(24);
  await page.screenshot({ path: test.info().outputPath('touch-act-talk.png') });
  await page.touchscreen.tap(ab.x + ab.width / 2, ab.y + ab.height / 2);
  s = await step(page, 2);
  expect(s.mode).toBe('dialogue');
  const lines = new Set([s.dialogue.text]);
  for (let taps = 0; s.mode === 'dialogue' && taps < 40; taps++) {
    await page.touchscreen.tap(600, 120);
    s = await step(page, 30);
    if (s.mode === 'dialogue') lines.add(s.dialogue.text);
  }
  expect(s.mode, 'dialogue read to the end by taps').toBe('play');
  expect(lines.size, 'taps moved through several lines').toBeGreaterThan(2);
  expect(s.flags).toContain('met-keeper');

  // The lantern by touch: the button names it, and a tap on it takes it.
  await checkpoint(page, { flags: ['met-keeper', 'briars-cleared'], at: [-16.5, 29.5, 3.14], camYaw: 3.14 });
  await walkTo(page, -16.5, 27.5, { within: 1.0 });
  await page.touchscreen.tap(600, 200);
  s = await step(page, 2);
  await expect(act).toHaveText('Take the lantern');
  const lb = (await act.boundingBox())!;
  await page.touchscreen.tap(lb.x + lb.width / 2, lb.y + lb.height / 2);
  s = await step(page, 2);
  expect(s.lantern.carried, 'the lantern taken by touch').toBe(true);
  await expect(act, 'nothing else in reach once it is carried').toBeHidden();

  // A cutscene: one tap skips it.
  await checkpoint(page, { flags: ['met-keeper', 'briars-cleared', 'seal-opened'], at: [36.5, -25] });
  s = await step(page, 2);
  expect(s.mode).toBe('cutscene');
  await page.touchscreen.tap(600, 200);
  s = await step(page, 5);
  expect(s.mode, 'a tap skipped the cutscene').not.toBe('cutscene');
  expect(errors).toEqual([]);
});

test('the action button at the largest text on a small phone: whole words, clear of the stick, dimmed mid-roll', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await open(page);
  await page.touchscreen.tap(500, 200);
  expect((await step(page, 2)).mode).toBe('play');
  // The Text size option at its maximum (what applyOptions does with textScale 1.6).
  await page.evaluate(() => (document.querySelector('.hud') as HTMLElement).style.setProperty('--text-scale', '1.6'));
  await checkpoint(page, { at: [-20.8, 32.4] });
  await face(page, -20, 31);
  await page.touchscreen.tap(500, 120);
  await step(page, 2);
  const act = page.locator('.tbtn.act');
  await expect(act).toHaveText(/^Talk to /);
  const fits = await act.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight);
  expect(fits, 'the whole label shows, nothing cut off').toBe(true);
  const ab = (await act.boundingBox())!;
  expect(ab.x, 'the button stays out of the stick half').toBeGreaterThanOrEqual(667 / 2);
  expect(ab.y, 'and on screen').toBeGreaterThanOrEqual(0);
  for (const n of ['guard', 'roll', 'strike']) expect(gap(ab, (await page.locator(`.tbtn.${n}`).boundingBox())!), `gap act / ${n}`).toBeGreaterThanOrEqual(24);
  await page.screenshot({ path: test.info().outputPath('touch-act-large-text.png') });

  // Mid-roll the button stays, dimmed, rather than blinking out; it is lit again after.
  const roll = await centre(page, '.tbtn.roll');
  await page.touchscreen.tap(roll.x, roll.y);
  const s = await step(page, 2);
  expect(s.player.state).toBe('dodge');
  await expect(act).toBeVisible();
  await expect(act).toHaveClass(/busy/);
  await step(page, 60);
  await expect(act).not.toHaveClass(/busy/);
  expect(errors).toEqual([]);
});

test('held upright: a hint asks to turn the phone and play pauses; on its side, nothing sits under the notch', async ({ page }) => {
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  const hintShown = () => page.evaluate(() => getComputedStyle(document.querySelector('.turn-hint')!).display !== 'none');
  expect(await hintShown(), 'landscape: no hint').toBe(false);
  await page.touchscreen.tap(600, 200);
  let s = await step(page, 2);
  expect(s.mode).toBe('play');

  // Turned upright mid-play: the hint covers the view and the world stops.
  await page.setViewportSize({ width: 390, height: 844 });
  s = await step(page, 2);
  expect(await hintShown(), 'portrait: hint').toBe(true);
  await expect(page.getByRole('status')).toHaveText(/Turn your phone/);
  expect(s.mode, 'paused while upright').toBe('paused');
  expect(s.hushed, 'sound fades while upright').toBe(true);
  // The fade itself, not just the flag: the master gain reaches silence once its 0.3 s ramp ends.
  await page.waitForTimeout(450);
  s = await step(page, 1);
  expect(s.gain, 'audio started by the wake tap').not.toBeNull();
  expect(s.gain, 'silent under the hint').toBeLessThan(0.01);
  await page.screenshot({ path: test.info().outputPath('touch-portrait-hint.png') });

  // Back on its side: the hint goes, the pause menu waits, Resume plays on.
  await page.setViewportSize({ width: 844, height: 390 });
  s = await step(page, 2);
  expect(await hintShown()).toBe(false);
  expect(s.mode).toBe('paused');
  expect(s.hushed, 'sound back on its side').toBe(false);
  // The canvas needs real time to recover from the resize (see the HUD frame below).
  await step(page, 60);
  await page.waitForTimeout(450);
  s = await step(page, 2);
  expect(s.gain!, 'back at the set volume').toBeCloseTo(s.volume, 2);
  await page.screenshot({ path: test.info().outputPath('touch-menu-landscape.png') });
  await page.getByRole('button', { name: 'Resume' }).scrollIntoViewIfNeeded();
  const resume = (await page.getByRole('button', { name: 'Resume' }).boundingBox())!;
  await page.touchscreen.tap(resume.x + resume.width / 2, resume.y + resume.height / 2);
  s = await step(page, 2);
  expect(s.mode, 'resumed in landscape').toBe('play');

  // A tablet upright has room to play: no hint, no pause.
  await page.setViewportSize({ width: 768, height: 1024 });
  s = await step(page, 2);
  expect(await hintShown(), 'tablet upright: no hint').toBe(false);
  expect(s.mode, 'tablet upright: still playing').toBe('play');
  await page.setViewportSize({ width: 844, height: 390 });

  // A notch on the left, a home bar below and (to exercise the top terms) an inset above: every
  // HUD edge element keeps clear of the insets. Each inset is larger than every base offset on its
  // side (shield 20/24, Strike 26/28, Guard 20, pause 16/16), so each check fails without it.
  const inset = { top: 30, left: 47, right: 47, bottom: 34 };
  await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: inset } as never);
  const vw = 844, vh = 390;
  const clear = (b: { x: number; y: number; width: number; height: number }, what: string) => {
    expect(b.x, `${what} clear of the notch`).toBeGreaterThanOrEqual(inset.left);
    expect(b.y, `${what} clear of the top inset`).toBeGreaterThanOrEqual(inset.top);
    expect(b.x + b.width, `${what} clear of the right inset`).toBeLessThanOrEqual(vw - inset.right);
    expect(b.y + b.height, `${what} clear of the home bar`).toBeLessThanOrEqual(vh - inset.bottom);
  };
  // The headless canvas renders black for a while after a resize: it needs real time, not steps
  // (black after 60 steps alone; mean luminance about 90 after a 300 ms wait). Evidence frame only.
  await step(page, 60);
  await page.waitForTimeout(300);
  await step(page, 2);
  const hud = ['.shield', '.tbtn.strike', '.tbtn.guard', '.tbtn.roll', '.tbtn.pause'];
  for (const sel of hud) clear((await page.locator(sel).boundingBox())!, sel);
  await page.screenshot({ path: test.info().outputPath('touch-hud-safe-areas.png') });
  // At the largest text too, and the pause menu at that size.
  await page.evaluate(() => (document.querySelector('.hud') as HTMLElement).style.setProperty('--text-scale', '1.6'));
  await step(page, 2);
  for (const sel of hud) clear((await page.locator(sel).boundingBox())!, `${sel} at 1.6`);
  await page.locator('.tbtn.pause').tap();
  expect((await step(page, 2)).mode).toBe('paused');
  clear((await page.locator('.menu').boundingBox())!, 'pause menu at 1.6');
  await page.getByRole('button', { name: 'Resume' }).tap();
  expect((await step(page, 2)).mode).toBe('play');
  await page.evaluate(() => (document.querySelector('.hud') as HTMLElement).style.setProperty('--text-scale', '1'));

  // The action button and the dialogue box too, beside the keeper.
  await checkpoint(page, { at: [-20.8, 32.4] });
  await face(page, -20, 31);
  await page.touchscreen.tap(500, 120);
  await step(page, 2);
  const act = page.locator('.tbtn.act');
  await expect(act).toHaveText(/^Talk to /);
  const ab = (await act.boundingBox())!;
  clear(ab, 'action button');
  await page.touchscreen.tap(ab.x + ab.width / 2, ab.y + ab.height / 2);
  s = await step(page, 2);
  expect(s.mode).toBe('dialogue');

  // Turned upright mid-line: the text stops revealing, not paused; on its side it goes on.
  const line = s.dialogue.index, shown = s.dialogue.revealed;
  expect(shown, 'the line is still being revealed').toBeLessThan(s.dialogue.text.length);
  await page.setViewportSize({ width: 390, height: 844 });
  s = await step(page, 60);
  expect(s.mode, 'conversation held upright').toBe('dialogue');
  expect(s.dialogue.index).toBe(line);
  expect(s.dialogue.revealed, 'the text reveal is held').toBe(shown);
  await page.setViewportSize({ width: 844, height: 390 });
  s = await step(page, 30);
  expect(s.mode, 'the conversation goes on, no menu').toBe('dialogue');
  expect(s.dialogue.revealed, 'the text reveals again').toBeGreaterThan(shown);
  clear((await page.locator('.dialogue').boundingBox())!, 'dialogue');
});

test('held upright during the ending: the cutscene waits under the hint and plays on when turned back', async ({ page }) => {
  const errors = await open(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.touchscreen.tap(600, 200);
  expect((await step(page, 2)).mode).toBe('play');
  await checkpoint(page, { flags: ['met-keeper', 'briars-cleared', 'seal-opened'], at: [36.5, -25] });
  let s = await step(page, 30);
  expect(s.mode).toBe('cutscene');

  // 25 s upright: longer than the whole ending. It must still be there, waiting, and quiet.
  await page.setViewportSize({ width: 390, height: 844 });
  s = await step(page, 1500);
  expect(s.mode, 'the ending held while upright').toBe('cutscene');
  expect(s.flags).not.toContain('slice-complete');
  expect(s.hushed, 'sound fades under the hint').toBe(true);

  // On its side again: the ending plays out from where it stopped, to the end screen. Its
  // subtitles keep clear of a notch and a home bar.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 30, left: 47, right: 47, bottom: 34 } } as never);
  await page.setViewportSize({ width: 844, height: 390 });
  s = await step(page, 60);
  expect(s.mode, 'playing on, not skipped').toBe('cutscene');
  expect(s.hushed).toBe(false);
  const sub = page.locator('.subtitle.show');
  for (let i = 0; i < 40 && !(await sub.count()); i++) await step(page, 30);
  const b = (await sub.boundingBox())!;
  expect(b.x, 'subtitle clear of the notch').toBeGreaterThanOrEqual(47);
  expect(b.x + b.width, 'subtitle clear of the right inset').toBeLessThanOrEqual(844 - 47);
  expect(b.y + b.height, 'subtitle clear of the home bar').toBeLessThanOrEqual(390 - 34);
  s = await step(page, 1500);
  expect(s.mode).toBe('ended');
  expect(errors).toEqual([]);
});

test('turned upright with a thumb on the stick: the stick lets go at once, and the player does not walk on', async ({ page }) => {
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  await page.touchscreen.tap(600, 200);
  let s = await step(page, 2);
  expect(s.mode).toBe('play');

  // Thumb down on the left and pushed forward: walking.
  await touch(cdp, 'touchStart', [{ x: 200, y: 260 }]);
  await touch(cdp, 'touchMove', [{ x: 200, y: 190 }]);
  const before = await step(page, 1);
  s = await step(page, 20);
  expect(Math.hypot(s.player.x - before.player.x, s.player.z - before.player.z), 'walking').toBeGreaterThan(0.5);

  // Turned upright with the thumb still down: the stick is dropped now, not when the lift arrives.
  await page.setViewportSize({ width: 390, height: 844 });
  s = await step(page, 2);
  expect(s.mode).toBe('paused');
  expect(await page.locator('.stick.on').count(), 'stick released on turning').toBe(0);
  // The same thumb sliding on, over the hint, moves nothing.
  await touch(cdp, 'touchMove', [{ x: 120, y: 140 }]);
  expect(await page.locator('.stick.on').count()).toBe(0);

  // Back on its side and resumed while that thumb is still down: the player stands still.
  await page.setViewportSize({ width: 844, height: 390 });
  await step(page, 2);
  await page.keyboard.press('Escape');
  s = await step(page, 2);
  expect(s.mode, 'resumed').toBe('play');
  s = await step(page, 15); // the stride paused mid-step settles
  const at = s.player;
  s = await step(page, 30);
  expect(Math.hypot(s.player.x - at.x, s.player.z - at.z), 'no walking on after resume').toBeLessThan(0.05);
  await touch(cdp, 'touchEnd', []);
});
