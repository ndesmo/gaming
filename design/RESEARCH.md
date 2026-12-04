# Research notes

A summary of the research done while setting up the studio (2026-12-04), with what we took
from each source. Claims about licences are as we understood them on that date: **check the
current terms before relying on them.** Add to this file as research continues; date entries.

## Agent-built games and their testing

Several open projects build browser games with coding agents. What we took:

- **Deterministic stepping from tests** (a debug `step(n)` exposed only in test builds), so a
  test drives the game frame by frame and gets the same result each run. → `window.__game.step`.
- **Contact sheets of screenshots** from fixed reference views, compared before and after a
  change. → `npm run capture` (`.captures/<run>/sheet.png`).
- **Seeded fuzzing with random real input** to find falls through the world, NaNs and escapes.
  → `tests/playtest/robustness.spec.ts`.
- **A text rendering of game state** for agents (positions, modes, prompts, flags) so they can
  reason without reading pixels. → `window.__game.state()`.
- **Clock control** (manual time in tests). → `?test=1` in test builds.
- **A "would a child understand this?" check** as an explicit review question. → the critic's
  player's-eye reviewer.

Common failure modes they reported and we designed against: agents claiming a game is fun from
their own play; visual regressions nobody looked at; scope growing before the core is good;
tests that call game functions instead of using input (so the controls are never tested).

## Ocarina of Time: what makes it work (style, not devices)

Studied for principles only ([`PRIOR_ART.md`](PRIOR_ART.md)). Lock-on (Z-targeting) turned 3D
melee from chaos into duels; enemies attack one at a time; every attack has a wind-up;
dungeons are places (a tree, a whale, a well) and their items are introduced safely then
used in escalating ways; the hub and overworld make the world feel continuous; music is
identity; the story is mostly told by places.

## Assets and licences

- **Suno**: on the free plan, output is for personal, non-commercial use, and Suno keeps
  ownership. Paid plans (Pro, Premier): Suno's help page says subscribers "are considered the
  owner of the song" and keep commercial-use rights for songs made while subscribed (read
  2026-12-04; a newer-terms claim to the contrary is unverified, see `research/ai-built-games.md`).
  So generated music can only be committed if made on a paid plan by the person delivering it,
  downloaded through Suno, who states that they may redistribute it here under CC BY 4.0. The
  owner has a Pro plan (2026-12-04). Terms change; the music-request template asks every time.
- **Mixamo**: the animations and characters may be used in projects, but raw files must not be
  redistributed. Never commit Mixamo files to this public repository.
- **CC0 sources** (redistribution fine; credit appreciated): Kenney, Poly Haven, ambientCG.
- **Quaternius**: many packs are CC0, but check each pack's licence.
- **The general rule**: permission to use is not permission to redistribute under an open
  licence. Every asset goes in `assets/registry.json` with its proof.

## Technology

- **Three.js** (WebGL 2) for rendering: mature, small, no build-time magic. WebGPU later, if useful.
- **Rapier** (`@dimforge/rapier3d-compat`) for physics and its kinematic character controller.
  Cost: about 1.5 MB of WASM, the largest part of the bundle.
- **Vite** for development and builds; build-time `define` removes test hooks from production.
- **Playwright** with Chromium's SwiftShader renderer runs WebGL headless on CI machines with no
  GPU: slow but deterministic. Assert game state, not pixels.

## Studio process

From Leaning (the sibling project whose tools we adapted; see `NOTICE`): one fresh agent pass
per role in its own worktree; simulated boredom so a worker does not grind on one problem;
claims by comment for fork contributors; lazy approval with owner objection windows; an
independent reviewer whose verdict is bound to the reviewed commit SHA; a merge policy that
starts in trial mode; budgets per role; pause by file or issue.

## AI-built games: techniques (2026-12-04)

A sourced survey of games built with AI agents, public repos, testing and art techniques and
tool licences: [`research/ai-built-games.md`](research/ai-built-games.md).
