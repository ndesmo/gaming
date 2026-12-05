sha: 58358cb
date: 2026-12-05
worker: playtester
---
## Played
- Full `npx playwright test` on 58358cb: 24 passed, 0 failed (4.7m). Includes the new touch specs. [observed]
- `npm run capture`: all 8 views rendered. Draw calls 121-231, triangles 62-66k, same as the earlier report today. [observed]
- Changes since the last report (6f33a37): touch controls (#96, #129): floating stick, camera drag, action button. The commits after that touch only settings and tooling. Touch was played only through the specs. [observed]

## Broken
- Nothing found. [observed]

## Confusing or unfair
- Nothing new found. Touch was exercised only by the automated specs, not by hand. [not checked]

## Weakest moment
- `glade` capture: the ground in the middle of the frame is large, flat-shaded brown triangles with visible stepped facets and almost no grass. It reads as a bare tiled floor next to the grassy `start` frame. [observed, .captures/playtest-2026-12-05b/glade.png]

## Better than last time
- 17 passed last report, 24 now, and no load timeout in either run. [observed]

## Not checked
- No mischief or sequence-break exploration this pass.
- No real touch device, and no audio.
- No performance trend beyond the capture numbers.
