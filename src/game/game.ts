/**
 * The game: owns the simulation (fixed ticks) and its presentation (rendered frames) for one
 * region. Systems are small modules (player, briar, camera, story, shadow-geometry); this file
 * wires them to content and to each other, and exposes a JSON snapshot for tests and tools.
 *
 * Simulation order per tick: input -> mode (title / play / dialogue / cutscene / paused) ->
 * player -> physics -> enemies -> interactions and puzzle -> flags and saving.
 */
import * as THREE from 'three';
import { Audio, type Cue } from '../audio/audio';
import type { Content } from '../content/load';
import type { RegionDef } from '../content/schema';
import { Input, type InputFrame } from '../engine/input';
import { TouchControls } from '../ui/touch';
import { Loop, TICK } from '../engine/loop';
import { Physics } from '../engine/physics';
import { LOOK, PlayerFigure } from '../render/player-figure';
import { poseFor } from '../render/rig-clips';
import { makeBriar, makeChild, KEEPER_LOOK, KEEPER_SCALE, PLAYER_LOOK, type BriarRig, type ChildRig } from '../render/figures';
import { PALETTE } from '../render/palette';
import { makeStage, type Stage } from '../render/stage';
import { DEFAULT_OPTIONS, Hud, type Options } from '../ui/hud';
import { buildWorld, type BuiltWorld } from '../world/build';
import { Briar, BRIAR, HITSTOP } from './briar';
import { ThirdPersonCamera } from './camera';
import { Player, TUNING } from './player';
import { readSave, SAVE_VERSION, writeSave, clearSave, type SaveData } from './save';
import { discInCylinderShadow } from './shadow-geometry';
import { chooseBranch, Conversation, CutscenePlayer, Flags } from './story';

export type Mode = 'title' | 'play' | 'dialogue' | 'cutscene' | 'paused' | 'ended';

export interface GameOptions {
  canvas: HTMLCanvasElement;
  overlay: HTMLElement;
  content: Content;
  manual: boolean;         // test harness drives time
  storage: Storage | null; // null: never read or write saves
  quality: 'high' | 'low';
  /**
   * Play the player on the shared rig (#147). Off by default: the procedural figure stays the
   * player's look until a carved-toy body exists for the rig (#33, #149). `?rig=1` turns it on.
   */
  rigFigure?: boolean;
}

export interface GameEvent { tick: number; type: string; data?: Record<string, unknown> }

const LOCK_RANGE = 14;
const INTERACT_RANGE = 2.3;
const SEAL_TIME = 1.0;     // seconds the seal must stay covered by shadow before it opens
const AUTOSAVE_EVERY = 30; // seconds of play
/** The keeper's eyes above the ground, metres: the child figure's head centre (1.3) at KEEPER_SCALE. */
const KEEPER_EYE = 1.3 * KEEPER_SCALE;
const _look = new THREE.Vector3();

export class Game {
  readonly loop: Loop;
  readonly input: Input;
  readonly touch: TouchControls;
  readonly stage: Stage;
  readonly physics: Physics;
  readonly world: BuiltWorld;
  readonly region: RegionDef;
  readonly player: Player;
  readonly flags = new Flags();
  readonly hud: Hud;
  readonly audio = new Audio();
  readonly events: GameEvent[] = [];
  mode: Mode = 'title';
  options: Options = { ...DEFAULT_OPTIONS };
  /** The options the player has set themselves; the only ones saved. */
  private chosen: Partial<Options> = {};

  private cam: ThirdPersonCamera;
  private rig: ChildRig;
  /** The player on the shared rig; the procedural figure stands in until it loads. */
  readonly figure = new PlayerFigure();
  /** Settles once the rig has loaded or failed, or at once when it is off (tests wait on it; play never does). */
  readonly figureLoaded: Promise<void>;
  private keeper: { def: RegionDef['npcs'][number]; rig: ChildRig };
  private briars: { b: Briar; rig: BriarRig }[] = [];
  private attackToken: Briar | null = null;
  private lockTarget: Briar | null = null;
  /** Seconds the player is held in hitstop (briars carry their own). */
  private hitstop = 0;
  /** The briar whose update is running, so a parry can freeze the one it caught. */
  private ticking: Briar | null = null;
  private conversation: Conversation | null = null;
  private heard = new Set<string>();
  private cutscene: CutscenePlayer | null = null;
  private cutsceneCam = { from: new THREE.Vector3(), to: new THREE.Vector3(), look: new THREE.Vector3(), t: 0 };
  private lantern = { carried: false, socket: null as string | null, x: 0, z: 0 };
  private lanternGroup = new THREE.Group();
  private lanternLight: THREE.PointLight;
  private seal = { coverage: 0, open: false, mesh: new THREE.Group(), glow: null as unknown as THREE.MeshStandardMaterial, hole: null as unknown as THREE.Mesh };
  private socketMeshes = new Map<string, THREE.Mesh>();
  private prevPos = new THREE.Vector3();
  private renderPos = new THREE.Vector3();
  private elapsed = 0;          // render time, seconds
  private playTime = 0;         // simulation time in play, seconds
  private lastSave = 0;
  private downTimer = 0;
  private prompt: string | null = null;
  /** What the interaction in reach does, without a key ("Take the lantern"); the touch button's label. */
  private promptLabel: string | null = null;
  /** Whether the interaction in reach can be used now (not mid-roll, -strike or -stagger). */
  private promptReady = false;

  constructor(private opts: GameOptions) {
    const region = Object.values(opts.content.regions)[0];
    this.region = region;
    this.stage = makeStage({ canvas: opts.canvas, shadowMapSize: opts.quality === 'low' ? 1024 : 2048, pixelRatioCap: opts.quality === 'low' ? 1 : 2 });
    this.physics = new Physics();
    this.world = buildWorld(region, this.physics);
    this.stage.scene.add(this.world.group);
    this.input = new Input(opts.canvas);
    this.hud = new Hud(opts.overlay);
    this.touch = new TouchControls(this.hud.root, opts.canvas, this.input, () => this.mode === 'title', () => this.audio.unlock());
    this.cam = new ThirdPersonCamera(this.stage.camera, this.physics, this.world.terrain);

    this.player = new Player({
      swing: (step) => { this.cue('swing'); this.log('swing', { step }); },
      hitWindow: (_step, reach, arc) => this.resolveSwing(reach, arc),
      dodged: () => { this.cue('dodge'); this.log('dodge'); },
      // A blow that lands ends the player's own hold: it is never erased by it, nor delayed.
      hurt: () => { this.hitstop = 0; this.cue('hurt'); this.shake(0.8); this.log('player-hurt', { health: this.player.health }); },
      blocked: (parry, early) => { this.hitstop = 0; this.cue(parry ? 'parry' : early ? 'block-early' : 'block'); this.shake(parry ? 0.3 : 0.5); this.log(parry ? 'parry' : 'block', early ? { early } : undefined); if (parry) this.holdContact(HITSTOP.parry, this.ticking ? [this.ticking] : []); },
      warded: () => { this.hitstop = 0; this.cue('block'); this.shake(0.5); this.log('ward-broke'); },
      down: () => { this.log('player-down'); this.downTimer = 0; },
    });

    this.rig = makeChild(PLAYER_LOOK);
    this.rig.root.add(this.figure.root);
    this.figure.ground = (x, z) => this.world.terrain.heightAt(x, z);
    this.stage.scene.add(this.rig.root);

    const keeperDef = region.npcs[0];
    const keeperRig = makeChild(KEEPER_LOOK);
    keeperRig.root.position.set(keeperDef.at.x, this.world.terrain.heightAt(keeperDef.at.x, keeperDef.at.z), keeperDef.at.z);
    keeperRig.root.rotation.y = keeperDef.yaw;
    keeperRig.root.scale.setScalar(KEEPER_SCALE);
    this.stage.scene.add(keeperRig.root);
    this.physics.addCylinder({ x: keeperDef.at.x, y: keeperRig.root.position.y + 1.0, z: keeperDef.at.z }, 1.0, 0.55);   // the scaled coat hem
    this.keeper = { def: keeperDef, rig: keeperRig };

    this.lanternLight = new THREE.PointLight(PALETTE.lanternLight, 9, 15, 1.6);
    this.lanternLight.shadow.mapSize.set(512, 512);
    this.lanternLight.shadow.bias = -0.004;
    this.buildPuzzle();
    this.spawnEncounters();
    this.resetPlayer();

    this.loop = new Loop({ tick: (dt) => this.tick(dt), render: (_a, fdt) => this.render(fdt) }, opts.manual);
    if (opts.storage) {
      const save = readSave(opts.storage);
      if (save) this.applySave(save);
    }
    this.hud.setCard('The proving ground');
    this.render(0, true);
    this.figureLoaded = opts.rigFigure ? this.figure.load(document.baseURI) : Promise.resolve();
  }

  // ---------- setup ----------

  private buildPuzzle(): void {
    const p = this.region.puzzle, h = this.world.terrain.heightAt.bind(this.world.terrain);
    const mat = (c: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true, ...extra });
    // The standing stone, old and carved.
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(p.stone.radius * 0.75, p.stone.radius, p.stone.height, 6), mat(PALETTE.stone));
    stone.position.set(p.stone.at.x, h(p.stone.at.x, p.stone.at.z) + p.stone.height / 2 - 0.1, p.stone.at.z);
    stone.castShadow = stone.receiveShadow = true;
    this.stage.scene.add(stone);
    this.physics.addCylinder({ x: p.stone.at.x, y: stone.position.y, z: p.stone.at.z }, p.stone.height / 2, p.stone.radius);

    for (const s of p.sockets) {
      // A squat worn plinth with a cup worn into it where lanterns have stood.
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.22, 7), mat(PALETTE.stone));
      ring.position.set(s.at.x, h(s.at.x, s.at.z) + 0.08, s.at.z);
      ring.castShadow = true;
      const cup = new THREE.Mesh(new THREE.CircleGeometry(0.2, 7).rotateX(-Math.PI / 2), mat(PALETTE.rockDark));
      cup.position.y = 0.112;
      ring.add(cup);
      ring.receiveShadow = true;
      this.stage.scene.add(ring);
      this.socketMeshes.set(s.id, ring);
    }

    // The seal: a disc of stone with runes that wake as shadow covers them.
    const sy = h(p.seal.at.x, p.seal.at.z);
    this.seal.glow = mat(PALETTE.stoneCarve, { emissive: PALETTE.stoneCarve, emissiveIntensity: 0 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(p.seal.radius, p.seal.radius * 1.05, 0.22, 10), mat(PALETTE.stone));
    disc.receiveShadow = true;
    const runes = new THREE.Mesh(new THREE.TorusGeometry(p.seal.radius * 0.7, 0.05, 4, 10).rotateX(Math.PI / 2), this.seal.glow);
    runes.position.y = 0.12;
    const mark = new THREE.Mesh(new THREE.CircleGeometry(0.22, 6).rotateX(-Math.PI / 2), this.seal.glow);
    mark.position.y = 0.121;
    this.seal.mesh.add(disc, runes, mark);
    this.seal.mesh.position.set(p.seal.at.x, sy + 0.04, p.seal.at.z);
    this.stage.scene.add(this.seal.mesh);
    this.seal.hole = new THREE.Mesh(new THREE.CircleGeometry(p.seal.radius * 0.95, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05060a }));
    this.seal.hole.position.set(p.seal.at.x, sy + 0.02, p.seal.at.z);
    this.seal.hole.visible = false;
    this.stage.scene.add(this.seal.hole);

    // The keeper's lantern.
    const frame = mat(PALETTE.woodDark);
    const lb = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.06, 6), frame);
    const lt = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.12, 6), frame);
    lt.position.y = 0.32;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 6), new THREE.MeshStandardMaterial({ color: PALETTE.lantern, emissive: PALETTE.lantern, emissiveIntensity: 2.2 }));
    core.position.y = 0.15;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 4, 8, Math.PI), frame);
    handle.position.y = 0.4;
    this.lanternGroup.add(lb, lt, core, handle);
    this.lanternLight.position.y = 0.2;
    this.lanternGroup.add(this.lanternLight);
    this.stage.scene.add(this.lanternGroup);
    this.lantern = { carried: false, socket: null, x: p.lanternStart.x, z: p.lanternStart.z };
  }

  private spawnEncounters(): void {
    for (const r of this.briars) this.stage.scene.remove(r.rig.root);
    this.briars = [];
    for (const enc of this.region.encounters) {
      if (this.flags.has(enc.clearsFlag)) continue;
      enc.enemies.forEach((e, i) => {
        const b = new Briar(e.id, e.at.x, e.at.z, {
          telegraph: (x) => { this.cue('telegraph'); this.log('briar-telegraph', { id: x.id }); },
          lunge: (x) => { this.cue('lunge'); this.log('briar-lunge', { id: x.id }); },
          hurt: (x) => this.log('briar-hurt', { id: x.id, health: x.health }),
          died: (x) => { this.cue('kill'); this.log('briar-died', { id: x.id }); },
        });
        const rig = makeBriar(1000 + i * 77);
        this.stage.scene.add(rig.root);
        this.briars.push({ b, rig });
      });
    }
  }

  private resetPlayer(): void {
    const s = this.region.spawn;
    const y = this.world.terrain.heightAt(s.at.x, s.at.z);
    Object.assign(this.player, { x: s.at.x, y, z: s.at.z, yaw: s.yaw, vx: 0, vz: 0, vy: 0 });
    if (!this.spawned) { this.physics.createCharacter({ x: s.at.x, y: y + 0.05, z: s.at.z }); this.spawned = true; }
    else this.physics.teleportCharacter({ x: s.at.x, y: y + 0.05, z: s.at.z });
    this.cam.yaw = s.yaw;
    this.prevPos.set(this.player.x, this.player.y, this.player.z);
  }
  private spawned = false;

  // ---------- simulation ----------

  private tick(dt: number): void {
    const input = this.input.sample(dt);
    const upright = this.touch.isUpright();
    // Nobody is watching: the wind and music fade under the hint and come back with the view.
    this.audio.hush(upright);
    if (input.pressed.pause && (this.mode === 'play' || this.mode === 'paused')) { this.togglePause(); return; }
    // Turned upright mid-play: stop the world while the player cannot see it (issue #94). A menu,
    // not a hold: turned back, their thumbs are not on the controls yet, so they choose when the
    // fight goes on. A conversation or the ending has no threat, so it simply holds (below).
    if (this.mode === 'play' && upright) { this.togglePause(); return; }
    // A cutscene or a conversation is held still, not paused: it waits under the hint and goes on
    // where it stopped once the phone is on its side again (the ending must not play unseen).
    if ((this.mode === 'cutscene' || this.mode === 'dialogue') && upright) return;
    switch (this.mode) {
      case 'title':
        if (input.pressed.attack || input.pressed.interact || input.pressed.skip || input.pressed.dodge || input.tap) this.startPlay();
        return;
      case 'paused':
      case 'ended':
        return;
      case 'dialogue':
        this.tickDialogue(dt, input);
        break;
      case 'cutscene':
        if (input.pressed.skip || input.pressed.pause || input.tap) this.cutscene?.skip();
        this.cutscene?.tick(dt);
        if (this.cutscene?.done) { this.cutscene = null; this.cam.scripted = false; this.player.rearmGuard(); this.mode = this.flags.has('slice-complete') ? 'ended' : 'play'; }
        return;
      case 'play':
        this.tickPlay(dt, input);
        break;
    }
  }

  private tickPlay(dt: number, input: InputFrame): void {
    this.playTime += dt;
    const frozen = this.hitstop > 0;
    this.hitstop = Math.max(0, this.hitstop - dt);

    this.updateLock(input);
    const p = this.player;
    p.lockTargetYaw = this.lockTarget ? Math.atan2(this.lockTarget.x - p.x, this.lockTarget.z - p.z) : null;
    this.cam.tick(dt, input.look.yaw, input.look.pitch, p.yaw, p.speed, this.lockTarget ? p.lockTargetYaw : null);

    // Briars run on their own clocks: a hitstop holds only the briars in the contact. They tick
    // before the player, so a contact made in either update holds both sides from the next tick
    // and releases them on the same tick (a playtest caught the struck briar resuming one early).
    for (const { b } of this.briars) {
      this.ticking = b;
      b.update(dt, p, () => this.takeToken(b), () => this.releaseToken(b));
      b.x = THREE.MathUtils.clamp(b.x, -60, 60); b.z = THREE.MathUtils.clamp(b.z, -60, 60);
    }
    this.ticking = null;
    this.separateBriars();

    this.prevPos.set(p.x, p.y, p.z);
    const d = p.update(dt, input, this.cam.yaw, frozen);
    if (!frozen) {
      const res = this.physics.moveCharacter({ x: d.dx, y: d.dy, z: d.dz });
      // A soft boundary: the glade's rim is a slope, not a wall, but the world ends past it.
      const r = Math.hypot(res.feet.x, res.feet.z), lim = this.world.terrain.half * 0.8;
      if (r > lim) { res.feet.x *= lim / r; res.feet.z *= lim / r; this.physics.teleportCharacter(res.feet); }
      p.x = res.feet.x; p.y = res.feet.y; p.z = res.feet.z;
      p.grounded = res.grounded;
      if (p.y < this.world.terrain.heightAt(p.x, p.z) - 2) { this.log('fell-through'); this.physics.teleportCharacter({ x: p.x, y: this.world.terrain.heightAt(p.x, p.z) + 0.5, z: p.z }); }
    }
    this.checkEncounters();

    if (p.state === 'down') {
      this.downTimer += dt;
      if (this.downTimer > 1.6) {
        p.revive();
        this.resetPlayer();
        this.lockTarget = null;
        this.hud.showToast('You come round where you started, aching.', this.elapsed);
        this.log('respawn');
      }
    }

    this.tickInteractions(input);
    this.tickPuzzle(dt);
    if (this.flags.has(this.region.exit.requires) && dist2(p, this.region.exit.at) < this.region.exit.radius) this.startCutscene(this.region.exit.cutscene);
    if (this.opts.storage && this.playTime - this.lastSave > AUTOSAVE_EVERY) this.save();
  }

  private updateLock(input: InputFrame): void {
    if (this.lockTarget && (!this.lockTarget.alive || dist2(this.player, this.lockTarget) > LOCK_RANGE * 1.3)) {
      this.lockTarget = this.nearestTarget(null);
      this.log('lock-switch', { id: this.lockTarget?.id ?? null });
    }
    const want = this.options.lockToggle ? input.pressed.target : input.held.target;
    if (this.options.lockToggle) {
      if (want) {
        this.lockTarget = this.lockTarget ? null : this.nearestTarget(null);
        this.log(this.lockTarget ? 'lock-on' : 'lock-off', { id: this.lockTarget?.id ?? null });
      }
    } else if (want && !this.lockTarget) this.lockTarget = this.nearestTarget(null);
    else if (!want && this.lockTarget) this.lockTarget = null;
  }

  private nearestTarget(exclude: Briar | null): Briar | null {
    let best: Briar | null = null, bestScore = Infinity;
    const f = this.player.facing;
    for (const { b } of this.briars) {
      if (!b.alive || b === exclude) continue;
      const dx = b.x - this.player.x, dz = b.z - this.player.z, d = Math.hypot(dx, dz);
      if (d > LOCK_RANGE) continue;
      const score = d * (1.5 - (dx * f.x + dz * f.z) / (d || 1) * 0.5);
      if (score < bestScore) { bestScore = score; best = b; }
    }
    return best;
  }

  private takeToken(b: Briar): boolean {
    if (this.attackToken && this.attackToken !== b && this.attackToken.alive && ['telegraph', 'lunge', 'recover'].includes(this.attackToken.state)) return false;
    this.attackToken = b;
    return true;
  }

  private releaseToken(b: Briar): void { if (this.attackToken === b) this.attackToken = null; }

  private separateBriars(): void {
    const all = this.briars.map((x) => x.b).filter((b) => b.alive);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], c = all[j];
        const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz) || 0.01, min = BRIAR.radius * 2.2;
        if (d < min) { const push = (min - d) / 2; a.x -= dx / d * push; a.z -= dz / d * push; c.x += dx / d * push; c.z += dz / d * push; }
      }
      const b = all[i], p = this.player;
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 0.01, min = BRIAR.radius + 0.35;
      if (d < min && b.state !== 'lunge') { b.x += dx / d * (min - d); b.z += dz / d * (min - d); }
    }
  }

  private resolveSwing(reach: number, arc: number): void {
    const p = this.player, f = p.facing;
    const struck: Briar[] = [];
    for (const { b } of this.briars) {
      if (!b.alive) continue;
      const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
      if (d > reach + BRIAR.radius) continue;
      const ang = Math.acos(THREE.MathUtils.clamp((dx * f.x + dz * f.z) / (d || 1), -1, 1));
      if (ang > arc) continue;
      b.takeHit(p.x, p.z, 1, () => this.releaseToken(b));
      struck.push(b);
    }
    if (struck.length) { this.cue('hit'); this.holdContact(HITSTOP.hit, struck); this.shake(0.35); this.log('player-hit', { count: struck.length }); }
  }

  /** Hitstop for one contact: the player and the briars in it hold; everything else keeps time. */
  private holdContact(seconds: number, briars: Briar[]): void {
    const s = this.options.reduceShake ? seconds * HITSTOP.reducedScale : seconds;
    this.hitstop = Math.max(this.hitstop, s);
    for (const b of briars) b.hitstop = Math.max(b.hitstop, s);
    this.log('hitstop', { seconds: s, ids: briars.map((b) => b.id) });
  }

  private checkEncounters(): void {
    for (const enc of this.region.encounters) {
      if (this.flags.has(enc.clearsFlag)) continue;
      const ids = new Set(enc.enemies.map((e) => e.id));
      const mine = this.briars.filter(({ b }) => ids.has(b.id));
      if (mine.length && mine.every(({ b }) => b.state === 'dead')) {
        this.setFlag(enc.clearsFlag);
        if (this.lockTarget && !this.lockTarget.alive) this.lockTarget = null;
      }
    }
  }

  private tickInteractions(input: InputFrame): void {
    const p = this.player;
    const can = p.state === 'move';
    let action: (() => void) | null = null;
    let label: string | null = null;
    const keeper = this.keeper.def;
    const near = (at: { x: number; z: number }, r = INTERACT_RANGE) => dist2(p, at) < r;
    const reg = this.region;

    if (near(keeper.at, INTERACT_RANGE + 0.4)) { label = `Talk to ${keeper.name}`; action = () => this.startDialogue(keeper.dialogue); }
    else if (this.lantern.carried) {
      const s = reg.puzzle.sockets.find((s) => near(s.at, 1.6));
      if (s) { label = 'Set the lantern down'; action = () => this.placeLantern(s.id, s.at); }
    } else if (near(this.lantern, 1.6)) { label = 'Take the lantern'; action = () => this.takeLantern(); }
    if (!action) {
      for (const sec of reg.secrets) if (near(sec.at, sec.radius)) { label = 'Look closer'; action = () => this.startDialogue(sec.dialogue); }
    }
    // The touch button keeps its label through a roll or strike (dimmed, not gone) so a large target
    // beside the combat buttons does not blink; the keyed prompt only shows when it can be used.
    this.promptLabel = label;
    this.promptReady = can;
    this.prompt = can && label ? `E  ${label}` : null;
    if (can && action && input.pressed.interact) action();
  }

  private takeLantern(): void {
    this.lantern = { carried: true, socket: null, x: this.player.x, z: this.player.z };
    this.cue('pickup');
    this.log('lantern-take');
  }

  private placeLantern(socket: string, at: { x: number; z: number }): void {
    this.lantern = { carried: false, socket, x: at.x, z: at.z };
    this.cue('place');
    this.log('lantern-place', { socket });
  }

  private tickPuzzle(dt: number): void {
    const p = this.region.puzzle;
    if (this.lantern.carried) { this.lantern.x = this.player.x; this.lantern.z = this.player.z; }
    if (this.seal.open) return;
    const covered = !this.lantern.carried && this.lantern.socket !== null &&
      discInCylinderShadow(this.lantern, p.stone.at, p.stone.radius, p.seal.at, p.seal.radius);
    const before = this.seal.coverage;
    this.seal.coverage = THREE.MathUtils.clamp(this.seal.coverage + (covered ? dt : -dt * 2) / SEAL_TIME, 0, 1);
    if (before === 0 && this.seal.coverage > 0) { this.cue('seal-stir'); this.log('seal-stir'); }
    if (this.seal.coverage >= 1) {
      this.seal.open = true;
      this.cue('seal-open');
      this.shake(0.6);
      this.setFlag(p.solvesFlag);
    }
  }

  private tickDialogue(dt: number, input: InputFrame): void {
    const c = this.conversation;
    if (!c) { this.mode = 'play'; this.player.rearmGuard(); return; }
    const before = Math.floor(c.revealed);
    c.tick(dt);
    if (Math.floor(c.revealed) !== before && Math.floor(c.revealed) % 3 === 0) this.cue('blip');
    if (input.pressed.interact || input.pressed.attack || input.pressed.skip || input.pressed.dodge || input.tap) {
      if (!c.advance()) { this.conversation = null; this.player.rearmGuard(); if (this.mode === 'dialogue') this.mode = 'play'; }
    }
  }

  startDialogue(id: string): void {
    const def = this.opts.content.dialogue[id];
    const branch = def && chooseBranch(def, this.flags, this.heard);
    if (!branch) return;
    this.mode = 'dialogue';
    this.player.vx = this.player.vz = 0;
    this.log('dialogue', { id, branch: branch.id });
    this.conversation = new Conversation(branch.lines, () => {
      this.heard.add(branch.id);
      for (const f of branch.sets) {
        const fresh = this.setFlag(f);
        const secret = this.region.secrets.find((s) => s.flag === f);
        if (fresh && secret?.reward === 'ward') {
          // A secret wards the shield: the next blow is absorbed. Secrets never raise maximum
          // health: an owner decision (DECISIONS.md D10).
          this.player.ward = true;
          this.player.health = this.player.maxHealth;
          this.cue('secret');
          this.log('secret-found', { id: secret.id });
        }
      }
    });
  }

  startCutscene(id: string): void {
    const def = this.opts.content.cutscenes[id];
    if (!def || this.cutscene) return;
    this.mode = 'cutscene';
    this.cam.scripted = true;
    this.lockTarget = null;
    this.player.vx = this.player.vz = 0;
    this.log('cutscene', { id });
    const speakers = this.opts.content.speakers;
    this.cutscene = new CutscenePlayer(def, {
      camera: (from, to, look, t) => {
        this.cutsceneCam.from.set(...from); this.cutsceneCam.to.set(...to); this.cutsceneCam.look.set(...look); this.cutsceneCam.t = t;
      },
      say: (speaker, text) => this.hud.setSubtitle(speaker ? speakers[speaker] ?? null : null, text),
      fade: (a) => this.hud.setFade(a),
      title: (t) => this.hud.setCard(t),
      flag: (f) => this.setFlag(f),
    });
  }

  private startPlay(): void {
    this.audio.unlock();
    this.hud.setCard(null);
    this.mode = 'play';
    this.log('start');
  }

  togglePause(): void {
    if (this.mode === 'paused') { this.mode = 'play'; this.player.rearmGuard(); this.hud.hideMenu(); return; }
    this.mode = 'paused';
    document.exitPointerLock?.();
    this.hud.showMenu(this.options, (o) => this.setOptions(o), () => this.togglePause(), () => this.restart());
  }

  /**
   * Startup: the player's saved choices over the system's defaults (such as prefers-reduced-motion).
   * Nothing is written back, so an option the player never touched keeps following the system.
   */
  restoreOptions(saved: Partial<Options>, system: Partial<Options>): void {
    this.chosen = { ...saved };
    this.applyOptions({ ...DEFAULT_OPTIONS, ...system, ...saved });
  }

  /** A change from the menu. Only the options the player has changed are saved. */
  setOptions(o: Options): void {
    for (const k of Object.keys(o) as (keyof Options)[]) if (o[k] !== this.options[k]) (this.chosen as Record<string, unknown>)[k] = o[k];
    this.applyOptions(o);
    try { localStorage.setItem('kept-wood.options', JSON.stringify(this.chosen)); } catch { /* private mode */ }
  }

  private applyOptions(o: Options): void {
    this.options = o;
    this.input.invertY = o.invertY;
    this.audio.setVolume(o.volume);
    this.hud.applyOptions(o);
  }

  restart(): void {
    if (this.opts.storage) clearSave(this.opts.storage);
    location.reload();
  }

  setFlag(f: string): boolean {
    const fresh = this.flags.add(f);
    if (fresh) { this.log('flag', { flag: f }); if (this.opts.storage) this.save(); }
    return fresh;
  }

  private shake(amount: number): void { this.cam.shake = Math.max(this.cam.shake, this.options.reduceShake ? amount * 0.2 : amount); }

  private cue(c: Cue): void { this.audio.play(c); }

  private log(type: string, data?: Record<string, unknown>): void {
    this.events.push({ tick: this.loop?.ticks ?? 0, type, data });
    if (this.events.length > 2000) this.events.splice(0, 500);
  }

  // ---------- saving ----------

  snapshotSave(): SaveData {
    const p = this.player;
    return {
      version: SAVE_VERSION, region: this.region.id,
      position: { x: p.x, y: p.y, z: p.z }, yaw: p.yaw,
      health: p.health, maxHealth: p.maxHealth, ward: p.ward,
      flags: this.flags.list(), playTime: this.playTime,
      lantern: { ...this.lantern },
    };
  }

  save(): void {
    if (!this.opts.storage) return;
    this.lastSave = this.playTime;
    writeSave(this.opts.storage, this.snapshotSave());
  }

  applySave(s: SaveData): void {
    for (const f of s.flags) this.flags.add(f);
    const p = this.player;
    p.x = s.position.x; p.y = s.position.y; p.z = s.position.z; p.yaw = s.yaw;
    p.maxHealth = s.maxHealth; p.health = Math.max(1, s.health); p.ward = s.ward === true;
    this.physics.teleportCharacter(s.position);
    this.cam.yaw = s.yaw;
    this.playTime = s.playTime;
    if (Number.isFinite(s.lantern.x)) this.lantern = { ...s.lantern };
    if (this.flags.has(this.region.puzzle.solvesFlag)) { this.seal.open = true; this.seal.coverage = 1; }
    this.spawnEncounters();
    this.prevPos.set(p.x, p.y, p.z);
    this.log('loaded', { flags: s.flags.length });
  }

  // ---------- presentation ----------

  private render(frameDt: number, snap = false): void {
    this.elapsed += frameDt;
    const p = this.player;
    this.renderPos.set(p.x, p.y, p.z);
    this.stage.follow(this.renderPos);
    this.world.animate(this.elapsed, this.renderPos);
    this.poseRig(frameDt);
    this.poseKeeper();
    this.poseBriars(frameDt);
    this.poseLantern();
    this.poseSeal();

    if (this.cam.scripted) {
      const c = this.cutsceneCam;
      this.stage.camera.position.lerpVectors(c.from, c.to, c.t);
      this.stage.camera.lookAt(c.look);
    } else {
      const focus = this.lockTarget ? new THREE.Vector3(this.lockTarget.x, this.world.terrain.heightAt(this.lockTarget.x, this.lockTarget.z), this.lockTarget.z) : null;
      this.cam.frame(frameDt, this.renderPos, focus, snap);
    }

    // HUD
    this.hud.setHealth(p.health, p.maxHealth, p.ward);
    this.hud.setPrompt(this.mode === 'play' ? this.prompt : null);
    this.touch.setAction(this.mode === 'play' ? this.promptLabel : null, this.promptReady);
    const c = this.conversation;
    if (this.mode === 'dialogue' && c) this.hud.setDialogue(this.opts.content.speakers[c.line.speaker] ?? { name: c.line.speaker, color: '#ffffff' }, c.line.text.slice(0, Math.floor(c.revealed)), c.fullyShown);
    else this.hud.setDialogue(null, '', true);
    if (this.lockTarget && this.mode === 'play') {
      const v = new THREE.Vector3(this.lockTarget.x, this.world.terrain.heightAt(this.lockTarget.x, this.lockTarget.z) + 1.7, this.lockTarget.z).project(this.stage.camera);
      const el = this.opts.canvas;
      this.hud.setReticle({ x: (v.x * 0.5 + 0.5) * el.clientWidth, y: (-v.y * 0.5 + 0.5) * el.clientHeight });
    } else this.hud.setReticle(null);
    this.hud.root.dataset.mode = this.mode;
    this.hud.tick(this.elapsed);
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  }

  /** Where the player's head turns: the locked-on briar, else the keeper when near (#148). */
  private lookPoint(): THREE.Vector3 | null {
    const t = this.lockTarget, h = (x: number, z: number) => this.world.terrain.heightAt(x, z);
    if (t) return _look.set(t.x, h(t.x, t.z) + 0.9, t.z);
    const k = this.keeper.def.at, p = this.player;
    if (Math.hypot(k.x - p.x, k.z - p.z) > LOOK.range) return null;
    return _look.set(k.x, h(k.x, k.z) + KEEPER_EYE, k.z);
  }

  private poseRig(frameDt: number): void {
    const p = this.player, r = this.rig;
    r.root.position.copy(this.renderPos);
    r.root.rotation.y = p.yaw;
    // Flicker during invulnerability after a hit, so the player can read it.
    r.root.visible = !(p.invuln > 0 && p.state !== 'dodge' && Math.floor(this.elapsed * 20) % 2 === 0);
    if (this.figure.ready) {
      r.body.visible = false;
      // Travel direction relative to facing, for the strafe's hip turn.
      const travelYaw = p.speed > 0.2 ? Math.atan2(p.vx, p.vz) - p.yaw : 0;
      this.figure.update(poseFor(p.state, p.speed, { combo: p.combo, guarding: p.guarding, lockedOn: this.lockTarget !== null }),
        p.speed, p.stateTime, frameDt, Math.atan2(Math.sin(travelYaw), Math.cos(travelYaw)), p.yawRate, this.lookPoint(), p.lastHit, p.grounded);
      return;
    }
    const run = Math.min(1, p.speed / TUNING.runSpeed);
    const ph = p.stride * 2.2;
    let armR = -Math.sin(ph) * 0.7 * run, armL = Math.sin(ph) * 0.7 * run, armRz = 0;
    r.legL.rotation.x = Math.sin(ph) * 0.8 * run;
    r.legR.rotation.x = -Math.sin(ph) * 0.8 * run;
    r.body.position.y = Math.abs(Math.sin(ph)) * 0.06 * run + Math.sin(this.elapsed * 2) * 0.008;
    r.body.rotation.set(run * 0.12, 0, 0);
    if (p.state === 'attack') {
      const a = p.attackStep, t = p.stateTime;
      const k = t < a.windup ? -t / a.windup : Math.min(1, (t - a.windup) / a.active);
      const side = p.combo === 1 ? -1 : 1;
      armR = k < 0 ? -1.9 + k * 0.4 : -1.9 + k * 1.2;
      armRz = side * (k < 0 ? 1.0 : 1.0 - k * 2.2);
      r.body.rotation.y = side * (k < 0 ? 0.3 : 0.3 - k * 0.7);
      if (p.combo === 2) { armR = k < 0 ? -2.8 : -2.8 + k * 2.6; armRz = 0; r.body.rotation.y = 0; }
    } else r.body.rotation.y = 0;
    if (p.state === 'dodge') {
      const k = Math.min(1, p.stateTime / TUNING.dodge.duration);
      r.body.rotation.x = k * Math.PI * 2;
      r.body.position.y = Math.sin(k * Math.PI) * 0.25;
    }
    if (p.guarding) { armL = -1.4; armR = -0.6; }
    if (p.state === 'hurt') r.body.rotation.x = -0.35;
    if (p.state === 'down') { r.body.rotation.x = -1.4; r.body.position.y = 0.1; }
    r.armR.rotation.set(armR, 0, armRz);
    r.armL.rotation.set(armL, 0, 0);
    r.head.rotation.y = this.lockTarget ? 0 : Math.sin(this.elapsed * 0.4) * 0.15;
  }

  private poseKeeper(): void {
    const { def, rig } = this.keeper;
    const d = dist2(this.player, def.at);
    const want = d < 7 ? Math.atan2(this.player.x - def.at.x, this.player.z - def.at.z) : def.yaw;
    let dy = want - rig.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    rig.root.rotation.y += dy * 0.05;
    rig.body.position.y = Math.sin(this.elapsed * 1.6) * 0.01;
    rig.armL.rotation.x = -0.12;
    rig.armR.rotation.x = this.mode === 'dialogue' ? -0.6 + Math.sin(this.elapsed * 5) * 0.25 : -0.12;
    rig.head.rotation.x = this.mode === 'dialogue' ? Math.sin(this.elapsed * 7) * 0.05 : 0;
  }

  private poseBriars(frameDt: number): void {
    for (const { b, rig } of this.briars) {
      const y = this.world.terrain.heightAt(b.x, b.z);
      rig.root.position.set(b.x, y, b.z);
      rig.root.rotation.y = b.yaw;
      let sy = 1, rx = 0, s = 1;
      const t = b.stateTime;
      switch (b.state) {
        case 'idle': sy = 1 + Math.sin(this.elapsed * 1.5 + b.x) * 0.04; break;
        case 'approach': sy = 1 + Math.sin(this.elapsed * 8) * 0.06; break;
        case 'telegraph': { const k = Math.min(1, t / BRIAR.telegraph); sy = 1 + k * 0.4; rx = -k * 0.45; rig.thorns.rotation.y = Math.sin(this.elapsed * 40) * 0.08 * k; break; }
        case 'lunge': rx = 0.4; sy = 0.85; break;
        case 'recover': sy = 0.8; rx = 0.25; break;
        case 'stagger': rx = -0.2 + Math.sin(t * 30) * 0.15; break;
        case 'dying': s = Math.max(0.01, 1 - t / BRIAR.dying); rx = t * 2; break;
        case 'dead': s = 0.001; break;
      }
      rig.body.scale.set(s, sy * s, s);
      rig.body.rotation.x = rx;
      rig.root.visible = b.state !== 'dead';
      const angry = b.state === 'telegraph' || b.state === 'lunge';
      rig.eyes.color.setHex(angry ? PALETTE.briarEyeAngry : PALETTE.briarEye);
      rig.eyes.emissive.setHex(b.flash > 0 ? 0xffffff : angry ? PALETTE.briarEyeAngry : PALETTE.briarEye);
      rig.eyes.emissiveIntensity = angry ? 3 : 1.2;
    }
    void frameDt;
  }

  private poseLantern(): void {
    const l = this.lantern, g = this.lanternGroup;
    if (l.carried) {
      const f = this.player.facing;
      const side = { x: f.z, z: -f.x };
      g.position.set(this.renderPos.x + side.x * 0.38 + f.x * 0.15, this.renderPos.y + 0.62 + Math.sin(this.player.stride * 4.4) * 0.03, this.renderPos.z + side.z * 0.38 + f.z * 0.15);
    } else {
      g.position.set(l.x, this.world.terrain.heightAt(l.x, l.z) + (l.socket ? 0.2 : 0), l.z);
    }
    // Point-light shadows cost six renders: only near the stone, where they are the puzzle.
    const st = this.region.puzzle.stone.at;
    const castNow = Math.hypot(g.position.x - st.x, g.position.z - st.z) < 16;
    if (this.lanternLight.castShadow !== castNow) this.lanternLight.castShadow = castNow;
    this.lanternLight.intensity = 9 + Math.sin(this.elapsed * 13) * 0.4 + Math.sin(this.elapsed * 5.3) * 0.5;
    for (const [id, m] of this.socketMeshes) {
      const mm = m.material as THREE.MeshStandardMaterial;
      const lit = l.carried && Math.hypot(this.player.x - m.position.x, this.player.z - m.position.z) < 4;
      mm.emissive.setHex(lit ? 0x40301a : l.socket === id ? 0x2a2010 : 0x000000);
    }
  }

  private poseSeal(): void {
    this.seal.glow.emissiveIntensity = this.seal.open ? 2.2 : this.seal.coverage * 2.5 + (Math.sin(this.elapsed * 3) * 0.1 + 0.1) * this.seal.coverage;
    if (this.seal.open) {
      const s = this.seal.mesh;
      s.position.y += (this.world.terrain.heightAt(s.position.x, s.position.z) - 0.7 - s.position.y) * 0.03;
      this.seal.hole.visible = true;
    }
  }

  // ---------- inspection (tests and tools) ----------

  snapshot() {
    const p = this.player;
    const c = this.conversation;
    return {
      tick: this.loop.ticks,
      mode: this.mode,
      player: { x: round(p.x), y: round(p.y), z: round(p.z), yaw: round(p.yaw), state: p.state, stateTime: round(p.stateTime), hitstop: round(this.hitstop), health: p.health, maxHealth: p.maxHealth, ward: p.ward, grounded: p.grounded, guarding: p.guarding, parryArmed: p.parryArmed, castsShadow: castsAnyShadow(this.rig.root) },
      figure: { rig: this.figure.ready, missing: this.figure.missing, pose: this.figure.pose, clipTime: round(this.figure.clipTime), legYaw: round(this.figure.legYaw), lean: round(this.figure.lean), feet: this.figure.feetProbe().map(round), plantOn: round(this.figure.plantOn), legs: this.figure.poseProbe().map(round), jolt: round(this.figure.jolt), joltDir: this.figure.joltDir.map(round), look: this.figure.look.map(round), head: this.figure.ready ? this.figure.headProbe().map(round) : [], lookAt: this.lookPoint()?.toArray().map(round) ?? null, tip: this.figure.tipLocal().toArray().map(round), tipGround: round(this.figure.tipOverGround()),
        tipClear: this.figure.ready ? round(this.figure.tipClearance(this.stage.camera, this.stage.renderer.domElement.clientWidth, this.stage.renderer.domElement.clientHeight)) : 0,
        tipScreen: this.figure.ready ? this.figure.tipScreen(this.stage.camera, this.stage.renderer.domElement.clientWidth, this.stage.renderer.domElement.clientHeight).map(round) : [0, 0] },
      camera: { yaw: round(this.cam.yaw), pitch: round(this.cam.pitch), x: round(this.stage.camera.position.x), y: round(this.stage.camera.position.y), z: round(this.stage.camera.position.z) },
      lockTarget: this.lockTarget?.id ?? null,
      enemies: this.briars.map(({ b }) => ({ id: b.id, state: b.state, stateTime: round(b.stateTime), hitstop: round(b.hitstop), health: b.health, x: round(b.x), z: round(b.z) })),
      flags: this.flags.list(),
      lantern: { ...this.lantern, x: round(this.lantern.x), z: round(this.lantern.z) },
      seal: { coverage: round(this.seal.coverage), open: this.seal.open },
      dialogue: c && this.mode === 'dialogue' ? { speaker: c.line.speaker, text: c.line.text, index: c.index, of: c.lines.length, revealed: Math.floor(c.revealed) } : null,
      cutscene: this.cutscene ? this.cutscene.def.id : null,
      hushed: this.audio.isHushed,
      gain: this.audio.gain === null ? null : round(this.audio.gain),
      volume: this.audio.volume,
      prompt: this.prompt,
      render: { calls: this.stage.renderer.info.render.calls, triangles: this.stage.renderer.info.render.triangles, geometries: this.stage.renderer.info.memory.geometries, textures: this.stage.renderer.info.memory.textures },
    };
  }
}

const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const castsAnyShadow = (o: THREE.Object3D) => { let any = false; o.traverse((c) => { if ((c as THREE.Mesh).isMesh && (c as THREE.Mesh).castShadow) any = true; }); return any; };
const round = (v: number) => Math.round(v * 1000) / 1000;
void TICK;
