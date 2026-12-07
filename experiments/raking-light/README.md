# The lying-down city: raking light on carved wall stones

From [`dreams/2026-12-06-the-lying-down-city.md`](../../dreams/2026-12-06-the-lying-down-city.md).

**Question.** Can a carving on one stone of a dry stone field wall, made only with a normal map
(the stone's colour is identical to its neighbours'), stay hidden in the coast's ordinary light
and show under a low lamp sweeping across the fields at night? And how far away does it still
read?

**Run.** With `npx vite` serving the repository on port 5173:
`node experiments/raking-light/shoot.mjs .captures/raking-light` renders sixteen frames
(Playwright, software GL) and prints one measurement line per frame. The page renders each view
twice, with and without the carving's normal map, and counts pixels whose brightness changes by
more than 8 of 255 (`changedPx`). Parameters: `mode` (`sun`, `overcast`, `beam`), `alt` and `az`
(sun altitude, and bearing from the wall's face: 0 head-on, 90 along the wall), `depth` (relief
strength), `view` (`wide` stands back 9 m).

**What it found** (run on 2026-12-06; captures are local, regenerate with the command above):

| Light | changedPx (close view, 1 m stone) | strongest change |
|---|---|---|
| Overcast (sky and bounce only) | **0** | 0 |
| Sun 5° high, head-on to the face | 279 | 26 |
| Sun 60° high (rakes down a vertical face) | 898 | 27 |
| Lamp at night, low, along the wall | **1438** | **110** |
| Lamp at night, wide view (9 m) | 97 | 27 |
| Sun 60°, wide view (9 m) | 20 | 13 |

- **Overcast hides it completely.** Normal maps only answer direct light, so on a grey day the
  stone is just a stone. This is the hiding place the idea needs, and the northern coast's
  default weather supplies it.
- **My first assumption was wrong.** I expected a high noon sun to hide the carving and a low
  one to reveal it. For a *vertical* face it is the other way: a high sun rakes down the face and
  shows the cuts (898 px); a low sun straight onto the face flattens them (279 px). The sun alone
  cannot be the secret; any clear midday shows it a little.
- **The lamp is the reveal.** A low beam along the wall at night makes the cut edges flare four
  times brighter than any sun (110 against 27), and it is the only light in the frame, so the
  eye goes there (`mode_beam.png`, `mode_beam_view_wide.png`).
- **Distance kills it.** At 9 m the carving is about 30 pixels high and still reads under the
  lamp; under the sun it nearly vanishes (20 px changed). At landscape distance (the whole
  headland seen from the lighthouse gallery) a normal map is sub-pixel. The "whole coast lights
  up" moment cannot be honest shading; it needs a designed far version: each carved stone a
  tiny flare sprite, lit when the beam's bearing from the lamp crosses the stone's bearing
  (cheap: one angle comparison per stone).

**Verdict.** Close up, the technique works with stock materials and the stage's lights. Far
away it must be a cheat, and the cheat is cheap. Not a game feature; nothing in `src/` imports
this.
