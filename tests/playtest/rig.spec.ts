// The shared rig (#146) is served by the built game at the URL the clip table names, with its
// binary buffer beside it; this guards the path and the deploy.
import { expect, test, type Page } from '@playwright/test';
import { begin, checkpoint, events, face, hold, open, state, step, tap } from './harness';
import { RIG_CLIPS, RIG_URL, oneShotLeadIn, oneShotTime } from '../../src/render/rig-clips';
import { TUNING } from '../../src/game/player';
import { BRIAR } from '../../src/game/briar';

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
  const strikes: { pose: string; tip: number[]; tipGround: number; clear: number; atStrike: number; windup: number[]; mid: number[]; raised: number[]; atHit: number[]; screen: number[] }[] = [];
  await tap(page, 'KeyJ', 0);
  for (const pose of ['attack1', 'attack2', 'attack3'] as const) {
    s = await state(page);
    for (let i = 0; i < 30 && s.figure.pose !== pose; i++) s = await step(page, 1);
    expect(s.figure.pose).toBe(pose);
    seen.add(pose);
    const lead = oneShotLeadIn(pose)!, opens = TUNING.attack[strikes.length].windup;
    // How far the tip shows clear of the body from the play camera, at best, between the hit
    // window opening and the strike: a sweep shows before it crosses the front, a thrust on it.
    // The wind-up as the camera sees it: the tip at its highest on screen before the hit window
    // opens (and where it is then, player frame). And the tip on the tick the simulation resolves
    // the hit, where the hit cue and the hitstop land.
    let clear = -Infinity, windup: number[] | null = null, raised: number[] | null = null, atHit: number[] | null = null;
    let shotWindup = false, mid: number[] = [0, 0];
    while (s.player.state === 'attack' && s.player.stateTime < lead) {
      s = await step(page, 1);
      if (s.player.stateTime >= opens - 1e-6) clear = Math.max(clear, s.figure.tipClear);
      if (s.player.stateTime < opens - 1e-6 && (!windup || s.figure.tipScreen[1] > windup[1])) {
        windup = s.figure.tipScreen; raised = s.figure.tip;
      }
      if (!shotWindup && s.player.stateTime >= lead * 0.4) { shotWindup = true; mid = s.figure.tipScreen; await shot(`2-${pose}-windup`); }
      if (!atHit && s.player.stateTime >= opens - 1e-6) atHit = s.figure.tip;
    }
    expect(s.figure.pose).toBe(pose);
    expect(Math.abs(s.figure.clipTime - oneShotTime(pose, s.player.stateTime)!)).toBeLessThan(0.01);
    expect(Math.abs(s.figure.clipTime - RIG_CLIPS[pose].strikeAt!)).toBeLessThan(0.08);
    strikes.push({ pose, tip: s.figure.tip, tipGround: s.figure.tipGround, clear, atStrike: s.figure.tipClear, windup: windup!, mid, raised: raised!, atHit: atHit!, screen: s.figure.tipScreen });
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
  // The finisher's chop ends low and ahead, above the ground, not through it. Measured over the
  // terrain under the tip: with foot IK (#148) the figure's origin is no longer where the soles are.
  expect(t3[1]).toBeLessThan(t1[1] - 0.3); expect(strikes[2].tipGround).toBeGreaterThan(0.05); expect(t3[2]).toBeGreaterThan(1);
  // The finisher escalates where the player looks, from behind (screen pixels: [right of the
  // body's centre, above its top]). The wind-up is the simulation's 0.11 s, so the shape carries it:
  // the blade stands straight up over the head (tip high and near the body's centre line), where
  // the first swing coils it diagonally over the shoulder. Mid wind-up the two tips are well apart,
  // and at its highest the finisher's stands taller. On the strike the tips differ again.
  const px = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [w1, , w3] = strikes.map((x) => x.windup);
  expect(w3[1]).toBeGreaterThan(30);
  expect(Math.abs(w3[0])).toBeLessThan(30);
  expect(w3[1] - w1[1]).toBeGreaterThan(12);
  expect(px(strikes[0].mid, strikes[2].mid)).toBeGreaterThan(40);
  expect(px(strikes[0].screen, strikes[2].screen)).toBeGreaterThan(40);
  expect(px(strikes[1].screen, strikes[2].screen)).toBeGreaterThan(40);
  // The finisher's contact frame (the tick the hit, its cue and the hitstop land on) shows the
  // blade already down: tip ahead of the body and well below where it stood raised in the wind-up.
  const f = strikes[2];
  console.log('finisher raised/hit', JSON.stringify({ raised: f.raised, atHit: f.atHit }));
  expect(f.raised[1]).toBeGreaterThan(1.6);
  expect(f.atHit[2]).toBeGreaterThan(0.8);
  expect(f.atHit[1]).toBeLessThan(f.raised[1] - 0.8);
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

// #148: procedural layers. A hard turn at a run leans the body into the turn, about its feet, and
// it straightens on the straight; near the keeper the head turns toward them and lets go farther off.
// #177: both are checked on the rendered pose in world terms (the head bone's position over the
// feet, and the face's direction), not only on the figure's own numbers.
test('the player on the rig: leans into turns and looks at the keeper', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  await begin(page);
  await checkpoint(page, { flags: ['met-pell'], at: [-6, 15, 2.8], camYaw: 2.8 });
  let s = await hold(page, ['KeyW'], 30);
  expect(['run', 'sprint']).toContain(s.figure.pose);
  expect(Math.abs(s.figure.lean)).toBeLessThan(0.02);
  // The head's sideways offset from the feet, toward the facing's right (+x of the figure).
  const side = (st: typeof s) => st.figure.head[0] * Math.cos(st.player.yaw) - st.figure.head[2] * Math.sin(st.player.yaw);
  let base = 0;
  for (let i = 0; i < 12; i++) { s = await step(page, 1); base += side(s) / 12; }
  // An ordinary diagonal correction at a run: keep forward and add right on screen (an eighth turn).
  await page.keyboard.down('KeyD');
  let peak = 0, peakSide = 0, yaw0 = s.player.yaw, peakShot = false;
  for (let i = 0; i < 16; i++) {
    s = await step(page, 1);
    if (Math.abs(s.figure.lean) > Math.abs(peak)) { peak = s.figure.lean; peakSide = side(s) - base; }
    if (!peakShot && Math.abs(s.figure.lean) > 0.08) { peakShot = true; await shot('8-lean'); }
  }
  const swung = Math.atan2(Math.sin(s.player.yaw - yaw0), Math.cos(s.player.yaw - yaw0));
  expect(Math.abs(swung)).toBeGreaterThan(0.5);
  expect(Math.sign(peak)).toBe(Math.sign(swung));
  expect(Math.abs(peak)).toBeGreaterThan(0.08);
  expect(Math.abs(peak)).toBeLessThanOrEqual(0.2 + 1e-6);
  // The rendered head sits over the inside of the turn.
  expect(Math.sign(peakSide)).toBe(Math.sign(swung));
  expect(Math.abs(peakSide)).toBeGreaterThan(0.05);
  s = await step(page, 30);
  for (const k of ['KeyW', 'KeyD']) await page.keyboard.up(k);
  expect(Math.abs(s.figure.lean)).toBeLessThan(0.03);
  console.log(`lean: peak ${peak} rad, head ${peakSide.toFixed(3)} m to the inside, over a ${swung} rad swing`);

  // Six metres from the keeper, facing 0.7 rad to their left: the head turns right toward them.
  await checkpoint(page, { at: [-20, 25, -0.7], camYaw: 0 });
  s = await step(page, 40);
  expect(s.figure.pose).toBe('idle');
  expect(s.figure.look[0]).toBeGreaterThan(0.45);
  expect(s.figure.look[0]).toBeLessThanOrEqual(1.0 + 1e-6);
  expect(s.figure.look[1]).toBeGreaterThan(0);   // the keeper is taller: the head tips up
  // The rendered face points toward the keeper: its bearing from the head, against the face's.
  const at = s.figure.lookAt!;
  const hx = s.player.x + s.figure.head[0], hz = s.player.z + s.figure.head[2];
  const bearing = Math.atan2(at[0] - hx, at[2] - hz), face = Math.atan2(s.figure.head[3], s.figure.head[4]);
  const off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  console.log(`look at the keeper: yaw ${s.figure.look[0]}, pitch ${s.figure.look[1]}; face ${off(face, bearing).toFixed(3)} rad off the keeper, body ${off(s.player.yaw, bearing).toFixed(3)}`);
  expect(off(s.player.yaw, bearing)).toBeGreaterThan(0.5);
  expect(off(face, bearing)).toBeLessThan(0.3);
  await shot('9-look-keeper');
  // From the keeper's side and ahead of the face, so one frame shows the face turned and whom it is turned to.
  await checkpoint(page, { at: [-20, 25, -0.7], camYaw: bearing + 1.3 });
  s = await step(page, 40);
  await shot('9b-look-keeper-front');
  // Out of range, the head comes back to centre.
  await checkpoint(page, { at: [-20, 20, -0.7], camYaw: -0.7 + Math.PI });
  s = await step(page, 40);
  expect(Math.abs(s.figure.look[0])).toBeLessThan(0.05);
  await shot('10-look-away');
  expect(errors).toEqual([]);
});

// #148: foot IK on slopes. Standing across a slope west of the keeper's clearing (about 0.5 rise
// per metre), one foot's ground is higher than the other's: both soles should still meet their own
// ground, as they do on the flat. Then a few steps across the slope and a stop, by real keys.
test('the player on the rig: the feet meet the ground on a slope', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  await begin(page);
  // On the flat by the spawn: how high the ankles stand over the ground in the idle.
  let s = await step(page, 40);
  expect(s.figure.pose).toBe('idle');
  const flat = (s.figure.feet[0] + s.figure.feet[1]) / 2;
  console.log(`flat: ankles ${s.figure.feet.slice(0, 2)} m over the ground, ground under them ${s.figure.feet.slice(2)}`);
  expect(Math.abs(s.figure.feet[2] - s.figure.feet[3])).toBeLessThan(0.03);
  // The same walk on the flat, sampled the same way: the clip's own lowest ankle, the baseline for the slope.
  const flatLows: number[] = [];
  for (let k = 0; k < 6; k++) { s = await hold(page, ['KeyA'], 4); flatLows.push(Math.min(s.figure.feet[0], s.figure.feet[1])); }
  s = await step(page, 40);
  // Across the slope: uphill is yaw -0.31, so facing a quarter turn from it puts one foot uphill.
  const across = -0.31 + Math.PI / 2;
  await checkpoint(page, { at: [-26, 32, across], camYaw: across + Math.PI / 2 });
  s = await step(page, 40);
  expect(s.figure.pose).toBe('idle');
  expect(s.figure.plantOn).toBeGreaterThan(0.95);
  const [gl, gr, dl, dr] = s.figure.feet;
  console.log(`slope: ankles ${gl}, ${gr} m over their ground (flat ${flat.toFixed(3)}); ground under them ${dl}, ${dr} against the feet origin`);
  // The slope is real: the two feet's ground differs by several centimetres.
  expect(Math.abs(dl - dr)).toBeGreaterThan(0.06);
  // And each ankle stands over its own ground as it does on the flat.
  expect(Math.abs(gl - gr)).toBeLessThan(0.025);
  expect(Math.abs(gl - flat)).toBeLessThan(0.04);
  expect(Math.abs(gr - flat)).toBeLessThan(0.04);
  // The pose, not only the ankle heights: each sole tips toward its ground's normal, capped at
  // FOOT_IK.tilt (0.35 rad); each knee stands ahead of the line from hip to ankle.
  const legs = s.figure.legs;
  console.log(`slope pose: sole tilt from up ${legs[0]}, ${legs[3]}; from the ground's normal ${legs[1]}, ${legs[4]}; slope ${legs[2]}, ${legs[5]} rad; knees ahead ${legs[6]}, ${legs[7]} m`);
  for (const i of [0, 3]) {
    const [up, off, slope] = legs.slice(i, i + 3);
    expect(slope).toBeGreaterThan(0.2);
    expect(up).toBeGreaterThan(Math.min(slope, 0.35) - 0.03);
    expect(off).toBeLessThan(Math.max(0, slope - 0.35) + 0.03);
  }
  expect(Math.min(legs[6], legs[7])).toBeGreaterThan(0.005);
  await shot('11-slope-feet');
  // Side-on from the other side, the camera low, so both soles show against the slope.
  await checkpoint(page, { at: [-26, 32, across], camYaw: across - Math.PI / 2, camPitch: 0.12 });
  s = await step(page, 40);
  await shot('11c-slope-feet-low');
  // From behind the player, the slope runs across the frame: one knee bent, the other straight.
  await checkpoint(page, { at: [-26, 32, across], camYaw: across + Math.PI });
  s = await step(page, 40);
  expect(Math.abs(s.figure.feet[0] - s.figure.feet[1])).toBeLessThan(0.025);
  await shot('11b-slope-feet-behind');
  // Walk across the slope, sampled mid-stride every 4 ticks: no ankle sinks into its ground, and the
  // feet keep planting while walking. A short frame sequence from low behind, then a stop.
  await checkpoint(page, { at: [-26, 32, across], camYaw: across + Math.PI, camPitch: -0.1 });
  s = await step(page, 20);
  const lows: number[] = [];
  for (let k = 0; k < 6; k++) {
    s = await hold(page, ['KeyA'], 4);
    lows.push(Math.min(s.figure.feet[0], s.figure.feet[1]));
    expect(s.figure.plantOn).toBeGreaterThan(0.9);
    await shot(`11d-slope-walk-${k}`);
  }
  console.log(`walking across the slope, the lower ankle over its ground every 4 ticks: ${lows.map((v) => v.toFixed(3)).join(', ')} (on the flat: ${flatLows.map((v) => v.toFixed(3)).join(', ')})`);
  expect(Math.min(...lows)).toBeGreaterThan(Math.min(...flatLows) - 0.02);
  s = await step(page, 40);
  expect(s.figure.pose).toBe('idle');
  const [hl, hr] = s.figure.feet;
  console.log(`after a walk across the slope: ankles ${hl}, ${hr} m over their ground`);
  expect(Math.abs(hl - hr)).toBeLessThan(0.025);
  await shot('12-slope-after-walk');
  expect(errors).toEqual([]);
});

// #148: additive hit reactions. A blow that reaches the player jolts the chest and head the way it
// pushes, on top of whatever is playing. Checked on the rendered pose: the head's offset from the
// feet, along the push, before the blow and at the jolt's peak. A briar's real lunge does the hitting.
async function takeBlow(page: Page, how: 'guard' | 'jarred' | 'counter' | 'side', shot: (n: string) => Promise<unknown>) {
  await checkpoint(page, { flags: ['met-keeper'], at: [0.5, 7.6, 0.3], camYaw: 0.3 });
  let tele = null;
  for (let i = 0; i < 120 && !tele; i++) {
    await step(page, 2);
    tele = (await events(page)).find((e) => e.type === 'briar-telegraph');
  }
  expect(tele).toBeTruthy();
  let s = await state(page);
  const b = s.enemies.find((e: any) => e.id === tele!.data.id);
  if (how === 'guard') {
    await face(page, b.x, b.z);
    await page.keyboard.down('ShiftLeft');   // raised well before the lunge lands: a block, not a parry
  } else if (how === 'jarred' || how === 'counter') {
    // Too soon (#75): hold the guard, let go 5 ticks (under the 0.3 s rest) and press again one
    // tick after the lunge starts, so the blow lands inside the parry window of a locked-out press.
    await face(page, b.x, b.z);
    await page.keyboard.down('ShiftLeft');
    const pressAt = tele!.tick + Math.round(BRIAR.telegraph * 60) + 1;
    await step(page, Math.max(1, pressAt - 5 - (await state(page)).tick));
    await page.keyboard.up('ShiftLeft');
    await step(page, Math.max(1, pressAt - (await state(page)).tick));
    await page.keyboard.down('ShiftLeft');
    console.log(`jarred setup: telegraph ${tele!.tick}, pressed ${(await state(page)).tick}`);
  } else {
    // Turn side-on to the briar: face a point square to its right.
    s = await state(page);
    const dx = b.x - s.player.x, dz = b.z - s.player.z;
    await face(page, s.player.x + dz, s.player.z - dx);
  }
  s = await state(page);
  let before = s, base = 0, peak = -Infinity, at = -1, knock = 0, knockInSwing = 0, swung = false, tipMove = 0, rise = -Infinity, tip0: number[] = [], tipFar: number[] = [];
  const along = (st: any) => st.figure.head[0] * st.figure.joltDir[0] + st.figure.head[2] * st.figure.joltDir[1];
  for (let i = 0; i < 180; i++) {
    s = await step(page, 1);
    if (at < 0 && s.figure.jolt > 0) { at = i; tip0 = before.figure.tip; base = along({ ...before, figure: { ...before.figure, joltDir: s.figure.joltDir } }); }
    if (at >= 0) {
      if (along(s) > peak) peak = along(s);
      knock = Math.max(knock, s.figure.knock);
      const moved = Math.hypot(...s.figure.tip.map((v: number, k: number) => v - tip0[k]));
      if (moved > tipMove) { tipMove = moved; tipFar = s.figure.tip; }
      // How far the tip is thrown up out of the guard's line (player frame, +y up).
      rise = Math.max(rise, s.figure.tip[1] - tip0[1]);
      if (i - at === 4) await shot(`9-hit-${how}`);
      // Counter at once: let go of the guard and swing two ticks after the blow, at the knock's rise.
      if (how === 'counter' && i - at === 2) { await page.keyboard.up('ShiftLeft'); await page.keyboard.press('KeyJ'); }
      // From 6 ticks into the swing (0.1 s), the swing's own pose must show, not the guard's tell.
      if (how === 'counter' && s.player.state === 'attack') { swung = true; if (i - at >= 8) knockInSwing = Math.max(knockInSwing, s.figure.knock); }
      if (i - at > 30) break;
    }
    before = s;
  }
  if (how === 'guard' || how === 'jarred') await page.keyboard.up('ShiftLeft');
  expect(at, `no blow reached the player: ${JSON.stringify((await events(page)).map((e) => [e.tick, e.type]))}, jolt ${s.figure.jolt}, hp ${s.player.health}`).toBeGreaterThanOrEqual(0);
  // Settled again half a second after.
  expect(s.figure.jolt).toBeLessThan(0.02);
  expect(s.figure.knock).toBeLessThan(0.02);
  console.log(`tip before the blow (${how}): ${JSON.stringify(tip0)}, furthest ${JSON.stringify(tipFar)}, rose at most ${rise.toFixed(3)} m`);
  console.log(`after the blow (${how}): ${JSON.stringify(s.figure)}`);
  console.log(`blow events: ${JSON.stringify((await events(page)).filter((e) => ['block', 'parry', 'player-hurt'].includes(e.type)).map((e) => [e.tick, e.type, e.data?.early]))}`);
  return { base, peak, knock, knockInSwing, swung, tipMove, rise, hitKind: s.player.hitKind as string, kinds: (await events(page)).map((e) => e.type).filter((t) => ['block', 'parry', 'player-hurt', 'ward-broke'].includes(t)) };
}

test('the player on the rig: a blow from the side jolts the body the way it pushes', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  await begin(page);
  const side = await takeBlow(page, 'side', shot);
  expect(side.kinds).toContain('player-hurt');
  expect(side.knock).toBe(0);   // only a jarred block knocks the sword arm
  console.log(`hit from the side (hurt): head ${side.base.toFixed(3)} -> ${side.peak.toFixed(3)} m along the push`);
  // The flinch clip alone rocks the head back, not sideways: the jolt carries it along the push.
  expect(side.peak - side.base).toBeGreaterThan(0.08);
  expect(errors).toEqual([]);
});

test('the player on the rig: a blocked blow jolts the guard less', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  await begin(page);
  const guard = await takeBlow(page, 'guard', shot);
  expect(guard.kinds).toContain('block');
  expect(guard.kinds).not.toContain('player-hurt');
  console.log(`blocked: head ${guard.base.toFixed(3)} -> ${guard.peak.toFixed(3)} m along the push`);
  expect(guard.peak - guard.base).toBeGreaterThan(0.025);
  expect(guard.peak - guard.base).toBeLessThan(0.12);   // about half the hurt's (JOLT), and no pile-up
  // A plain block holds the sword in line: no knock.
  expect(guard.hitKind).toBe('blocked');
  expect(guard.knock).toBe(0);
  console.log(`blocked: sword tip moved at most ${guard.tipMove.toFixed(3)} m, rose ${guard.rise.toFixed(3)} m`);
  expect(guard.rise).toBeLessThan(0.1);
  expect(errors).toEqual([]);
});

// #197 review: a too-soon press must be seen, not only heard. A jarred block tips the body like a
// block but knocks the sword arm out of line, throwing the blade up and out beside the shoulder; compare 9-hit-jarred.png
// with 9-hit-guard.png from the test above (both 4 ticks after the blow).
test('the player on the rig: a too-soon block knocks the sword out of line', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  await begin(page);
  const jarred = await takeBlow(page, 'jarred', shot);
  expect(jarred.kinds).toContain('block');
  expect(jarred.kinds).not.toContain('parry');
  expect(jarred.kinds).not.toContain('player-hurt');
  expect(jarred.hitKind).toBe('jarred');
  console.log(`jarred: head ${jarred.base.toFixed(3)} -> ${jarred.peak.toFixed(3)} m along the push; arm knock ${jarred.knock.toFixed(3)} rad; sword tip moved ${jarred.tipMove.toFixed(3)} m`);
  expect(jarred.knock).toBeGreaterThan(0.6);
  expect(jarred.peak - jarred.base).toBeLessThan(0.12);   // the body no more than a block's
  expect(jarred.tipMove).toBeGreaterThan(0.2);
  // Thrown up and out beside the shoulder, a shape a plain block never makes (#197 review of ea06974: it
  // used to tuck in toward the body, which barely read).
  expect(jarred.rise).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});

// #197 review of c369b82: the knock is a tell of the guard. A counter swung straight after a jarred
// block must draw the swing's own arc, not one thrown out of line by the knock.
test('the player on the rig: a counter after a too-soon block is not thrown out of line', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const errors = await open(page, '&rig=1');
  await begin(page);
  const c = await takeBlow(page, 'counter', shot);
  expect(c.hitKind).toBe('jarred');
  expect(c.swung).toBe(true);
  console.log(`counter: knock peaked ${c.knock.toFixed(3)} rad, at most ${c.knockInSwing.toFixed(3)} rad from 6 ticks into the swing`);
  expect(c.knockInSwing).toBeLessThan(0.05);
  expect(errors).toEqual([]);
});
