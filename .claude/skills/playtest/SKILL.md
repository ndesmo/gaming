---
name: playtest
description: How to play the game as an agent - launch it, drive it with real keyboard input through the Playwright harness, capture frames, read state, and write honest observations. Used by the playtester, the maker and the critic.
---

# /playtest: play it, don't just test it

## Tools

- `npx playwright test` runs `tests/playtest/` against the `test` build (hooks on, manual clock).
- `tests/playtest/harness.ts`: `open`, `begin`, `walkTo`, `route`, `tap`, `hold`, `fight`,
  `readDialogue`, `checkpoint`, `state`, `events`. Movement and actions are real key presses;
  `checkpoint` only sets up a documented start.
- `npm run capture [-- --views a,b --out <dir>]`: reference views and a contact sheet
  (`tools/capture.mjs`). Look at every image yourself before describing it.
- Each worktree builds and serves on its own ports (`tools/port.mjs`), and both tools fail if the
  server does not serve this worktree's fresh build (its `version.txt` stamp). If the port is
  taken, stop that server; do not work around it with a private config. Playtests build into
  `dist-test` and each capture into its own directory under `dist-capture`, so a capture may run
  beside a playtest in one worktree; two playtests at once may not, and two captures at once fail
  (they share a port). `STUDIO_REUSE_SERVER=1` reuses only a `vite preview` of a fresh
  `npm run build:test`: `npm run dev` serves no stamp, so it is always refused. That variable is
  for playtests only; a capture reuses a server with `--reuse --dist <the dir it serves>`.
- `__game.state()` is the full JSON state; `__game.events()` the event log with ticks
  (`briar-telegraph`, `player-hurt`, `flag`, ...). 60 ticks = 1 second.

## Rules

- **Real input for the thing under test.** Hooks may only set up the starting checkpoint.
- **Deterministic:** time moves only by `step(n)`; the same inputs give the same result. A flaky
  test is a bug to fix, not to retry.
- **Assert state, not pixels.** Headless rendering is SwiftShader; pixels differ from GPUs.
  Frames are evidence for people and the critic, not golden images.
- **Try to break it:** walk into corners, sequence-break, spam buttons, open menus mid-action,
  skip cutscenes, save and reload mid-task (`robustness.spec.ts` shows fuzzing).
- **Report what you saw.** Label it `[observed]` or `[verified]`. Never claim a human reaction.
