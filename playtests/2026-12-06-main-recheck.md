sha: 9a3cfea
date: 2026-12-06
worker: playtester
---
## Played
- Full `npx playwright test` on 9a3cfea: 34 passed, 0 failed (9.5 min). [measured]
- `npm run capture`: 8 frames plus contact sheet, viewed. Same compositions as the earlier report today. [observed]
- Changes since the last report (543ad5f): only the report file `playtests/2026-12-06-main-docs-only.md`. No game code changed. [measured via git diff --stat]

## Broken
- Nothing new. The flaky "damaged save" test (#166) did not fail this run, which is one passing run, not a fix. [measured]

## Confusing or unfair
- `dim-ring` is still near-black: player and one stone readable, canopy fills the top half. [observed]
- `start-reverse` still looks into grass and trunk tops; the destination is not readable. [observed]

## Weakest moment
- `dim-ring` capture, as above. [observed]

## Better than last time
- Suite result: 34/34 here against 33/34 in the earlier run, on the same game code. This is flake variance, not improvement. [measured]

## Not checked
- The mischief run (sequence break, mid-task save/reload). Skipped again because no game code changed.
- Audio, and `state().render` over time.
