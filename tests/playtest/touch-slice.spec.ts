/**
 * The whole slice on a phone, by touch alone (issue #132, part of #94 and #88): keeper, lantern,
 * briars, light puzzle, the counting stone, ending. No key is pressed and no mouse is used; every
 * input is a CDP touch event, the path a finger takes. State hooks are only read, and time only
 * advances through step(); there are no checkpoints.
 */
import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { open, state, step, type Snapshot } from './harness';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

const TICK_HZ = 60;
type P = { x: number; y: number; id: number };

/** A thumb or two on the glass, by CDP touch events. */
class Fingers {
  readonly down = new Map<number, P>();
  constructor(private cdp: CDPSession) {}
  private send(type: 'touchStart' | 'touchMove' | 'touchEnd') {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...this.down.values()].map((p) => ({ x: p.x, y: p.y, id: p.id })) });
  }
  async press(p: P) { this.down.set(p.id, p); await this.send('touchStart'); }
  async move(p: P) { this.down.set(p.id, p); await this.send('touchMove'); }
  async lift(id: number) { this.down.delete(id); await this.send('touchEnd'); }
  async liftAll() { this.down.clear(); await this.send('touchEnd'); }
}

/** Where the left thumb lands, and how far it pushes (the stick's full travel is 56 px). */
const STICK = { x: 180, y: 270 }, PUSH = 54;
const STICK_ID = 0, BUTTON_ID = 1;

/** The stick offset, screen px, that walks toward a world direction given the camera's yaw. */
function stickToward(dx: number, dz: number, camYaw: number, push = PUSH): { x: number; y: number } {
  const len = Math.hypot(dx, dz) || 1;
  const fwd = (dx * Math.sin(camYaw) + dz * Math.cos(camYaw)) / len;
  const right = (-dx * Math.cos(camYaw) + dz * Math.sin(camYaw)) / len; // screen-right is (-cos, sin)
  return { x: STICK.x + right * push, y: STICK.y - fwd * push };
}

async function centre(page: Page, sel: string): Promise<{ x: number; y: number }> {
  const b = await page.locator(sel).boundingBox();
  expect(b, `${sel} on screen`).not.toBeNull();
  return { x: b!.x + b!.width / 2, y: b!.y + b!.height / 2 };
}

/** Tap a touch button with a second finger (the stick may stay held). */
async function press(page: Page, f: Fingers, sel: string, after = 2): Promise<Snapshot> {
  const c = await centre(page, sel);
  await f.press({ ...c, id: BUTTON_ID });
  await step(page, 1);
  await f.lift(BUTTON_ID);
  return step(page, after);
}

/** A tap on the open view, right half (dialogue, cutscene). */
async function tapView(page: Page, f: Fingers, after = 3): Promise<Snapshot> {
  await f.press({ x: 640, y: 120, id: BUTTON_ID });
  await f.lift(BUTTON_ID);
  return step(page, after);
}

/**
 * Walk to a point with the stick: the thumb stays down and re-aims every few ticks, sidestepping
 * when blocked (as walkTo does with keys). Lifts on arrival.
 */
async function stickTo(page: Page, f: Fingers, x: number, z: number, opts: { within?: number; maxTicks?: number } = {}): Promise<Snapshot> {
  const within = opts.within ?? 0.8, maxTicks = opts.maxTicks ?? 1800;
  let s = await state(page);
  let ticks = 0, stuck = 0, last = { x: s.player.x, z: s.player.z };
  if (!f.down.has(STICK_ID)) { await f.press({ ...STICK, id: STICK_ID }); }
  while (Math.hypot(s.player.x - x, s.player.z - z) > within && s.mode === 'play') {
    if (ticks > maxTicks) throw new Error(`could not walk by touch to (${x}, ${z}); stopped at (${s.player.x}, ${s.player.z})`);
    let dx = x - s.player.x, dz = z - s.player.z;
    if (stuck > 3) { [dx, dz] = stuck % 2 ? [dz, -dx] : [-dz, dx]; }
    await f.move({ ...stickToward(dx, dz, s.camera.yaw), id: STICK_ID });
    const n = stuck > 3 ? 14 : 5;
    s = await step(page, n);
    ticks += n;
    const moved = Math.hypot(s.player.x - last.x, s.player.z - last.z);
    stuck = moved < 0.05 ? stuck + 1 : Math.max(0, stuck - 1);
    if (stuck > 8) stuck = 0;
    last = { x: s.player.x, z: s.player.z };
  }
  await f.lift(STICK_ID);
  return step(page, 2);
}

async function stickRoute(page: Page, f: Fingers, points: [number, number][], within = 1.0): Promise<Snapshot> {
  let s: Snapshot = null;
  for (const [x, z] of points) s = await stickTo(page, f, x, z, { within });
  return s;
}

/** Nudge the stick toward a point for a few ticks, then let go: the player turns to face it. */
async function faceBy(page: Page, f: Fingers, x: number, z: number): Promise<Snapshot> {
  const s = await state(page);
  await f.press({ ...STICK, id: STICK_ID });
  await f.move({ ...stickToward(x - s.player.x, z - s.player.z, s.camera.yaw, 20), id: STICK_ID });
  await step(page, 4);
  await f.lift(STICK_ID);
  return step(page, 2);
}

/** The action button, which appears only with something in reach, reads `label`; tap it. */
async function act(page: Page, f: Fingers, label: RegExp): Promise<Snapshot> {
  const b = page.locator('.tbtn.act');
  await expect(b, 'the action button is there').toBeVisible();
  expect(await b.textContent()).toMatch(label);
  return press(page, f, '.tbtn.act');
}

/** Read a conversation to its end with taps on the view. */
async function readByTaps(page: Page, f: Fingers): Promise<string[]> {
  const lines: string[] = [];
  let s = await state(page);
  for (let n = 0; s.mode === 'dialogue' && n < 200; n++) {
    if (lines[lines.length - 1] !== s.dialogue.text) lines.push(s.dialogue.text);
    s = await tapView(page, f);
  }
  expect(s.mode, 'the conversation ends by taps').toBe('play');
  return lines;
}

/**
 * Fight the briars with the touch controls there are: no lock-on button, so close in with the
 * stick and Strike; when a briar winds up close, roll away with the stick held sideways.
 */
async function fightByTouch(page: Page, f: Fingers, maxTicks = 5000): Promise<{ s: Snapshot; rolls: number; strikes: number }> {
  let s = await state(page);
  let ticks = 0, rolls = 0, strikes = 0;
  while (s.enemies.some((e: any) => e.state !== 'dead')) {
    if (ticks > maxTicks) throw new Error(`touch fight did not end: ${JSON.stringify(s.enemies)}`);
    const live = s.enemies.filter((e: any) => !['dead', 'dying'].includes(e.state));
    if (s.player.state === 'down' || !live.length) { s = await step(page, 10); ticks += 10; continue; }
    const near = live.map((e: any) => ({ e, d: Math.hypot(e.x - s.player.x, e.z - s.player.z) })).sort((a: any, b: any) => a.d - b.d)[0];
    const threat = live.find((e: any) => e.state === 'telegraph' && Math.hypot(e.x - s.player.x, e.z - s.player.z) < 3.4);
    if (threat) {
      const dx = s.player.x - threat.x, dz = s.player.z - threat.z;
      if (!f.down.has(STICK_ID)) await f.press({ ...STICK, id: STICK_ID });
      await f.move({ ...stickToward(-dz, dx, s.camera.yaw), id: STICK_ID });
      s = await press(page, f, '.tbtn.roll', 26);
      await f.lift(STICK_ID);
      rolls++; ticks += 27;
      continue;
    }
    if (near.d > 1.7) {
      if (!f.down.has(STICK_ID)) await f.press({ ...STICK, id: STICK_ID });
      await f.move({ ...stickToward(near.e.x - s.player.x, near.e.z - s.player.z, s.camera.yaw), id: STICK_ID });
      s = await step(page, 4); ticks += 4;
      continue;
    }
    // In reach: turn to it with a light push, let go, and strike.
    if (!f.down.has(STICK_ID)) await f.press({ ...STICK, id: STICK_ID });
    await f.move({ ...stickToward(near.e.x - s.player.x, near.e.z - s.player.z, s.camera.yaw, 16), id: STICK_ID });
    await step(page, 2);
    await f.lift(STICK_ID);
    s = await press(page, f, '.tbtn.strike', 8);
    strikes++; ticks += 11;
  }
  if (f.down.has(STICK_ID)) await f.lift(STICK_ID);
  return { s, rolls, strikes };
}

const LANTERN: [number, number] = [-16.5, 27.5];
const RING_ENTRY: [number, number][] = [[8, -1], [14, -8], [20, -17], [17.5, -23], [22, -24.5]];

test('G1 by touch: the whole slice on a phone, start to end, with no key and no mouse', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await open(page);
  const cdp = await page.context().newCDPSession(page);
  const f = new Fingers(cdp);
  // Any key or mouse event would hand the screen back to the keyboard layout; count them.
  await page.evaluate(() => {
    const w = window as unknown as { nonTouch: string[] };
    w.nonTouch = [];
    for (const t of ['keydown', 'mousedown']) window.addEventListener(t, () => w.nonTouch.push(t), true);
  });

  // Wake by a tap.
  await tapView(page, f, 2);
  let s = await state(page);
  expect(s.mode).toBe('play');
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true);

  // The keeper: walk up, Talk, read by taps.
  await stickTo(page, f, -20.8, 32.4, { within: 0.6 });
  await faceBy(page, f, -20, 31);
  s = await act(page, f, /^Talk to /);
  expect(s.mode).toBe('dialogue');
  const keeper = await readByTaps(page, f);
  expect(keeper.length).toBeGreaterThan(1);

  // The lantern.
  await stickTo(page, f, ...LANTERN, { within: 1.0 });
  s = await act(page, f, /lantern/i);
  expect(s.lantern.carried).toBe(true);

  // The briars on the path.
  await stickRoute(page, f, [[-14, 24], [-8, 17], [-4, 12]]);
  const fight = await fightByTouch(page, f);
  s = fight.s;
  expect(s.flags).toContain('briars-cleared');
  await page.screenshot({ path: test.info().outputPath('touch-slice-briars.png') });

  // The dim ring: the west socket throws the stone's shadow across the seal.
  await stickRoute(page, f, RING_ENTRY);
  await stickTo(page, f, 25, -25, { within: 1.0 });
  s = await act(page, f, /./);
  expect(s.lantern.socket).toBe('socket-west');
  s = await step(page, 70);
  expect(s.flags).toContain('seal-opened');

  // The counting stone, before the door: found by walking around the rocks.
  await stickRoute(page, f, [[8, -1], [-20, -12], [-38, -22], [-44, -30], [-50, -28.5], [-48.2, -23.4]], 0.9);
  s = await act(page, f, /Look closer/);
  expect(s.mode).toBe('dialogue');
  await readByTaps(page, f);
  s = await step(page, 2);
  expect(s.flags.some((x: string) => /count/.test(x)), `a secret flag in ${s.flags}`).toBe(true);

  // Through the door: watch the whole ending, no taps.
  // Out of the rocks, south-west first, then back along the way in.
  await stickRoute(page, f, [[-51.5, -27], [-49, -28.6], [-44, -30], [-38, -22], [-20, -12], [8, -1], ...RING_ENTRY, [30, -28.6], [36.5, -25]], 1.2);
  s = await step(page, 2);
  expect(s.mode).toBe('cutscene');
  for (let i = 0; i < 30 && s.mode !== 'ended'; i++) s = await step(page, 60);
  expect(s.mode).toBe('ended');
  expect(s.flags).toContain('slice-complete');
  await page.screenshot({ path: test.info().outputPath('touch-slice-ended.png') });

  expect(await page.evaluate(() => (window as unknown as { nonTouch: string[] }).nonTouch), 'no key or mouse event').toEqual([]);
  expect(await page.evaluate(() => document.body.classList.contains('touch')), 'still the touch layout').toBe(true);
  expect(errors).toEqual([]);
  console.log(`touch slice: ${(s.tick / TICK_HZ).toFixed(0)} s simulated, ${fight.strikes} strikes, ${fight.rolls} rolls`);
});
