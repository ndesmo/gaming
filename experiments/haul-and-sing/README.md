# Haul and sing

From [`dreams/2026-12-05-the-cable-sings-in-tune.md`](../../dreams/2026-12-05-the-cable-sings-in-tune.md).

**Question.** If the household hauls a bridge cable to a work song and the cable's pitch follows
string physics (frequency grows with the square root of tension), (a) do natural verse breaks
fall out of the physics, and (b) can heave timing be forgiving enough for loose players while
still giving mashing nothing?

**Run.** `node --experimental-strip-types --no-warnings experiments/haul-and-sing/sim.ts`
(Node 22). Output of the run on 2026-12-05 is in [`sim-output.txt`](sim-output.txt). Simulated
players draw their timing error from the studio's `Rng`, 50 seeds each.

**Result** [verified: sim-output.txt, simulated players only, nobody has heard or played this]:

- The cable passes an octave, a fifth and a fourth below the tonic at 25 %, 44.5 % and 56.1 %
  of full tension, and reaches the tonic at 100 %. Used as verse ends, that gives verses of
  6, 4, 2 and 9 bars for a well-timed player: three short climbs and one long final push.
- Halfway (50 %) the cable sits exactly a tritone below the tonic, between the fifth and the
  fourth: the sourest point comes just before the third verse.
- Timing: players with 30 to 70 ms spread finish in about a minute (21 to 23 bars at 84 BPM);
  140 ms in about 100 s; 250 ms takes 220 s, too long. Mashers never finish within 200 bars,
  and an idle player finishes in about 411 s on the crew's pull alone, so ignoring the song beats
  mashing it, and nobody is stuck forever.
- An assist option (any one press in a bar is a full heave) brings every pressing player to the
  60 s line. It removes mashing's penalty too; that is acceptable for an accessibility option.

**Verdict.** The physics gives the structure for free; the timing numbers are a starting point.
What it cannot answer: whether the rising, in-tune cable *feels* triumphant. That needs people
to listen (no audio was built here).
