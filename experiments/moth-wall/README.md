# Moth wall: the fort's wall was never stone

From [`dreams/2026-12-07-the-moth-wall.md`](../../dreams/2026-12-07-the-moth-wall.md).
Isolated: imports only `three`. Nothing in `src/` imports it.

**Question.** Can a wall be covered by resting moths, each coloured like the stone it sits on, so
that it reads as an ordinary dark wall; and when they lift, does the change (a dark lichened wall
becoming pale whitewashed stone, a river of wings pouring into the lighthouse) read at once?

**Files.** `index.html` + `main.ts` (A and D carry a lantern along the wall, L lights the
lighthouse; `?t=<s>` simulates to t and freezes, `?lit=<s>` lights the lamp at s, `?lx=<m>` places
the lantern), `shot.mjs` (captures, needs `npx vite --port 5199` running).

**Result** [observed: the five PNGs here, headless Chromium, 1100 x 620]:

| frame | what it shows |
|---|---|
| `1-the-wall.png` | 14,490 resting moths: reads as a dark mottled wall with lichen, a faint sparkle where pale stone shows between wings |
| `2-lantern.png` | the lantern at the foot of the wall: 120 moths lift, a lit window of pale stone opens around the flame |
| `3-lifting.png` | the lamp lit 4.5 s ago: a ragged peel front of dark wing shapes, pale coursed stone behind it, wings streaming over the parapet to the lamp |
| `4-lifting.png`, `5-after.png` | the whole wall pale; a cloud of pale wings round the lamp |

**Read.** The reveal reads at a glance; the peel front is the best image (frame 3). At rest, the
first density tried (8,851 moths, 0.24 x 0.17 m grid) showed so much pale stone between the wings
that the wall glittered; 0.19 x 0.13 m fixed it. Even so the "skin" reads as rough render, not
coursed stone. Not measured: frame time (headless numbers mean nothing here).

**For the game.** Do not instance every resting moth. Paint the skin into the wall's material
with a per-texel "lifted" mask, and spawn instanced moths only along the moving peel front and
around the lantern: a few thousand live at once, not tens of thousands per wall.
