sha: 704185b
date: 2026-12-06
worker: playtester
---
## Played
- Full `npx playwright test --reporter=list` on 704185b: 15 passed, 11 failed, 40.1 min; the run was cut off by its background limit (26 of 38 tests reported). [measured]
- The critic's vite servers and other roles' browsers ran on the same machine, so timings (3.6-4.1 min per test, vs seconds alone) are inflated. [observed from the process list]
- Re-ran two failures alone, same sha: both failed again. [measured]
- `npm run capture`: 8 frames, 63-65k triangles, 125-212 draw calls. Viewed the contact sheet. [measured, observed]
- Changes since the last report (543ad5f): the player is drawn as the rig figure (`player-figure.ts`) with lean and look-at; `game.ts`, `player.ts`, `rig-clips.ts` changed. [measured via git diff --stat]

## Broken
- `rig.spec.ts:177` "leans into turns and looks at the keeper": at `rig.spec.ts:184`, after holding W for 30 ticks, `figure.lean` is `NaN` (expected < 0.02). Fails alone. Repro: `npx playwright test -g "leans into turns"`. Unverified guess: `Player.turnToward` computes `turned / dt` (`player.ts:207`), NaN when `dt` is 0, feeding `root.rotation.z` (`player-figure.ts:277`). Issue #185. [measured failure; cause not confirmed]
- `slice.spec.ts:55` "G1: every briar lunge is telegraphed ...": hit the 180 s timeout, fails alone. Issue #186. [measured] Under load, `slice.spec.ts:122` and `:162` (hitstop) also timed out at ~4 min; not re-run alone. [observed]
- Not re-run alone, cause unknown: the 3 fuzz tests (`robustness.spec.ts:27`, ~3.7 min each), the damaged-save test (`robustness.spec.ts:89`, known flaky #166), `slice.spec.ts:187`, `touch-slice.spec.ts:167`, `touch.spec.ts:24` (the touch ones show 0 ms, so they probably never ran; known pattern #164). [observed]
- Whether the slice timeout relates to NaN state from the rig change is untested.

## Confusing or unfair
- `dim-ring` frame is near-black; a pillar and a stone are readable, the rest is not (same as before; #119 family). [observed]
- `start-reverse`: camera looks into grass and trunk tops; the destination is not readable. Same as before. [observed]

## Weakest moment
- The failing lean test: `state().figure.lean` is NaN during an ordinary W-hold. [measured]

## Better than last time
- Nothing with comparison evidence. The player is now a figure with a head, arms and legs; no same-frame comparison was made. [observed]

## Not checked
- The mischief run (sequence break, mid-task save/reload); the suite used the time.
- Whether the NaN is visible on screen; no frame was taken during the failure.
- Touch input, audio, `state().render` over time.
