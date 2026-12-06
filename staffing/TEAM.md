# The team

Who owns what, and how work passes between roles. There is no reporting line between agents:
every role answers to the owner, and the critic is independent of every author by design. Change
this file only through an accepted staffing case (see [`README.md`](README.md)).

## Responsibilities

| Role | Owns | Produces | Never |
|---|---|---|---|
| **Owner** (a person) | Direction, approval, focus, merges outside the bot's paths, settings, workflows, branch protection, assets only a person can provide (music via Suno) | `approved`, `rejected`, `focus` labels; merged PRs; decisions in `DECISIONS.md` | (owner's call) |
| **Director** | The game's backlog and coherence; gate progress; the weekly holistic critique | `proposal` issues (at most three a pass), one next-piece proposal, `design/critiques/`, the "Known weaknesses" in `LEDGER.md` (PRs on `direct/`); concept images via `/concept` (local, never committed) for character and place sheets | Approve, set priorities, close approved issues |
| **Maker** | Building approved issues, in every discipline; keeping its own PRs healthy | PRs on `agent/` with evidence and `Yield:`; meshes and rigs via `/model` (Blender, scripted, windowless); concept images via `/concept` (local, never committed) | Merge, push to `main`, take unapproved work |
| **Critic** | An independent verdict on every PR head commit | One verdict comment per head; `follow-up` issues for out-of-scope problems | Edit, push, approve, merge |
| **Playtester** | Playing each new build of `main` with real input | A report PR on `playtest/`; `regression` and `weakness` issues | Fix what it finds |
| **Dreamer** | Unexplored ideas, judged honestly | `dreams/` PRs on `dream/`; a `proposal` for a promising dream; at most one concept image set per dream via `/concept` (local, never committed) | Run without the approved `Dreaming:` issue |
| **Talent** | Whether the team can do the work: gaps in roles and skills | Staffing cases (job reqs, role changes, termination cases) as PRs on `staff/`; `Staffing: implement` issues for accepted cases; outcome reviews | Edit skills, roles, budgets or the supervisor; propose more for itself |
| **Merge bot** (`tools/merge_policy.py`) | Merging PRs in its allowed paths with a clean verdict on the head | Merges; a Pages deploy after them | Merge `.claude/`, `tools/`, `.github/`, `design/`, `quality/`, `staffing/`, `assets/` or root documents other than `LEDGER.md` |
| **Lazy approval** (`tools/lazy_approve.py`) | Approving the owner's own uncontested ordinary issues after 48 hours; relaying the critic's labels | `approved` on due issues | Approve `governance`, `canon`, `major-creative`, `asset-request`, `needs-human` or `Staffing:` issues |

## Handoffs

| From | Artifact | To | What the receiver does |
|---|---|---|---|
| Director, playtester, dreamer, critic, talent | `proposal` / `weakness` / `regression` / `follow-up` issue | Owner | Approves, rejects or leaves it |
| Owner | `approved` (and `focus`) on an issue | Maker | Claims it, builds it, opens a PR |
| Maker, director, playtester, dreamer, talent | PR | Critic | Reviews the head commit and posts a verdict |
| Critic | Blocking verdict | The PR's author role (the supervisor wakes it) | Fixes the findings, or withdraws |
| Critic | Clean verdict | Merge bot (allowed paths) or owner (everything else) | Merges |
| Merge to `main` | A new build | Playtester | Plays it and reports |
| Playtest report, critique, verdicts, pass records | Evidence | Director and talent | The director ranks the game's backlog; talent looks for team gaps |
| Maker | `asset-request` issue | Owner or a contributor | Provides the asset with its licence |
| Talent | Staffing case PR | Critic, then owner | Reviews the case; merging accepts it |
| Accepted case | `Staffing: implement` issue | Owner, then maker | Approves; builds the change; owner restarts the supervisor |
| Any role | Something outside its remit | An issue labelled `needs-human` | The owner decides |

## Known gaps

Recorded here so talent can weigh them, not as accepted cases:

- No specialist owns art direction, writing or audio; the maker builds all of them.
