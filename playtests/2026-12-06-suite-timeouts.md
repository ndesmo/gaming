sha: fc1eeeb
date: 2026-12-06
worker: playtester
---
## Played
Full `npx playwright test` on fc1eeeb (docs-only change since the last report at 5f5ba03: the ledger merge #171). Observed [measured]: the run was stopped by the 2-hour background limit while at test 26 of 38 (`G1: the whole slice, start to end`), so the last 12 tests did not report. No capture run and no mischief exploration this pass: the suite consumed the whole budget of time.

## Broken
Seven of the first 25 tests failed [measured, run log `.captures-suite.log`, not committed]:
1. `rig.spec.ts:177` lean is `NaN` after holding W (`s.figure.lean`): already filed as #185.
2. `slice.spec.ts:55` G1 briar telegraph: 180 s timeout: already filed as #186.
3. `robustness.spec.ts:89` damaged save (null position): stays on `title` after KeyE: already filed as #166.
4. `robustness.spec.ts:27` fuzz "near the pond": 180 s timeout. Not filed before.
5. `slice.spec.ts:122` hitstop holds the sword and the briar: 180 s timeout. Not filed before.
6. `slice.spec.ts:162` reduce shake and hit pauses option shortens hitstop: 180 s timeout. Not filed before.
7. `slice.spec.ts:187` G1 light puzzle, wrong socket stays shut: failed (log line 153; reason not read).
Repro: `npx playwright test --reporter=line` on a clean checkout of fc1eeeb, Windows 11. Whether 4 to 7 fail on an idle machine is not established: other worktrees may have been running (see #178, a shared port 4174). Treat them as a cluster with #186.

## Confusing or unfair
Nothing observed first-hand this pass.

## Weakest moment
The suite itself: a full run takes over 2 hours here [measured] and tells no one which tests are slow because of the build and which because of the machine.

## Better than last time
Nothing with comparison evidence.

## Not checked
Tests 26 to 38 (whole-slice run, ending, touch, rest); `npm run capture` and every frame; mischief route; `state().render` numbers; whether failures 4 to 7 reproduce alone.
