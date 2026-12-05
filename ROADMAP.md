# Roadmap

**The strategy is free-composed.** There is no fixed plan for the whole game, and no list of
milestones decided in advance. Like music that is composed as it goes, not poured into a set
form, each next step is chosen when the one before it is finished, from what that step taught
us: what playtesters felt, what the critic found weak, what the dreamers found. Plans made far
ahead are guesses, and this game will be better for not being bound by them.

What does **not** move:

- **The owner's frame** ([`DECISIONS.md`](DECISIONS.md) D5, D9): the style of *Ocarina* without
  its devices; *Game of Thrones* and *Peter Pan* in the blood; it starts in a fort by the sea;
  land and sea; a great story; many dungeons, each giving an item and testing its use.
- **The bar.** Each step closes with a quality gate (`quality/gates.json`;
  [`QUALITY.md`](QUALITY.md)). Nothing new starts until the current piece passes. One piece in
  production at a time.
- **The owner decides.** Agents propose the next step; the owner accepts it, passes gates, and
  can veto, pause or refocus at any time.

## How the next step is composed

When a gate passes (or when the owner asks), the director proposes the next piece as a single
issue: what the player will experience, why this step now (citing playtests, critiques and the
ledger), and draft gate criteria. Dreams and proposals from anyone feed it. The owner accepts,
amends or rejects. Then, and only then, its gate is written into `quality/gates.json` and the
roadmap below is updated. Gates further ahead than the next one are sketches and may be rewritten.

## Where we are

| Step | Gate | State |
|---|---|---|
| Foundations: the studio can build, test, play and ship its own game, safely | G0 | in progress; waiting on owner setup ([`CONTRIBUTING.md`](CONTRIBUTING.md#owner-setup)) |
| Engine proof: the glade prototype feels right to control | G1 | built and passing its automated criteria; needs human playtests and owner sign-off |
| **Next:** not chosen | - | whatever is dreamed and chosen after G1: a place, a dungeon, a crossing, a scene. Its gate is written from the standards in [`QUALITY.md`](QUALITY.md#pieces-and-their-standards) when it is chosen |

**Pieces, not a sequence.** The game is made one piece at a time, and a piece is whatever the
studio dreams up and the owner chooses: a dungeon, an area, a town, a sea crossing, a character's
scene. Areas and dungeons are not tied together, and no order of pieces is planned. The owner's
frame says the game *starts* in a fort by the sea; that does not mean the fort must be built first.

## Foundations (G0) checklist

- [x] Engine: fixed-step simulation, input, physics, camera, content pipeline, saves with migrations.
- [x] Playtest harness: real inputs, deterministic stepping, checkpoints, captures, fuzzing.
- [x] Studio tooling: supervisor, claims, merge policy, lazy approval, asset checks, gates, dreams.
- [x] Agent skills for each role.
- [x] CI, Pages and merge-policy workflows (owner, 2026-12-04).
- [x] Branch protection and the critic account (owner, 2026-12-04).
- [ ] Owner review of governance.
