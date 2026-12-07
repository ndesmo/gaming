---
id: 2026-12-07-the-moth-wall
date: 2026-12-07
worker: ndesmo
model: opus
focus: visual-technique
inspiration: moth traps
constraint: changes how an existing place feels
emotion: triumph
seed: 151ccc33a8025f8e
drawn_at: 2026-12-07T05:25
verdict: parked
title: The fort's dark seaward wall is a skin of resting moths, and when the lighthouse is lit again it lifts into the beam, leaving pale stone.
experiment: experiments/moth-wall
led_to: none
---

<!-- Draw note: the first draw of this pass was again run with the role name instead of the login
(third pass running), so its seed could not verify. It dealt dungeon / telephone switchboards /
the player can ignore it entirely / triumph. It was not worked on. The draw was run once more,
correctly, on this branch, and taken as dealt. Suggest `dream_draw.py draw` default --worker to
the gh login, or refuse a worker with no dreams and no branch. -->

## Idea

A moth trap is a lamp in front of a white sheet. By morning the sheet is covered, and the
recorder counts what came. Turn it round: what if a familiar surface of the fort *is* the sheet,
already covered, and has been for as long as anyone can remember?

The seaward curtain wall of the fort is dark, mottled and lichened. It is the wall the player
walks past every day as a child: the backdrop of chores, the wall the training yard faces. It is
not stone. It is a skin of resting moths, each one coloured like the stone under it, so close
together that nobody has ever seen the wall itself. The lighthouse on the point has been dark for
years (why is the story's to decide; the dream needs only that it is dark).

There are two ways to find out, and the game asks for neither:

- **By accident, small.** At night, carry a lantern close to the foot of the wall. A handful of
  moths peel off and circle the flame, and a lit window of *pale* stone opens around it. Walk
  on and they drift back. Most players will not notice; the ones who do have a secret about home.
- **By triumph, whole.** The night the lighthouse is lit again (a story beat, earned), its light
  comes up over the parapet. The wall begins to peel from the tower end outward and top first:
  a ragged front of dark wing shapes moves along it, and behind the front the wall is white,
  coursed, whitewashed, with painted height marks by the steps where generations of the fort's
  children were measured. The wings flash pale as they leave (their undersides are light) and
  pour over the parapet in a river into the beam, where they turn round the lamp in a glittering
  cloud.

After that night the fort is a different place: brighter, older, written on. The dark wall was
a disguise the fort wore, and you took it off by lighting the lamp.

## Why it might be good

- **It changes how a place feels, at once and for good.** Home is the game's anchor (warm,
  specific, then threatened). This is home *revealed*, not destroyed: a rare kind of change.
- **Triumph that is seen, not scored.** The emotion comes from scale and from causation: you lit
  the lamp, and the whole wall answers. No reward screen, no item.
- **It rhymes with the question without saying it.** Things drawn out of the dark to a light: the
  coast's children on fog nights go to the Becalmed's lights. Here, the fort lights its *own*
  lamp, and what comes to it is wonder, not loss. The parallel is for the player to notice.
- **Ignorable and discoverable.** The small lantern window costs nothing to miss and rewards the
  curious with a secret about the most ordinary wall in the game.
- **It is our own.** Closest precedents we know: restoring colour to a world (*Okami*'s blooms);
  bat swarms bursting from caves (common). We know of none where a familiar surface turns out to
  have *been* the creatures. Not checked beyond memory [agent-judgment].

## Probe

**Minute by minute (the lighthouse night).**

- 0:00. The lamp catches. The player is on the lantern gallery or in the bailey (camera choice
  open: the bailey looks *up* at both wall and lamp and is the better shot).
- 0:01 to 0:03. Light comes over the parapet. Nothing else; a held breath. Music drops out.
- 0:03 to 0:12. The peel front travels along the wall from the tower end, top first. A soft roar
  of wings (many-voiced, low, rising). The pale stone behind it catches the beam.
- 0:12 to 0:20. The last of the wall goes; the cloud thickens round the lamp; the beam begins to
  sweep, and the cloud turns with it.
- After. Control returns. The bailey is lit pale. The height marks are there to be found by the
  steps. On later nights some moths are back on the wall, never all.

**The prototype** (`experiments/moth-wall/`) asks whether the disguise and the reveal both read.
Five frames, headless Chromium [observed: experiments/moth-wall/*.png]:

- At rest, 14,490 instanced moths on a 40 x 9 m wall read as a dark mottled wall with lichen. A
  first, sparser grid (8,851) glittered, with too much pale stone between wings; the denser one
  fixed it. The skin reads as rough render rather than coursed stone: a texture problem, not a
  concept one.
- The lantern at the foot of the wall lifts about 120 moths and opens a lit window of pale stone
  around the flame. It reads at once and looks like a secret.
- The peel front (lamp lit 4.5 s ago) is the strongest frame: a ragged edge of dark wing shapes
  against white coursed stone, wings streaming over the parapet.
- After: the whole wall pale; a cloud of pale wings round the lamp.

What it did not settle: frame time (headless numbers mean nothing); whether the reveal is still
strong at the game's third-person camera height and distance; the sound, which carries half of it.

**How the game would build it.** Not one instance per resting moth: paint the skin into the wall
material with a per-texel "lifted" mask the peel front writes, and spawn instanced moths only at
the front and round the lantern (a few thousand live at most). Deterministic from `Rng`; the peel
order is a function of distance from the lamp, so a replay is exact.

## Verdict

**Parked.** Good, and the prototype says it reads, but it needs three things that do not exist:
the fort, the fort at night, and a lighthouse that is dark and then relit as a story beat. When
the fort is built, the cheap part (the lantern window) can go in with it at almost no cost, and
the reveal waits for the story to earn the lamp. Not proposed: parked, and two of this worker's
proposals wait for approval.

## Candidates dreamt

1. **The moth wall** (above). Chosen: a remembered image, serves home, buildable.
2. **The white sheet in the dungeon.** Hang a lit sheet in a dark room; what settles on it draws
   the room's hidden map in wing patterns. Dropped: a puzzle more than a technique, and a
   map-reveal device is common.
3. **Sugaring the fort.** At dusk you paint treacle on the walls; at night the fort is alive with
   wings. Dropped: a chore with no change to how the place feels beyond one night.
4. **Moth shadows.** The lighthouse throws giant moving shadows of moths across the bailey.
   Dropped: unease, not triumph; folded into the chosen dream's after-night as a possible touch.
5. **Long-exposure trails.** Every light at night is circled by light streaks, like a long
   photograph of moths at a lamp. Dropped: a pretty filter with no meaning.
6. **The beam as a vortex.** Relighting the lighthouse pulls a spiral of particles from the
   whole night sky. Dropped: the triumph is there but the place does not change; it became the
   chosen dream's ending.
7. **The moth cloak.** Stand still with a lantern and moths settle on you until your silhouette
   is wings; move and they burst away. Dropped: whimsy, no triumph; possible idle flourish.
8. **Moth sight** (left-field). A lantern glass that shows the fort in ultraviolet, where marks
   left by the children the fog took glow on every wall. Dropped: the tagged fort of 2026-12-06
   already owns "names of the taken on the fort", and a vision mode is a common device.
9. **The fort is the trap** (left-field). Seen from the Becalmed, the fort's lit windows are the
   lamp that draws *their* children home; the player sees home as a tiny lure in the dark.
   Dropped: a story image, not a technique; worth a cinematic dream of its own.
10. **Scale dust** (left-field). Moth scales powder every surface they touch, so at dawn the fort
    shows the night's traffic: who walked where. Dropped: a detective mechanic; the visual is
    thin at low poly.
11. **Lit windows as a census.** Each lit window is someone at home; as the war takes people,
    windows go dark, and relighting them is the triumph. Dropped: far from the moth trap, and
    the dark-window loss is a familiar device.
12. **The morning count.** After a trap night, the catch is laid out in egg boxes and each species
    is a creature card. Dropped: a collection system, not a visual technique.
13. **Wings as weather** (left-field). A migration of moths reads as a moving bank of fog until
    the lighthouse touches it. Dropped: close to the chosen one and weaker; the fog is the
    Becalmed's, and should stay strange.
