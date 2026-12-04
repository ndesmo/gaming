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
