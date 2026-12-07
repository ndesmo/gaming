---
id: 2026-12-07-the-remembered-bridge
date: 2026-12-07
worker: ndesmo
model: opus
focus: puzzle
inspiration: sleepwalking
constraint: prototypable in one pass
emotion: wonder
seed: 646cb4d1edd59f9f
drawn_at: 2026-12-07T01:57
verdict: promising
title: The old of the fort sleepwalk through the fort as it was, and the lost floor is whole wherever they remember it, so you follow them across.
experiment: experiments/sleepwalk
led_to: none
---

<!-- Draw note: this pass's first draw was run with the role name instead of the login (the same
slip as the pass of 2026-12-06), so its seed could not verify and it had not counted this
worker's own dreams. It dealt side-quest / weather vanes / no combat / guilt. Unlike last time it
was read, and a dozen candidates were sketched on it before the slip was noticed; the strongest
(a village custom that lets a weathercock pick who pays for a wrong) turned out to be the same
idea as the tagged fort of 2026-12-06 anyway. The draw was then run once more, correctly, on this
branch, and taken as dealt. The worker id is now the first thing to check. -->

## Idea

**The remembered bridge.** Some of the people of the fort walk in their sleep, and a sleepwalker
does not walk the fort as it is. They walk it as it was when they learned it. Where they tread, the
fort they remember is briefly there: a stair that fell twenty years ago, a doorway bricked up
before the lord was born, a bridge that once ran from the headland to the ruined older tower.

The oldest woman in the household is the only one alive who crossed that bridge. On some nights
she gets up, takes her candle, and walks out of the fort to the cliff edge, and on over the gap
to the tower, the way she did as a girl. The old boards are whole in her candle's glow and for a
breath under each step she leaves. Outside that, there is sixty feet of air and the sea.

The puzzle is not "follow her"; that is only the verb. It is **which sleeper remembers what, and
how to turn them without waking them**:

- Each sleeper carries a different fort: the old woman's is sixty years deep, the master-at-arms'
  thirty, a young page's barely anything. A gap only the old woman remembers bridging; a fallen
  stair that anyone over twenty-five remembers standing.
- What was built *after* a sleeper's memory deflects them. The old woman does not know the curtain
  wall's newer gate is there; she walks into the space where she remembers open grass, meets the
  stone, and turns, as sleepers do. New masonry steers old memory.
- Sleepers can be turned without waking them by the things they knew: a bell they were woken by
  as children, a door they remember shut, the smell of the bakehouse. Wake one (bump them, shout,
  light the yard) and they stand, confused, and the old floor is gone.

So a night puzzle is a small piece of reasoning about time: who knew this place when, what has
been built since, and what each one will do. It is solved by watching and then quietly arranging
the present so that the past walks where you need it.

### Minute by minute (the first one)

1. A fog-quiet night in the fort. The protagonist cannot sleep. Across the yard a candle moves:
   the old woman in her nightgown, eyes open, walking at a careful old pace. Nobody else is up.
2. She walks out of the postern and along the headland to the edge, where a rusted iron stub
   juts from the rock. She does not stop. The player sees her step out over the drop, and a warm
   circle of old, tarred boards is under her, rail and all, and pale boards appear and fade behind
   her. Ahead, faint as breath on glass, the whole bridge doglegs around a broken pier.
3. The player hesitates at the edge, then steps into her light. The first crossing is gentle: the
   glow is wide; walk beside her and you are safe. The sea moves below. She murmurs something to
   someone who is not there (her father, by the sound of it, who kept the tower lamp).
4. She reaches the tower, sets the candle in a niche worn to fit it, and walks home. The player is
   left on the tower side with the boards fading, and has learned two things without a word: the
   tower can be reached, and only memory reaches it.
5. Later nights ask more: she walks to the tower only when the bell that called her father's
   supper rings; the path to the edge now runs past a wall built since her girlhood, which turns
   her the wrong way; the stair inside the tower is one only the master-at-arms remembers, and he
   sleepwalks only after a hard day at the drill.

## Why it might be good

- **The picture.** An old woman with a candle walking calmly over black water, a child at her
  elbow, the bridge existing only around the two of them. In the prototype's rough night scene,
  once the edges were lit, two small figures in a warm circle over the sea read at a glance
  [observed: experiments/sleepwalk captures, not committed]. That is a frame a player keeps.
- **It answers the game's question from the side nobody else does.** The Becalmed offers never
  growing up; its captain has no memory. Here the old carry a whole fort the young never saw, and
  it is a road. Growing old is not only loss: it is the only way some places can be reached. The
  protagonist depends on the oldest, slowest person in the fort, at the pace of her feet.
- **Wonder without a single line of exposition.** The player discovers what the tower was, who
  lived in it and why the bridge fell from what the sleepers do, which is the story bible's rule.
- **It is a puzzle with reasoning in it**, which the ledger's weakest item asks for: the current
  puzzle has a single signposted answer. Here the facts (who is how old, what was built when, what
  each one was woken by) combine.
- **No combat, no fail screen of cruelty.** Falling is the cost; waking her is the softer one.

## Probe

**The prototype** (`experiments/sleepwalk/`) tests the one rule everything rests on: can a person
follow a sleeper across a gap where the floor exists only in her memory?

- [measured: check.ts] With boards only (each solid for 2.2 s), the window is 0.3 to 2.0 m behind
  her, with 0.4 m of sideways slack. It can be failed from both ends: get too close and you are
  ahead of the last board she laid. At our run speed (4.5 m/s) against her 1.1 m/s, an eager
  keyboard player overruns her. Boards-only is a chase you lose by hurrying, which is the wrong
  lesson.
- [measured: check.ts] Add her candle's glow (floor whole within 1.5 m of her) and the window is
  1.3 m ahead to 2.0 m behind: you can walk beside her. That is both the fairer rule and the better
  image, so the glow is the design and the fading boards are the tension at its edge.
- The prototype found two holes in the rule and fixed them: nobody may step off before her first
  board, so one appears the instant her foot leaves the edge; and the far lip needs a board too.
- [observed: captures] At night the drop did not read at all until the cliff lips were lit and
  the sea given a moonlit colour. A night puzzle over a drop will live or die by the edge lighting.
- It needs a walk pace. Our movement has run, strafe and stop; keyboard has no walk. Either Shift
  to walk, or the player's pace eases to match a sleeper's when close to her.
- Not tried: a person playing it with the keys; turning a sleeper; a second sleeper. Nobody has
  judged it fun [agent-judgment throughout where not labelled].

**Prior art.** *Sleepwalker* (1993) has the player protect a sleepwalking boy; escort under
danger is a genre. The device here is different: the sleeper is safe and makes the path out of
memory, and the puzzle is about the ages of the people of the fort. Invisible bridges that appear
when walked on are a familiar film image; ours is never invisible, it is *remembered*, and only by
someone. Add a row to `design/PRIOR_ART.md` if adopted.

**Fit.** Needs the ruined tower (sketch canon), people of the fort with ages (the character sheets,
#34), night, and one new movement pace. The first crossing alone (steps 1 to 4) is a small,
self-contained piece in the free-composed sense: one sleeper, one gap, no other system.

## Verdict

**Promising.** The rule is sound once the glow carries it, the image is strong, and it serves the
question from an angle nothing else in the game does. Not proposed this pass: two of this worker's
proposals already wait for approval. When proposed, the first unit is the one crossing above, built
narrow, with the edge lighting and the walk pace as its two risks.

## Candidates dreamt

1. **The remembered bridge** (above). Chosen.
2. **The night timetable.** Sleepers replay the routes they walked that day, so what you arrange by
   day (a moved bench, an errand) steers the night. Dropped: needs a day schedule for the whole
   household, and the wonder is thinner than seeing the old fort; kept as a possible later layer
   for *where* a sleeper walks.
3. **Your own sleepwalk.** You wake somewhere odd and read your own footprints in flour and sand
   back to a place your sleeping self knows. Dropped: a detective beat, and the wonder happens off
   screen.
4. **The blind walk** (left-field). Play a sleepwalk with the screen dark, sound only, then watch
   your body replay it in light. Dropped: closed to deaf players without heavy work, and it lands
   as comedy, not wonder.
5. **Keep the child from the sea.** A sleepwalking child heads for the cliff; you move things in
   their path. Dropped: tension, not wonder, and guide-the-walker is well worn.
6. **The flock compass** (left-field). On fog nights every sleeping animal in the fort turns the
   same way, toward the islands; carry a sleeping hen through the fog. Dropped: a navigation aid,
   not a puzzle, and near a famous compass that points where you want. Possibly a main-path device.
7. **The scholar's drawing.** The scholar's sleep route, seen from the tower, draws a map. Dropped:
   a one-time reveal; the reasoning is "climb the tower".
8. **The lullaby.** Keep a sleeper asleep with a hummed tune while they cross a broken battlement.
   Dropped: the fail state is a person falling, cruelty on screen.
9. **The sea sleepwalks** (left-field). On still nights the tide walks up the beach in the shape of
   an old quay, and you cross on it. Dropped: near the tide-table idea already in prior art; folded
   into 1 as the thought that places, too, might remember.
10. **The sleeping ship** (left-field). A wreck sails its last voyage each night with its sleeping
    crew. Dropped: a ghost-ship cliché and a large build.
11. **Sleep-talkers.** Sleepers answer questions truthfully: the household's secrets for the
    asking. Dropped: a dialogue trick, not a puzzle, and an uneasy one about consent. A Thrones
    hook to remember.
12. **The walking stones** (left-field). The ruined tower's stones, which do not take mortar, walk
    back at night to where they first stood; you rebuild a stair by moving them by day. Dropped
    for 1, narrowly; parked as the strongest runner-up and a possible answer to why that tower's
    stones refuse mortar.
13. **The waking price.** Wake a sleepwalker and they keep the dream. Dropped: too vague to probe.
