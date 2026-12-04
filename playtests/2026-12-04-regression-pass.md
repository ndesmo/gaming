sha: e3ab7c1
date: 2026-12-04
worker: playtester
---
## Played
- Full `npx playwright test` on origin/main e3ab7c1: 14/14 passed (4.3 min), including the whole-slice run (42 s simulated play), parry, light puzzle, ending/skip, counting-stone secret, save/reload, three fuzz runs and the render budget [observed in test output].
- `npm run capture`: 10 views, looked at the contact sheet. Draw calls 114-217, triangles 61.9k-65.0k across views [measured, captures.json]; no drift visible against the earlier report's views.
- Since the previous report (sha b4c9f040): src changed in game.ts, palette.ts, figures.ts, build.ts (-39 lines), audio.ts, schema.ts; mostly merges of process PRs [observed in git diff --stat]. The suite covers them; no regressions.

## Broken
- `glade` capture is the "Loading the proving ground..." overlay, not the scene [observed in frame, glade.png]. Already filed as #48; not re-filed.

## Confusing or unfair
- Nothing new this pass.

## Weakest moment
- `dim-ring` view: the canopy is a flat black mass across the top third and the ground reads as near-black with a pale slab; little to show where the ring's edge or the way out is [observed in frame, dim-ring.png]. Related to open PR #47 (foliage lighting), not yet on main.

## Better than last time
- Nothing claimed; no comparison frames taken.

## Not checked
- No new scratch-spec mischief this pass (the previous report covered a sequence break); no mid-task save/reload beyond the existing test.
- GPU rendering (capture ran with gpu: false), audio, gamepad/touch, other browsers, open PRs #36/#47/#49/#81.
