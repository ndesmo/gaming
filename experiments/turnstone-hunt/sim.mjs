// Checks the prototype's two doubts without a screen:
// 1. Is the player's (treble's) path in every method the same simple rule?
// 2. How forgiving is it: what does a careless player achieve?
import { course, placeOf, treblePathByRule, trebleBobPathByRule, METHODS, COUNTEREXAMPLES } from "./hunt.mjs";

function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

let allOk = true;
for (const [name, [n, pn], expect] of [...Object.entries(METHODS).map(([k, v]) => [k, v, true]), ...Object.entries(COUNTEREXAMPLES).map(([k, v]) => [k, v, false])]) {
  const rows = course(n, pn);
  const actual = rows.map((r) => placeOf(r, 0));
  const rule = treblePathByRule(n, rows.length);
  const bob = trebleBobPathByRule(n, rows.length);
  const same = actual.every((p, i) => p === rule[i]);
  const sameBob = actual.every((p, i) => p === bob[i]);
  allOk &&= (same || sameBob) === expect;
  const distinct = new Set(rows.slice(0, -1).map((r) => r.join(""))).size;
  console.log(`${name}: ${rows.length - 1} changes, ${distinct} distinct rows, treble follows the plain-hunt rule: ${same}; the treble-bob rule: ${sameBob}`);
  const birdMoves = rows.slice(1).reduce((s, r, i) => s + r.filter((b, p) => b !== 0 && rows[i][p] !== b).length, 0);
  console.log(`  birds change place ${birdMoves} times while the player moves ${actual.slice(1).filter((p, i) => p !== actual[i]).length} times`);
}

// Careless players over Plain Bob (60 changes). A miss is a beat where the
// player is not in the treble's place. The flock forgives up to 2 misses in a row.
const [n, pn] = METHODS["Plain Bob"];
const rows = course(n, pn);
const target = rows.map((r) => placeOf(r, 0));
function play(policy, rng) {
  let p = 0, missRun = 0, hits = 0;
  for (let t = 1; t < target.length; t++) {
    p = policy(p, t, rng);
    if (p === target[t]) { hits++; missRun = 0; } else if (++missRun > 2) return { done: false, beats: t, hits };
  }
  return { done: true, beats: target.length - 1, hits };
}
const policies = {
  "stands still": (p) => p,
  "random lane changes": (p, t, r) => Math.max(0, Math.min(n - 1, p + Math.floor(r() * 3) - 1)),
  "rule, but forgets to lie twice": (() => { let d = 1; return (p) => { if (p === n - 1) d = -1; if (p === 0) d = 1; return p + d; }; })(),
  "rule, 10% slips": (p, t, r) => (r() < 0.1 ? p : target[t]),
  "rule, 20% slips": (p, t, r) => (r() < 0.2 ? p : target[t]),
};
for (const [name, pol] of Object.entries(policies)) {
  const rng = mulberry(7);
  let done = 0, beats = 0;
  for (let i = 0; i < 1000; i++) { const r = play(pol, rng); done += r.done; beats += r.beats; }
  console.log(`${name}: finishes ${(done / 10).toFixed(1)}% of courses, average ${(beats / 1000).toFixed(1)} beats before the flock scatters or rounds`);
}
process.exit(allOk ? 0 : 1);
