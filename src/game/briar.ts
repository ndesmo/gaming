/**
 * The briar: a bramble that wakes up mean. The glade's first enemy teaches one lesson: everything
 * that is going to hurt you takes a breath first.
 *
 * Its decision for the player: hit it during the wind-up and stagger it, or dodge the lunge and
 * punish the long recovery. Only one briar attacks at a time (the attack token in Encounter).
 */
export type BriarState = 'idle' | 'approach' | 'telegraph' | 'lunge' | 'recover' | 'stagger' | 'dying' | 'dead';

export const BRIAR = {
  health: 3,
  noticeRange: 9,
  attackRange: 2.7,
  approachSpeed: 2.1,
  /** Wind-up before the lunge. Quality gate G1.3 (and every later combat gate) requires at least 0.3 s. */
  telegraph: 0.55,
  lunge: 0.26,
  // The lunge must reach a player standing at the range it attacks from (it once fell 5 cm
  // short, so standing still was always safe: a playtest caught it).
  lungeSpeed: 10,
  hitRadius: 1.3,
  recover: 0.85,
  stagger: 0.5,
  parriedStagger: 1.1,
  dying: 0.6,
  radius: 0.6,
} as const;

/**
 * Hitstop: on contact, the two parties to it (and only they) hold still for a moment, so the blow
 * reads as landing on something. Bystanders keep moving. Seconds, before the reduce-motion scale.
 */
export const HITSTOP = { hit: 0.065, parry: 0.1, reducedScale: 0.5 } as const;

export interface BriarTarget { x: number; z: number; receiveHit(fx: number, fz: number, damage: number): 'ignored' | 'blocked' | 'parried' | 'hurt' }

export interface BriarEvents { telegraph(b: Briar): void; lunge(b: Briar): void; hurt(b: Briar): void; died(b: Briar): void }

export class Briar {
  state: BriarState = 'idle';
  stateTime = 0;
  health: number = BRIAR.health;
  yaw = 0;
  private lungeDir = { x: 0, z: 1 };
  private hasHit = false;
  /** Seconds this briar is held in hitstop: no thinking, moving or state time while above zero. */
  hitstop = 0;
  /** Seconds the hurt flash shows. */
  flash = 0;

  constructor(readonly id: string, public x: number, public z: number, private events: BriarEvents) {}

  get alive() { return this.state !== 'dying' && this.state !== 'dead'; }

  private enter(s: BriarState) { this.state = s; this.stateTime = 0; this.hasHit = false; }

  update(dt: number, target: BriarTarget, mayAttack: () => boolean, releaseToken: () => void): void {
    if (this.hitstop > 0) { this.hitstop = Math.max(0, this.hitstop - dt); return; }
    this.stateTime += dt;
    this.flash = Math.max(0, this.flash - dt);
    const dx = target.x - this.x, dz = target.z - this.z;
    const dist = Math.hypot(dx, dz);
    const face = () => { this.yaw = Math.atan2(dx, dz); };

    switch (this.state) {
      case 'idle':
        if (dist < BRIAR.noticeRange) this.enter('approach');
        break;
      case 'approach':
        face();
        if (dist > BRIAR.noticeRange * 1.8) { this.enter('idle'); break; }
        if (dist > BRIAR.attackRange * 0.85) {
          this.x += (dx / dist) * BRIAR.approachSpeed * dt;
          this.z += (dz / dist) * BRIAR.approachSpeed * dt;
        }
        if (dist < BRIAR.attackRange && this.stateTime > 0.4 && mayAttack()) {
          this.enter('telegraph');
          this.events.telegraph(this);
        }
        break;
      case 'telegraph':
        face();
        if (this.stateTime >= BRIAR.telegraph) {
          this.lungeDir = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
          this.enter('lunge');
          this.events.lunge(this);
        }
        break;
      case 'lunge': {
        const k = 1 - this.stateTime / BRIAR.lunge;
        this.x += this.lungeDir.x * BRIAR.lungeSpeed * Math.max(0.2, k) * dt;
        this.z += this.lungeDir.z * BRIAR.lungeSpeed * Math.max(0.2, k) * dt;
        const hx = target.x - this.x, hz = target.z - this.z;
        if (!this.hasHit && Math.hypot(hx, hz) < BRIAR.hitRadius) {
          this.hasHit = true;
          const r = target.receiveHit(this.x, this.z, 1);
          if (r === 'parried') { releaseToken(); this.enter('stagger'); this.stateTime = -(BRIAR.parriedStagger - BRIAR.stagger); break; }
        }
        if (this.stateTime >= BRIAR.lunge) this.enter('recover');
        break;
      }
      case 'recover':
        if (this.stateTime >= BRIAR.recover) { releaseToken(); this.enter('approach'); }
        break;
      case 'stagger':
        if (this.stateTime >= BRIAR.stagger) this.enter('approach');
        break;
      case 'dying':
        if (this.stateTime >= BRIAR.dying) this.enter('dead');
        break;
      case 'dead':
        break;
    }
  }

  /** The player's sword connected. */
  takeHit(fromX: number, fromZ: number, damage: number, releaseToken: () => void): void {
    if (!this.alive) return;
    this.health -= damage;
    this.flash = 0.18;
    const d = Math.hypot(this.x - fromX, this.z - fromZ) || 1;
    this.x += ((this.x - fromX) / d) * 0.6;
    this.z += ((this.z - fromZ) / d) * 0.6;
    if (this.state === 'telegraph' || this.state === 'lunge' || this.state === 'recover') releaseToken();
    if (this.health <= 0) { this.enter('dying'); this.events.died(this); return; }
    // A hit interrupts the wind-up: punishing the breath is the reward for reading it.
    if (this.state !== 'recover') this.enter('stagger');
    this.events.hurt(this);
  }
}
