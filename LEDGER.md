# Ledger

The honest state of the game. Status words: `proposed` → `accepted` → `implemented` → `tested`
→ `gate-passed` → `released` ([studio rules](.claude/skills/studio/SKILL.md)). Evidence labels
as in [`QUALITY.md`](QUALITY.md). Newest entries first within each section.

## Features

| Feature | Status | Evidence |
|---|---|---|
| Fixed-step simulation, deterministic replays | tested | [verified: tests/unit/core.test.ts; tests/playtest/robustness.spec.ts] |
| Movement: run, strafe, accelerate, stop | tested | [verified: slice.spec.ts "moves with real keys"] |
| Third-person camera with collision and lock-on | tested | [observed: .captures/after-1] |
| Lock-on combat: three-hit combo, dodge with i-frames, guard, parry | tested | [verified: slice.spec.ts parry and fight tests] |
| Briar enemy with 0.55 s telegraph, attack token | tested | [verified: slice.spec.ts G1 telegraph test] |
| Light puzzle: lantern, sockets, a shadow that opens a seal | tested | [verified: slice.spec.ts G1 puzzle test] |
| Dialogue with branches and flags; skippable cutscenes | tested | [verified: core.test.ts; slice.spec.ts] |
| Saves with versioned migrations | tested | [verified: core.test.ts; robustness.spec.ts reload test] |
| Content validation (schemas, references, orphan flags) | tested | [verified: npm run validate; core.test.ts] |
| Glade prototype, start to end | tested | [verified: slice.spec.ts "the whole slice" (about 47 s of simulated play)] |
| Placeholder audio (synthesised ambience and cues) | implemented | none: placeholder only |
| Health as a quartered heraldic shield (replaces hearts) | tested | [verified: core.test.ts "the health shield" (cracked quarters drawn by shape; ward ring); v2 to v3 save migration] |
| A secret wards the shield against the next blow (replaces the heart container) | tested | [verified: core.test.ts ward test; slice.spec.ts counting-stone test checks the ward and the HUD label] |
| Direction F, *the Becalmed* (fort by the sea) | proposed | [proposal: design/directions.md] |

## Known weaknesses

| Weakness | Severity | Evidence |
|---|---|---|
| Weakest thing (critique 2026-12-04): the player decides nothing; the one puzzle has one obvious answer | major | [observed: design/critiques/2026-12-04.md] |
| Rendering is not interpolated between ticks, so motion steps at 60 Hz on faster displays | major | [verified: src/game/game.ts:127; design/critiques/2026-12-04.md] |
| Pause menu: changing a second option reverts the first | major | [verified: src/ui/hud.ts:122,128] |
| A failed save write freezes the game (unguarded write inside the tick; loop stops on any throw) | major | [verified: src/game/save.ts; src/engine/loop.ts] |
| Input cannot be remapped; prompts always name keyboard keys | major | [verified: src/engine/input.ts; QUALITY.md 9] |
| Loaded saves are not shape-checked after migration | minor | [agent-judgment: src/game/save.ts] |
| The prototype's setting and story are retired; nothing of the real opening exists yet | major | owner feedback, 2026-12-04 |
| No human has played anything yet: there is no evidence about feel or fun | major | none exists |
| The camera can sit almost against large trunks, filling the frame (seen at the start view, against the since-removed Great Tree) | major | [human: owner screenshot, 2026-12-04]; fix proposed in #16, check in #5 and #7 |
| The canopy reads as a mushroom, not a tree | minor | [agent-judgment, from .captures/after-1/glade.png] |
| Looking toward the low sun, the scene is dark and muddy | minor | [observed: .captures/after-1/start-reverse.png] |
| About 244 draw calls at the start view; target is 200 | minor | [verified: captures.json, 2026-12-04 critique] |
| Bundle is 1.86 MB gzipped, mostly the Rapier physics WASM | minor | [verified: npm run build output] |
| Audio is a synthesised placeholder, with no real music | major | [proposal: music request for the main theme] |
| The region format has the glade's shape (one puzzle, one exit per region); it will need to generalise when the first real piece is built | minor | [agent-judgment: src/content/schema.ts] |
| The first Vitest run after a source change sometimes fails to collect the suite ("reading 'config'"); the next run passes | minor | [observed: local runs, 2026-12-04, twice] |
| CI workflows are not installed, so nothing is checked on push yet | major | owner action pending ([`CONTRIBUTING.md`](CONTRIBUTING.md#owner-setup)) |

## Failed approaches

- **Rendering one tick of camera smoothing after a multi-tick step** left teleported captures
  facing the wrong way. Fixed by rendering with the stepped duration.
- **Double-sided grass with default normals** rendered black from behind. Fixed by forcing
  normals up in the fragment stage.
- **Killing the Vite preview server with `kill()` on Windows** left it running and Vite's lock
  failed the next run; use a process-tree kill and `--bypass-lock`.
- **The first briar lunge stopped 5 cm short of a player standing still**, so standing still was
  always safe. A playtest caught it; the lunge is now longer.
- **A time jump as direction F's engine** (sail into the fog, come home years later): the
  owner rejected it as a literal lift of *Ocarina*'s seven-year jump; withdrawn with the items
  that echoed Zelda's (sling, grapnel, tide bell, mirror). The prior-art register now guards this.
- **Hearts as health, and a secret that raised maximum health**: listed by the studio as a
  genre convention; the owner found it a Zelda rip-off. Replaced by the heraldic shield (D10).
- **Round-1 creative direction (ageless children in a forest)**: too close to *Ocarina of
  Time*'s opening, per the owner. At first only retired on paper, which was not enough: its
  Ocarina echoes stayed in the playable build (a Great Tree, treehouses, a green-tunic child,
  a shadowless protagonist, a friend who sends you off). Removed 2026-12-04; the engine proof is
  now a neutral "proving ground" that says it is a test bed.

## Open questions

- Do movement and combat feel good to people? (G1 human criteria.)
- Does the shield read as *health*, or as guard or armour durability? (Critic, PR #1; ask the first human playtesters.)
- Does direction F hold up once its first scenes are written?
- Is Rapier worth its download size, or would a smaller custom character controller do?
- Which signature device (memory-for-flight, oaths, both, something else) survives a prototype?
- How do we test sailing deterministically (water, wind, tides) with real inputs?
