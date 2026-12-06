/** Run: node --experimental-strip-types experiments/haul-and-sing/sim.ts */
import { Rng } from '../../src/engine/rng.ts';
import { BAR, CHECKPOINTS, centsBelow, haul, masher, timedPlayer } from './haul.ts';

console.log('verse ends (tension, cents below tonic):',
  CHECKPOINTS.map((t) => `${t.toFixed(3)} / ${Math.round(centsBelow(t))}`).join(', '));

const rows: [string, (seed: number) => number[]][] = [
  ['tight (sd 30 ms)', (s) => timedPlayer(new Rng(s), 0.03)],
  ['typical (sd 70 ms)', (s) => timedPlayer(new Rng(s), 0.07)],
  ['sloppy (sd 140 ms)', (s) => timedPlayer(new Rng(s), 0.14)],
  ['very loose (sd 250 ms)', (s) => timedPlayer(new Rng(s), 0.25)],
  ['masher (every 150 ms)', () => masher(0.15)],
  ['masher (every 400 ms)', () => masher(0.4)],
  ['idle', () => []],
];
for (const assist of [false, true]) for (const [name, make] of rows) {
  if (assist && name === 'tight (sd 30 ms)') console.log('-- assist on --');
  const runs = Array.from({ length: 50 }, (_, s) => haul(make(s + 1), 200, assist));
  const secs = runs.map((r) => r.seconds).sort((a, b) => a - b);
  const med = secs[25], slips = runs.reduce((a, r) => a + r.slips, 0) / runs.length;
  console.log(`${name.padEnd(24)} median ${med.toFixed(0).padStart(4)} s  (${(med / BAR).toFixed(0)} bars)  ` +
    `slips/run ${slips.toFixed(1)}  verse bars ${runs[0].verseBars.join(',')}`);
}
