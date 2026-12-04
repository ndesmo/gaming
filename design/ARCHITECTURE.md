# Architecture

## Overview

```
index.html → src/main.ts (boot)
  engine/   loop (fixed 60 Hz), input (actions per tick), physics (Rapier), rng (seeded)
  content/  zod schemas, loader, cross-reference validator      ← content/*.json
  world/    terrain, region builder (meshes + colliders), placement
  render/   stage (renderer, sky, sun, fog), palette, figures
  game/     game orchestrator, player, enemies, camera, story (dialogue, cutscenes), saves
  ui/       HUD, menus, options
  audio/    WebAudio (placeholder synthesis now; recorded music later)
  dev/      test hooks: compiled out of production builds
```

## Determinism

The simulation advances in fixed 1/60 s ticks. Input is sampled once per tick as actions, and
all randomness comes from seeded generators. Rendering interpolates and never feeds back into
the simulation. In test mode (`?test=1`, test builds only) the clock is manual, so a playtest
steps exactly N ticks and gets the same result every time.

## Content as data

Regions, NPCs, dialogue, encounters, puzzles, secrets and cutscenes live in `content/` as JSON,
validated by zod schemas and a cross-reference pass (`npm run validate`): unknown speakers,
missing dialogue, flags that are tested but never set, places outside the playable area. Writers
and designers can change the game without touching code, and broken references fail CI.

## Test hooks

`window.__game` (step, state, events, teleport, setFlags, setCamera, saveData, loadSave) exists
only when the build defines `__TEST_HOOKS__`; the production build removes it entirely. Playtests
drive the game with **real browser input events**; hooks are only for stepping time, reading
state and jumping to checkpoints. See [`.claude/skills/playtest/SKILL.md`](../.claude/skills/playtest/SKILL.md).

## Rendering

Three.js WebGL 2, ACES tonemapping, one shadow-casting sun whose shadow camera follows the
player in texel-snapped steps, a gradient sky shader, fog, instanced vegetation with wind in the
vertex shader. Gameplay never reads pixels: shadows that matter to puzzles are computed geometrically.
Planned for the sea: a water shader with Gerstner waves whose height function is shared with
the boat's buoyancy in gameplay code (so tests can check sailing without rendering).

## Saves

`localStorage` under a versioned key; each format change adds a migration and a unit test.
Unreadable saves are kept under a backup key, never deleted.

## Budgets

See [`QUALITY.md`](../QUALITY.md#performance). Later regions will load on demand (dynamic imports
of region content and assets) to keep the first download small.

## CI and deployment

Installed by the owner (agents are not allowed to write workflows):

- **`ci.yml`** (pull_request and push to main): `permissions: contents: read`; no secrets. Jobs:
  `check` (`npm ci`, `npm run check`) and `playtest` (installs Chromium, runs `npm run playtest`
  with SwiftShader, uploads the report and captures as artifacts). Runs PR code, therefore never
  has a write token.
- **`tools.yml`**: the Python tool tests (`python -m unittest discover tools`) on Windows, macOS
  and Linux; read-only.
- **`pages.yml`** (push to main only): builds the production game into `play/` beneath the site
  in `site/`, and deploys with `actions/deploy-pages` (`pages: write`, `id-token: write`).
  Never runs on PRs.
- **`merge-policy.yml`** (every 30 minutes and on dispatch; live since D11): runs
  `tools/merge_policy.py --apply` **from main**, reading PR metadata through the API and fetching
  PR heads only as data, never checking out or running PR code; it needs `vars.CRITIC_LOGIN`.
  Merges made with its token start no other workflow, so it dispatches `pages.yml` itself.
- **`claims.yml`** (`issue_comment`): runs main's `tools/claims.py` for `/claim` and `/release`;
  `issues: write` only; never checks out PR code.
- Every third-party action pinned to a full commit SHA. Workflow files, `.claude/settings.json`,
  `quality/` and `tools/merge_policy.py` changes are flagged for the owner's own review.

## Studio tooling

`tools/agents.py` is the supervisor: one fresh non-interactive Claude Code pass per role in its
own git worktree, with deny rules read from **main's** `.claude/settings.json`, budgets, pause,
and crash recovery. See [`CONTRIBUTING.md`](../CONTRIBUTING.md#running-agents) and `--help`.
