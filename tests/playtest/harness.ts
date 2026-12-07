/**
 * Playtest harness: drive the game the way a player does.
 *
 * - Movement, combat and interaction go through real keyboard events (page.keyboard), which the
 *   game samples once per tick exactly as in normal play.
 * - Time advances only through __game.step(), so a test is deterministic and fast.
 * - Hooks that change state (teleport, setFlags, setCamera) are for documented checkpoints only:
 *   the start of a scenario, never the behaviour under test.
 */
import { expect, type Page } from '@playwright/test';

export type Snapshot = any;

/** `query` adds URL parameters, e.g. '&rig=1' for the player on the shared rig. */
export async function open(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/?test=1${query}`);
  await page.waitForFunction(() => (window as any).__game?.ready, null, { timeout: 60_000 });
  return errors;
}

export const step = (page: Page, n = 1): Promise<Snapshot> => page.evaluate((k) => (window as any).__game.step(k), n);
export const state = (page: Page): Promise<Snapshot> => page.evaluate(() => (window as any).__game.state());
export const events = (page: Page, since = 0): Promise<{ tick: number; type: string; data?: any }[]> =>
  page.evaluate((s) => (window as any).__game.events(s), since);

/** Leave the title screen with a real key press. */
export async function begin(page: Page): Promise<Snapshot> {
  await page.keyboard.press('KeyE');
  const s = await step(page, 2);
  expect(s.mode).toBe('play');
  return s;
}

/** Checkpoint: flags as if earlier events happened, the player placed, the camera aimed. */
export async function checkpoint(page: Page, cp: { flags?: string[]; at?: [number, number, number?]; camYaw?: number; camPitch?: number }): Promise<void> {
  await page.evaluate((c) => {
    const g = (window as any).__game;
    if (c.flags) g.setFlags(c.flags);
    if (c.at) g.teleport(c.at[0], c.at[1], c.at[2]);
    if (c.camYaw !== undefined) g.setCamera(c.camYaw, c.camPitch);
  }, cp);
  await step(page, 2);
}

/** Press a key for one tick (a tap). */
export async function tap(page: Page, key: string, after = 2): Promise<Snapshot> {
  await page.keyboard.down(key);
  await step(page, 1);
  await page.keyboard.up(key);
  return step(page, after);
}

/** Hold keys for a number of ticks. */
export async function hold(page: Page, keys: string[], ticks: number): Promise<Snapshot> {
  for (const k of keys) await page.keyboard.down(k);
  const s = await step(page, ticks);
  for (const k of keys) await page.keyboard.up(k);
  return s;
}

/** The WASD keys that move toward a world direction, given the camera's yaw. */
export function keysToward(dx: number, dz: number, camYaw: number): string[] {
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  const fwd = dx * Math.sin(camYaw) + dz * Math.cos(camYaw);
  const right = -dx * Math.cos(camYaw) + dz * Math.sin(camYaw);   // screen-right is (-cos, sin)
  const keys: string[] = [];
  if (fwd > 0.38) keys.push('KeyW');
  if (fwd < -0.38) keys.push('KeyS');
  if (right > 0.38) keys.push('KeyD');
  if (right < -0.38) keys.push('KeyA');
  return keys;
}

/**
 * Walk to a point with real key presses, steering a few ticks at a time. Detours sideways when
 * blocked. Fails the test if it doesn't arrive in time: a route a tester can't walk is a finding.
 */
export async function walkTo(page: Page, x: number, z: number, opts: { within?: number; maxTicks?: number } = {}): Promise<Snapshot> {
  const within = opts.within ?? 0.8, maxTicks = opts.maxTicks ?? 1800;
  let s = await state(page);
  let ticks = 0, stuck = 0, last = { x: s.player.x, z: s.player.z };
  while (Math.hypot(s.player.x - x, s.player.z - z) > within && s.mode === 'play') {
    if (ticks > maxTicks) throw new Error(`could not walk to (${x}, ${z}); stopped at (${s.player.x}, ${s.player.z})`);
    let dx = x - s.player.x, dz = z - s.player.z;
    if (stuck > 3) { [dx, dz] = stuck % 2 ? [dz, -dx] : [-dz, dx]; } // sidestep around an obstacle
    s = await hold(page, keysToward(dx, dz, s.camera.yaw), stuck > 3 ? 14 : 5);
    ticks += stuck > 3 ? 14 : 5;
    const moved = Math.hypot(s.player.x - last.x, s.player.z - last.z);
    stuck = moved < 0.05 ? stuck + 1 : Math.max(0, stuck - 1);
    if (stuck > 8) stuck = 0;
    last = { x: s.player.x, z: s.player.z };
  }
  return s;
}

/** Walk along waypoints. */
export async function route(page: Page, points: [number, number][], within = 1.0): Promise<Snapshot> {
  let s: Snapshot = null;
  for (const [x, z] of points) s = await walkTo(page, x, z, { within });
  return s;
}

/** Turn to face a point by nudging toward it (real input), then release. */
export async function face(page: Page, x: number, z: number): Promise<Snapshot> {
  const s = await state(page);
  return hold(page, keysToward(x - s.player.x, z - s.player.z, s.camera.yaw), 4);
}

/** Read every line of the current conversation by pressing E, as a player would. */
export async function readDialogue(page: Page): Promise<string[]> {
  const lines: string[] = [];
  let s = await state(page);
  for (let guard = 0; s.mode === 'dialogue' && guard < 200; guard++) {
    if (lines[lines.length - 1] !== s.dialogue.text) lines.push(s.dialogue.text);
    s = await tap(page, 'KeyE', 3);
  }
  return lines;
}

/**
 * A simple, honest fighter: lock on, close in, swing; when a briar winds up nearby, dodge away.
 * Uses only real inputs. Returns when every enemy is dead, or throws after maxTicks.
 */
export async function fight(page: Page, maxTicks = 4000): Promise<Snapshot> {
  let s = await state(page);
  let ticks = 0;
  while (s.enemies.some((e: any) => e.state !== 'dead')) {
    if (ticks > maxTicks) throw new Error(`fight did not end: ${JSON.stringify(s.enemies)}`);
    if (s.player.state === 'down') { s = await step(page, 10); ticks += 10; continue; }
    const live = s.enemies.filter((e: any) => !['dead', 'dying'].includes(e.state));
    if (!live.length) { s = await step(page, 10); ticks += 10; continue; }
    const near = live.map((e: any) => ({ e, d: Math.hypot(e.x - s.player.x, e.z - s.player.z) })).sort((a: any, b: any) => a.d - b.d)[0];
    const threat = live.find((e: any) => e.state === 'telegraph' && Math.hypot(e.x - s.player.x, e.z - s.player.z) < 3.4);
    if (!s.lockTarget) { s = await tap(page, 'KeyQ', 1); ticks += 2; continue; }
    if (threat) {
      // Dodge sideways relative to the attacker.
      const dx = s.player.x - threat.x, dz = s.player.z - threat.z;
      const keys = keysToward(-dz, dx, s.camera.yaw);
      for (const k of keys) await page.keyboard.down(k);
      s = await tap(page, 'Space', 26);
      for (const k of keys) await page.keyboard.up(k);
      ticks += 27;
      continue;
    }
    if (near.d > 1.9) { s = await hold(page, keysToward(near.e.x - s.player.x, near.e.z - s.player.z, s.camera.yaw), 4); ticks += 4; continue; }
    s = await tap(page, 'KeyJ', 8);
    ticks += 9;
  }
  return s;
}
