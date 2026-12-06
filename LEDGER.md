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
| Touch controls: floating stick, camera drag, action buttons, contextual action, safe areas, portrait hint | tested | [verified: tests/playtest/touch.spec.ts (incl. cutscene skip by tap, :205); tests/playtest/touch-slice.spec.ts, the whole slice by touch alone (fad1dae, #132)] [measured: touch-slice.spec.ts passed alone on b8bfcda, critic run on PR #171]; no lock-on by touch yet (#142) |
| Health as a quartered heraldic shield (replaces hearts) | tested | [verified: core.test.ts "the health shield" (cracked quarters drawn by shape; ward ring); v2 to v3 save migration] |
| A secret wards the shield against the next blow (replaces the heart container) | tested | [verified: core.test.ts ward test; slice.spec.ts counting-stone test checks the ward and the HUD label] |
| Direction F, *the Becalmed* (fort by the sea) | proposed | [proposal: design/directions.md] |

## Known weaknesses

| Weakness | Severity | Evidence |
|---|---|---|
| Weakest thing (critique 2026-12-04): the one puzzle has a single, signposted answer and asks for no reasoning (#25) | major | [agent-judgment: content/regions/glade.json socket positions; content/dialogue/keeper.json; slice.spec.ts "the whole slice" walks straight to it] |
| The puzzle's shadow, seal and sockets do not read in the `dim-ring` view (#25) | major | [observed: `npm run capture` dim-ring.png, local run 2026-12-04] |
| Playtests that pass alone fail under full-suite load, so the suite is not yet a trustworthy signal: the build sometimes fails to load within 60 s and captures can shoot the loading screen (#104; duplicates #103, #87, #48, #101); damaged-save boot (#166); two touch tests (#164) | major | [observed: playtests/2026-12-04-main-recheck-load-timeouts.md, 1 fail in 16 tests; capture glade view timed out once] [measured: playtests/2026-12-06-main-docs-only.md, 33 passed, 1 failed (#166); playtests/2026-12-05-main-after-role-change.md, 32 passed, 2 failed in touch.spec.ts (#164); each passes alone] |
| Rendering is not interpolated between ticks, so motion steps at 60 Hz on faster displays (#21) | major | [agent-judgment: src/game/game.ts:126-127 drops alpha; prevPos never read] |
| Pause menu: changing a second option reverted the first (#22); the code looks fixed (a365675) but no playtest changes two options in one visit, so the fix is unproven | minor | [agent-judgment: src/ui/hud.ts showMenu rebuilds options on each change; #22 acceptance playtest not written] |
| A failed save write freezes the game (unguarded write inside the tick; loop stops on any throw) (#23) | major | [agent-judgment: src/game/save.ts; src/engine/loop.ts:37-45] |
| Input cannot be remapped; prompts always name keyboard keys (#24) | major | [agent-judgment: src/engine/input.ts; src/game/game.ts:389; QUALITY.md 9] |
| Loaded saves are not shape-checked after migration | minor | [agent-judgment: src/game/save.ts] |
| The prototype's setting and story are retired; nothing of the real opening exists yet | major | owner feedback, 2026-12-04 |
| No human has played anything yet: there is no evidence about feel or fun | major | none exists |
| The camera's collision is a ray, so it can sit almost against large trunks, filling the frame (seen against the since-removed Great Tree; the fault itself remains) | major | [human: owner screenshot, 2026-12-04]; fix proposed in #16, check in #5 and #7 |
| Looking toward the low sun, the scene is dark and muddy | minor | [observed: .captures/after-1/start-reverse.png] |
| About 210 draw calls at the start view; target is 200 (budget 320) | minor | [observed: `npm run capture -- --views start,dim-ring` on d6ac837, critic run on PR #26]; budget check: robustness.spec.ts "render budget" |
| Bundle is 1.86 MB gzipped, mostly the Rapier physics WASM | minor | [verified: npm run build output] |
| Audio is a synthesised placeholder, with no real music | major | [proposal: music request for the main theme] |
| The region format has the glade's shape (one puzzle, one exit per region); it will need to generalise when the first real piece is built | minor | [agent-judgment: src/content/schema.ts] |
| The first Vitest run after a source change sometimes fails to collect the suite ("reading 'config'"); the next run passes | minor | [observed: local runs, 2026-12-04, twice] |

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
