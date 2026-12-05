sha: b4c9f040
date: 2026-12-04
worker: playtester
---
## Played
- Full suite `npx playwright test`: 14/14 passed (4.8 m) [measured].
- `npm run capture`: 8 views, draw calls 129-236, triangles 62k-66k [measured]. Budget test caps are 320 calls / 200k tris, so there is wide headroom.
- Changes since the last report (none on file): the quartered shield HUD replaced hearts (#1). The shield is visible in the start, pell, glade and dim-ring captures [observed in frames].
- Mischief: skipped Pell and the briars, took the lantern at once, walked to the west socket, then reloaded the page mid-task (scratch spec, not committed).

## Broken
- None reproduced. No console or page errors in any run [measured].

## Confusing or unfair
- Sequence break: with `flags: []` (no `met-pell`, no `briars-cleared`) the lantern can be taken and the seal opened. The result was `seal {coverage:1, open:true}`, flags `['seal-opened']` [measured, via a checkpoint teleport near the lantern, so the walk past the briars is not proven]. If the briars are meant to gate the ring, nothing enforces it. If they are optional, nothing tells the player so. Needs a director decision.
- After `page.reload()` the game returns to `mode: title`. The lantern reset to its start position, the seal was closed again and flags were `[]` [measured]. I did not check whether Continue restores this state. The checkpoint hook may bypass the save path, so this may be a test artefact, not a bug.

## Weakest moment
- `dim-ring.png` (capture view "dim-ring"): the frame is nearly black above the horizon, and the standing stone is a flat grey slab. It is hard to tell where to go or what the stone is. [observed in frame; a legibility judgement, not a measurement]

## Better than last time
- No earlier report to compare against.

## Not checked
- Whether Continue after reload restores the seal and lantern state in a real play-through.
- Performance over time (only single-frame render counts).
- Gamepad and touch input, other browsers, window sizes other than the default.
- Audio.
- Whether the briars can actually be walked past with real input and no fight.
