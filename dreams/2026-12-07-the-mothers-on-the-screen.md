---
id: 2026-12-07-the-mothers-on-the-screen
date: 2026-12-07
worker: ndesmo
model: opus
focus: dungeon
inspiration: shadow puppetry
constraint: works without any text
emotion: unease
seed: c9798b5a7559fa0b
drawn_at: 2026-12-07T11:32
verdict: promising
title: In the taken children's fortress the watchers only look at shadows, so the player walks through holding cut-out parents in front of the lamp.
experiment: none
led_to: none
---

<!-- Draw note: the first draw of this pass was once more run with the role name ("dreamer")
instead of the login, so its seed could not verify (fourth pass running). It dealt
puzzle / bell-ringing changes / works with the sound off / awe, and was not worked on. The draw
was run once more with the login and taken as dealt. The suggestion stands: default
`dream_draw.py draw --worker` to the gh login, or refuse a worker that has no dreams and no branch. -->

## Idea

A dungeon for the Becalmed: the **nursery-fortress** of the taken children on the first island
(`design/directions.md`, F, "dungeons with reasons"). Its reason to exist: the children keep a
shadow theatre. They have forgotten their parents' faces, but they still remember shapes. Every
night in the fog they light one great lamp in the middle of their fortress and play home on the
walls with flat cut-outs on rods: a mother with a shawl, a father carrying a net, a dog, a
cottage, a cradle.

The fortress is built for the play. It is a ring of rooms around the lamp-hall. Every inner wall
is oiled sailcloth stretched on frames, so whatever stands between the lamp and a wall throws
its shadow outward onto the next ring, and the next. The whole building is a lantern with
people inside it.

**The one rule.** The crew children on watch never look at solid things. They sit facing the
screens, chins on knees, and watch shadows. They react to silhouettes, not to you:

- a stranger's shape (yours: a twelve-year-old with a pack) makes them stand, turn and call the
  others: you are seen and gently walked back to the entrance by a crowd of children. Not combat;
  you never fight a child here.
- a parent's shape makes them sit still, and lean towards the cloth.

So the player gets through by **wearing a shadow**: picking up a cut-out from the racks and
carrying it between the lamp and themselves, so the shape that lands on the watched screen is a
mother, not a stranger.

## Why it might be good

- **It is a stealth dungeon where the disguise is a silhouette**, and it can only exist in a
  building that is itself a shadow theatre. It reuses what the engine already proves (the light
  puzzle computes shadows geometrically from carried and fixed lights: LEDGER, "Light puzzle").
- **Unease without monsters.** Nothing here wants to hurt you. The discomfort is that the
  disguise works: the children go quiet for a cut-out with a shawl. The player is soothing lost
  children with a lie, and the lie is the only way through.
- **It serves the question** (*what kind of grown-up will you be?*): these children chose never
  to grow up, and what they kept of grown-ups is a flat shape on a stick. To pass, the player
  has to *play the grown-up*, badly, in silhouette.
- **No text at all.** Shadow theatre is wordless by tradition. Every rule is shown: the watchers'
  heads turn to the cloth, children stand for a wrong shape and settle for a right one.

## Probe

### What the player sees, does, feels

**Arrival (minute 0 to 2).** Fog. A stockade of ship's timbers on a shingle beach, and through
its gaps a warm orange glow pulsing very slowly. Inside, the first room is dark except for one
wall: a sailcloth screen lit from behind, and on it, enormous, the shadow of a woman rocking a
cradle. In front of the screen, backs to the player, six children sit cross-legged and watch.
None turns round. The cradle rocks. No music, only the lamp's flutter and the sea.

**The teach (minute 2 to 5).** A gap leads behind the screen into the next ring. Walking there
puts the player between lamp and cloth: their own shadow, huge and blurred, slides across the
screen past the woman's. On the far side the six heads lift together; one child stands. The
player sees this through the cloth as small dark shapes rising. Stepping back out of the beam,
the child sits again. Rule one, learned without a word: *they watch the cloth, and they saw me.*

On a rack in this ring hang cut-outs: leather figures on rods, jointed at the elbows. Picking
one up, the player holds it at chest height (the carry pose already used for the lantern). Now
the shadow on the screen is a man with a net, and the player's own outline is mostly lost
inside it. The children do not stand. One raises a hand towards the cloth. Rule two: *a shape
from home calms them.*

**The rooms (minute 5 to 25).** Each ring adds one twist, all from the same rule:

1. **Size is distance.** Near the lamp a shadow is huge; near the cloth it is small and sharp. A
   cut-out held far from the cloth swells until the player's legs show at its edges: seen. The
   player learns to walk close to the screens, where shadows are true-sized and crisp.
2. **Two lamps, two shadows.** A ring lit from two sides throws two shadows on two walls. The
   cut-out covers the player on one; the other screen shows a child with a pack. The player has
   to shut a lamp's hood (a wooden shutter, a fort trade) before crossing.
3. **The wrong parent.** One group of watchers only settles for one shape (they are quiet for
   the woman with the shawl, they stand for the man with the net). Their own little cut-outs
   hang above where they sit, like a family crest, and that is the clue.
4. **Stage the scene.** A door is a screen panel the children pull aside only at the play's end:
   when the cradle, the woman and the cottage all stand on that screen together. The player
   props cut-outs in floor sockets (the existing socket mechanic) to build the scene, then walks
   through behind the applause that is only children rocking forward.
5. **Your own figure.** In the innermost ring, on the rack with the parents, hangs a new cut-out,
   its leather still pale: a twelve-year-old with a pack. It is the player's shape. The children
   have already made a puppet of you, and on the last screen it is playing: the figure of the
   player sits among small figures and does not leave. That is the dungeon's single image of
   unease, and it needs no word.

**The heart (minute 25 to 30).** The lamp-hall: a ship's lighthouse lens salvaged and set on a
pile of stones, burning something that never runs out. Whoever tends it is the dungeon's end
(boss or encounter, open), but the finish should not be a fight with a child. One strong option:
the player turns the great lamp, and every shadow in the fortress swings round at once, so the
parents walk off every screen together, and the children in every ring stand up in the dark for
the first time. What they do next belongs to the story bible, not to this dream.

### Feel targets

- The player should flinch when a head turns, as in any stealth game; but the second feeling,
  when the children settle for a cut-out, should be a small wince, not relief.
- Never punish: being seen means a crowd walks you back a ring, with some children holding your
  sleeves. Cheap retries, no fail screen.

### Can we build it

- **Shadows:** the light puzzle already casts a stone's shadow from a carried lamp onto a seal
  by geometry. Here the shadow must be *drawn* on the cloth, readable as a figure. A flat cut-out
  mesh plus a spotlight shadow map on a translucent plane is standard three.js. The real doubt
  is readability: will a held cut-out read as a mother at the game camera's distance, with the
  player's limbs poking out? That is the prototype to build first (below), and it is cheap.
- **Watchers' rule:** do not read pixels. Compute it: project the player's capsule and the held
  cut-out's outline from the lamp onto the screen plane (2D polygons); the player is seen when
  the projected capsule is not covered by the cut-out projection beyond a tolerance. Size
  follows from distances, so twist 1 falls out for free.
- **Children:** seated idle, head-turn, stand and walk on the shared rig (issues 32, 148, 149).
  Many children are needed but they barely move: cheap.
- **Scope:** one ring per mechanic, about five rings. A medium dungeon.

### What would kill it

- If the shadow cannot be read at play distance, the whole dungeon fails. Prototype that first:
  one lamp, one cloth, one cut-out, the player model, and the coverage test, in
  `experiments/shadow-screen/`.
- If the owner reads soothing lost children with puppets of their parents as too dark for
  *dark but whimsical*. I think it is on the line, not over it; the critic and a person should
  judge.

### Prior art

Shadow puzzles exist (*Contrast*, *Lost in Shadow*, *Shadowmatic*, and our own light puzzle);
disguise in stealth exists (*Hitman*). I know of no game where guards only perceive silhouettes
on a screen and the disguise is a held shadow-puppet. [inferred: from memory; not searched this
pass.] Peter Pan's lost shadow is not used: these are cut-outs of parents, not a living shadow.
The nursery-fortress itself is already in direction F.

## Verdict

**Promising.** It is a dungeon with a reason, a single readable rule, five twists that grow from
that rule without new systems, no text, and an image (your own puppet on the rack) a player
would remember. Its risk is concrete and cheap to test: silhouette readability. Not proposed
this pass, because two of my dream proposals (issues 168 and 172) still wait for approval.

## Candidates dreamt

1. **The mothers on the screen** (this one). Kept.
2. **Shadows that show what was there:** in the cistern under the fort, the lantern casts
   shadows of things that are no longer in the room (old furniture, a hanged man). Dropped:
   a ghost reveal, close to lens-of-truth devices, and unease by horror, not by this game.
3. **The wreckers' lighthouse:** the wreckers mask the lamp with cut-outs to make a false
   harbour sign; the player stages shadows on the fog to warn a ship. Dropped: strong, but a
   set piece rather than a dungeon, and it needs the sea built first. Worth its own dream.
4. **The rod-puppet enemy:** a monster that is only a shadow on a wall; hitting it does nothing;
   you must find the lamp and the hidden puppeteer. Dropped as a dungeon, kept as a possible
   miniboss inside this one.
5. **The silhouette world:** the camera flips to the audience side and the dungeon plays in 2D
   as shadows. Dropped: that is *Contrast* and *Lost in Shadow*.
6. **The false garrison:** in the besieged keep, the defenders make shadow soldiers on the
   curtain wall at night to fool the besiegers. Dropped for this draw: clever, but its feeling is
   cunning, not unease. Possible siege beat later.
7. **Hand shadows as keys:** the player forms shapes with hands. Dropped: a gesture minigame,
   awkward with a gamepad and on touch.
8. **The lagging shadow (left-field):** in the ruined older tower your shadow lags a second
   behind you and presses shadow plates you have left. Dropped: echo and recording puzzles
   are well trodden (*Braid*, *The Talos Principle*).
9. **The audience (left-field):** a drowned congregation of stiff figures faces a screen and
   turns its heads when you pass behind it; their reactions are the only feedback. Dropped as
   its own dungeon: folded into this one as the watchers.
10. **The painted flats (left-field):** parts of the captain's island are theatre flats, paper
    thin from the side, built to fool children. Dropped: a twist about the Becalmed's nature
    that the story bible has not chosen; too large to settle in a dream.
11. **The Becalmed as a projection (left-field):** the islands on the fog are the shadows of
    something small held before the lighthouse lamp. Dropped: lore-scale, contradicts nothing
    yet but decides too much.
12. **The puppet-maker's undercroft:** jointed leather figures hang in the fort's cellar; one
    moves on its own shadow. Dropped: haunted-doll unease is generic.
13. **Shadow-size bridges:** a lamp throws a plank's shadow across a gap and shadows are solid
    on the Becalmed. Dropped: solid shadows are a familiar device and break the island's rules
    for little gain.
14. **The children's census play:** the crew act out each new child's arrival in shadow, so
    the player watches how they themselves will be taken. Dropped as separate: its best image
    became twist 5 here.
