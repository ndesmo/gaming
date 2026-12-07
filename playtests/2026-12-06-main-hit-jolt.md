sha: 726596c
date: 2026-12-06
worker: playtester
---
## Played
- Full `npx playwright test` on 726596c: 39 passed, 1 failed (13.7 min). The failure is `robustness.spec.ts:89` "a damaged save (missing fields) is kept aside and the game still starts": after `KeyE` the mode did not become `play` within 5 s. This is the known flake tracked in #166 (it passed on 5f5ba03), so no new issue. [measured]
- `npm run capture`: 8 frames, 62-65.6k triangles, 121-231 draw calls (same range as the last report). Viewed the contact sheet. [measured, observed]
- Changes since the last report (5f5ba03): additive hit-jolt on the rig (#148), lean from turn rate (#177), staffing and supervisor tooling. [measured via git log]
- Mischief goal (scratch spec, not committed): hold strike (`KeyJ`), press `Escape` mid-swing, release `KeyJ` while paused, resume, save, reload the page, `loadSave`. `mode` was `paused` after Esc; no page errors; position restored to within 0.2 m of the glade point; health 4/4; `guarding` false; render 212 calls / 65k triangles. [measured]

## Broken
- Nothing new. The damaged-save flake (#166) recurred in the full suite. [measured]

## Confusing or unfair
- After `reload` + `loadSave`, `state().mode` read `title`, not `play`, 60 ticks later. The existing save/reload test checks flags and position but not mode, so this may be the intended "press a key to continue" state. I did not check what the player sees. [measured; intent unknown]
- `dim-ring` frame is almost black apart from the standing stone and the player. [observed]
- `north`: a close tree trunk covers the right fifth of the frame at the default camera. [observed]

## Weakest moment
- `dim-ring` capture: the readable area is a few metres around the player. Frame: `.captures/playtest-2026-12-06b/dim-ring.png` (not committed). [observed]

## Better than last time
- Not claimed. I did not compare hit-jolt frames against the previous build.

## Not checked
- Hit-jolt feel in live combat from several blow directions (only the existing `rig.spec.ts` assertions, which passed).
- Real GPU rendering and performance; touch input beyond the suite's touch specs.
- Whether the post-reload `title` mode shows a continue prompt.
