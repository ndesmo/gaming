// Measures the following window: a bot walks the sleeper's own route, `lag` metres behind her
// (and with some sideways wobble), and we see whether it reaches the far side.
// Run: node --experimental-strip-types experiments/sleepwalk/check.ts
import { DEFAULTS, Sleepwalk, along, routeLength, type Params } from './logic.ts';
import { ROUTE, onGap } from './route.ts';

function attempt(p: Params, lag: number, wobble: number, playerSpeed: number): boolean {
  const s = new Sleepwalk(ROUTE, p, onGap);
  const dt = 1 / 60;
  let d = -lag; // the bot's distance along the route
  for (let i = 0; i < 60 * 30; i++) {
    s.step(dt);
    // the bot keeps `lag` behind but can't exceed its own speed
    const want = s.distance - lag;
    d = Math.min(want, d + playerSpeed * dt);
    const base = along(ROUTE, d);
    const q = { x: base.x, z: base.z + Math.sin(i * 0.07) * wobble };
    if (!s.supports(q)) return false;
    if (d >= routeLength(ROUTE) - 0.01) return true;
  }
  return true;
}

const rows: string[] = [];
for (const [life, glow] of [[1.2, 0], [1.6, 0], [2.2, 0], [3.0, 0], [4.5, 0], [1.6, 1.5], [2.2, 1.5], [2.2, 2.0]]) {
  const p = { ...DEFAULTS, life, glow };
  // Too close and you are ahead of the last plank she laid; too far and her planks are gone.
  const ok: number[] = [];
  for (let lag = -1.4; lag <= 8; lag += 0.1) if (attempt(p, lag, 0.25, 4.5)) ok.push(lag);
  const minLag = ok.length ? ok[0] : NaN, maxLag = ok.length ? ok[ok.length - 1] : NaN;
  // the most sideways wobble survived at a comfortable 1.5 m lag
  let maxWob = 0;
  for (let w = 0; w <= 1.5; w += 0.05) if (attempt(p, 1.5, w, 4.5)) maxWob = w; else break;
  rows.push(`life ${life.toFixed(1)} s, glow ${glow.toFixed(1)} m: follow from ${minLag.toFixed(1)} to ${maxLag.toFixed(1)} m behind (${ok.length} of 94 lags pass); sideways slack ${maxWob.toFixed(2)} m at 1.5 m behind`);
}
console.log(rows.join('\n'));
