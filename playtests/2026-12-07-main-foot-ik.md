sha: b9db865
date: 2026-12-07
worker: playtester
---
## Played
- Changes since the last report (5f5ba03): foot IK and sole tipping on the player rig (#192), per-worktree dev ports (#202); the diff touches `src/game/game.ts`, `src/game/player.ts`, `src/render/player-figure.ts`, `vite.config.ts` [verified: `git diff --stat 5f5ba03 origin/main -- src content assets ...`].
- Full suite `npx playwright test`: 40 passed, 1 failed (`touch.spec.ts` "a phone player can wake..."), 11.9 min [verified: `.captures/suite-1207.log`]. The failure was `ENOENT` on a Playwright trace file under `test-results/`, which my own overlapping runs probably deleted. Re-run alone it passed [verified: `npx playwright test touch.spec.ts -g "phone player can wake"`]. Not filed as a regression.
- The rig spec's slope test printed the lower ankle 0.041-0.249 m over its ground on the slope against 0.056-0.268 m on the flat [verified: suite output, `rig.spec.ts:242`].
- Captures: `.captures/playtest-2026-12-07/` (start, start-reverse, keeper, glade, briars, dim-ring, north, secret, sheet), draw calls 121-231, triangles 62k-65.6k [measured: capture output].
- Frames looked at: in `start.png`, `keeper.png`, `glade.png`, `briars.png`, `north.png` the player stands on the ground with dark boots below a blue coat. In `secret.png` the player stands in front of rocks and the feet are hidden by the rock edge [observed: those frames].

## Broken
Nothing reproduced. No console or page errors in the suite or the mischief run [measured].

## Confusing or unfair
- Escape does nothing during a keeper dialogue. With the keeper's first line showing, one tap of Escape left `mode: dialogue`, and a second tap too; no pause menu opened [measured: scratch spec, mode read after each tap]. A player who wants the options mid-conversation has to finish or skip it first. May be intended; no design note found. [agent-judgment]
- After `loadSave` the game sits on `mode: title`, and the dialogue the save was taken in is gone. Pressing E started play and 12 more E taps landed on the keeper's line 2, "Watch for the breath before the lunge." [measured: scratch spec]. I did not check what Continue shows in a real session.

## Mischief
Goal (not tried in earlier reports): wrong-mode input during a dialogue, then a save taken mid-dialogue.
Inputs, real keys, scratch spec (not committed): at the keeper, `E` to start talking; `Escape` tap twice; taps of `J`, `Space`, `J`, `ShiftLeft`, `J`; hold `W`+`A` for 30 ticks; `saveData()`, page reload, `loadSave()`; `E` once, then 12 more `E` taps.
Result: mode stayed `dialogue` throughout. Position stayed (-20.75, 32.26) while W/A were held, so the player cannot walk out of a conversation. The attack, dodge and guard taps advanced the keeper from line 0 to a later line ("There's a lantern by the path..."), so those keys count as advance. hp stayed 4, no errors [measured: scratch spec].

## Weakest moment
`.captures/playtest-2026-12-07/keeper.png`: the player's back covers most of the keeper standing directly behind them; only the keeper's hood and the top of the coat show above and beside the player [observed: keeper.png].

## Better than last time (only with comparison evidence)
Nothing compared against a frame from the last report, so none claimed.

## Not checked
- Whether the foot IK looks right in motion by eye; only the spec's numbers and still frames.
- Continue from the title after a real reload. Audio, gamepad, real-GPU performance, `state().render` drift beyond capture counts.
