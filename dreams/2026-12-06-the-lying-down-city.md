---
id: 2026-12-06-the-lying-down-city
date: 2026-12-06
worker: ndesmo
model: opus
focus: visual-technique
inspiration: dry stone walls
constraint: the player must lose something
emotion: awe
seed: d130e88fca0b6a9d
drawn_at: 2026-12-06T01:53
verdict: promising
title: Swinging the lighthouse lamp inland for one night shows that every field wall on the headland is built from a carved older city.
experiment: experiments/raking-light
led_to: none
---

## Idea

The headland behind the fort is crossed by dry stone field walls, grey and ordinary, the kind
you climb over on the way to anywhere. Some of their stones are not field stones. Over a
thousand years the farmers of the coast quarried the older age's city for its dressed stone, a
cartload at a time, and built it into their walls face-out, because a flat face is the best face
to show. Each such stone carries a fragment of carving: half a doorway, a ring, a step, a hand.

On the coast's usual grey days the carvings cannot be seen at all: they are cut, not painted,
and cuts need a direct light to show. A clear noon shows them faintly to someone standing close.
But the lighthouse lamp, sweeping low across the land side for the fraction of its turn when it
faces inland, rakes along the walls and makes each carved stone flare for an instant as the beam
crosses it. Nobody notices, because nobody is in the fields at night, and the keeper keeps the
inland side shuttered so the lamp's light goes to sea.

**The visual technique** is the pair: carvings that exist only in the normal map (no colour
difference, so the stone is honestly invisible in diffuse light), and, at a distance, one tiny
flare per carved stone triggered by the beam's bearing. **The loss** is the night: to see it,
the player opens the inland shutter and holds the beam on the land.

## Why it might be good

- **Awe at the right scale.** The headland is home. The player has walked those walls a hundred
  times. The reveal does not add a new place; it changes the meaning of the oldest, plainest
  thing they know. That is the *Lord of the Rings* note from `design/directions.md` (history deep
  and sad, ruins older than memory) delivered without a word of lore.
- **It poses the game's question with the player's own hands.** *What kind of grown-up will you
  be?* The lamp is a duty; the city is a wonder. The player is a child minding the lamp alone
  for the first time, and chooses between the two.
- **The loss is real, visible and kept.** See the probe.
- **It is buildable** with stock materials and the stage's lights (the prototype shows it), and
  the far version is a cheap analytic cheat.
- **It is a real thing.** Builders on old frontiers did take carved stone from ruins into farm
  walls and barns; field boundaries do follow older roads; archaeologists do photograph worn
  inscriptions with a lamp held almost flat to the stone. Nothing is borrowed from a game.

## Probe

### Minute by minute

**Before (weeks of play earlier, unmarked).** The player crosses the headland walls constantly:
a stile here, a sheep creep there. One stone near the chapel path has a smooth face with a
groove the player may notice on a clear noon, close up, as a faint shadow line. Nothing prompts
it. A careful player has seen two or three and wondered.

**The chore.** The lighthouse keeper falls ill (or is called down to a birth, a burial,
a council: the story decides) and leaves the ward of the fort to keep the lamp for one night:
trim the wick at the bell, wind the clockwork that turns the lens, keep the inland shutter
closed. The keeper's last instruction is that last one, given lightly, with no reason.

**00:00.** The lamp room at dusk. Warm inside, cold outside (principle 4). The lens turns; the
beam goes out over the sea, sweeps north, hits the shutter on the land side and is gone for a
third of its turn, comes back over the sea. The player winds, trims, listens to the bell. It is
quiet and a little dull on purpose. Fog is not in tonight; the sky is clear for once.

**00:03.** The shutter. It is a plain wooden panel on a latch. Nothing marks it as the thing to
do. Some players never touch it, and the night passes, and that is a complete, valid outcome
(below).

**00:04. Opening it.** The next sweep goes inland. The beam lies almost flat across the
headland (the lamp is high, the land is far, so it grazes), and as it passes, stones in the
walls flare one after another: near ones as shapes (a doorway, a ring), far ones as single
points, a line of sparks running along each wall in the beam's direction and going out behind
it. Then the beam is back over the sea, and the land is dark.

**00:05.** Each sweep, the player sees more, because they know where to look. From the gallery
the points are not scattered: they lie in lines, and the lines are not quite the field walls.
They are where the walls were first laid, on older footings: streets. The headland is a city
lying on its back, and the farmers have been fencing its streets for a thousand years.

**00:06. Holding the beam.** The clockwork has a brake. Stopping the lens inland holds the
beam on one stretch: the carvings there stay lit and can be walked to and read up close on a
later day. (What they say is a story decision; the dream does not need it.)

**Meanwhile.** For every second the beam is inland or held, the sea is dark. Out there a boat
is coming home late. The game does not tell the player this. The player can hear it: a bell
on the water, then a different sound.

**Morning.** A fishing boat (a family the player knows: the story decides whose) lies broken on
the reef below the point. Nobody drowned; the boat is lost, and with it that family's living.
The wreck stays on the reef in every later view of the coast. The keeper says nothing about the
shutter and never again leaves the lamp to the player. The family's child still speaks to the
player, but not about boats.

**If the player never opened the shutter.** The boat comes home. The night was dull. The
walls stay walls, and the faint grooves on clear noons stay a mystery that the player may
solve slowly, stone by stone, close up, over the rest of the game: the city is still there, but
it never shows itself all at once. The awe is the thing given up.

So *something is lost either way*: the boat, or the moment. Both are real outcomes; neither is
a fail state; the game does not judge.

### The prototype (`experiments/raking-light`)

The doubt worth settling: can a stone whose colour is identical to its neighbours carry a
carving that hides in ordinary light and shows only under the lamp, in our renderer?

- **Overcast hides it completely** [observed: 0 pixels changed with the carving on versus off,
  sky and bounce light only].
- **My assumption about the sun was wrong.** For a vertical face a high sun rakes down it and
  shows the cuts (898 pixels changed in the close view); a low sun head-on flattens them (279).
  So clear days show the carvings faintly to someone close, which the design above now uses as
  the slow route instead of fighting it [observed: measurement lines printed by `shoot.mjs`].
- **The lamp is four times stronger than any sun** at the cut edges (largest change 110 of 255,
  against 27) and is the only light in the frame [observed: `mode_beam.png`].
- **Distance kills the shading.** At 9 m the carving is about 30 pixels high and still reads
  under the lamp; at the distances seen from the gallery a normal map is sub-pixel. The far
  sweep must be designed: one small flare sprite per carved stone, lit when the beam's bearing
  from the lamp passes the stone's bearing, with a short tail as it goes out. That is a single
  angle test per stone per frame; even a few thousand stones is cheap [agent-judgment].

### Fit and cost

- **Art direction.** Principle 6 allows textures where they add information; these normal maps
  are the information. Vertex colour stays identical, so silhouettes and palettes are untouched.
- **Engine.** Carved stones as instances with a flag in the wall builder; one normal-map atlas
  of maybe twelve motifs; a beam angle uniform; the flare sprites. Nothing new in physics.
- **Story.** It needs the lighthouse keeper (already in the household sketch), a clear night,
  and a family with a boat. It makes the older age's city literal under the player's feet,
  which the world bible's "the older age" line already wants. It does not commit what the
  carvings say.
- **Prior art.** Hidden markings revealed by a special light are common (ultraviolet lamps in
  detective games, lens-revealed objects in *Zelda*: different mechanism, a held tool that
  shows invisible things). This is not a tool and not a puzzle: it happens once, at landscape
  scale, through a real duty, with a real cost. Environment-as-picture seen from one vantage is
  *The Witness*'s signature; this dream deliberately does **not** make the streets line up into
  a picture from a spot or ask the player to solve anything with them. Keep it that way.

### Doubts

- A loss the player did not know they were risking can feel like a trick. The bell on the water
  is the only warning; playtests would need to show whether players hear it and understand,
  later, why the boat was lost. If not, the keeper's instruction must carry a reason.
- One night is a small window for a reveal this large. Saving and reloading would let a player
  have both outcomes; the studio would need to decide whether that matters (it probably does
  not: the second time, they know the price).
- The wreck on the reef must not become a puzzle object or a dungeon; it is a scar.

## Verdict

**promising.** The image is strong, it lives inside the fort's ordinary life rather than beside
it, it puts the game's question in the player's hands, and the prototype shows the close-up
technique works with what the engine already has. The far sweep is an untested design cheat
and the cost of the night needs a playtest; both are the next step if the studio wants it.
Not proposed this pass: two of my proposals (the evening line and the bridge cable) were
approved and are still waiting to be built, and the lighthouse is not built yet.

### Candidates dreamt

1. **The lying-down city** (this one).
2. **The coast drawn in walls**: from the sea at dusk the field system is a net of ink lines
   across the hills, a distance-line rendering, and the lines drop below the horizon one by one
   as the boat leaves. Dropped: a lovely departure shot, but the loss is just distance; no
   choice, and the inspiration does less work.
3. **Hearting light**: dry stone walls have no mortar, so at sunset the sun pierces the chinks
   and the wall glows as a sieve of points; a puzzle pulls stones to aim beams. Dropped: pulling
   stones is a lever puzzle in costume, and the glade already has a light puzzle.
4. **The memory wall**: on the captain's island, a vast dry stone wall made of three hundred
   years of spent children's memories, each stone showing a vignette; yours appear in it.
   Parked in spirit: it depends on the memory-for-flight device, which is not canon.
5. **Gaps that stay**: every stone the player takes from a wall leaves a permanent gap and
   sheep get out; the land records your passage. Dropped: a consequence system, not a visual
   technique, and fiddly to make legible.
6. **Seam reading**: where two wallers' sections meet, a vertical seam shows two styles; a
   lens shows whose hands built what. Dropped: it would need a cast of dead wallers to matter.
7. **The un-falling** (left-field): on the Becalmed nothing ages, so ruins there rebuild
   themselves stone by stone in reverse as the player approaches, and fall again behind them.
   Dropped for now: striking, but expensive and it explains the Becalmed visually where the
   story may want mystery. A candidate to redraw under a place focus.
8. **The batter** (left-field): the camera's frame narrows like a wall's batter as the player
   loses health, the screen's edges built in by stones. Dropped: a HUD gimmick; it fights the
   minimal interface.
9. **Lichen clocks**: lichen rings on wall stones grow at a known rate, rendered as a shader
   that ages surfaces; the player reads how long since a stone was moved. Dropped: interesting
   detective texture, no awe and no loss.
10. **The coping line** (left-field): the stones on edge along a wall's top are drawn as one
    continuous silhouette, and on fog nights only coping lines are rendered, a line drawing of
    the land; the player loses everything but the lines and walls are the way home. Dropped:
    good for a fog-walk scene, but it is fog rendering, not stone; worth remembering for a fog
    dream.
11. **The through-stones**: long stones that cross the wall's width are keys; the player is
    taught to find them and a whole wall unthreads when one is pulled. Dropped: a physics
    spectacle with no reason to exist in the story.
12. **The waller's last stone**: a dying waller asks the player to set the last stone of a
    wall that took his life; a single slow placement scene in grazing evening light. Dropped:
    sentimental, and the awe is borrowed from music and framing rather than the technique.
13. **Cropmarks**: in a dry summer the grass over buried walls browns first and the old city's
    plan shows in the fields from the cliff for a few days; the player must let the fort's
    well run low to see it. Dropped in favour of 1, which shares the discovery and has a
    sharper loss; cropmarks could be the city's second clue later.
