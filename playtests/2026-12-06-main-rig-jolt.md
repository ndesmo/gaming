sha: 8a521871
date: 2026-12-06
worker: playtester
---
## Played
- [measured] Full `npx playwright test` on main 8a52187 (after #190): stopped by my 10-minute limit; 7 passed, 6 failed, 27 did not run. Four failures were `worker process exited unexpectedly (code=3221225794)` (touch-slice, touch, slice shadow, robustness reload), an environment crash, not an assertion. Two were the rig jolt tests.
- [measured] Re-ran with `--workers=1`: robustness reload passes alone (16 s); rig.spec.ts has 3 assertion failures (below). The rest of the suite did not get a clean run.
- [observed: .captures/playtest-2026-12-06/sheet.png] `npm run capture`: 8 views, no loading text in any frame; draw calls 125-212, triangles 63-65k. Dim-ring view is nearly black apart from the stone (already #106).

## Broken
1. `rig.spec.ts:281` (side blow) and `:293` (blocked blow) fail on main, reproducibly with one worker (two runs). [measured] "no blow reached the player ... jolt undefined, hp 2". The sim emits `player-hurt` / `block` (ticks 76, 168, 169), but `state().figure.jolt` is `undefined`, so the test never sees a jolt. Repro: `npx playwright test --workers=1 -g "jolts the"`. Issue #193.
2. `rig.spec.ts:96`: `expect(t3[1]).toBeGreaterThan(0.05)` received 0.047 [measured, 2 of 2 runs]. Third-strike tip height is borderline.
3. Worker crash 0xC0000142 under the full suite on Windows [measured, 4 workers lost]; adds to #104 (suite not a trustworthy signal).

## Confusing or unfair
- Not assessed this pass.

## Weakest moment
- The suite itself: a ~20 minute run that loses a fifth of its tests to worker crashes cannot tell a maker whether main is healthy. [measured]

## Better than last time (only with comparison evidence)
- Rig lean NaN (#185) did not reproduce: `leans into turns` passed [measured, rig.spec.ts:177 in the --workers=1 run].
- Capture frames had no loading text (#101/#181), one run only.

## Not checked
- No scratch exploration or mischief run this pass (the suite consumed the time); #125 still applies.
- 27 tests never ran in the full run (G1 slice, touch-slice, hitstop, light puzzle, pond fuzz unverified on this sha).
- `state().render` drift not compared with the previous report.
