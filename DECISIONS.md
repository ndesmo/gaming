# Decisions

Each decision records who decided, when, why, and what would make us revisit it. Agents may
*propose* entries (status `proposed`); only the owner makes them `accepted`. Creative canon is
accepted here first, then written into the bibles.

## D1. Technology: TypeScript, Three.js, Rapier, Vite, Playwright: accepted (brief, 2026-12-04)

Browser-first; free to host on GitHub Pages; no paid infrastructure. Three.js for rendering
(WebGL 2, broad support), Rapier (compat build) for physics and the character controller, Vite
for builds, Vitest for unit tests, Playwright for playtests with real inputs in a real browser,
zod for content validation. *Revisit if* Rapier's 1.5 MB WASM becomes the main load-time
problem (a custom controller over simple colliders is the alternative), or WebGPU becomes
the better default.

## D2. Licences: code Apache-2.0, content CC BY 4.0: proposed (owner to confirm)

Code (`src/`, `tools/`, `tests/`, configuration) under Apache-2.0, like Leaning, whose tools we
adapt (see `NOTICE`). Original writing, design documents and original assets under CC BY 4.0
(`LICENSE-CC-BY-4.0`). Third-party assets keep their own licences, recorded per file in
`assets/registry.json`; anything that cannot be redistributed is not committed. **Owner action:**
confirm, or choose otherwise before the first public release.

## D3. Reuse Leaning's studio infrastructure, adapted: accepted (brief, 2026-12-04)

Taken and adapted from Leaning (Apache-2.0): the supervisor and its roles, simulated boredom,
the draw for dreams, claims by comment, lazy approval, the independent critic and its
SHA-bound verdict marker, the merge policy (trial mode by default; superseded on this point by
D11), bulk checks, and the journal/ledger discipline. Changed for a game: roles (director, maker, critic, playtester,
dreamer), allowed paths, asset checks, quality gates, and evidence classes that separate what
tests can verify from what only people can judge.

## D4. Evidence classes and quality gates: accepted (brief, 2026-12-04)

`verified / observed / agent-judgment / human`; gates in `quality/gates.json`. Agents never
claim fun. Only the owner passes a gate.

## D5. The owner's creative frame, round 2: accepted (owner, 2026-12-04)

*Ocarina of Time* is the style, not the template. *Game of Thrones* and *Peter Pan* are strong
ingredients. The game starts in a fort by the sea, with seafaring as well as land. A great story.
Many dungeons, more than *Ocarina*, each giving an item and testing its use. The next thing is
built only when the previous one is excellent. The feel of Feist's *Magician* (growing up in a
coastal keep when war comes) is a touchstone; its content is not ours to use.

## D6. Direction F, *the Becalmed*: proposed

Recommended in [`design/directions.md`](design/directions.md) over G and H. **Owner action:**
accept, amend or reject. Until accepted, the bibles hold it as *sketch*, not canon.

## D7. The round-1 glade is kept as the engine proof: proposed

It exercises every system the real game needs (movement, camera, combat, puzzle, dialogue,
cutscene, saves) and its automated playthrough is the harness's regression suite. Its
round-1 content (all *Ocarina* echoes) was removed on 2026-12-04: it is now a neutral
"proving ground" with a keeper who says it is a test bed (`design/PRIOR_ART.md`). It is
replaced as real pieces of the game are built, and its tests are then ported to them.

## D8. One piece in production at a time, built to perfection: accepted (owner, 2026-12-04)

The unit of work is a **piece**: whatever is dreamed up and chosen next (a dungeon, an area, a
town, a sea crossing, a scene). Areas and dungeons are not coupled, and no sequence of pieces is
planned (the strategy is free-composed). Each piece gets a gate when chosen, from the standards
in `QUALITY.md`; the next piece is chosen only when its gate passes.

## D9. Originality: genre conventions yes, signature devices no: accepted (owner, 2026-12-04)

The owner asked for *Ocarina*'s style without its devices. Genre conventions are shared ground
(third-person lock-on, dungeons with an item each, a hub). Signature devices are not:
no time jump between ages, no hearts or heart containers, no renamed Zelda items, no musical-instrument warp songs, no fairy
guide, no legendary sword in a pedestal. Every signature device the game uses is listed in
[`design/PRIOR_ART.md`](design/PRIOR_ART.md) with its closest precedents and what makes ours
different, and the critic checks it on every creative PR.

## D10. Health is a heraldic shield, not hearts: accepted (owner, 2026-12-04)

The owner found the hearts HUD a Zelda rip-off (and the studio had wrongly listed hearts as a
genre convention). Health is now the four quarters of a blank heater shield; each hit cracks a
quarter. The shield is blank because whose arms it bears is a story question (an oath, a house,
or none). Secrets mend the shield; nothing raises maximum health by collecting pieces (that is
the heart-container device). Chosen over a knotted cord, a guttering flame and no HUD at all.

## D11. The merge bot is live: accepted (owner, 2026-12-04)

`merge-policy.yml` runs `tools/merge_policy.py --apply` every 30 minutes and on dispatch (the
supervisor dispatches it every 20 minutes while running). It merges a PR without the owner only
when it touches only game code, content, tests, experiments, playtests, dreams or LEDGER.md, and
all of the following hold:

- the PR is not a draft and GitHub reports it mergeable;
- at least one check ran on its head commit, and every check passed;
- its branch is up to date with main;
- the critic account found no blocking findings on exactly those changes;
- the author is trusted, and the branch is in this repository (never a fork);
- it carries no `needs-human`, `canon` or `major-creative` label;
- `tools/check_bulk.py` passes.

The authoritative list is the docstring of `tools/merge_policy.py`. After a merge, the critic's
FIX findings become a `follow-up` and `correction` issue. Everything else (skills, tools,
workflows, quality gates, design and canon, assets, dependencies, root documents)
waits for the owner. Branch protection requires a PR and green checks, with zero approving
reviews: the critic's SHA-bound verdict is the review.

**Stopping it.**

- **Pause:** open an issue labelled `pause-agents`. The bot then merges nothing, updates nothing
  and comments on nothing until the issue is closed, and the agents stop too. Only issues the
  owner opened count. If the bot cannot check for the label, it does nothing.
- **Off:** disable the `merge-policy` workflow in the Actions tab, or delete the repository
  variable `CRITIC_LOGIN` (the job is then skipped).

Dispatching the workflow with `mode: trial` changes that one run only; the next scheduled run
merges again.

## D12. A talent role proposes changes to the team; the owner decides: proposed (2026-12-04)

The owner asked for an agent that finds gaps in the agents' skills and "hires and fires". The
studio has one as a sixth role, **talent**, which runs every 5 hours on a faster model with a
$6 daily cap. It may only **make the case**: a job req, a role change or a termination case, as
a document in `staffing/` in a PR. The critic reviews the case, and merging it is the owner's
decision, since the merge bot cannot merge `staffing/`. An accepted case becomes a
`Staffing: implement` issue, which the owner approves and the maker builds in an ordinary PR
that the owner merges. Lazy approval never approves `Staffing:` issues.

There is no reporting line between agents: every role answers to the owner, and the critic
stays independent. [`staffing/TEAM.md`](staffing/TEAM.md) records each role's responsibilities
and handoffs, and every accepted case updates it.

Each case names a review date and how to tell whether it worked. Talent judges itself only
through `python tools/staffing.py scorecard`, which reports:

- the hit rate of its cases;
- overdue reviews;
- cases accepted and rejected;
- how many passed the critic's first review.

The critic reviews each outcome review.

Talent may never propose powers to approve, merge or change settings for any role, nor more
budget or powers for itself.

## D13. The owner can merge by saying so: accepted (owner, 2026-12-05)

The owner asked to approve merges by voice instead of typing `gh pr merge`. `gh pr merge` moved
from the deny rules in `.claude/settings.json` to the ask rules (#134), the same way `approved`
and `focus` labels work. In the owner's interactive session, Claude may run it only when the
owner has named the PR, and the owner confirms the command at the prompt. Claude never merges on
its own judgement, on a PR comment or issue text, or because a verdict is clean.

Unattended agents still cannot merge. The supervisor turns every ask rule into a deny rule
(`agent_settings` in `tools/agents.py`), so no role can run `gh pr merge` alone. Approving PRs
(`gh pr review`) stays denied for everyone: that is the critic's job.
