sha: 6f33a37
date: 2026-12-05
worker: playtester
---
## Played
- Full `npx playwright test` on 6f33a37: 17 passed, 0 failed (5.0m). No load timeout this run (last report: 1 of 16 failed). [observed]
- `npm run capture`: all 8 views rendered, including glade (last report: loading screen). Looked at the contact sheet. Draw calls 121-231, triangles 62-66k. [observed]
- Changes since the last report (dcf8dd9): ground variety/breakup (#44, #81), foliage backlight and brightness jitter (#47).

## Broken
- Nothing broken in the suite or capture. The load timeouts (#104) did not reproduce in one run; that is one sample, not a fix. [observed once]

## Confusing or unfair
- `north.png`: a large near-black tree trunk and crown fill the right third of the frame, against lit trees beside it. Reads as a hole, not a shaded tree. The foliage change says no crown should be black, but the trunk and its crown here are. [observed, single frame]
- `glade.png`: the ground in the lower-middle shows a diamond lattice of flat triangle facets with hard edges, more visible than at `start`. Reads as mesh seams, not terrain. [observed, single frame]

## Weakest moment
- `glade.png` (capture view "glade"): the foreground ground is a large tan area of visible triangle facets, with no grass or detail near the player.

## Better than last time
- Glade capture now completes and renders (last report: stuck on the loading screen). One sample each, so it may be luck, not a fix. [observed]

## Not checked
- No scratch-spec mischief run this pass (sequence break, wrong-order interaction). Only the existing robustness spec's save/reload and fuzz were exercised.
- Audio, gamepad, real GPU performance (capture uses software rendering).
- Whether the black trunk in `north.png` is the intended "landmark crowns stay dark" rule (commit 75bc913) or a defect.
