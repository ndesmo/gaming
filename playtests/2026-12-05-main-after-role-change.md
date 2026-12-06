sha: d692a93
date: 2026-12-05
worker: playtester
---
## Played
- Full `npx playwright test` on d692a93: 32 passed, 2 failed (both in `touch.spec.ts`), 11.6 min. [measured]
- Re-ran the two failures alone (`-g "largest text on a small phone|held upright: a hint"`): 2 passed in 15.7 s. [measured]
- `npm run capture` (9 views, contact sheet looked at). Draw calls 125-212, triangles 63k-65k. [measured]
- Changes since the last report (0752ae9) are tooling/role commits (#159, #160), plus whatever merged between; no gameplay scripted by me.

## Broken
- Flaky under full-suite load: `touch.spec.ts:332` "held upright: a hint asks to turn the phone..." failed at `touch.spec.ts:352` (`expect(s.gain).toBeLessThan(0.01)`, "silent under the hint"): audio was still audible under the portrait hint. Passes alone. Repro: run the whole suite; it failed once in one run. [measured, 1 of 2 runs; not reproduced alone]. Could be a real timing gap (gain not yet ramped down when sampled) rather than test noise.
- `touch.spec.ts:299` "action button at the largest text on a small phone" also failed once in the full run, passed alone; I did not capture its error text. [measured pass/fail only]
- Not filed as an issue: search of the tracker returned unrelated repos' issues, so I could not tell whether one is already open. Needs a human/critic to file `weakness, severity:minor` if it recurs.

## Confusing or unfair
- `dim-ring` capture: the camera sits under a dark canopy mass that fills the top third of the frame; the player is readable but little else. [observed, one frame]
- `start-reverse` capture: a hazy yellow bloom washes out the middle of the frame, and the player reads grey rather than the blue seen in every other view. May be lighting facing the sun; I did not check. [observed, one frame]

## Weakest moment
`start-reverse` (capture frame): the bloom over the grass hides the ground ahead of the player.

## Better than last time
Nothing claimed; no comparison run.

## Not checked
No mischief goal this pass (sequence break, mid-task save/reload). Perf drift in `state().render` beyond capture draw-call counts. Audio, text correctness in dialogue, the ending.
