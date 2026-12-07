// The sleepwalker's remembered floor: pure logic, no rendering, no randomness.
// A sleeper walks a remembered route. Each stride she lays a "remembered plank" under her foot.
// A plank is solid from the moment it is laid until LIFE seconds later. Off the real ground,
// you stand only on a live plank.

export interface Vec2 { x: number; z: number }

export interface Plank { x: number; z: number; born: number }

export interface Params {
  sleeperSpeed: number;  // m/s, an old woman walking in her sleep
  stride: number;        // m between planks
  plankRadius: number;   // m, how far from a plank's centre you can stand
  life: number;          // s a plank stays solid
  glow: number;          // m, radius around her (her candle) where the old floor is whole; 0 = boards only
}

export const DEFAULTS: Params = { sleeperSpeed: 1.1, stride: 0.7, plankRadius: 0.55, life: 2.2, glow: 0 };

/** Position along a polyline at distance d (clamped to its end). */
export function along(route: Vec2[], d: number): Vec2 {
  let left = Math.max(0, d);
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i], b = route[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= len) { const t = left / len; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; }
    left -= len;
  }
  return { ...route[route.length - 1] };
}

export function routeLength(route: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < route.length - 1; i++) s += Math.hypot(route[i + 1].x - route[i].x, route[i + 1].z - route[i].z);
  return s;
}

export class Sleepwalk {
  t = 0;
  planks: Plank[] = [];
  private laid = 0;
  private wasOnGap = false;
  route: Vec2[];
  p: Params;
  onGap: (q: Vec2) => boolean;
  constructor(route: Vec2[], p: Params, onGap: (q: Vec2) => boolean) {
    this.route = route; this.p = p; this.onGap = onGap;
  }

  get distance(): number { return Math.min(this.t * this.p.sleeperSpeed, routeLength(this.route)); }
  get sleeper(): Vec2 { return along(this.route, this.distance); }

  step(dt: number): void {
    this.t += dt;
    while (this.laid * this.p.stride <= this.distance) {
      const at = this.laid * this.p.stride, r = this.p.plankRadius;
      const q = along(this.route, at);
      // a board is laid wherever it would reach over the gap, so the far lip is covered too
      if (this.onGap(q) || this.onGap(along(this.route, at - r)) || this.onGap(along(this.route, at + r))) this.planks.push({ ...q, born: this.t });
      this.laid++;
    }
    // The first remembered board appears the moment her foot leaves the real edge (the old
    // bridge's abutment), so nobody steps off into nothing before she has laid one.
    const here = this.sleeper, nowOnGap = this.onGap(here);
    if (nowOnGap && !this.wasOnGap) this.planks.push({ ...here, born: this.t });
    this.wasOnGap = nowOnGap;
    this.planks = this.planks.filter((k) => this.t - k.born < this.p.life);
  }

  /** 0..1 how solid a plank is now (for drawing: fades in fast, fades out over the last third). */
  solidity(k: Plank): number {
    const age = this.t - k.born;
    if (age < 0.12) return age / 0.12;
    const fadeStart = this.p.life * 0.66;
    return age < fadeStart ? 1 : Math.max(0, 1 - (age - fadeStart) / (this.p.life - fadeStart));
  }

  supports(q: Vec2): boolean {
    if (!this.onGap(q)) return true;
    const me = this.sleeper;
    if (this.p.glow > 0 && Math.hypot(me.x - q.x, me.z - q.z) <= this.p.glow) return true;
    return this.planks.some((k) => Math.hypot(k.x - q.x, k.z - q.z) <= this.p.plankRadius);
  }
}
