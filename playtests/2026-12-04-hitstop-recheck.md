sha: 5e57c62e
date: 2026-12-04
worker: playtester
---
## Played
- Full suite `npx playwright test`: 16/16 passed (4.0 m) [measured]. Two more tests than the baseline report (hitstop, reduce-shake option).
- `npm run capture`: 8 views plus pell and great-tree stills; draw calls 114-217, triangles 61.9k-65.0k [measured]; well under the 320 / 200k caps.
- Changes since b4c9f040: hitstop holds the sword and the struck briar, and a held player cannot be hit; the options menu saves only what was changed [from git log; covered by the two new passing tests].
- Mischief, scratch spec with real input and a save/reload: take the lantern, carry it to the west socket, save one tick after socketing, reload, load the save. Socket and lantern position were restored. After pressing E on the title screen and stepping 150 ticks the seal opened and `seal-opened` was set [measured]. Page errors: none.

## Broken
- Nothing found.

## Confusing or unfair
- After a reload plus `loadSave`, `mode` stays `title` and the world (the seal's progress included) does not tick until E is pressed. Whether a real continue flow exists is not checked: only the test hook was used [observed via hook; unverified as a player path].
- The dim-ring capture shows "Loading the proving ground…" faintly over the scene. `index.html` removes the overlay after a 0.8 s opacity fade (src/main.ts:40), so this is probably the capture catching the fade [observed in frame; cause inferred, not reproduced].

## Weakest moment
- `start-reverse.png`: looking back from the start shows an empty grassy slope under pale haze, with the player reading grey against it. Nothing there says which way to go [observed in frame].

## Better than last time
- Nothing claimed: no like-for-like comparison was run.

## Not checked
- Real-GPU performance (headless SwiftShader only).
- Whether the hitstop feels right; only that its tests pass.
- A real player continue-from-save path; audio; gamepad; touch.
- Sequence breaks beyond a seal flag set via hook.
