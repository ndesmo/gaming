---
id: 2026-12-06-the-counter
date: 2026-12-06
worker: ndesmo
model: opus
focus: creature
inspiration: knitting patterns
constraint: changes how an existing place feels
emotion: dread
seed: bd6ae9e1b9e444f1
drawn_at: 2026-12-06T08:11
verdict: promising
title: On fog nights a thing from the strand line counts every true pattern in the fort, so the coast knits a mistake into every child's jumper.
experiment: none
led_to: none
---

## Idea

**The Counter.** On fog nights something comes up from the strand line into the fort. It is low
and wide, like a heap of wet net with too many fine grey fingers, and it does one thing: it
counts. It runs a fingertip along anything that repeats (the courses of the curtain wall, the
chequered flags of the hall floor, the barrels stacked in the cellar, the rows of a fisherman's
jumper drying on a line) and it murmurs the count in the coast's old sheep-score numbers. If it
reaches the end of a pattern and the pattern is *true*, it takes the row: the thing, or the one
wearing it, is gone by morning. If it finds a mistake, it cannot let the pattern go. It starts
again from the first stitch, and again, and again, until dawn.

So the coast has a custom. Every jumper knitted for a child carries one deliberate wrong stitch,
somewhere only the knitter knows. Every family's doorstep has one tile laid crooked. The cook
lays one spoon backwards on every shelf. Children are told it is for luck. The protagonist, a
ward with no family knitter, finds out (in the scene that makes the creature matter) that the
jumper the household gave them was knitted by someone who did not know the custom, and it is
perfect.

## Why it might be good

- **It changes the home, which is what the constraint asks.** By day the fort is warm and
  ordered: neat stacks, swept rows, the hall floor scrubbed. Once the player has met the Counter,
  every orderly thing reads as bait. The tidiness that made the fort feel cared for now makes it
  feel exposed. Nothing in the fort's geometry has to change; the player's eye changes. That is
  dread, not fright.
- **It turns the player's puzzle habit inside out.** The one puzzle in the game (lantern into the
  right socket, seal opens) teaches *complete the pattern*. On a fog night the right move is to
  *break* it: knock one barrel out of the stack, set the lantern in the wrong socket, pull one
  stone. The game's own grammar becomes the danger. It also offers a puzzle that asks for
  reasoning (#25's weakness): *which* pattern will it reach next, and what is the least you can
  spoil to hold it there?
- **It answers the game's question in its own key.** *What kind of grown-up will you be?* A
  finished pattern is a finished person: decided, cast off. The Counter takes the finished; the
  coast keeps its children safe by keeping a flaw in them, a part not yet decided. Against that,
  the Becalmed's captain takes children who will never be finished at all. Two predators, one
  for each wrong answer, and the third answer the story looks for sits between them: a pattern
  that is mostly true and knows where its mistake is.
- **It is folk-plausible and specific to this coast.** Fishermen's jumpers with village patterns,
  counting in old shepherds' numbers, a custom of deliberate imperfection: these are real
  textures of northern coasts (the deliberate-flaw idea is a widespread folk notion, not a single
  work's device), so the creature feels grown from the place rather than dropped on it.
- **A sound identity for free.** The count is the creature's leitmotif: a wet murmur of
  numbers that you hear through walls before you see it, and the silence when it stops counting
  is the worst sound in the game.

## Probe

### Minute by minute: the first fog night (a set piece, about twelve minutes)

**Before (earlier days, seconds at a time).** Seeds only. The cook turns one spoon backwards and
will not say why. A child in the yard has a jumper with a visible wrong cable and another child
mocks it; the owner of the jumper is not upset. The protagonist's own jumper is shown once,
neatly, in a cutscene where it is given to them. Nobody comments.

**0:00.** Evening. The fog bell. The household shuts the gates early; the harbour-mistress walks
the wall turning one stone in each crenel face-out. The protagonist is sent to the cellar for
lamp oil. Dialogue is short and ordinary; the customs are visible but not explained.

**2:00.** In the cellar, through the wall, the murmur: a low voice counting, slow and patient,
in numbers the player does not know. It stops. A pause long enough to be uncomfortable. It
starts again from the beginning. (The player is learning, without text, that the counting
restarts.)

**4:00.** Back in the yard. The Counter is on the curtain wall walk, its fingers on the
crenels. It reaches a crenel with a turned stone, stops, and begins again from the first. It
does not look at the protagonist. Lock-on refuses it: the reticle slides off as if there is
nothing to hold. The player cannot fight it, and the game tells them so by the one channel it
already has.

**5:30.** The trouble: a stack of fresh barrels from the harbour, unloaded that afternoon,
stands by the kitchen door, perfect, five by five. The Counter comes down the wall stair and
crosses the yard to it. The count begins. The player hears it climb. A cook's boy is asleep
against the stack.

**6:00 to 8:00.** The player's choice is physical. Rolling into the stack (the existing dodge,
with a push) knocks one barrel askew; the count reaches it, stops, and restarts. Or the player
grabs the lantern and sets it in the wrong bracket of the kitchen door's three, which breaks a
row the Counter will reach before the barrels. Each spoil buys time, never safety: it will
finish one day if the pattern is ever made right again. The cook's boy is woken and dragged in.

**8:00.** The Counter turns toward the protagonist and counts *them*: one finger down the
front of the jumper, row by row. This is the scene. The player cannot run far (the gate is
shut, it is slow but always between them and the hall door). The ways out, all using systems
that exist: tear the jumper on the briar hedge by the chapel (the existing briar, as a plant,
not an enemy) so a stitch drops; or wade into the trough so the wool shrinks and the rows
pucker; or the cook, who has watched from the kitchen, comes out with a needle and makes a
wrong stitch in the hem while the Counter is on the first row. The last is the version that
lands hardest: someone of the household choosing to mark the foundling as one of theirs.

**10:00.** Dawn bell. The Counter is gone; on the wall walk, one turned stone has been turned
back true. Nobody says what that means. The jumper now has a flaw the protagonist can find
in the pause menu's look at the character, forever.

**After.** The fort is the same place and does not feel it. Neat stacks get a second look.
Every later fog night is optional dread: the Counter walks a route, and a player who knows the
fort can keep it counting with the fewest spoils.

### What it needs

- **Exists:** lock-on (and its refusal), dodge, the lantern and sockets, dialogue with flags,
  skippable cutscenes, the briar as a mesh, the attack token (the Counter never takes it).
- **Small new:** a scripted walker that follows a route of "pattern" props and pauses at each;
  a per-prop `true` flag the player can spoil with a push or a lantern; a count timer per prop.
  This is a state machine, not AI.
- **Needs the fort.** The set piece assumes the fort exists; nothing of it does yet. That is the
  real cost: the Counter cannot be built before the fort's yard, wall walk and cellar are a
  region. It could be the *first* night scene of that region rather than a later addition.
- **Readability risk.** "This pattern is true, that one is spoiled" must read in a dim, foggy
  frame. Spoils should be loud: a barrel on its side, a lantern blazing in the wrong place, a
  stone pale side out. Repeated props must be visibly repeated (count of five, not fifty).
- **Stealth risk.** Unfightable creatures in an action game can feel like the game taking the
  controls away. It must stay rare (fog nights), short, and about *spoiling*, never hiding in
  cupboards.

### Prior art checked (from memory, agent-judgment)

- Folklore of creatures compelled to count (seeds scattered on graves to delay a revenant; a
  ghost counting plates): the *compulsion* is folklore, shared ground. A sea thing that counts
  *patterns* and is held by a deliberate flaw was not found in what we checked.
- The "deliberate mistake" in craft (told of quilts, rugs, Fair Isle) is a folk notion, not a
  work's device.
- Stealth from an unkillable stalker (many horror games): we keep it out of the hiding-in-lockers
  shape; the verb is spoiling a pattern, which we have not seen as the counter-verb to a creature.
- Not a statue that moves when unseen; it ignores being looked at entirely.

If adopted, the Counter and the flaw custom go into `design/PRIOR_ART.md`.

## Verdict

**Promising.** It is a creature the player would remember, the custom gives the fort a texture
nobody has written yet, it uses the game's existing puzzle verb backwards, and it puts the
game's question into a single object: a jumper with one wrong stitch put there by someone who
loves you. Its cost is that it needs the fort as a region first; it should be proposed as the
fort's first night, not built before the fort.

A note on the draw: the first draw of this pass was run with a role name as `--worker` instead of
the login and was discarded unused; this dream uses the single draw under the correct login,
taken as dealt.

### Every candidate dreamt

1. **The Counter** (probed above). Promising.
2. **The pattern on the stranger's jumper**: a figure walks up from the harbour on fog nights in
   a jumper whose pattern is being knitted closer, night by night, to one family's. Dropped:
   dread by slow reveal is strong, but it is a mystery, not a creature, and it folds into the
   Counter's flaw custom.
3. **The moth that eats heraldry**: a moth-thing in the hall eats the sigils out of the houses'
   banners, and households forget whom they are sworn to. Dropped: lovely Thrones rhyme, but
   the dread is abstract and unplayable; kept as a possible story beat.
4. **The cliff knitter's line**: an old woman's endless knitting hangs down the cliff into the
   sea, and something is pulling the other end. Dropped: an image, not a creature you meet; it
   would end with a reveal that disappoints.
5. **The cable eel**: an eel braided like a cable stitch that twists the harbour's moorings into
   knots. Dropped: mischief, not dread; a harbour hazard at best.
6. **Left-field: a pattern that is the creature**: a motif appears overnight on every knitted
   thing in the fort, spreading, and when it is complete somebody is cast off. Dropped: no body
   to meet, and hard to show; the Counter keeps its best part (completion is the danger).
7. **Left-field: the Hermit**: a huge crab in the tidal caves wearing the taken children's
   jumpers as its shell; mothers on the quay recognise the patterns. Dropped: the strongest
   image after the Counter, but crab-in-a-shell bosses are common and it makes the taken
   children dead, which closes the Becalmed's mystery.
8. **Left-field: the chart-walker**: a creature that moves through the hall's chequered floor
   exactly as a knitting chart reads (knit, purl, row by row), so the cook's chart predicts it.
   Dropped: a puzzle more than a dread; its reading-a-chart idea survives in the Counter's
   route.
9. **The unravelled skein**: after a drowning the widows unpick the dead men's jumpers to reuse
   the wool, and the wool rewinds itself into a walking skein. Dropped: grief over dread, and
   it treads close to the earlier post-field dream's taken-children mourning.
10. **Fog sheep**: sheep that grow wool from fog, sheared on the headland. Dropped: whimsy,
    wrong emotion.
11. **Dropped-stitch hounds**: things that run through ladders torn in the glade's air.
    Dropped: generic portal monsters.
12. **The cast-off**: a creature that only exists between casting on and casting off, so a
    knitter who never finishes keeps it alive in their house. Dropped: a ghost story to tell at
    the hearth, not a thing in play; could be the cook's tale that sets up the Counter.
13. **The needle-legged heron**: a wading bird on stilts of knitting needles that stitches
    the marsh creeks shut at night. Dropped: needs the marsh and its water, which the earlier
    post-field probe showed the renderer cannot yet draw.
