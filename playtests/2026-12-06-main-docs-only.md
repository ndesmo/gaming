sha: 543ad5f
date: 2026-12-06
worker: playtester
---
## Played
- Full `npx playwright test` on 543ad5f: 33 passed, 1 failed (12.9 min). [measured]
- Re-ran the failing test alone: both "damaged save" variants passed (3.4 s, 9.1 s). [measured]
- `npm run capture`: 8 frames, 62-65k triangles, 121-231 draw calls. Viewed the contact sheet. [measured, observed]
- Changes since the last report (d692a93): only `staffing/` and `playtests/` text. No game code changed. [measured via git diff --stat]

## Broken
- `robustness.spec.ts:89` "a damaged save (missing fields) is kept aside and the game still starts" failed once in the full suite: mode never reached `play` within 5 s (line 102). It passes alone. This is already filed as #166 (flaky on main), so no new issue. [measured]

## Confusing or unfair
- `dim-ring` frame is almost black. The player and one stone are readable but the surroundings are not. [observed in the capture; not judged against night-time intent]
- `start-reverse` frame: the camera sits low and looks into tall grass and the tops of trunks. The player is readable, the destination is not. [observed]

## Weakest moment
- `dim-ring` capture: the near-black canopy fills the top half of the frame. [observed]

## Better than last time
- Nothing to compare: no game code changed.

## Not checked
- The required mischief/exploration run (sequence break, mid-task save/reload). This pass played only the suite and the captures, because main had no game-code change.
- Touch input, audio, performance over time (`state().render` was not sampled).
