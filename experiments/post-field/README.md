# Post field: a salt marsh from existing systems only

From the dream `dreams/2026-12-06-the-post-field.md`.

**Question.** Can the unchanged region schema and terrain (`src/content/schema.ts`,
`src/world/terrain.ts`) make a place that reads as a salt marsh, so that the dream could be built
with no new systems?

**How.** `marsh.json` is a region in the current schema: low rim, near-zero roughness, no trees,
the one allowed pond made wide and shallow, flats lowered to sit at the water line (the ground
colouring browns ground near the water level, so those read as mud), and 22 small standing stones
as posts. `probe.test.ts` parses it with the real schema, builds the real terrain and prints a
floor map.

```
npx vitest run --config experiments/post-field/vitest.config.ts --disableConsoleIntercept
```

**Result** [verified: the probe's output, local run 2026-12-06]: inner floor 12% water, 16% mud,
71% grass. Water exists only inside the one pond circle, so there are no creeks; 111 sampled
points outside the pond sit below the water level and would show as dry, mud-coloured hollows
with no water in them. The rim is a raised ring, so the place is a bowl.

**Verdict.** The constraint fails for this place. Under the current systems a "marsh" is a
treeless glade with a round pond in it [agent-judgment: from the map, not a rendered frame]. The
dream's heart (the posts) does not need a marsh and could be built today; the marsh itself
needs a water system that can draw creeks (and, ideally, a tide).
