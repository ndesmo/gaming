sha: 0752ae9
date: 2026-12-05
worker: playtester
---
## Played
- Full `npx playwright test` on 0752ae9: 33 passed, 0 failed (8.6m), including the whole slice by key and by touch and the damaged-save specs. [observed]
- `npm run capture`: all 8 views rendered; draw calls 121-231, triangles 62-66k, unchanged from the earlier report today (58358cb). Looked at the contact sheet: no clipping, text errors or missing props. [observed]
- Changes since the last report (58358cb): touch safe areas and orientation hint (#133), left/right and roll-forward fix (#139), save schema check (#73). Covered by specs only, not played by hand. [observed]
- Mischief: well-formed saves with nonsense values, written to real storage (no `?test=1`, which ignores saves) and booted: unknown region, position (1e7, -1e7), y = -500, health 99, health 0, unknown lantern socket, unknown flags. All seven booted with no fatal screen and no page error, and a key press reached `play`. [observed]

## Broken
Nothing found.

## Confusing or unfair
- The save schema accepts any region string and any finite position, so a nonsensical save is loaded silently rather than kept aside. Unknown region and y = -500 both put the player at (-6, -0.6, 18), so they were corrected without a message; (1e7, -1e7) landed at (45.3, 9.3, -45.3), the world edge, at y 9.3. I did not check whether that spot can be left on foot. Low risk: only a hand-edited or corrupt save gets there. [observed; reachability not checked]

## Weakest moment
Not re-judged this pass: the ground at `glade` and `briars` still reads as a mostly flat tan fill with faint facet seams at distance (captures `glade.png`, `briars.png`). Same as the earlier report today; no change observed. [observed]

## Better than last time
Nothing claimed; the only comparison is identical draw-call and triangle numbers.

## Not checked
- Health after loading the health 99 and health 0 saves (the state snapshot has no `health` key; I read undefined).
- Whether the (45.3, 9.3, -45.3) spawn can be walked out of.
- Touch by hand (specs only); audio; frame time on real hardware.
