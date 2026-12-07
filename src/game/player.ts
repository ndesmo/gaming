/**
 * The player: movement, attack combo, dodge, guard and parry, taking hits.
 *
 * Feel targets (design/GAME_DESIGN.md, "Combat must feel good before it is complicated"):
 * - responsive: input acts on the next tick; attacks and dodges buffer for 0.2 s;
 * - readable: every action has a wind-up, an active window and a recovery, in ticks;
 * - forgiving at the edges: dodges are invulnerable for most of their length, a parry window is
 *   generous, and hits knock the player clear rather than stun-locking them.
 */
import type { InputFrame } from '../engine/input';

export type PlayerState = 'move' | 'attack' | 'dodge' | 'hurt' | 'down';
/** How a blow that reached the player was taken. */
/** `jarred`: blocked by a press that came too soon after letting go (inside the parry window but
 * locked out), so the rig shows it apart from a late block, not only the sound. */
export type HitKind = 'hurt' | 'blocked' | 'jarred' | 'parried' | 'warded';

export const TUNING = {
  runSpeed: 5.4,
  strafeSpeed: 4.0,
  guardSpeed: 1.8,
  accel: 38,
  decel: 46,
  turnRate: 14,
  gravity: 26,
  attack: [
    // seconds: wind-up, active, recovery; reach in metres; arc half-angle in radians
    { windup: 0.07, active: 0.11, recovery: 0.2, reach: 1.75, arc: 1.25, lunge: 2.4 },
    { windup: 0.06, active: 0.11, recovery: 0.22, reach: 1.75, arc: 1.25, lunge: 2.4 },
    { windup: 0.11, active: 0.14, recovery: 0.36, reach: 2.0, arc: 1.5, lunge: 3.6 },
  ],
  dodge: { duration: 0.42, speed: 9.5, invulnFrom: 0.03, invulnTo: 0.32 },
  hurt: { duration: 0.36, knockback: 6.5, invuln: 0.9 },
  buffer: 0.2,
  parryWindow: 0.18,
  /** Seconds the guard key must stay released before a fresh press opens a parry window again (#75).
   * A press sooner than this is a plain block, so tapping guard cannot keep a window open; a parry
   * that lands re-arms at once, so a second briar's lunge can be read and parried in turn. Only a
   * press arms a window: a guard that comes back up on its own (the key held through a dodge, swing
   * or hurt, then back to moving) only blocks, so holding guard and tapping dodge cannot parry. A plain
   * block does not re-arm on purpose: only a read telegraph is rewarded. A blocked briar keeps the
   * attack token through its 0.85 s recovery, so the next lunge lands at least 1.4 s after it (a
   * unit test pins the margin); only striking that briar during its recovery frees the token sooner,
   * and then the next lunge is still at least the 0.55 s telegraph away. Both guard
   * timers run through hitstop on purpose: a frozen tick counts as rest toward this, and as held
   * time against the parry window, as it does for the rest of the guard.
   * Measured (unit tests): the best blind mash (rest 0.3 s, hold 10 ticks) parries about 36% of
   * blows and takes the rest; a longer hold parries less. Every cadence of rest 1-30 and hold 1-20
   * ticks stays under 40%, and a mash straight after a landed parry gets only its one free press.
   * A rested press made during a dodge or swing, even on the tick it starts, opens its window when
   * the guard comes up; one press opens one window, even if a blow lands on that same tick. */
  parryRearm: 0.3,
  guardArc: 1.35,
} as const;

export interface PlayerEvents {
  swing(step: number): void;
  hitWindow(step: number, reach: number, arc: number): void;
  dodged(): void;
  hurt(): void;
  /** `early`: a block that would have parried had the guard rested first (the re-arm lockout, #75). */
  blocked(parry: boolean, early: boolean): void;
  /** A ward took the blow instead of the shield. */
  warded(): void;
  down(): void;
}

export class Player {
  x = 0; y = 0; z = 0;
  yaw = 0;
  vx = 0; vz = 0; vy = 0;
  grounded = true;
  state: PlayerState = 'move';
  stateTime = 0;
  combo = 0;
  /** Health is the four quarters of the player's shield (the HUD draws it as heraldry). */
  health = 4;
  maxHealth = 4;
  /** A ward absorbs the next blow that would crack a quarter, then is gone. */
  ward = false;
  invuln = 0;
  guarding = false;
  guardHeldFor = 0;
  /** Seconds of play since the guard key was last released (Infinity: never pressed, or re-armed by a parry); stops while paused. */
  guardDownFor = Infinity;
  /** Whether the current raise of the guard can parry (decided by the key press behind it). */
  parryArmed = true;
  private parriedThisRaise = false;
  private guardKeyHeld = false;
  /** Whether the last guard key press may still open a parry window (spent by the raise it causes). */
  private pressArmed = false;
  /** Whether the last guard key press came too soon after a release (spent with `pressArmed`). */
  private pressLockedOut = false;
  /**
   * Whether the current raise came from a press the re-arm lockout refused. Not the same as
   * `!parryArmed`: a guard held through a dodge comes back up unarmed but was never locked out.
   */
  private raiseLockedOut = false;
  lockTargetYaw: number | null = null;
  private buffered: { action: 'attack' | 'dodge'; age: number } | null = null;
  private hitThisSwing = false;
  private dodgeDir = { x: 0, z: 1 };
  /** Animation phase for walking, advanced by distance travelled. */
  stride = 0;
  speed = 0;
  /**
   * How fast the facing turned on the last tick, rad/s (signed like yaw; 0 when it did not turn
   * toward the steering). Set once per tick and held between ticks, so presentation that reads it
   * (the lean) does not depend on the frame rate. Snaps of facing (an attack or a dodge aimed at
   * the stick) are not turns and do not count.
   */
  yawRate = 0;
  /**
   * The last blow that reached the player, for presentation (the rig's hit reaction): `n` counts
   * blows, `dx dz` is the push on the ground (unit, away from the attacker), `kind` how it was
   * taken. Nothing in the simulation reads it.
   */
  readonly lastHit: { n: number; dx: number; dz: number; kind: HitKind } = { n: 0, dx: 0, dz: 1, kind: 'hurt' };

  constructor(private events: PlayerEvents) {}

  get attackStep() { return TUNING.attack[Math.min(this.combo, 2)]; }

  /** Facing as a unit vector on the ground. */
  get facing() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }

  isInvulnerable(): boolean {
    if (this.invuln > 0) return true;
    if (this.state === 'dodge') return this.stateTime >= TUNING.dodge.invulnFrom && this.stateTime <= TUNING.dodge.invulnTo;
    return false;
  }

  /**
   * A guard raised on the same tick that a dodge or swing starts stays up for that tick only; it
   * must not spend the press, so the window opens when the guard comes back up after the move.
   */
  private keepSameTickPress(wasGuarding: boolean) {
    if (this.guarding && !wasGuarding) {
      this.pressArmed = this.parryArmed;
      this.pressLockedOut = this.raiseLockedOut;
    }
  }

  private enter(state: PlayerState) {
    this.state = state;
    this.stateTime = 0;
    this.hitThisSwing = false;
  }

  /**
   * One tick. `camYaw` makes movement camera-relative. Returns the desired displacement for the
   * physics controller to resolve.
   */
  update(dt: number, input: InputFrame, camYaw: number, frozen: boolean): { dx: number; dy: number; dz: number } {
    this.invuln = Math.max(0, this.invuln - dt);
    // Presses made during a hitstop are kept. The guard follows the button and its parry clock runs
    // through the hold, so a guard raised while held can block a second briar's blow (which ends
    // the hold), and the parry window does not stretch by the length of the hold.
    if (input.pressed.attack) this.buffered = { action: 'attack', age: 0 };
    else if (input.pressed.dodge) this.buffered = { action: 'dodge', age: 0 };
    else if (!frozen && this.buffered && (this.buffered.age += dt) > TUNING.buffer) this.buffered = null;
    // Rest is measured on the key, not the raised guard, and only a press arms a window (#75).
    if (input.held.guard) {
      if (!this.guardKeyHeld) {
        // Rest is summed in float ticks; the slack keeps an exact multiple of the step (18 × 1/60
        // against 0.3) on the armed side however the sum rounds.
        this.pressArmed = this.guardDownFor >= TUNING.parryRearm - 1e-6;
        this.pressLockedOut = !this.pressArmed;
        this.parriedThisRaise = false;
      }
    } else {
      if (this.guardKeyHeld) this.guardDownFor = this.parriedThisRaise ? Infinity : 0;
      this.guardDownFor += dt;
    }
    this.guardKeyHeld = input.held.guard;
    const wasGuarding = this.guarding;
    this.guarding = input.held.guard && (this.state === 'move');
    if (this.guarding) {
      if (!wasGuarding) {
        this.parryArmed = this.pressArmed;
        this.raiseLockedOut = this.pressLockedOut;
        this.pressArmed = false;
        this.pressLockedOut = false;
        this.guardHeldFor = 0;
      }
      this.guardHeldFor += dt;
    } else {
      this.guardHeldFor = 0;
    }
    // A hitstop holds the swing itself, not just the body: state time (which poses the arm and
    // times the windows) does not advance while held.
    if (frozen) return { dx: 0, dy: 0, dz: 0 };
    this.stateTime += dt;
    this.yawRate = 0;

    // Camera-relative intent. The camera looks along (sin, cos), so screen-right is (-cos, sin).
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    const ix = -input.move.x * cos + input.move.y * sin;
    const iz = input.move.x * sin + input.move.y * cos;
    const intent = Math.hypot(ix, iz);

    let targetVx = 0, targetVz = 0;
    switch (this.state) {
      case 'move': {
        const speed = this.guarding ? TUNING.guardSpeed : this.lockTargetYaw !== null ? TUNING.strafeSpeed : TUNING.runSpeed;
        targetVx = ix * speed; targetVz = iz * speed;
        if (this.lockTargetYaw !== null) this.turnToward(this.lockTargetYaw, dt);
        else if (intent > 0.1) this.turnToward(Math.atan2(ix, iz), dt);
        if (this.buffered?.action === 'attack') {
          this.buffered = null;
          this.combo = 0;
          if (intent > 0.1 && this.lockTargetYaw === null) this.yaw = Math.atan2(ix, iz);
          this.keepSameTickPress(wasGuarding);
          this.enter('attack');
          this.events.swing(0);
        } else if (this.buffered?.action === 'dodge') {
          this.buffered = null;
          this.dodgeDir = intent > 0.1 ? { x: ix / intent, z: iz / intent } : { x: this.facing.x, z: this.facing.z };
          if (this.lockTargetYaw === null && intent > 0.1) this.yaw = Math.atan2(ix, iz);
          this.keepSameTickPress(wasGuarding);
          this.enter('dodge');
          this.events.dodged();
        }
        break;
      }
      case 'attack': {
        const a = this.attackStep;
        const t = this.stateTime;
        if (t >= a.windup && t < a.windup + a.active) {
          targetVx = this.facing.x * a.lunge; targetVz = this.facing.z * a.lunge;
          if (!this.hitThisSwing) { this.hitThisSwing = true; this.events.hitWindow(this.combo, a.reach, a.arc); }
        }
        const total = a.windup + a.active + a.recovery;
        // Chain the next swing from the active window onward, if one was buffered.
        if (t >= a.windup + a.active * 0.5 && this.buffered?.action === 'attack' && this.combo < 2) {
          this.buffered = null;
          this.combo++;
          if (intent > 0.1 && this.lockTargetYaw === null) this.yaw = Math.atan2(ix, iz);
          this.enter('attack');
          this.events.swing(this.combo);
        } else if (t >= a.windup + a.active && this.buffered?.action === 'dodge') {
          this.buffered = null;
          this.dodgeDir = intent > 0.1 ? { x: ix / intent, z: iz / intent } : { x: this.facing.x, z: this.facing.z };
          this.enter('dodge');
          this.events.dodged();
        } else if (t >= total) {
          this.enter('move');
        }
        break;
      }
      case 'dodge': {
        const d = TUNING.dodge;
        const k = 1 - Math.min(1, this.stateTime / d.duration);
        targetVx = this.dodgeDir.x * d.speed * (0.35 + 0.65 * k);
        targetVz = this.dodgeDir.z * d.speed * (0.35 + 0.65 * k);
        this.vx = targetVx; this.vz = targetVz;
        if (this.stateTime >= d.duration) this.enter('move');
        break;
      }
      case 'hurt':
        if (this.stateTime >= TUNING.hurt.duration) this.enter(this.health > 0 ? 'move' : 'down');
        break;
      case 'down':
        break;
    }

    if (this.state !== 'dodge' && this.state !== 'hurt') {
      const rate = Math.hypot(targetVx, targetVz) > Math.hypot(this.vx, this.vz) ? TUNING.accel : TUNING.decel;
      this.vx = approach(this.vx, targetVx, rate * dt);
      this.vz = approach(this.vz, targetVz, rate * dt);
    } else if (this.state === 'hurt') {
      this.vx = approach(this.vx, 0, 20 * dt);
      this.vz = approach(this.vz, 0, 20 * dt);
    }

    this.vy = this.grounded ? -2 : this.vy - TUNING.gravity * dt;
    this.speed = Math.hypot(this.vx, this.vz);
    this.stride += this.speed * dt;
    return { dx: this.vx * dt, dy: this.vy * dt, dz: this.vz * dt };
  }

  private turnToward(target: number, dt: number) {
    let d = target - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const step = TUNING.turnRate * dt;
    const turned = Math.abs(d) < step ? d : Math.sign(d) * step;
    this.yaw += turned;
    this.yawRate = turned / dt;
  }

  /**
   * An enemy's hit from position (fx, fz). Returns what happened, so the attacker can react
   * (a parried attacker is staggered).
   */
  receiveHit(fx: number, fz: number, damage: number): 'ignored' | 'blocked' | 'parried' | 'hurt' {
    if (this.state === 'down' || this.isInvulnerable()) return 'ignored';
    const toward = Math.atan2(fx - this.x, fz - this.z);
    const push = Math.hypot(this.x - fx, this.z - fz);
    const took = (kind: HitKind) => {
      const h = this.lastHit;
      h.n++; h.kind = kind;
      h.dx = push > 1e-6 ? (this.x - fx) / push : -Math.sin(this.yaw);
      h.dz = push > 1e-6 ? (this.z - fz) / push : -Math.cos(this.yaw);
    };
    const off = Math.abs(Math.atan2(Math.sin(toward - this.yaw), Math.cos(toward - this.yaw)));
    if (this.guarding && off < TUNING.guardArc) {
      const parry = this.parryArmed && this.guardHeldFor <= TUNING.parryWindow;
      if (parry) {
        this.parriedThisRaise = true;
        // A same-tick guard under a starting dodge or swing parried with the press it put back;
        // that press is spent now, so the guard coming up after the move only blocks.
        if (this.state !== 'move') { this.pressArmed = false; this.pressLockedOut = false; }
      }
      const early = !parry && this.raiseLockedOut && this.guardHeldFor <= TUNING.parryWindow;
      took(parry ? 'parried' : early ? 'jarred' : 'blocked');
      this.events.blocked(parry, early);
      const away = Math.hypot(this.x - fx, this.z - fz) || 1;
      this.vx = ((this.x - fx) / away) * (parry ? 1.5 : 3.5);
      this.vz = ((this.z - fz) / away) * (parry ? 1.5 : 3.5);
      return parry ? 'parried' : 'blocked';
    }
    if (this.ward) {
      this.ward = false;
      const off2 = Math.hypot(this.x - fx, this.z - fz) || 1;
      this.vx = ((this.x - fx) / off2) * 2.5;
      this.vz = ((this.z - fz) / off2) * 2.5;
      this.invuln = TUNING.hurt.invuln;
      took('warded');
      this.events.warded();
      return 'blocked';
    }
    this.health = Math.max(0, this.health - damage);
    const away = Math.hypot(this.x - fx, this.z - fz) || 1;
    this.vx = ((this.x - fx) / away) * TUNING.hurt.knockback;
    this.vz = ((this.z - fz) / away) * TUNING.hurt.knockback;
    this.invuln = TUNING.hurt.invuln;
    this.enter('hurt');
    took('hurt');
    this.events.hurt();
    if (this.health === 0) this.events.down();
    return 'hurt';
  }

  revive(): void {
    this.health = this.maxHealth;
    this.vx = this.vz = 0;
    this.enter('move');
  }
}

export function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}
