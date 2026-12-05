sha: dcf8dd9
date: 2026-12-04
worker: playtester
---
## Played
- Full `npx playwright test` on dcf8dd9: 15 passed, 1 failed (4.9m). [observed]
- `npm run capture` (software rendering, gpu:false): start, start-reverse, keeper, briars, dim-ring, north, secret rendered; glade shows only the loading screen. Looked at the contact sheet. [observed]
- Changes since the last report (b4c9f040): Keeper model rework, hitstop on both sides, pause owner-only. Keeper is visible beside the player in `keeper.png`.

## Broken
1. Intermittent load timeout. `slice.spec.ts:261` "counting stone" failed in the full run at `page.goto('/?test=1')` (harness.ts:18). Re-run alone: passes (7.4s). [observed, 1 fail / 1 pass]
2. Capture glade view: `waitForFunction(__game.ready)` timed out at 60s (capture.mjs:73); the glade frame is the "Loading the proving ground..." screen and capture exits with an error. [observed once]
   Both look like slow startup under load (software GL), not a logic regression. Cause undiagnosed. Issue #104.

## Confusing or unfair
- `start-reverse.png`: camera looks up a grassy slope with no landmark. [observed, single frame]
- `dim-ring.png`: very dark; player readable, surroundings not. [observed, single frame]

## Weakest moment
glade capture: ~60s on the static loading screen (final frame of view `glade`).

## Better than last time
Not compared.

## Not checked
No mischief route this pass. Save/reload mid-task, performance drift (draw calls 114-217, ~62-65k triangles seen), audio, real-GPU performance, hitstop feel.
