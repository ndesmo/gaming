# Quality

How the studio decides whether something is good, and how honest it is about what it knows.

## Evidence classes

Every claim about the game carries one label (the full rules are in
[`.claude/skills/studio/SKILL.md`](.claude/skills/studio/SKILL.md)):

| Label | Meaning | Can establish |
|---|---|---|
| `[verified: <check>]` | An automated check passed | That something works: reachability, timing, budgets, no softlock on a route |
| `[observed: <capture/run>]` | An agent saw it in real frames or a real run | That something happens and looks a certain way |
| `[agent-judgment]` | An agent's reasoned opinion | Readability, coherence, likely weakness. **Never fun, beauty or emotion.** |
| `[human: <who, when>]` | A person played or read it | Fun, delight, frustration, being moved, being lost |
| `[proposal]` | An idea, not built | Nothing yet |

## What automated tests cannot establish

Automated play proves the game can be finished, that it does not crash, softlock, fall through
the world or blow its budgets, and that timings are within rules. It cannot establish that a
fight is exciting, a puzzle satisfying, a character likeable, a joke funny or a place beautiful.
An agent that finishes a dungeon in a scripted run has learnt nothing about whether a twelve-year
old would enjoy it. **No document, PR or report may say that agents established fun.** Gates that
are about experience always include a `human` criterion.

## The rubric

The critic scores the dimensions a change touches, each **weak / adequate / good / excellent**,
with evidence for each score. A gate may name a minimum.

1. **Control**: response time, acceleration and stopping, camera, lock-on, input buffering.
2. **Combat readability**: telegraphs (at least 300 ms, verified), clear hit feedback, fairness,
   one decision per enemy type.
3. **Puzzle clarity**: the goal is legible from the room, the solution is in the room, no pixel
   hunting, no softlock, failure is informative.
4. **Place**: silhouette and landmarks, routes you can read, scale, life, reasons to exist.
5. **Art coherence**: palette, light, shape language ([`design/ART_DIRECTION.md`](design/ART_DIRECTION.md)).
6. **Writing**: voice, subtext, economy, consistency with the bibles; dark but whimsical.
7. **Audio**: cues for every action that matters, mix, music that belongs to its place.
8. **Pacing**: tension and rest, length, repetition, the next goal is always knowable.
9. **Accessibility**: remappable input, text size, reduced shake and motion, subtitles, contrast.
10. **Technical health**: performance budgets, no errors, determinism, save compatibility.

## The improvement loop

Every unit of work, whoever makes it:

1. Start from an approved issue with an intended experience and acceptance criteria.
2. Build the narrowest version that can be judged.
3. Play it with real inputs (the [`playtest` skill](.claude/skills/playtest/SKILL.md)).
4. Capture before and after frames of anything visual.
5. Find the weakest thing about it yourself, and fix it or record it.
6. Open a PR with labelled evidence and what is still weak.
7. The critic reviews independently (fresh subagents that see frames and play, not your reasoning).
8. Fix what the critic substantiates; record what you disagree with, and why.
9. Update [`LEDGER.md`](LEDGER.md): status, evidence, weaknesses, failed approaches.

## Questions the critic always asks

- What is the weakest thing here, and is it worse than what was there before?
- Does this work for the player, or only for the test?
- Would a player know what to do, where to go and why, without being told?
- Is this ours, or is it an echo of a specific existing game, film or book? Any new signature
  device must be in [`design/PRIOR_ART.md`](design/PRIOR_ART.md) with its precedents; an
  unlisted one, or a renamed Zelda device, blocks the PR.
- Is the evidence the right class for the claim?
- What will break or become expensive later because of this?

The critic may block work that functions but is creatively weak.

## Pieces and their standards

The game is made one **piece** at a time. A piece is whatever the studio dreams up and the owner
chooses next: a dungeon, an area, a town, a sea crossing, a character's scene, a creature, a
system. Areas and dungeons are not coupled: an area does not need a dungeon, and a dungeon does
not need to belong to a planned area. Nothing about the kind or order of pieces is fixed in
advance ([`ROADMAP.md`](ROADMAP.md)).

When a piece is chosen, its gate is written into `quality/gates.json` from the **standard every
piece meets**, plus the criteria for its **kind**, adapted to what the piece is trying to be.
Only one piece is in production at a time, and the next is chosen only after its gate passes.

### Every piece

- **It has a reason** to exist in the world and an intended experience, stated before it is built.
- **It is ours**: any signature device is in [`design/PRIOR_ART.md`](design/PRIOR_ART.md).
- **It works**: automated play with real inputs reaches everything it contains; no softlock,
  no escape from the world, no errors; budgets met (`verified`).
- **The critic rates it** at least *good* on every rubric line it touches, with captures (`agent-judgment`).
- **People have played it**: at least two (three for anything over twenty minutes), and their
  reports name what they enjoyed and nothing that stopped them (`human`).
- **No open critical or major weakness** in it (`verified`).
- **The owner signs it off as finished**, not as a draft (`human`).

### If it is a dungeon

- One item, introduced where it cannot be misused or softlock the player; then at least four
  distinct uses, each new; combined with earlier items where they exist; the boss is beaten with it.
- A layout you can hold in your head, with a space you return to and see changed.
- Two automated routes finish it, and the softlock search finds no dead state.
- Its own music, with confirmed redistribution rights.
- What the item opens outside is designed with whatever pieces exist; it need not be planned in advance.

### If it is an area (land, town, coast or sea)

- Recognisable from its silhouette and landmarks; its routes are readable without a map.
- It has life: people or creatures with routines, and at least one secret worth finding.
- Every way of moving through it (on foot, by boat) is controllable in automated runs.
- Playtesters can say, afterwards, what the place is and who lives there.

### If it is a scene or a character

- Every line is one only that character would say; human readers find it neither expository
  nor overwritten.
- It changes something: the player's understanding, a relationship, or the world's state.

### If it is a system or a creature

- One clear decision for the player; telegraphs of at least 300 ms for anything that hurts.
- It works in at least two contexts that already exist, without special cases.

## Performance

Budgets for the public build, checked in headless runs as proxies (`tests/playtest/robustness.spec.ts`):

| Measure | Budget |
|---|---|
| Draw calls at any reference view | ≤ 320 (target ≤ 200) |
| Triangles at any reference view | ≤ 200 000 |
| First playable frame on a mid laptop | ≤ 5 s (human-checked until measured in CI) |
| Download (gzip) | ≤ 3 MB for the opening; later areas load on demand |
| Frame rate | 60 fps on a mid laptop at default quality (human-checked) |

## Gates

The gate list is `quality/gates.json`; `python tools/gates.py status` shows progress. A gate
passes only when every criterion has the evidence its class needs, and only the owner marks a
gate passed.
