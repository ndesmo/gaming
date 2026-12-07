# The evening line

From [`dreams/2026-12-05-the-evening-line.md`](../../dreams/2026-12-05-the-evening-line.md).

**Question.** Can one year of a child's growth be *seen*, with no sound and no text, as the
distance between last year's scratch and where the head of this year's shadow falls on a strip
of flagstones? And at what sun height does that stop working?

**Run.** With `npx vite` serving the repository on port 5173:
`node experiments/noon-marks/shoot.mjs .captures/noon-marks` renders four frames (Playwright,
software GL). Page parameters: `alt` (sun altitude, degrees), `view` (`wide`, `tip`, `above`),
`grow` (this year's height over last year's).

**What it found** (run on 2026-12-05; captures are local, regenerate with the command above):

- The arithmetic decides it. Shadow length is height over tan(altitude). For the 1.60 m
  figure and 3 % growth, the tip moves **0.46 m at 6°** and **0.08 m at 30°** (printed by the
  page as `yearStep`). At a northern midsummer noon (about 56°) it would be about 3 cm: invisible.
  The instrument only works with a grazing sun, at the very end of the day.
- At 30° the year marks crowd into a smudge a hand long (`above-alt30-g1.03.png`). At 6° they
  spread down several flagstones and each lane reads as a ladder (`above-alt6-g1.png`).
- The engine's shadow map loses the shadow's head at 6°: the far end of the shadow is soft and
  thins out before it reaches the mark it should touch. Between `tip-alt6-g1.png` and
  `tip-alt6-g1.03.png` the end visibly advances, but it does not land crisply on a scratch.
  A real build should draw the head's shadow analytically (project the head point along the sun,
  as the glade puzzle already computes its shadow) or fit a tight shadow camera to the strip.

**Verdict.** The idea is buildable, but only as an evening scene with a computed shadow tip. Not
a game feature; nothing in `src/` imports this.
