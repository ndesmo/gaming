// Directions as the player sees them: right is screen-right, turning right turns right, and a roll
// with no direction held goes forward. Measured against the camera, not against world axes.
import { expect, test } from '@playwright/test';
import { begin, events, hold, open, state, step, tap } from './harness';

/** The camera's forward and right on the ground, from the snapshot. three.js: right = forward x up. */
function view(s: any) {
  const fx = s.player.x - s.camera.x, fz = s.player.z - s.camera.z;
  const n = Math.hypot(fx, fz);
  return { fx: fx / n, fz: fz / n, rx: -fz / n, rz: fx / n };
}

test('right is right: D walks screen-right, A screen-left, and the right arrow turns the view right', async ({ page }) => {
  await open(page);
  await begin(page);

  for (const [key, sign] of [['KeyD', 1], ['KeyA', -1]] as const) {
    const s0 = await state(page);
    const v = view(s0);
    const s1 = await hold(page, [key], 30);
    const along = (s1.player.x - s0.player.x) * v.rx + (s1.player.z - s0.player.z) * v.rz;
    expect(along * sign, `${key}: distance along screen-right`).toBeGreaterThan(1);
    await step(page, 20);
  }

  for (const [key, sign] of [['ArrowRight', 1], ['ArrowLeft', -1]] as const) {
    const s0 = await state(page);
    const v0 = view(s0);
    const s1 = await hold(page, [key], 20);
    const v1 = view(s1);
    // Turned right: the new forward leans toward the old screen-right.
    expect((v1.fx * v0.rx + v1.fz * v0.rz) * sign, `${key}: new forward along old screen-right`).toBeGreaterThan(0.2);
  }
});

test('a roll with no direction held goes forward, the way the player faces', async ({ page }) => {
  await open(page);
  await begin(page);
  await hold(page, ['KeyW'], 20);     // face away from the camera
  await step(page, 30);              // come to rest
  const s0 = await state(page);
  const since = (await events(page)).length;
  const s1 = await tap(page, 'Space', 20);
  expect((await events(page)).slice(since).map((e) => e.type)).toContain('dodge');
  const face = { x: Math.sin(s0.player.yaw), z: Math.cos(s0.player.yaw) };
  const along = (s1.player.x - s0.player.x) * face.x + (s1.player.z - s0.player.z) * face.z;
  expect(along, 'distance rolled along facing').toBeGreaterThan(1);
});
