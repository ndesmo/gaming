/**
 * Fixed-timestep simulation decoupled from rendering.
 *
 * Simulation always advances in TICK-second steps, so gameplay is identical at 30, 60 or 144 fps
 * and reproducible under test. In `manual` mode (test harness) nothing advances on its own: the
 * harness calls `step(n)` and the game renders once afterwards. Wall-clock time never enters the
 * simulation.
 */
export const TICK_HZ = 60;
export const TICK = 1 / TICK_HZ;
const MAX_CATCH_UP = 5; // ticks per frame; beyond this the game slows rather than spiralling

export interface LoopHooks {
  tick(dt: number): void;
  render(alpha: number, frameDt: number): void;
}

export class Loop {
  private acc = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  ticks = 0;

  constructor(private hooks: LoopHooks, readonly manual = false) {}

  start(): void {
    if (this.manual || this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      const frameDt = Math.min(0.25, (now - this.last) / 1000);
      this.last = now;
      this.acc += frameDt;
      let n = 0;
      while (this.acc >= TICK && n < MAX_CATCH_UP) {
        this.hooks.tick(TICK);
        this.ticks++;
        this.acc -= TICK;
        n++;
      }
      if (n === MAX_CATCH_UP) this.acc = 0;
      this.hooks.render(this.acc / TICK, frameDt);
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Advance exactly `n` ticks, then render one frame (manual mode). */
  step(n: number, render = true): void {
    for (let i = 0; i < n; i++) {
      this.hooks.tick(TICK);
      this.ticks++;
    }
    // The frame covers all n ticks, so render-time smoothing (camera, fades) catches up too.
    if (render) this.hooks.render(1, Math.max(1, n) * TICK);
  }
}
