# Turnstone hunt

From [`dreams/2026-12-05-turnstone-hunt.md`](../../dreams/2026-12-05-turnstone-hunt.md).
Isolated: imports nothing from `src/` and nothing in `src/` imports it.

**Question.** Can a player who knows nothing about change ringing keep their place in a flock
of shorebirds ringing real methods, by one rule they can hold in their head, while the birds'
patterns get richer and faster around them?

- `hunt.mjs`: place notation, plain courses, the two rules a player can learn.
- `sim.mjs`: `node sim.mjs` checks that the player's path (the treble's) in each method is
  exactly one of the two rules, and how far careless players get. Output: `sim-output.txt`.
- `index.html`: a crude playable sketch (serve the folder, e.g. `npx vite experiments/turnstone-hunt`,
  then click and press Space). Sound needs a key press first.

**Verdict.** The rule half is settled [verified: `node sim.mjs`]: in Plain Hunt and Plain Bob
the player's path is "move one lane per row, stay twice at each edge, turn"; in Cambridge
Surprise it is "treble bob" (up, back, up, up, in pairs); a "little" method breaks both, so the
flock never rings one. Whether it is *giddy* is not settled: no human has played the sketch.
