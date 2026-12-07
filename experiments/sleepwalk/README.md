# Sleepwalk: the remembered bridge

From [`dreams/2026-12-07-the-remembered-bridge.md`](../../dreams/2026-12-07-the-remembered-bridge.md).
Isolated: imports only `three`. Nothing in `src/` imports it.

**Question.** An old woman sleepwalks across a gap where a bridge stood when she was a girl. The
old floor is solid only where she remembers it: under the boards her feet have just left (each
lasts `life` seconds) and, in one variant, in a disc of her candle's glow (`glow` metres). Can a
player follow her across at all, and how tight is it?

**Files.** `logic.ts` (the rule, pure), `route.ts` (the gap and her route), `check.ts` (a bot
follows her at every lag from 1.4 m ahead to 8 m behind, with 0.25 m of sideways wobble, at 4.5 m/s
top speed), `index.html` + `main.ts` (a night scene to look at; WASD, Shift to walk, R to restart;
`?follow=<m>&t=<s>&still` freezes a scripted follower for a capture), `shot.mjs` (captures, needs
the dev server on port 5199).

```
node --no-warnings --experimental-strip-types experiments/sleepwalk/check.ts
```

**Result** [measured: check.ts, this branch, she walks 1.1 m/s, a board every 0.7 m, 0.55 m
board radius]:

| life | glow | follow window (behind her) | sideways slack at 1.5 m behind |
|---|---|---|---|
| 1.2 s | none | 0.3 to 0.9 m | 0 |
| 1.6 s | none | 0.3 to 1.4 m | 0.15 m |
| 2.2 s | none | 0.3 to 2.0 m | 0.40 m |
| 3.0 s | none | 0.3 to 2.9 m | 0.40 m |
| 2.2 s | 1.5 m | 1.3 m ahead to 2.0 m behind | 0.40 m |
| 2.2 s | 2.0 m | 1.4 m ahead to 2.0 m behind | 0.70 m |

(Lags past 3 m fail in every row because her route ends 3 m past the far edge, so a bot further
back is stranded when she stops: a test artefact, not the rule.)

**Read.** Boards alone make a window you can fall out of from *both* ends: too close and you are
ahead of the last board she laid. At our run speed (4.5 m/s) against her 1.1 m/s, a keyboard
player overruns her constantly, so boards-only is a chase you lose by being eager. The glow
fixes that: you can walk *beside* her, inside her light, which is also the better picture.
Two bugs the prototype found and fixed in the rule: nobody may step off before her first board
(a board is laid the instant her foot leaves the real edge), and the far lip needs a board too.

[observed: captures at follow 1.2 m and 2.0 m, not committed] At night the drop did not read
at all until the cliff lips were lit and the sea given a moonlit colour; then two small figures in
a warm circle over black water read clearly, with the faint ghost of the whole bridge ahead.
The board under her z-fights with the glow disc (a dark square). Not exercised: a person playing
it with the keys. Nobody has judged whether it is fun.

**Verdict.** The rule works with `life` about 2.2 s and a glow of 1.5 to 2 m, and it needs a walk
pace (or a pace that matches hers when the player is near a sleeper). Rebuild properly only through
an approved issue.
