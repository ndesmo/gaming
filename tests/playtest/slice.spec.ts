/**
 * The engine-proof prototype (the glade), played with real inputs. Gate G1 criteria are named where a test is their
 * evidence (quality/gates.json). These tests establish that things *work*; they say nothing about
 * whether they are fun (QUALITY.md, "What automated tests cannot establish").
 */
import { test, expect, type Page } from '@playwright/test';
import { BRIAR } from '../../src/game/briar';
import { TUNING } from '../../src/game/player';
import { begin, checkpoint, events, face, fight, hold, keysToward, open, readDialogue, route, state, step, tap, walkTo } from './harness';

const TICK_HZ = 60;
const RING_ENTRY: [number, number][] = [[8, -1], [14, -8], [20, -17], [17.5, -23], [22, -24.5]];
const LANTERN: [number, number] = [-16.5, 27.5];

test('boots cleanly, and the player casts a shadow like everything else', async ({ page }) => {
  const errors = await open(page);
  const s = await begin(page);
  expect(s.player.castsShadow).toBe(true);
  expect(s.player.health).toBe(4);
  expect(errors).toEqual([]);
});

test('moves with real keys, accelerates quickly and stops cleanly', async ({ page }) => {
  await open(page);
  let s = await begin(page);
  const start = { ...s.player };
  s = await hold(page, ['KeyW'], 12);
  const early = Math.hypot(s.player.x - start.x, s.player.z - start.z);
  s = await hold(page, ['KeyW'], 48);
  const moved = Math.hypot(s.player.x - start.x, s.player.z - start.z);
  expect(early).toBeGreaterThan(0.6);       // responsive: under 0.2 s to get going
  expect(moved).toBeGreaterThan(4.5);       // about run speed over one second
  const before = { ...s.player };
  s = await step(page, 12);
  expect(Math.hypot(s.player.x - before.x, s.player.z - before.z)).toBeLessThan(0.9); // no ice-skating
});

test('the keeper explains the proving ground (dialogue with real input)', async ({ page }) => {
  await open(page);
  await begin(page);
  await walkTo(page, -20.8, 32.4, { within: 0.6 });
  await face(page, -20, 31);
  const s = await state(page);
  expect(s.prompt).toContain('Talk to the keeper');
  await tap(page, 'KeyE');
  const lines = await readDialogue(page);
  expect(lines.some((l) => l.includes('Nothing here is canon'))).toBe(true);
  const after = await state(page);
  expect(after.mode).toBe('play');
  expect(after.flags).toContain('met-keeper');
  // She has moved on: talking again gives the next branch, not the first one again.
  await tap(page, 'KeyE');
  const again = await readDialogue(page);
  expect(again[0]).toContain('brambles');
});

test('G1: every briar lunge is telegraphed for at least 0.3 s, and the fight can be won', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-keeper'], at: [-6, 15, 2.8], camYaw: 2.8 });
  const s = await fight(page);
  expect(s.flags).toContain('briars-cleared');
  const ev = await events(page);
  const tele = ev.filter((e) => e.type === 'briar-telegraph');
  const lunges = ev.filter((e) => e.type === 'briar-lunge');
  expect(lunges.length).toBeGreaterThan(0);
  for (const l of lunges) {
    const t = [...tele].reverse().find((e) => e.data.id === l.data.id && e.tick <= l.tick);
    expect(t, `lunge at ${l.tick} had no telegraph`).toBeTruthy();
    expect((l.tick - t!.tick) / TICK_HZ).toBeGreaterThanOrEqual(0.3);
  }
});

test('a guard raised just before the hit parries and staggers the briar', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-keeper'], at: [0.5, 7.6, 0.3], camYaw: 0.3 });
  // Face the nearer briar and wait for it to wind up.
  await face(page, 3, 10);
  let tele = null;
  for (let i = 0; i < 120 && !tele; i++) {
    await step(page, 2);
    tele = (await events(page)).find((e) => e.type === 'briar-telegraph');
  }
  expect(tele).toBeTruthy();
  // React to the lunge itself, as a player would: guard the moment it springs.
  let lunge = null;
  for (let i = 0; i < 60 && !lunge; i++) {
    await step(page, 1);
    lunge = (await events(page)).find((e) => e.type === 'briar-lunge');
  }
  expect(lunge).toBeTruthy();
  await page.keyboard.down('ShiftLeft');
  await step(page, 30);
  await page.keyboard.up('ShiftLeft');
  const ev = (await events(page)).map((e) => e.type);
  expect(ev).toContain('parry');
  expect(ev).not.toContain('player-hurt');
  // The parry holds the briar it caught, not only the player.
  const held = (await events(page)).find((e) => e.type === 'hitstop');
  expect(held?.data.ids).toEqual([lunge!.data.id]);
});

// Six taps a second (5 ticks released, 5 held), and a slower cadence just under the 0.3 s re-arm
// (15 released, 10 held); that one again with a pause and resume after each release before a lunge,
// since a pause does not count as rest: the pause alone outlasts the re-arm, so a pause that
// counted as rest would make that press parry.
for (const [rest, hold, pause] of [[5, 5, false], [15, 10, false], [15, 10, true]] as const) {
  test(`mashing guard (${rest} ticks released, ${hold} held${pause ? ', paused between' : ''}) through the lunges blocks them but never parries (#75)`, async ({ page }) => {
    await open(page);
    await begin(page);
    await checkpoint(page, { flags: ['met-keeper'], at: [0.5, 7.6, 0.3], camYaw: 0.3 });
    await face(page, 3, 10);
    // Tap guard until at least two blows have been blocked.
    const hits = () => events(page).then((ev) => ev.filter((e) => ['parry', 'block', 'player-hurt'].includes(e.type)));
    const taken = () => hits().then((ev) => ev.map((e) => e.type));
    // Ticks of the presses landed just before a lunge, to show some blocks fell inside the parry window.
    const pressed: number[] = [];
    // For each blow taken right after such a press: was it an early block, and the jolt the rig got.
    const jolts: [boolean, string][] = [];
    // Spend the fresh (rested) raise at once, before the briar is in reach, so every later raise is a tap.
    await page.keyboard.down('ShiftLeft');
    await step(page, 1);
    let got: string[] = [];
    let seen = 0;
    for (let i = 0; i < 200 && got.filter((t) => t === 'block').length < 2 && !got.includes('parry'); i++) {
      const tele = (await events(page)).filter((e) => e.type === 'briar-telegraph');
      if (tele.length > seen) {
        // A briar is winding up. Keep tapping, but land one tap's press just as its lunge starts, the
        // moment that parried before #75: lower the guard and turn to the briar, tap again if the
        // release would otherwise run past `rest` ticks, then press and hold through the lunge.
        // Every release lasts at most `rest` ticks (under the 0.3 s rest), so the blow must be
        // blocked, not parried.
        seen = tele.length;
        const t = tele[tele.length - 1];
        const pressAt = t.tick + Math.round(BRIAR.telegraph * 60) - 1;
        await page.keyboard.up('ShiftLeft');
        const released = (await state(page)).tick;
        // Turn to it (a briar behind the player takes more than one short turn).
        for (let k = 0; k < 3; k++) {
          const z = await state(page);
          const b = z.enemies.find((e: any) => e.id === t.data.id);
          if (!b) break;
          const off = Math.atan2(b.x - z.player.x, b.z - z.player.z) - z.player.yaw;
          if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.5) break;
          await face(page, b.x, b.z);
        }
        if (pressAt - rest > released) {
          await page.keyboard.down('ShiftLeft');
          await step(page, Math.max(1, pressAt - rest - (await state(page)).tick));
          await page.keyboard.up('ShiftLeft');
        }
        await step(page, Math.max(1, pressAt - (await state(page)).tick));
        if (pause) {
          // Esc, wait longer than the re-arm, Esc, then press: the world (and the rest clock) stops
          // while paused. 15 ticks released + 25 paused would be 40 > 18 if the pause counted.
          expect((await tap(page, 'Escape', 25)).mode).toBe('paused');
          expect((await tap(page, 'Escape', 0)).mode).toBe('play');
        }
        pressed.push((await state(page)).tick);
        await page.keyboard.down('ShiftLeft');
        await step(page, Math.round(BRIAR.lunge * 60) + 2);
        // What the rig shows for the blow just taken: a locked-out block jars the guard (#75).
        const last = (await hits()).at(-1);
        if (last && last.tick >= pressed[pressed.length - 1]) jolts.push([last.data?.early === true, (await state(page)).player.hitKind]);
      } else {
        await page.keyboard.up('ShiftLeft');
        await step(page, rest);
      }
      await page.keyboard.down('ShiftLeft');
      await step(page, hold);
      got = await taken();
    }
    await page.keyboard.up('ShiftLeft');
    expect(got.filter((t) => t === 'block').length, `events: ${got.join(',')}`).toBeGreaterThanOrEqual(2);
    expect(got).not.toContain('parry');
    // The case #75 is about: a blow blocked within the parry window of its press, which used to parry.
    const inWindow = (await hits()).filter((e) => e.type === 'block')
      .filter((e) => e.tick - Math.max(...pressed.filter((t) => t <= e.tick)) <= TUNING.parryWindow * 60);
    expect(inWindow.length, `presses ${pressed.join(',')}`).toBeGreaterThanOrEqual(1);
    // Each of those is reported as a locked-out (early) block, which plays its own duller cue.
    expect(inWindow.map((e) => e.data?.early)).toEqual(inWindow.map(() => true));
    // And it is seen as well as heard: an early block, and only an early block, jolts the rig as `jarred`.
    expect(jolts.some(([early]) => early), `jolts ${JSON.stringify(jolts)}`).toBe(true);
    for (const [early, kind] of jolts) expect(kind === 'jarred', `jolts ${JSON.stringify(jolts)}`).toBe(early);
  });
}

/** Lock on, close in and swing with real input until a blow lands; returns its hitstop event, watched tick by tick. */
async function landBlow(page: Page): Promise<{ tick: number; type: string; data?: any }> {
  let s = await tap(page, 'KeyQ', 1);
  // Close in on the locked briar and swing until a blow lands (real input only).
  let stop: { tick: number; type: string; data?: any } | undefined;
  for (let i = 0; i < 150 && !stop; i++) {
    if (!s.lockTarget) { s = await tap(page, 'KeyQ', 1); continue; }
    const t = s.enemies.find((e: any) => e.id === s.lockTarget) ?? s.enemies[0];
    const d = Math.hypot(t.x - s.player.x, t.z - s.player.z);
    if (d > 1.9) s = await hold(page, keysToward(t.x - s.player.x, t.z - s.player.z, s.camera.yaw), 2);
    else {
      s = await tap(page, 'KeyJ', 0);
      // Watch tick by tick from the press, so the first frozen tick is seen.
      for (let k = 0; k < 24 && !stop; k++) { s = await step(page, 1); stop = (await events(page)).find((e) => e.type === 'hitstop'); }
    }
  }
  expect(stop, `no blow landed: ${JSON.stringify(s)}`).toBeTruthy();
  return stop!;
}

test('hitstop holds the sword and the briar it struck, and nothing else', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-pell'], at: [-6, 15, 2.8], camYaw: 2.8 });
  const stop = await landBlow(page);
  let s = await state(page);
  const struck = new Set<string>(stop!.data.ids);
  expect(struck.size).toBeGreaterThan(0);
  expect(s.player.hitstop).toBeGreaterThan(0);
  const held = s.enemies.filter((e: any) => struck.has(e.id));
  const free = s.enemies.filter((e: any) => !struck.has(e.id) && !['dead', 'idle'].includes(e.state));
  for (const e of held) expect(e.hitstop).toBeGreaterThan(0);
  // The bystander half of the claim is only tested if a second briar is actually engaged.
  expect(free.length, `no engaged bystander: ${JSON.stringify(s.enemies)}`).toBeGreaterThan(0);
  for (const e of free) expect(e.hitstop).toBe(0);
  const p0 = { ...s.player };
  expect(p0.state).toBe('attack');
  let frozenTicks = 0;
  while (s.player.hitstop > 0) {
    const before = s;
    s = await step(page, 1);
    frozenTicks++;
    for (const e of held) {
      const now = s.enemies.find((x: any) => x.id === e.id);
      expect([now.x, now.z, now.stateTime]).toEqual([e.x, e.z, e.stateTime]);
    }
    for (const e of free) {
      const was = before.enemies.find((x: any) => x.id === e.id), now = s.enemies.find((x: any) => x.id === e.id);
      expect(now.stateTime !== was.stateTime || now.state !== was.state, `bystander ${e.id} froze`).toBe(true);
    }
    // The swing itself holds: same state, same state time (which poses the arm).
    expect([s.player.x, s.player.z, s.player.state, s.player.stateTime]).toEqual([p0.x, p0.z, p0.state, p0.stateTime]);
  }
  // Both sides hold for the same ticks and release together on the next one.
  expect(frozenTicks).toBe(Math.ceil(stop!.data.seconds * TICK_HZ));
  s = await step(page, 1);
  for (const e of held) expect(s.enemies.find((x: any) => x.id === e.id).stateTime).not.toBe(e.stateTime);
  expect(s.player.stateTime).toBeGreaterThan(p0.stateTime);
});

test('the reduce shake and hit pauses option, set in the pause menu, shortens hitstop', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-pell'], at: [-6, 15, 2.8], camYaw: 2.8 });
  await tap(page, 'Escape', 1);
  await page.getByLabel('Reduce camera shake and hit pauses').check();
  await page.getByRole('button', { name: 'Resume' }).click();
  expect((await state(page)).mode).toBe('play');
  const stop = await landBlow(page);
  expect(stop.data.seconds).toBeCloseTo(0.065 / 2, 4);
  // Play itself holds for the shorter time: count the frozen ticks, not just the logged value.
  let s = await state(page);
  const t0 = s.player.stateTime;
  let frozenTicks = 0;
  while (s.player.hitstop > 0) {
    s = await step(page, 1);
    frozenTicks++;
    expect(s.player.stateTime).toBe(t0);
  }
  expect(frozenTicks).toBe(Math.ceil(stop.data.seconds * TICK_HZ));
  expect(frozenTicks).toBeLessThan(Math.ceil(0.065 * TICK_HZ));
  s = await step(page, 1);
  expect(s.player.stateTime).toBeGreaterThan(t0);
});

test('G1: the light puzzle: a wrong socket stays shut, the right one opens the seal', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-keeper', 'briars-cleared'], at: [-16.5, 29.5, 3.14], camYaw: 3.14 });
  await walkTo(page, ...LANTERN, { within: 1.0 });
  expect((await state(page)).prompt).toContain('Take the lantern');
  let s = await tap(page, 'KeyE');
  expect(s.lantern.carried).toBe(true);
  await route(page, RING_ENTRY);
  // Wrong: the south socket throws the stone's shadow north, away from the seal.
  await walkTo(page, 30, -19.5, { within: 1.0 });
  s = await tap(page, 'KeyE');
  expect(s.lantern.socket).toBe('socket-south');
  s = await step(page, 150);
  expect(s.seal.open).toBe(false);
  expect(s.seal.coverage).toBe(0);
  // Right: from the west socket the shadow falls across the seal.
  s = await tap(page, 'KeyE');
  expect(s.lantern.carried).toBe(true);
  await walkTo(page, 25, -25, { within: 1.0 });
  s = await tap(page, 'KeyE');
  expect(s.lantern.socket).toBe('socket-west');
  s = await step(page, 70);
  expect(s.seal.open).toBe(true);
  expect(s.flags).toContain('seal-opened');
});

test('the ending plays, and skipping it keeps the same progress', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-keeper', 'briars-cleared', 'seal-opened'], at: [33, -27, 1.2], camYaw: 1.2 });
  let s = await walkTo(page, 36.5, -25, { within: 1.2 });
  s = await step(page, 2);
  expect(s.mode).toBe('cutscene');
  s = await step(page, 120);
  expect(s.cutscene).toBe('proving-ground-end');
  s = await tap(page, 'Enter');
  expect(s.mode).toBe('ended');
  expect(s.flags).toContain('slice-complete');
});

test('G1: the whole slice, start to end, with real inputs only', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await open(page);
  await begin(page);
  // The keeper, and the lantern.
  await walkTo(page, -20.8, 32.4, { within: 0.6 });
  await face(page, -20, 31);
  await tap(page, 'KeyE');
  await readDialogue(page);
  await walkTo(page, ...LANTERN, { within: 1.0 });
  let s = await tap(page, 'KeyE');
  expect(s.lantern.carried).toBe(true);
  // The path, and the briars on it.
  await route(page, [[-14, 24], [-8, 17], [-4, 12]]);
  s = await fight(page);
  expect(s.flags).toContain('briars-cleared');
  // The dim ring.
  await route(page, RING_ENTRY);
  await walkTo(page, 25, -25, { within: 1.0 });
  s = await tap(page, 'KeyE');
  s = await step(page, 70);
  expect(s.flags).toContain('seal-opened');
  // Through the door: watch the whole ending.
  await route(page, [[30, -28.6], [36.5, -25]], 1.2);
  s = await step(page, 2);
  expect(s.mode).toBe('cutscene');
  for (let i = 0; i < 30 && s.mode !== 'ended'; i++) s = await step(page, 60);
  expect(s.mode).toBe('ended');
  expect(s.flags).toContain('slice-complete');
  expect(errors).toEqual([]);
  console.log(`slice completed in ${(s.tick / TICK_HZ).toFixed(0)} s of simulated play`);
});

test('the counting stone: a secret found by walking around the rocks', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { at: [-38, -22, -1.6], camYaw: -1.6 });
  await route(page, [[-44, -30], [-50, -28.5], [-48.2, -23.4]], 0.9);
  expect((await state(page)).prompt).toContain('Look closer');
  await tap(page, 'KeyE');
  const lines = await readDialogue(page);
  expect(lines.join(' ')).toContain('space the width of one more name');
  const s = await state(page);
  expect(s.player.maxHealth).toBe(4); // secrets never raise the maximum (D10)
  expect(s.player.ward).toBe(true);    // the stone wards the shield against the next blow
  expect(await page.locator('.shield').getAttribute('aria-label')).toContain('warded');
  expect(s.flags).toContain('found-counting-stone');
  expect((await events(page)).map((e) => e.type)).toContain('secret-found');
});

test('the ground at the start reads as a surface, not one flat fill (#44)', async ({ page }) => {
  const errors = await open(page);
  await begin(page); // real key; the start view looks across the worn flat toward the keeper
  await step(page, 30);
  // Two regions of the start frame. `patch` is the lower-left corner: open grass only (no
  // player, no shadow, no flat), where the start view shows a straw patch. `lower` is the
  // whole lower half, kept as a brightness guard.
  const m = await page.evaluate(() => {
    const src = document.querySelector('canvas') as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d')!;
    g.drawImage(src, 0, 0);
    const mean = (x0: number, y0: number, x1: number, y1: number) => {
      const w = Math.floor((x1 - x0) * src.width), h = Math.floor((y1 - y0) * src.height);
      const d = g.getImageData(Math.floor(x0 * src.width), Math.floor(y0 * src.height), w, h).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4;
      return { r: r / n, g: gg / n, b: b / n, lum: (0.2126 * r + 0.7152 * gg + 0.0722 * b) / n };
    };
    return { patch: mean(0, 0.6, 0.3, 1), lower: mean(0, 0.5, 1, 1) };
  });
  const rg = m.patch.r / m.patch.g;
  console.log(`ground: patch rgb ${m.patch.r.toFixed(1)}/${m.patch.g.toFixed(1)}/${m.patch.b.toFixed(1)} r/g ${rg.toFixed(3)}, lower-half lum ${m.lower.lum.toFixed(1)}`);
  // Main without #44 measures r/g 1.067 in this corner (olive grass). A straw patch you can see
  // from the start pushes it well past that; its gold must not come from darkening the frame.
  expect(rg).toBeGreaterThan(1.15);
  expect(m.lower.lum).toBeGreaterThan(78); // main 83.2
  expect(errors).toEqual([]);
});
