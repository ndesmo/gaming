import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Rng } from '../../src/engine/rng';
import { migrate, readSave, SAVE_VERSION, writeSave, type SaveData } from '../../src/game/save';
import { shieldSvg } from '../../src/ui/hud';
import { stickVector, STICK_RADIUS } from '../../src/ui/touch';
import { Input } from '../../src/engine/input';
import { Player, TUNING } from '../../src/game/player';
import { Briar, BRIAR, HITSTOP } from '../../src/game/briar';
import { discInCylinderShadow } from '../../src/game/shadow-geometry';
import { chooseBranch, Conversation, CutscenePlayer, Flags } from '../../src/game/story';
import { Cutscene, Dialogue, Region } from '../../src/content/schema';
import { validateContent } from '../../src/content/validate';
import { makeTerrain, placeTrees } from '../../src/world/terrain';

const content = join(__dirname, '..', '..', 'content');
const json = (p: string) => JSON.parse(readFileSync(join(content, p), 'utf8'));
const all = (dir: string) => readdirSync(join(content, dir)).map((f) => json(`${dir}/${f}`));
const glade = Region.parse(json('regions/glade.json'));

describe('rng', () => {
  it('replays the same sequence from the same seed', () => {
    const a = new Rng('x'), b = new Rng('x');
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });
  it('forks independent streams', () => {
    const a = new Rng(1).fork('a'), b = new Rng(1).fork('b');
    expect(a.next()).not.toEqual(b.next());
  });
});

describe('terrain', () => {
  it('is deterministic and places the same trees every time', () => {
    const t1 = makeTerrain(glade), t2 = makeTerrain(glade);
    expect(t1.heightAt(12.3, -4.5)).toEqual(t2.heightAt(12.3, -4.5));
    expect(placeTrees(glade, t1)).toEqual(placeTrees(glade, t2));
  });
  it('keeps trees out of keep-clear circles', () => {
    const trees = placeTrees(glade, makeTerrain(glade));
    for (const c of glade.trees.keepClear) for (const t of trees) expect(Math.hypot(t.x - c.at.x, t.z - c.at.z)).toBeGreaterThanOrEqual(c.radius);
  });
});

describe('saves', () => {
  const current: SaveData = { version: SAVE_VERSION, region: 'glade', position: { x: 1, y: 2, z: 3 }, yaw: 0, health: 3, maxHealth: 4, flags: ['met-keeper'], playTime: 10, lantern: { carried: true, socket: null, x: 1, z: 3 } };
  it('migrates a v1 save (quarter units, no lantern) forward', () => {
    const v1 = { version: 1, region: 'glade', position: { x: 0, y: 0, z: 0 }, yaw: 0, health: 12, maxHealth: 16, flags: ['met-keeper'], playTime: 5 };
    const s = migrate(v1);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.health).toBe(3);
    expect(s.maxHealth).toBe(4);
    expect(s.lantern.carried).toBe(false);
  });
  it('migrates a v2 save (whole units) to shield quarters', () => {
    const s = migrate({ ...current, version: 2, health: 2, maxHealth: 3 });
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.maxHealth).toBe(4);
    expect(s.health).toBe(3);
  });
  it('migrates a v3 save: the friend NPC flag becomes the keeper flag', () => {
    const s = migrate({ ...current, version: 3, flags: ['met-pell', 'briars-cleared', 'has-lantern-permission', 'met-keeper'] });
    expect(s.version).toBe(4);
    expect(s.flags).toEqual(['met-keeper', 'briars-cleared']);
    expect(migrate({ ...current, version: 3, flags: null }).flags).toEqual([]);
  });
  it('refuses saves from a newer build rather than corrupting them', () => {
    expect(() => migrate({ ...current, version: SAVE_VERSION + 1 })).toThrow(/newer/);
  });
  it('keeps an unreadable save aside instead of deleting it', () => {
    const store = new Map<string, string>([['kept-wood.save', '{nonsense']]);
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(readSave(s)).toBeNull();
    expect([...store.keys()].some((k) => k.startsWith('kept-wood.save.unreadable'))).toBe(true);
  });
  it('rejects a save that parses but lacks fields, so it is kept aside and the game starts fresh', () => {
    expect(() => migrate({ version: SAVE_VERSION })).toThrow(/flags/);
    expect(() => migrate({ ...current, flags: 'met-keeper' })).toThrow(/flags/);
    expect(() => migrate({ ...current, position: null })).toThrow(/position/);
    expect(() => migrate({ ...current, health: 'three' })).toThrow(/health/);
    expect(() => migrate({ ...current, yaw: NaN })).toThrow(/yaw/);
    expect(() => migrate({ ...current, lantern: undefined })).toThrow(/lantern/);
    // An old save that is missing fields fails after migrating, too.
    expect(() => migrate({ version: 1 })).toThrow(/bad fields/);
    const store = new Map<string, string>([['kept-wood.save', JSON.stringify({ version: SAVE_VERSION })]]);
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(readSave(s)).toBeNull();
    expect([...store.keys()].some((k) => k.startsWith('kept-wood.save.unreadable'))).toBe(true);
  });
  it('an unplaced lantern (NaN, written as null by JSON) survives a round trip', () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    writeSave(s, { ...current, lantern: { carried: false, socket: null, x: NaN, z: NaN } });
    const back = readSave(s);
    expect(back?.lantern.carried).toBe(false);
    expect(Number.isNaN(back?.lantern.x)).toBe(true);
    expect(migrate({ version: 1, region: 'glade', position: { x: 0, y: 0, z: 0 }, yaw: 0, health: 12, maxHealth: 16, flags: [], playTime: 0 }).lantern.x).toBeNaN();
  });
  it('still starts when the save is unreadable and storage refuses the backup', () => {
    const s = {
      getItem: () => '{"version":4}',
      setItem: () => { throw new Error('QuotaExceededError'); },
    };
    expect(readSave(s)).toBeNull();
  });
  it('round-trips', () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    writeSave(s, current);
    expect(readSave(s)).toEqual(current);
  });
});

describe('the dim ring puzzle geometry', () => {
  const p = glade.puzzle;
  const covered = (socket: string) => {
    const at = p.sockets.find((s) => s.id === socket)!.at;
    return discInCylinderShadow(at, p.stone.at, p.stone.radius, p.seal.at, p.seal.radius);
  };
  it('has exactly one socket that shadows the seal', () => {
    expect(p.sockets.filter((s) => covered(s.id)).map((s) => s.id)).toEqual(['socket-west']);
  });
  it('needs the disc wholly inside the wedge', () => {
    expect(discInCylinderShadow({ x: 0, z: 0 }, { x: 5, z: 0 }, 1, { x: 12, z: 0 }, 0.5)).toBe(true);
    expect(discInCylinderShadow({ x: 0, z: 0 }, { x: 5, z: 0 }, 1, { x: 12, z: 2.6 }, 0.5)).toBe(false);
    expect(discInCylinderShadow({ x: 0, z: 0 }, { x: 5, z: 0 }, 1, { x: 3, z: 0 }, 0.5)).toBe(false); // in front
  });
});

describe('story', () => {
  const keeper = Dialogue.parse(json('dialogue/keeper.json'));
  it('chooses the keeper branch from flags', () => {
    expect(chooseBranch(keeper, new Flags(), new Set())!.id).toBe('first-light');
    expect(chooseBranch(keeper, new Flags(['met-keeper']), new Set())!.id).toBe('brambles');
    expect(chooseBranch(keeper, new Flags(['met-keeper', 'briars-cleared']), new Set())!.id).toBe('dim-ring');
    expect(chooseBranch(keeper, new Flags(['met-keeper', 'seal-opened']), new Set())!.id).toBe('after-seal');
  });
  it('reveals text, completes on a press, then advances', () => {
    let ended = false;
    const c = new Conversation([{ speaker: 'keeper', text: 'abc' }, { speaker: 'keeper', text: 'de' }], () => { ended = true; });
    expect(c.advance()).toBe(true); // completes the reveal
    expect(c.advance()).toBe(true); // next line
    expect(c.index).toBe(1);
    c.advance(); expect(c.advance()).toBe(false);
    expect(ended).toBe(true);
  });
  it('a skipped cutscene leaves the same flags as a watched one', () => {
    const def = Cutscene.parse(json('cutscenes/proving-ground-end.json'));
    const run = (skip: boolean) => {
      const flags = new Flags();
      const sink = { camera() {}, say() {}, fade() {}, title() {}, flag: (f: string) => void flags.add(f) };
      const p = new CutscenePlayer(def, sink);
      if (skip) p.skip();
      for (let i = 0; i < 6000 && !p.done; i++) p.tick(1 / 60);
      return flags.list();
    };
    expect(run(true)).toEqual(run(false));
    expect(run(true)).toContain('slice-complete');
  });
});

describe('content validation', () => {
  const raw = () => ({ regions: all('regions'), dialogue: all('dialogue'), cutscenes: all('cutscenes'), speakers: json('speakers.json') });
  it('accepts the shipped content', () => {
    expect(validateContent(raw())).toEqual([]);
  });
  it('catches a condition on a flag nothing sets', () => {
    const r = raw();
    r.dialogue[0].branches[0].when = { 'mispelled-flag': true };
    expect(validateContent(r).join('\n')).toMatch(/mispelled-flag/);
  });
  it('catches a missing dialogue reference', () => {
    const r = raw();
    r.regions[0].npcs[0].dialogue = 'nobody';
    expect(validateContent(r).join('\n')).toMatch(/missing dialogue nobody/);
  });
});

describe('the health shield', () => {
  const count = (svg: string, cls: string) => svg.split(`class="${cls}"`).length - 1;
  it('draws whole and cracked quarters by shape, not only colour', () => {
    const svg = shieldSvg(2, 4);
    expect(count(svg, 'q whole')).toBe(2);
    expect(count(svg, 'q lost')).toBe(2);
    expect(count(svg, 'crack')).toBe(2);
    expect(count(svg, 'ward')).toBe(0);
    expect(count(shieldSvg(4, 4, true), 'ward')).toBe(1);
  });
  it('a ward absorbs exactly one blow', () => {
    const noop = () => {};
    const p = new Player({ swing: noop, hitWindow: noop, dodged: noop, hurt: noop, blocked: noop, warded: noop, down: noop });
    p.ward = true;
    expect(p.receiveHit(0, 1, 1)).toBe('blocked');
    expect(p.health).toBe(4);
    expect(p.ward).toBe(false);
    p.invuln = 0;
    expect(p.receiveHit(0, 1, 1)).toBe('hurt');
    expect(p.health).toBe(3);
  });
});

describe('save robustness', () => {
  it('never produces NaN health from malformed old saves', () => {
    const s = migrate({ version: 2, region: 'glade', position: { x: 0, y: 0, z: 0 }, yaw: 0, health: 'x', maxHealth: null, flags: [], playTime: 0, lantern: { carried: false, socket: null, x: 0, z: 0 } });
    expect(Number.isFinite(s.health)).toBe(true);
    expect(s.maxHealth).toBe(4);
  });
});

describe('hitstop', () => {
  const target = { x: 0, z: 1.5, receiveHit: () => 'hurt' as const };
  const noop = () => {};
  it('holds a briar in place and in time, then lets it go', () => {
    const b = new Briar('b', 0, 0, { telegraph: noop, lunge: noop, hurt: noop, died: noop });
    b.update(1 / 60, target, () => false, noop);
    expect(b.state).toBe('approach');
    const t0 = b.stateTime, x0 = b.x, z0 = b.z;
    b.hitstop = HITSTOP.hit;
    let held = 0;
    while (b.hitstop > 0) { b.update(1 / 60, target, () => false, noop); held++; }
    expect(held).toBe(Math.ceil(HITSTOP.hit * 60));
    expect([b.stateTime, b.x, b.z]).toEqual([t0, x0, z0]);
    b.update(1 / 60, target, () => false, noop);
    expect(b.stateTime).toBeGreaterThan(t0);
  });
  it("holds the player's swing and keeps presses made during the hold, but a blow still lands", () => {
    const noop2 = () => {};
    const p = new Player({ swing: noop2, hitWindow: noop2, dodged: noop2, hurt: noop2, blocked: noop2, warded: noop2, down: noop2 });
    const none = { attack: false, dodge: false, interact: false, guard: false, target: false, pause: false, skip: false };
    const frame = (pressed: Partial<typeof none> = {}) => ({ move: { x: 0, y: 0 }, look: { yaw: 0, pitch: 0 }, held: { ...none }, pressed: { ...none, ...pressed } });
    p.update(1 / 60, frame({ attack: true }), 0, false);
    p.update(1 / 60, frame(), 0, false);
    expect(p.state).toBe('attack');
    const t0 = p.stateTime;
    p.update(1 / 60, frame({ dodge: true }), 0, true);
    p.update(1 / 60, frame(), 0, true);
    expect([p.state, p.stateTime]).toEqual(['attack', t0]);
    // Released: the swing resumes where it was, and the dodge pressed during the hold fires after the active window.
    for (let i = 0; i < 30 && p.state === 'attack'; i++) p.update(1 / 60, frame(), 0, false);
    expect(p.state).toBe('dodge');
  });
  it('a bystander briar whose lunge reaches a held player lands it: the hold neither erases nor swallows it', () => {
    const noop2 = () => {};
    const p = new Player({ swing: noop2, hitWindow: noop2, dodged: noop2, hurt: noop2, blocked: noop2, warded: noop2, down: noop2 });
    const none = { attack: false, dodge: false, interact: false, guard: false, target: false, pause: false, skip: false };
    const frame = (pressed: Partial<typeof none> = {}) => ({ move: { x: 0, y: 0 }, look: { yaw: 0, pitch: 0 }, held: { ...none }, pressed: { ...none, ...pressed } });
    p.update(1 / 60, frame({ attack: true }), 0, false);
    p.update(1 / 60, frame(), 0, true);
    expect(p.isInvulnerable()).toBe(false);
    expect(p.receiveHit(0, 1, 1)).toBe('hurt');
    expect([p.state, p.health]).toEqual(['hurt', 3]);
  });
  it('a guard raised during a hold blocks, and its parry clock runs through the hold', () => {
    const noop2 = () => {};
    const p = new Player({ swing: noop2, hitWindow: noop2, dodged: noop2, hurt: noop2, blocked: noop2, warded: noop2, down: noop2 });
    const none = { attack: false, dodge: false, interact: false, guard: false, target: false, pause: false, skip: false };
    const guard = { move: { x: 0, y: 0 }, look: { yaw: 0, pitch: 0 }, held: { ...none, guard: true }, pressed: { ...none } };
    for (let i = 0; i < 60; i++) p.update(1 / 60, guard, 0, true);
    expect(p.guardHeldFor).toBeGreaterThan(TUNING.parryWindow);
    expect(p.receiveHit(0, 1, 1)).toBe('blocked');
  });
  describe('parry re-arm (#75)', () => {
    const noop3 = () => {};
    const none = { attack: false, dodge: false, interact: false, guard: false, target: false, pause: false, skip: false };
    const frame = (guard: boolean, pressed: Partial<typeof none> = {}) => ({ move: { x: 0, y: 0 }, look: { yaw: 0, pitch: 0 }, held: { ...none, guard }, pressed: { ...none, ...pressed } });
    const fresh = () => new Player({ swing: noop3, hitWindow: noop3, dodged: noop3, hurt: noop3, blocked: noop3, warded: noop3, down: noop3 });
    const run = (p: Player, guard: boolean, ticks: number) => { for (let i = 0; i < ticks; i++) p.update(1 / 60, frame(guard), 0, false); };
    it('a raise soon after a release only blocks; one after a rest parries', () => {
      const p = fresh();
      run(p, true, 5); run(p, false, 5); run(p, true, 2);
      expect(p.receiveHit(0, 1, 1)).toBe('blocked');
      const q = fresh();
      run(q, true, 5); run(q, false, Math.ceil(TUNING.parryRearm * 60)); run(q, true, 2);
      expect(q.receiveHit(0, 1, 1)).toBe('parried');
    });
    it('mashing guard at six presses a second only ever blocks after the first raise', () => {
      // Five ticks down, five up: before #75 every raise reopened the window. Try a hit on each raise.
      for (let presses = 1; presses <= 8; presses++) {
        const p = fresh();
        run(p, true, 5); run(p, false, 5);
        for (let k = 1; k < presses; k++) { run(p, true, 5); run(p, false, 5); }
        run(p, true, 2);
        expect(p.receiveHit(0, 1, 1), `raise ${presses + 1}`).toBe('blocked');
      }
    });
    it('a guard held through a dodge comes back up blocking, not parrying, and not reported early', () => {
      const seen: boolean[] = [];
      const p = new Player({ swing: noop3, hitWindow: noop3, dodged: noop3, hurt: noop3, blocked: (_parry: boolean, early: boolean) => { seen.push(early); }, warded: noop3, down: noop3 });
      run(p, false, 30);
      run(p, true, 20); // a rested raise, its window long spent
      p.update(1 / 60, frame(true, { dodge: true }), 0, false);
      expect(p.state).toBe('dodge');
      for (let i = 0; i < 120 && p.state !== 'move'; i++) p.update(1 / 60, frame(true), 0, false);
      expect(p.state).toBe('move');
      run(p, true, 2);
      expect(p.guarding).toBe(true);
      expect(p.receiveHit(0, 1, 1)).toBe('blocked');
      // The key was never let go: no lockout happened, so the dull cue must not play (#75).
      expect(seen).toEqual([false]);
    });
    it('a rested press made during a dodge parries once the guard comes up', () => {
      const p = fresh();
      run(p, false, 30);
      p.update(1 / 60, frame(false, { dodge: true }), 0, false);
      expect(p.state).toBe('dodge');
      for (let i = 0; i < 120 && p.state !== 'move'; i++) p.update(1 / 60, frame(i > 10), 0, false);
      run(p, true, 2);
      expect(p.receiveHit(0, 1, 1)).toBe('parried');
    });
    it('a locked-out press says so: its block is reported early, a late one is not', () => {
      const seen: boolean[] = [];
      const p = new Player({ swing: noop3, hitWindow: noop3, dodged: noop3, hurt: noop3, blocked: (_parry: boolean, early: boolean) => { seen.push(early); }, warded: noop3, down: noop3 });
      run(p, true, 5); run(p, false, 5); run(p, true, 2);
      expect(p.parryArmed).toBe(false);
      expect(p.receiveHit(0, 1, 1)).toBe('blocked');
      // The rig shows it too, not only the sound: a locked-out block jolts as `jarred` (#75).
      expect(p.lastHit.kind).toBe('jarred');
      run(p, true, 40);
      expect(p.receiveHit(0, 1, 1)).toBe('blocked');
      expect(p.lastHit.kind).toBe('blocked');
      expect(seen).toEqual([true, false]);
    });
    it('mashing straight after a landed parry: the free re-arm buys one press, then the cadence holds', () => {
      // A parry re-arms the next press with no rest (a second briar's lunge). Mashing at 5/5 from
      // there spends that press on the first raise, and the next blow, whichever raise it meets,
      // only blocks (#75). A parry that lands re-arms again, by design, so blows land on
      // raises after the first only.
      for (let idle = 1; idle <= 8; idle++) {
        const p = fresh();
        run(p, false, 30); run(p, true, 2);
        expect(p.receiveHit(0, 1, 1)).toBe('parried');
        run(p, true, 3); run(p, false, 5);
        for (let k = 0; k < idle; k++) { run(p, true, 5); run(p, false, 5); }
        run(p, true, 2);
        expect(p.receiveHit(0, 1, 1), `after ${idle} idle raises`).toBe('blocked');
      }
    });
    it('one press cannot parry twice: a same-tick guard that parries under a starting dodge spends the press', () => {
      const p = fresh();
      run(p, false, 30);
      p.update(1 / 60, frame(true, { dodge: true }), 0, false);
      expect(p.state).toBe('dodge');
      // Briars update before the player: a lunge can land while the same-tick guard is still up.
      expect(p.receiveHit(0, 1, 1)).toBe('parried');
      for (let i = 0; i < 120 && p.state !== 'move'; i++) p.update(1 / 60, frame(true), 0, false);
      run(p, true, 2);
      expect(p.receiveHit(0, 1, 1)).toBe('blocked');
    });
    it('a guard pressed on the same tick as a dodge keeps its window for when it comes back up', () => {
      const p = fresh();
      run(p, false, 30);
      p.update(1 / 60, frame(true, { dodge: true }), 0, false);
      expect(p.state).toBe('dodge');
      for (let i = 0; i < 120 && p.state !== 'move'; i++) p.update(1 / 60, frame(true), 0, false);
      run(p, true, 2);
      expect(p.receiveHit(0, 1, 1)).toBe('parried');
    });
    it('a 3-tick release is not rest: the next press only blocks', () => {
      // That a pause is not rest either (Game does not tick the player while paused) is checked end
      // to end by the paused mash playtest (slice.spec.ts, "15 ticks released, 10 held, paused
      // between"), which holds the pause for 25 ticks, longer than the re-arm, with real Esc presses.
      const p = fresh();
      run(p, true, 5); run(p, false, 3);
      run(p, true, 2);
      expect(p.receiveHit(0, 1, 1)).toBe('blocked');
    });
    it('the best blind mash (18 ticks rested, 10 held) parries under 40% of blows at random times', () => {
      // A lunge at each phase of the cadence, after it has settled. Pinned so a tuning change that
      // makes blind mashing pay again fails here (#75: before it, a 1-tick mash parried ~91%).
      const rest = Math.ceil(TUNING.parryRearm * 60), held = 10, period = rest + held;
      const tally = { parried: 0, blocked: 0, hurt: 0, ignored: 0 };
      for (let phase = 0; phase < period; phase++) {
        const p = fresh();
        for (let c = 0; c < 3; c++) { run(p, false, rest); run(p, true, held); }
        for (let t = 0; t < phase; t++) p.update(1 / 60, frame(t >= rest), 0, false);
        tally[p.receiveHit(0, 1, 0)]++;
      }
      const parryRate = tally.parried / period;
      expect(parryRate).toBeGreaterThan(0.2);
      expect(parryRate).toBeLessThan(0.4);
      expect(tally.blocked).toBe(0);
    });
    it('no blind mash cadence parries 40% of blows (rest 1-30 x hold 1-20 ticks)', () => {
      // Without the lockout a 1-tick mash parried ~91%, so this fails if the lockout goes (#75).
      let best = 0, at = '';
      for (let rest = 1; rest <= 30; rest++) for (let held = 1; held <= 20; held++) {
        const period = rest + held;
        let parried = 0;
        for (let phase = 0; phase < period; phase++) {
          const p = fresh();
          for (let c = 0; c < 3; c++) { run(p, false, rest); run(p, true, held); }
          for (let t = 0; t < phase; t++) p.update(1 / 60, frame(t >= rest), 0, false);
          if (p.receiveHit(0, 1, 0) === 'parried') parried++;
        }
        if (parried / period > best) { best = parried / period; at = `${rest}/${held}`; }
      }
      expect(best, `best cadence ${at}`).toBeLessThan(0.4);
    });
    it('rest of the re-arm time to the tick arms, one tick less does not', () => {
      const ticks = Math.ceil(TUNING.parryRearm * 60);
      const p = fresh();
      run(p, true, 5); run(p, false, ticks); run(p, true, 2);
      expect(p.receiveHit(0, 1, 1)).toBe('parried');
      const q = fresh();
      run(q, true, 5); run(q, false, ticks - 1); run(q, true, 2);
      expect(q.receiveHit(0, 1, 1)).toBe('blocked');
    });
    it('after a blocked lunge the next one is far enough off to rest and parry it', () => {
      // A blocked briar holds the attack token through its recovery; the next lunge needs a full
      // telegraph. Let go at the block, press just inside the parry window of the next lunge: the
      // rest must cover the re-arm time with room to spare (#75).
      const nextHit = BRIAR.recover + BRIAR.telegraph;
      expect(nextHit - TUNING.parryWindow - TUNING.parryRearm).toBeGreaterThan(0.5);
      // Striking the blocker in its recovery frees the token early; the telegraph alone still covers it.
      expect(BRIAR.telegraph - TUNING.parryWindow).toBeGreaterThanOrEqual(TUNING.parryRearm);
    });
    it('reading the telegraph parries the lunge after a block or a hit, at any spacing the briar allows', () => {
      // Backs GAME_DESIGN.md's "a read telegraph parries every one" where the re-arm rest matters:
      // the lunge before was blocked (guard pressed long before it, held through) or landed (guard
      // down), not parried, so the read press needs a real rest. Each chain of six alternates that
      // lunge with a read one. Gaps run from one telegraph (another briar may wind up the moment
      // the blocker's token frees) to recover + telegraph, an upper bound past which a longer gap
      // only adds rest (the same briar's real cycle, with its approach, is longer still); after a
      // landed hit they start past the invulnerability, inside which a blow is ignored. The reader
      // lets go at each blow and presses `lead` ticks before the next, at every lead inside the
      // window. Every blow comes from straight ahead, so this says nothing about the guard arc.
      const maxGap = Math.ceil((BRIAR.recover + BRIAR.telegraph) * 60);
      const maxLead = Math.floor(TUNING.parryWindow * 60);
      const early = maxLead + 5; // pressed this long before the blow: past the window, so it blocks
      for (const before of ['blocked', 'hurt'] as const) {
        const minGap = before === 'blocked' ? Math.ceil(BRIAR.telegraph * 60) : Math.ceil(TUNING.hurt.invuln * 60) + 1;
        for (let gap = minGap; gap <= maxGap; gap++) for (let lead = 1; lead <= maxLead; lead++) {
          const p = fresh();
          run(p, false, 30);
          for (let pair = 0; pair < 3; pair++) {
            const at = `${before}, gap ${gap}, lead ${lead}, pair ${pair + 1}`;
            if (before === 'blocked') { run(p, false, gap - early); run(p, true, early); }
            else run(p, false, gap);
            expect(p.receiveHit(0, 1, 0), at).toBe(before);
            run(p, false, gap - lead); run(p, true, lead);
            expect(p.receiveHit(0, 1, 0), at).toBe('parried');
          }
        }
      }
    });
    it('a parry that lands re-arms at once, so a second lunge can be parried', () => {
      const p = fresh();
      run(p, true, 3);
      expect(p.receiveHit(0, 1, 1)).toBe('parried');
      run(p, false, 3); run(p, true, 2);
      expect(p.receiveHit(0, 1, 1)).toBe('parried');
    });
  });
});

describe('touch stick', () => {
  it('is zero inside the dead zone, full at the rim, forward is up the screen', () => {
    const o = { x: 100, y: 300 };
    expect(stickVector(o, { x: 103, y: 300 })).toMatchObject({ x: 0, y: 0 });
    const up = stickVector(o, { x: 100, y: 300 - STICK_RADIUS });
    expect(up.x).toBeCloseTo(0);
    expect(up.y).toBeCloseTo(1);
    const half = stickVector(o, { x: 100 + STICK_RADIUS / 2, y: 300 });
    expect(half.x).toBeGreaterThan(0.3);
    expect(half.x).toBeLessThan(0.5);
  });
  it('drags its base along when the thumb slides past the rim, and never exceeds length 1', () => {
    const v = stickVector({ x: 100, y: 300 }, { x: 100 + 3 * STICK_RADIUS, y: 300 });
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
    expect(v.origin).toEqual({ x: 100 + 2 * STICK_RADIUS, y: 300 });
  });
});

describe('input folds touch into the per-tick frame', () => {
  // Input listens on window and its target; in node both are inert stand-ins.
  const inert = { addEventListener() {} };
  beforeAll(() => { vi.stubGlobal('window', inert); });
  afterAll(() => vi.unstubAllGlobals());
  const make = () => new Input(inert as unknown as HTMLElement);
  const dt = 1 / 60;

  it('a touch button pressed and released between two ticks still counts once', () => {
    const input = make();
    input.touchButton('attack', true);
    input.touchButton('attack', false);
    const f = input.sample(dt);
    expect(f.pressed.attack).toBe(true);
    expect(f.held.attack).toBe(false);
    expect(input.sample(dt).pressed.attack).toBe(false);
  });
  it('a held touch button is held every tick but pressed only on the first', () => {
    const input = make();
    input.touchButton('guard', true);
    expect(input.sample(dt)).toMatchObject({ held: { guard: true }, pressed: { guard: true } });
    expect(input.sample(dt)).toMatchObject({ held: { guard: true }, pressed: { guard: false } });
    input.touchButton('guard', false);
    expect(input.sample(dt).held.guard).toBe(false);
  });
  it('a drag turns the camera once, and a tap is reported once', () => {
    const input = make();
    input.touch.drag.x = 100;
    input.touch.tap = true;
    const f = input.sample(dt);
    expect(f.look.yaw).toBeCloseTo(0.45); // 100 px at 0.0045 rad/px: a half-width drag on an 844 px phone is about 109°
    expect(f.tap).toBe(true);
    const g2 = input.sample(dt);
    expect(g2.look.yaw).toBe(0);
    expect(g2.tap).toBe(false);
  });
  it('the stick and a held button work together', () => {
    const input = make();
    input.touch.move.x = 0;
    input.touch.move.y = 1;
    input.touchButton('guard', true);
    const f = input.sample(dt);
    expect(f.move).toEqual({ x: 0, y: 1 });
    expect(f.held.guard).toBe(true);
  });
});
