/**
 * Prototype for dreams/2026-12-05-the-cable-sings-in-tune.md. Isolated: imports from src/, and
 * nothing in src/ imports it.
 *
 * Model: the household hauls a new cable across a gorge to a work song. The caller sings; on the
 * last beat of each bar everyone heaves, and the player presses haul. A heave close to the beat
 * adds tension; a press far from any heave makes the line slip. The cable's pitch follows string
 * physics (frequency grows with the square root of tension), so it rises from slack and sour to
 * exactly the song's tonic at full tension. Verses end where the cable passes a consonant
 * interval below the tonic (octave, fifth, fourth), and the crew belays there: tension never falls
 * below the last verse reached.
 */
import { Rng } from '../../src/engine/rng.ts';

export const BPM = 84;
export const BEAT = 60 / BPM;
export const BAR = 4 * BEAT;
/** A heave lands on beat 4 of every bar. */
export const heaveTime = (bar: number): number => bar * BAR + 3 * BEAT;

export const FULL_WINDOW = 0.09;
export const HALF_WINDOW = 0.18;
export const FULL_PULL = 1 / 24;
export const HALF_PULL = FULL_PULL / 2;
export const SLIP = FULL_PULL * 0.6;
/** The crew alone gains this much per heave, so an idle player is slow, never stuck. */
export const CREW_PULL = FULL_PULL / 6;

/** Fractions of full tension where the cable sounds an octave, a fifth and a fourth below. */
export const CHECKPOINTS = [0.25, 2 ** (-7 / 6), 2 ** (-5 / 6), 1];

/** Cents below the tonic at a given tension fraction: 1200 * log2(sqrt(t)). */
export const centsBelow = (t: number): number => (t <= 0 ? -Infinity : 600 * Math.log2(t));

export interface HaulResult { bars: number; seconds: number; slips: number; verseBars: number[] }

/**
 * Runs one haul against a list of press times (seconds); stops at full tension or maxBars.
 * With `assist`, the first press anywhere in a bar is a full heave and extra presses are ignored.
 */
export function haul(presses: number[], maxBars = 200, assist = false): HaulResult {
  let tension = 0, floor = 0, cp = 0, slips = 0;
  const verseBars: number[] = [];
  let i = 0;
  for (let bar = 0; bar < maxBars; bar++) {
    const h = heaveTime(bar);
    let pulled = 0;
    const barEnd = (bar + 1) * BAR;
    while (i < presses.length && presses[i] < barEnd) {
      const d = Math.abs(presses[i] - h);
      if (assist) { if (pulled === 0) pulled = FULL_PULL; i++; continue; }
      if (pulled === 0 && d <= FULL_WINDOW) pulled = FULL_PULL;
      else if (pulled === 0 && d <= HALF_WINDOW) pulled = HALF_PULL;
      else { tension -= SLIP; slips++; }
      i++;
    }
    tension = Math.max(floor, tension + pulled + CREW_PULL);
    while (cp < CHECKPOINTS.length && tension >= CHECKPOINTS[cp] - 1e-9) {
      floor = CHECKPOINTS[cp]; verseBars.push(bar + 1); cp++;
    }
    if (tension >= 1 - 1e-9) return { bars: bar + 1, seconds: barEnd, slips, verseBars };
  }
  return { bars: maxBars, seconds: maxBars * BAR, slips, verseBars };
}

function gauss(rng: Rng): number {
  const u = Math.max(rng.next(), 1e-12), v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** A player who presses once per heave with timing error of the given spread (seconds). */
export function timedPlayer(rng: Rng, sigma: number, bars = 200): number[] {
  return Array.from({ length: bars }, (_, b) => heaveTime(b) + gauss(rng) * sigma);
}

/** A player who ignores the song and presses every `gap` seconds. */
export function masher(gap: number, bars = 200): number[] {
  const out: number[] = [];
  for (let t = 0.05; t < bars * BAR; t += gap) out.push(t);
  return out;
}
