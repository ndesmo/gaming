/**
 * Robustness: saving across a reload, seeded random input (fuzzing) for falls, NaNs and escapes,
 * and render budgets at the reference views.
 */
import { test, expect } from '@playwright/test';
import { begin, checkpoint, events, face, open, readDialogue, state, step, tap, walkTo } from './harness';
import { Rng } from '../../src/engine/rng';

test('progress survives saving and reloading the page', async ({ page }) => {
  await open(page);
  await begin(page);
  await walkTo(page, -20.8, 32.4, { within: 0.6 });
  await face(page, -20, 31);
  await tap(page, 'KeyE');
  await readDialogue(page);
  const before = await state(page);
  const save = await page.evaluate(() => (window as any).__game.saveData());
  await page.reload();
  await page.waitForFunction(() => (window as any).__game?.ready);
  await page.evaluate((s) => (window as any).__game.loadSave(s), save);
  const after = await step(page, 2);
  expect(after.flags).toEqual(before.flags);
  expect(Math.hypot(after.player.x - before.player.x, after.player.z - before.player.z)).toBeLessThan(0.05);
});

for (const [name, at] of [['glade floor', [-6, 18]], ['near the pond', [-24, -6]], ['dim ring', [28, -22]]] as const) {
  test(`fuzz: random real input at the ${name} never breaks the world`, async ({ page }) => {
    const errors = await open(page);
    await begin(page);
    await checkpoint(page, { flags: ['met-keeper'], at: [at[0], at[1]] });
    const rng = new Rng(`fuzz:${name}`);
    const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'Space', 'ShiftLeft', 'KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight'];
    let s = await state(page);
    for (let i = 0; i < 120; i++) {
      const pressed = keys.filter(() => rng.next() < 0.22);
      for (const k of pressed) await page.keyboard.down(k);
      s = await step(page, rng.int(4, 24));
      for (const k of pressed) await page.keyboard.up(k);
      if (s.mode === 'dialogue') { await readDialogue(page); s = await state(page); }
      for (const v of [s.player.x, s.player.y, s.player.z, s.camera.x, s.camera.y, s.camera.z]) expect(Number.isFinite(v)).toBe(true);
      expect(Math.hypot(s.player.x, s.player.z)).toBeLessThan(66);
    }
    const ev = (await events(page)).map((e) => e.type);
    expect(ev).not.toContain('fell-through');
    expect(errors).toEqual([]);
  });
}

test('render budget at the busiest reference view', async ({ page }) => {
  await open(page);
  await begin(page);
  // Budgets are objective proxies for performance in headless runs (QUALITY.md, "Performance").
  for (const [x, z, yaw] of [[-27, 41, 2.6], [-10, 22, 2.4], [0, -30, 3.14]] as const) {
    await checkpoint(page, { at: [x, z, yaw], camYaw: yaw });
    const s = await step(page, 30);
    expect(s.render.calls, `draw calls at (${x}, ${z})`).toBeLessThanOrEqual(320);
    expect(s.render.triangles, `triangles at (${x}, ${z})`).toBeLessThanOrEqual(200_000);
  }
});

test('mouse: guard (right) then strike (left), released in either order, never leaves guard stuck', async ({ page }) => {
  const errors = await open(page);
  await begin(page);
  await checkpoint(page, { at: [-6, 18] });
  const box = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (const order of [['right', 'left'], ['left', 'right']] as const) {
    await page.mouse.down({ button: 'right' });
    let s = await step(page, 6);
    expect(s.player.guarding, 'right button guards').toBe(true);
    await page.mouse.down({ button: 'left' });
    await step(page, 6);
    await page.mouse.up({ button: order[0] });
    await page.mouse.up({ button: order[1] });
    s = await step(page, 40);
    expect(s.player.guarding, `released ${order.join(' then ')}: guard lets go`).toBe(false);
  }
  // A plain left click still strikes.
  const since = (await events(page)).length;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await step(page, 30);
  expect((await events(page)).slice(since).map((e) => e.type)).toContain('swing');
  expect(errors).toEqual([]);
});

// #73: a save that parses but is missing fields used to throw inside the Game constructor on every
// load, behind an error screen blaming WebGL. This boots the real storage path (no ?test).
for (const [name, bad] of [['missing fields', '{"version":4}'], ['null position', null]] as const) {
  test(`a damaged save (${name}) is kept aside and the game still starts`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // A real v4 save with its position nulled, or a bare version stamp.
    const text = bad ?? JSON.stringify({ version: 4, region: 'glade', position: null, yaw: 0, health: 4, maxHealth: 4, flags: ['met-keeper'], playTime: 3, lantern: { carried: false, socket: null, x: null, z: null } });
    await page.addInitScript((t) => { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('kept-wood.save', t); sessionStorage.setItem('seeded', '1'); } }, text);
    await page.goto('/');
    await page.waitForFunction(() => (window as any).__game?.ready, null, { timeout: 60_000 });
    await expect(page.locator('.fatal')).toHaveCount(0);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    expect(keys.some((k) => k.startsWith('kept-wood.save.unreadable'))).toBe(true);
    // It is a fresh game: no flags from the damaged save, and a real key press leaves the title.
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).mode, { timeout: 5_000 }).toBe('play');
    expect((await state(page)).flags).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('a good save in real storage is loaded at boot', async ({ page }) => {
  await open(page);
  await begin(page);
  await checkpoint(page, { flags: ['met-keeper'], at: [-6, 18] });
  const save = await page.evaluate(() => (window as any).__game.saveData());
  await page.addInitScript((t) => { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem('kept-wood.save', t); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(save));
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__game?.ready, null, { timeout: 60_000 });
  await expect(page.locator('.fatal')).toHaveCount(0);
  const s = await state(page);
  expect(s.flags).toContain('met-keeper');
  expect(Math.hypot(s.player.x + 6, s.player.z - 18)).toBeLessThan(0.5);
  expect((await page.evaluate(() => Object.keys(localStorage))).some((k) => k.includes('unreadable'))).toBe(false);
});
