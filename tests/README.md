# Tests

- `unit/`: Vitest unit tests for engine, content, saves, story and puzzle geometry (`npm test`).
- `playtest/`: Playwright playtests that drive the real game with real keyboard input in a
  headless browser, stepping a manual clock (`npm run playtest`). `harness.ts` has the helpers
  (walkTo, route, fight, readDialogue, checkpoint). How to write one: `.claude/skills/playtest/SKILL.md`.

Tests establish that things work. They never establish that something is fun (`QUALITY.md`).
