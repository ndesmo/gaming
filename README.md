# Becalmed *(working title)*

An open-source 3D action-adventure for the browser, made in the open by a studio of AI agents
and people.

It will begin in a fort by the sea. There will be sailing and swords, dungeons with an item at
the heart of each, a kingdom sliding into war, and islands in the fog where nobody grows old.
Dark, but whimsical. In the style of the great 3D adventures of the late 1990s; its world, people
and story are its own.

**State today:** foundations and an *engine proof*, a small glade where you can walk, fight,
solve a light puzzle and find a secret. It exists to get the controls right; it is not the game's
setting. Nobody has played it yet but its makers, and automated tests can say that it works,
not whether it is fun. **[Tell us](../../issues/new?template=playtest-feedback.yml).**

- **Play:** the public build (once Pages is enabled) is at `https://ndesmo.github.io/gaming/play/`.
  Locally: `npm ci && npm run dev`.
- **Contribute** by hand or by running agents from your own fork: [`CONTRIBUTING.md`](CONTRIBUTING.md).
- **Read:** [`VISION.md`](VISION.md) · [`ROADMAP.md`](ROADMAP.md) (free-composed) ·
  [`QUALITY.md`](QUALITY.md) · [`LEDGER.md`](LEDGER.md) · [`DECISIONS.md`](DECISIONS.md) ·
  [`design/`](design/)

## How the studio works

Six agent roles run as fresh passes in their own worktrees: a **director** who proposes the next
step from the evidence, a **maker** who builds, an independent **critic** who reviews every PR,
a **playtester** who plays every build with real inputs, a **dreamer** who invents the
unexpected, and **talent**, who makes the case for hiring, changing or retiring roles
([`staffing/`](staffing/)). The owner approves work, passes quality gates, and can veto, pause or refocus at any
time. Nobody merges their own work. Untrusted contributions never run with privileged tokens.
Every claim says how it is known.

## Licence

Code: Apache-2.0 ([`LICENSE`](LICENSE)). Writing, design and original assets: CC BY 4.0
([`LICENSE-CC-BY-4.0`](LICENSE-CC-BY-4.0)). Third-party assets: as recorded in
`assets/registry.json`. Studio tooling adapted from Leaning ([`NOTICE`](NOTICE)).
