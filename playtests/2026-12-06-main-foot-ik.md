sha: c734ee2
date: 2026-12-06
worker: playtester
---
## Played
Build changed since the last report (`5f5ba03`..`c734ee2`: foot IK on slopes, hit jolt, #148). Ran `npx playwright test`; the tail I read showed tests 8-24 `ok`, including the rig slope, hit-from-the-side and blocked-blow specs, the three fuzz runs, render budget, damaged saves and the slice fights [verified: npx playwright test, output tail only; I did not read the final pass/fail count]. Ran `npm run capture -- --out .captures/playtest-2026-12-06b` and looked at `sheet.png`.

## Broken
Nothing found.

## Confusing or unfair
- After `loadSave` the game reports mode `title`; a key press is needed before play resumes [observed: scratch run, `after load mode title`, 3 of 3 reloads]. Matches how the existing save spec works; I did not check what a player sees on a real boot with a stored save.
- In `.captures/playtest-2026-12-06b/dim-ring.png` the scene is very dark; the player and a stump are readable, most of the frame is near black [observed: dim-ring.png].

## Mischief
Goal: save while a dialogue is open and while J (strike) is held, then reload the page and load that save, three times over. (Earlier reports tried nonsense save values; this is a save taken mid-action.)
Inputs: teleport to (-20.8, 32.4), E to open the keeper's dialogue, `saveData()`, reload, `loadSave`, E mashed six times, hold D 30 ticks. Then a second run: hold J 3 ticks, `saveData()`, release, reload + `loadSave` + E + hold W and Shift 20 ticks, repeated 3 times.
Result: the save taken in dialogue had `flags: []`, so the dialogue starts again after loading and E re-enters it (mode `dialogue`); no movement while it was open, which is expected. Held-J save: all three loads gave the same state, player at (-20.408, -0.583, 31.985), state `move`, health 4/4, no page errors (`errors []`) [observed: scratch runs, output above]. The save does not record the dialogue or attack state, so nothing stuck. 

## Weakest moment
`.captures/playtest-2026-12-06b/dim-ring.png`: darkness with the player small in the lower half; nothing in the frame says where to go [agent-judgment, from the frame].

## Better than last time
Not compared; no matching frame from the earlier report was recaptured.

## Not checked
Foot IK visually in motion (only the spec's numbers, e.g. ankles 0.082/0.084 m over ground after a slope walk [observed: rig.spec output]); touch input; a real-storage boot with a stored save; the complete suite totals; performance drift beyond the passing render budget test.
