---
id: 2026-12-05-turnstone-hunt
date: 2026-12-05
worker: Dreamer
model: opus
focus: creature
inspiration: bell-ringing changes
constraint: the player can ignore it entirely
emotion: giddiness
seed: b4ec18a741336866
drawn_at: 2026-12-05T19:48
verdict: promising
title: A flock of shorebirds on the fort's tideline rings real bell changes, and a child who runs into the line can ring with them.
experiment: experiments/turnstone-hunt
led_to: none
---

## Idea

Six turnstones work the tideline below the fort. They run in a ragged row along the wet sand,
each with its own piping note, and as they run they **swap places with their neighbours in the
patterns of change ringing**: every row a new order, never the same row twice, until the whole
flock comes back to *rounds* (the order they started in) and settles. The coast's children call
them the ringers. You can walk past them for the whole game.

Or you can run into the line. When you do, the flock takes you as its sixth and highest note
(the treble), and the birds weave around you. You only ever have one thing to do, a rule
a child can hold in their head: **move one place along the row each beat, stay twice at each
end, turn back.** Everything complicated is done by the birds around you. The first course is
slow and plain. Each time you bring the flock home to rounds it starts again faster and in a
richer method, the birds flickering past your knees, until the last course is a blur of brown
and white and piping, and then the flock lifts all at once and wheels round your head.

Miss three beats in a row and they scatter, piping (laughing, it sounds like), and drift back
to rounds a little way down the beach. No penalty, no fail screen, no counter.

## Why it might be good

- **Giddiness from competence inside chaos.** The player's task never gets harder; only the
  world around it gets faster and more intricate. That is the real experience of ringing the
  treble for a band (beginners are put on the treble for exactly this reason), and it is a
  rare feeling in games: you are the still, simple thread and the dazzle is everyone else.
- **It is ignorable by construction.** It is a creature on a beach. No reward gates anything;
  the most it gives is a moment, and perhaps a line from someone in the fort who knows what the
  birds do.
- **It serves the game's question** quietly. Change ringing is a sequence that leaves home,
  never repeats itself, and always comes back to rounds; the Becalmed is the place where
  nothing changes. A later, optional echo: on the first island of the Becalmed a flock of the
  same birds rings rounds, only rounds, forever, and will not let you in. Nobody needs to
  explain it.
- **It is a real, specific, local thing.** The fort has a chapel; a coast has ringers; the
  birds have learnt the ringers' patterns, or the ringers learnt theirs (the cook and the
  sexton disagree). It belongs to this world and to no fantasy template.
- **Buildable.** It is six animated birds on a line, a table of rows, one judgement per beat
  and synthesised or recorded notes.

## Probe

### Minute by minute

- **First sight (any time on the beach, from the first day).** Piping from below the harbour
  wall. Six small birds run along the wet sand in a line, swapping places as they go: the
  piping is the order they stand in, played left to right, one row per beat, like a peal heard
  from far off. Every few dozen beats they come back to their starting order, a falling scale,
  stop, and pick at weed. Most players will look for a moment and move on. That is fine.
- **Curiosity (second minute).** Walk close and they edge aside and keep ringing. Run along the
  line and one place opens at its end: a gap the size of a child, keeping pace with you. The
  highest note is missing from the scale. If you step into the gap, the missing note is yours.
- **The first course (about 15 seconds).** Plain Hunt, slow, about a second a row. Your note
  climbs through the row as you move along it; the birds pass you one at a time, each piping as
  it passes. The rule is easy to find by ear: your note goes later in the row each beat, then
  sounds twice last, then earlier again. Most will fumble; the flock forgives two misses in a
  row and scatters at the third, laughing, then settles back in rounds and waits.
- **Home (end of the course).** The row comes back to rounds, the falling scale, with your note
  on top. A pause, and they start again, faster: Plain Bob, sixty rows, and now the birds dodge
  and double back around you while your own job has not changed at all.
- **The surprise (third and fourth course).** A faster, twisting method where your dance
  changes once: *up, back, up, up* through each pair of places (treble bob). This is the only
  new thing the game ever asks, and it is the moment the beach starts to feel like a dance
  rather than a test. The last course is fast enough that the birds blur.
- **The lift.** Rounds again, and the whole flock goes up at once and wheels round you,
  piping a cascade. Then they come down twenty paces away and pick at weed as if nothing
  happened. The sexton, if you speak to him that evening, says something short and dry about
  it, once.

### What the prototype settled

`experiments/turnstone-hunt` holds the method logic (real place notation), a simulation and a
crude playable sketch [verified: `node experiments/turnstone-hunt/sim.mjs`, output in
`sim-output.txt`]:

- In **Plain Hunt** (12 rows) and **Plain Bob Minor** (60 rows), the treble's path is exactly
  the one rule: one place per beat, twice at each end, turn.
- In **Cambridge Surprise Minor** (120 rows) the treble's path is exactly the second rule,
  treble bob (up, back, up, up in pairs, then the same coming home).
- A **"little" method** (Little Bob) breaks both rules (the treble turns at 4th place), so the
  flock must never ring one with the player in it. This is a real design constraint the probe
  found: only methods where the treble plain-hunts or treble-bobs over the full row qualify.
- Around the player, the birds change place about five times for every one of the player's
  moves (50 to 10 in Plain Hunt; 490 to 110 in Cambridge): the dazzle-to-task ratio the idea
  depends on.
- Careless play over Plain Bob, with two misses forgiven: standing still or moving at random
  never finishes; following the rule but forgetting to stay twice at the ends fails by the
  eighth beat; following the rule with 10% slips finishes about 96% of courses, with 20% slips
  about 75%. So the rule, not timing precision, is what matters, which is the right shape for
  an optional toy.
- The sketch (`index.html`) runs in a browser with no errors and scatters an idle player as
  designed [observed: headless Chromium smoke run, 2026-12-05]. **Nobody has played it with
  hands and ears**, so whether it is giddy is not known.

### Doubts that remain

- **Reading the beat in 3D.** In the sketch you see lanes from above. In the game's
  third-person camera, the row must be readable from behind and beside: the line runs across the
  screen, places are marked by the birds themselves, and the beat by footfalls and piping. A
  prototype in the real camera is the next test.
- **Your note in the row.** Ringing is heard as the row's order. If the player's note is
  louder and brighter than the birds', the rule can be learnt by ear alone (an accessibility
  plus: it could work without looking). Untested.
- **Prior art.** Moving on a beat between lanes is rhythm-game ground (*Crypt of the
  NecroDancer*, lane games); running with a flock or school is *Abzû* and *Flower* territory;
  change ringing as a story device is Dorothy L. Sayers' *The Nine Tailors*. We take none of
  their devices: the patterns are real ringing methods (centuries old and nobody's property),
  the lanes are made by animals swapping, and the player's role is the treble's. We know of no
  game where a creature rings changes with you.
- **Draw note.** The draw was made as worker `Dreamer` (the role) rather than the GitHub login,
  so the deck weights counted only merged dreams; another of today's dreams also drew
  giddiness. Recorded as drawn.

## Verdict

**Promising.** It is small, entirely optional, specific to this coast, and the probe shows the
core claim holds in real ringing methods: the player can keep one simple rule while the flock
grows dizzying around them. The next step is not a proposal yet but a feel test in the game's
own camera, judged by a human, because giddiness is the whole point and no agent can claim it.

## Candidates dreamt

1. **The turnstone hunt** (this one). Chosen: memorable, quiet, buildable, and the probe found
   real structure in it.
2. **Gosling train.** Goslings following you in a line that swap order whenever you turn,
   piping changes behind you. Dropped: following trains are a common device, and the player
   does nothing with the pattern.
3. **Bellwether sheep on the salt marsh,** each with a different bell; herd them into changes
   with a dog. Dropped: herding is fiddly and the payoff is slow, the opposite of giddy.
4. **Belfry bats** that roost in an order and leave the chapel tower in changes at dusk; the
   sexton reads the weather from the order. Lovely to watch, but nothing to do: parked as set
   dressing.
5. **Bell-crabs,** hermit crabs living in fragments of a drowned chapel's bells, shuffling on
   the rocks in changes. Dropped: overlaps the drowned chapel and the rejected tide-bell item.
6. **Seal rounds.** Seals on the harbour rocks bark in rounds; disturb one and the order
   changes. Dropped: a joke, not a creature.
7. **Puffin burrows** where puffins pop out of a row of holes in changes. Dropped: it becomes
   whack-a-mole.
8. **Two otters who dodge,** swapping places twice in a game of tag around the harbour.
   Dropped: too small to carry the draw; folded into the turnstones' style.
9. **The extent beast** (left-field). A creature on the Becalmed that must ring every possible
   row of its bells before it can grow old, and has been ringing for three hundred years.
   Dropped as a creature (it is a story, and a sad one, not giddy); its rounds-only echo is
   kept in the turnstones' Becalmed variant.
10. **The dodge** (left-field). An invisible animal you notice only because rows of things
    around it skip a place: gulls on a ridge, washing on a line, boats at moorings. Dropped:
    clever but hard to read, and it asks to be hunted, which breaks the constraint's spirit.
11. **The ringing fog** (left-field). Fog that carries bell changes from no tower; following
    the changes through the fog in a boat steers you safely, and the fog is a creature. Parked:
    strong for sailing, but it becomes a required navigation device, not an ignorable creature.
12. **Whelk choir** (left-field). A whelk bed that rings under the hull when you sail over it,
    and the boat's planks hum the changes. Dropped: sound-only, little to see or do.
13. **Weathercocks** on the fort's roofs that are live birds turning in changes with the wind.
    Dropped: whimsy without play.
14. **Bee rows** in the cook's skeps, humming in five pitches that change order. Dropped:
    too small to see, and the player can only listen.
