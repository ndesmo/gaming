---
id: 2026-12-05-the-evening-line
date: 2026-12-05
worker: Dreamer
model: opus
focus: cinematic-moment
inspiration: sundials
constraint: works with the sound off
emotion: tenderness
seed: c75d701ea83c5919
drawn_at: 2026-12-05T07:40
verdict: promising
title: Once a year the last sun through the old tower throws each child's shadow down the yard, and the cook scratches where it ends.
experiment: experiments/noon-marks
led_to: none
---

*Draw note.* This pass ran the draw with `--worker Dreamer` by mistake instead of the studio
login. The rule is one draw and no redraw, so the dream keeps that draw and its seed; `check`
verifies it under that worker name. The fault is in the pass, not the tool.

## Idea

**The Measuring.** The fort's yard has a strip of pale flagstones running east from a worn
foot-stone under the ruined older tower, the one whose stones do not take mortar. High in that
tower is a slit. On midsummer evening, for a few minutes, the setting sun shines through the
slit and reaches the yard floor; at any other time the curtain wall keeps it off. Nobody in the
fort knows why the older people cut it. The household uses it for one thing: measuring the
children.

Each child in turn stands on the foot-stone with their back to the slit. Their shadow runs
fifteen paces down the strip. An adult kneels where the head of the shadow falls and scratches
a mark in that child's lane with a knife. Every lane carries a sign, not a name (a fish, a key, a
knot), so the strip is a centuries-deep ladder of scratches that the player reads without one
word.

A sundial that tells the child, not the hour.

## Why it might be good

- **It is the game's question as a picture.** *What kind of grown-up will you be?* The strip
  shows growing up as a distance a hand can cover, kept by the people who love you. The Becalmed
  is the place where nobody's mark moves.
- **The constraint is the fiction.** The probe shows a year's growth is only visible in a
  grazing sun (below). So the moment has to be the last minutes of the longest evening, in one
  beam through one window. The physics makes the ritual rare, and that is why it matters.
- **Tenderness without a line of dialogue.** The beat that carries it is a gesture: the cook
  lays a palm flat in the gap between last year's scratch and this year's shadow. A hand's width
  is your year.
- **It is the warm, specific home that the war later threatens** (directions.md): one custom
  that only this fort has, which a later year can come back to and find changed.
- **Precedents are distant.** Height marks on a door frame are a household custom everywhere;
  light on a floor line is old science (cathedral meridian lines, solstice light boxes in
  passage tombs, Eratosthenes' shadows). We know of no game scene that measures a child with
  their own shadow. Not a signature device of any work in `design/PRIOR_ART.md`.

## Probe

### Minute by minute (sound off throughout; the scene must read muted)

- **0:00 The yard empties west.** First summer of the game, after the opening chores. People
  drift toward the west wall without being called; the cook catches the player's eye and tips
  their head toward the tower. Control stays with the player.
- **0:30 The beam.** The slit lights. A narrow gold band falls through the yard, everything else
  in the blue of the wall's shade. Children line up, smallest first. One by one they stand on the
  stone; a shadow far longer than any person runs down the strip; the cook walks to its head,
  kneels, scratches. A small child hops to make their shadow jump; a bigger one stands on
  tiptoe and the cook, without looking up, taps their heel down.
- **1:30 The player's turn.** The foot-stone is the only lit thing in reach; there is no prompt.
  The player walks on. The camera rises slowly behind them and turns to look along the shadow.
  The player can still move: shift, and the shadow swings; step off, and the cook waits, kneeling,
  patient. Stand still, and the cook finds last year's scratch. The shadow's head is a hand past
  it. The cook looks back at the child, then lays their palm in the gap. Scratch.
- **2:00 The beam goes.** The sun moves off the slit; the gold band narrows; every shadow draws
  back up the strip toward the people who cast it, and the line is grey stone again.
- **2:30 Afterwards (optional, found).** The household goes in. The cook stays and crouches at
  another lane. Its scratches stop four marks back. Past them are chalk marks, and the cook rubs
  out the last one and chalks a new one a hand further on: a guess at how tall a child the fog
  took would be this year. If the player comes close, the cook holds out the chalk. The player
  can draw the mark or walk away. Nobody says anything either way.

### Later echoes (free-composed, so offered, not planned)

- **A second midsummer**, if the story spans one, after the war has begun: fewer children in
  the line; a lane with no one to stand in it; the heir, too old for the custom, standing on the
  stone anyway because his father asked. The scene repeats exactly and only who is there changes.
- **On the Becalmed** the sun does not move, so nothing there ever casts an evening shadow.
- **The oldest lane.** On the worn western flagstones, a lane of marks centuries old that stops
  very early. Whose it is is a story decision, not this dream's; it could be quietly enormous.

### Prototype: `experiments/noon-marks`

Built a yard strip, the studio's child figure from `src/render/figures.ts`, three lanes of
scratches (one with chalk guesses), and a sun whose altitude and the child's growth are URL
parameters. Rendered with Playwright.

- **The arithmetic** [verified: the page's printed `yearStep`, run 2026-12-05]: for the 1.60 m
  figure and 3 % growth, the shadow head moves 0.46 m at a 6° sun and 0.08 m at 30°. At a northern
  midsummer noon (about 56° at the fort's likely latitude) it would be about 3 cm. **A noon mark
  cannot show a year; an evening line can.** This is why the scene is the last sun through a slit,
  not a sundial at noon.
- **Reading it** [observed: local captures `.captures/noon-marks/above-alt6-g1.png`,
  `above-alt30-g1.03.png`, regenerate with `experiments/noon-marks/shoot.mjs`]: at 6° each lane
  reads as a ladder spread over several flagstones; at 30° the marks crowd into a smudge.
- **The weak point** [observed: `.captures/noon-marks/tip-alt6-g1.png` against
  `tip-alt6-g1.03.png`]: at a grazing angle the engine's shadow map loses the head of the shadow;
  the end is soft and thins out before the mark it should touch. The year's advance is visible but
  not crisp. A real build should compute the head's shadow point analytically (the glade puzzle
  already computes a shadow geometrically) and draw a sharp dark head shape there, or fit a tight
  shadow camera to the strip during the scene.
- [agent-judgment] The child figure seen from above casts a thin, readable silhouette when its
  back is to the sun; side-on it would read worse. The scene should turn the player to face down
  the strip as they step on.

### Doubts

- It needs the fort, a yard and the cook, none of which exist yet. It cannot be built before the
  fort's first piece is.
- Sentiment risk: the chalk guesses could be too neat. They must stay found, never shown by the
  camera, and the cook must not linger to be noticed.
- The game has no calendar. The scene sets its own date; the slit must be framed so a player
  believes this only happens once a year (the beam sweeps off in under a minute of play).
- Without sound, the tower slit lighting must be unmissable: a bright gold line across a yard in
  shade, timed to the household moving.

## Verdict

**Promising.** It turns the draw's constraint into the reason for the scene, it serves the
game's question directly, and the probe shows it is buildable with one known fix (a computed
shadow head). It waits on the fort.

### Candidates dreamt

1. **The evening line** (chosen). Strongest on memory, question and buildability.
2. **The still dial.** On the Becalmed a sundial's shadow never moves; a crew child who has never
   seen a shadow move watches the player walk a circle round a stick. Tender, but it is a
   footnote to the evening line, kept above as an echo.
3. **The lord's dial in the flags.** An analemmatic dial in the yard where a person stands on the
   date and their shadow is the hand; the tired lord shows the child where to stand. Lovely, but
   the overlap of two shadows says less than the scratches, and the dial needs explaining.
4. **The window noon-mark.** The harbour-mistress lays two cups each day when the mullion's
   shadow touches a line her drowned husband scratched on the sill. Quiet and good; small for a
   cinematic. Parked inside this one as household texture.
5. **The waiting stone** (left-field). The player stands still on the headland waiting for a boat
   that does not come; the scene time-lapses the whole day, the player's own body the gnomon,
   people passing; at dusk someone sits beside them. Strong, but "hold still" sequences have many
   precedents and it needs sound for its passing of time to land.
6. **The noon gun.** A burning-glass fires the fort's noon cannon; the old gunner lets the child
   hold the lens. Wonder, not tenderness; dropped.
7. **The ring dial gift.** The scholar gives a pocket ring dial; it spins uselessly on the
   Becalmed. An item, not a moment, and close to a compass cliche.
8. **Shadows on the plaster** (left-field). During the siege the camera holds only on a wall:
   two shadows, one passing bread to the other, leaning together as the afternoon slides. Strong
   staging, but the people must be someone first; parked for the siege.
9. **Sun-compass lesson.** The harbour-mistress teaches the child to steer by a shadow board on
   the first sail. Useful as a mechanic, thin as an emotion.
10. **Short shadows** (left-field). At one hour the fort wall shows the shadows of every child
    who stood there; the taken children's shadows are short. Spooky, not tender, and literal
    ghosts break the fort's ordinariness.
11. **The motto stone.** A dial whose carved motto the child learns to read. Text-dependent;
    breaks the constraint.
12. **The dial that runs backward.** A dial in a drowned chapel whose shadow moves the wrong way,
    built by the older people. A puzzle seed, not a cinematic; dropped for this draw.
13. **Mending the gnomon.** The child and the master-at-arms straighten a bent dial pin after a
    storm, a wordless chore. Pleasant, forgettable.
