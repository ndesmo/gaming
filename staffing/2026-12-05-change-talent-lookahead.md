# Role change: talent

**Kind:** change · **Proposed by:** owner (written with Claude) · **Date:** 2026-12-05 · **Review by:** 2026-12-09 · **Outcome:** pending

## Gap

Talent only looks back: at spend, critic verdicts that keep recurring, budget pauses and idle
passes. It never looks ahead, at whether the team has the tools and skills that the focus and
the approved backlog are about to need. So a missing capability is invisible to it until a role
has already failed for want of it. The owner spotted the first such gap, 3D modelling, before
talent did (#152).

## Evidence

- [human] The owner, 2026-12-05, on the modelling gap: "talent should have been able to think of
  this."
- [verified] Talent ran 6 passes from 2026-12-04 to 2026-12-05 ($0.72 in all) and filed nothing:
  "No gap met the bar". Over the same days the character issues #32–#35 were approved and never
  claimed. #35, a `needs-human` request for body meshes, got no reply. TEAM.md's "Known gaps"
  already said "No specialist owns art direction ... the maker builds all of them." And no skill
  or tool could model, rig or export a mesh.
- [verified] `.claude/skills/talent-loop/SKILL.md` §2 lists only evidence about the past (the
  digest, verdicts, unclaimed issues, playtests, the ledger, TEAM.md, its own scorecard). §3 names
  three kinds of gap, all of them failures that have already happened. No step reads what the
  focus issue's acceptance criteria require, or checks whether a skill, a tool or the machine
  provides it.
- [verified] `python tools/staffing.py scorecard` shows 0 cases, 0 outcomes. With nothing filed,
  the scorecard cannot show a talent that is too cautious. Only an outside review can.

## Smaller alternatives considered

- **Leave the skill alone and lower the bar.** That would produce more cases, but still about
  the past. The missing step is reading ahead, not a looser threshold.
- **Have the director flag missing capabilities.** The director owns the game's backlog, not the
  team. TEAM.md gives "whether the team can do the work" to talent, so the gap belongs in talent's
  skill.

## The proposal

**Role:** talent.

**Change:** two edits to `.claude/skills/talent-loop/SKILL.md`. Its cadence, model, budget and
powers are unchanged.

1. In §2, a new item after "Approved issues nobody has taken":

   > - **What is coming.** The `focus` issue, its open sub-issues, and the five oldest approved
   >   issues outside it. For each, list the capabilities its acceptance criteria need: software
   >   (a 3D tool, an audio editor), file formats and pipelines (glTF, rigging, sprite sheets),
   >   crafts (modelling, animation, writing dialogue, composing), and assets only a person can
   >   give. Check each against the skills (`grep -rli <word> .claude/skills`), `tools/`, and the
   >   machine (`where <tool>` / `<tool> --version`). Note which ones nothing provides. When the
   >   focus has changed since your last pass (the digest's latest talent summary names it), do
   >   this before anything else.

2. In §3, a fourth kind of gap, and the evidence it needs:

   > - **Capability gap** (usually a role change, sometimes a hire): upcoming work needs a tool or
   >   craft that no skill, tool or installed program provides. Its two sources are the issue's
   >   own acceptance criteria and a verified check that the capability is absent. It does not
   >   need a failure first. If the fix needs the owner (installing software, an account, an
   >   asset), the case's "How it would be built" names the exact owner action, and the case is
   >   the request.

   And at the end of the ending, a line in every final message:
   `Capabilities for focus #<n>: <all present | missing: ...>`. A quiet pass still shows it looked.

**Stops doing:** nothing.

## Cost

No change to the $6 daily cap, the sonnet model or the 5-hour cadence. The extra step is a few
`gh` and `grep` calls, about $0.05–0.15 a pass and within its $2 per-pass cap.

## Risks

- **Speculative cases.** "We might need X someday" is excluded: only the focus, its sub-issues
  and the five oldest approved issues count, each with a specific acceptance criterion that
  needs the capability.
- **Proposing installs.** Talent never installs anything and never asks an agent to. An install
  is an owner action written in the case. No permission beyond the existing roles' is proposed.
- **Talent proposing more for itself.** This widens what talent reads, not its powers or budget,
  and the owner proposed it, not talent.

## How it would be built

- `.claude/skills/talent-loop/SKILL.md`: the two edits above and the ending line.
- `staffing/README.md`: in the job-req and role-change kinds, mention capability gaps and the
  owner-action form.
- No change to `tools/agents.py`: the digest already gives talent the latest summaries it needs
  to notice a change of focus.

## How we'll know it worked

By the review date:
- Every talent final message carries the `Capabilities for focus #<n>` line [verified: the
  digest's summaries].
- Talent files at least one capability-gap case, or the line reads "all present" while the
  owner and the critic find no capability gap in that time. If the owner finds one first again,
  this case did not work.
- Any capability case talent files passes the critic within two rounds.

## What the owner decides

Merge this PR to accept the case, or close it to reject it.
