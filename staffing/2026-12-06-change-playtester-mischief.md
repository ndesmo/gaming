# Role change: playtester

**Kind:** change · **Proposed by:** owner (written with Claude) · **Date:** 2026-12-06 · **Review by:** 2026-12-09 · **Outcome:** pending

## Gap

The playtester keeps skipping its try-to-break-it run (the *mischief goal*, `/playtester-loop`
§1.3). It also replays builds that have not changed, and describes frames from memory rather
than from the frame. Its reports then re-run the suite and add little that the suite does not
already say.

## Evidence

- **Its own reports.** Five of the seven reports on `main` from 2026-12-04 to 2026-12-06 say they
  skipped the mischief run:
  - `2026-12-04-main-recheck-load-timeouts.md` (L26)
  - `2026-12-05-main-after-ground-foliage.md` (L24)
  - `2026-12-05-main-after-role-change.md` (L27)
  - `2026-12-05-main-after-touch.md` (L23)
  - `2026-12-06-main-docs-only.md` (L25)

  Only `2026-12-04-baseline-and-sequence-break.md` and `2026-12-05-main-after-save-shape.md` ran
  one. [verified: `grep -i mischief playtests/*.md` on 704185b]
- **The critic, independently:**
  - It blocked #124 because "no mischief goal… the second report in a row to skip the mischief
    run".
  - On #173 it found the step skipped "for the second time today". It also found that a frame
    description had been copied from the earlier report and did not match the frame, and that
    labels were missing their sources. It had flagged the labels before, in #138, #165 and #170.

  [verified: the critic's verdict comments on #124 and #173]
- **The pattern is already filed** as #125, "Playtester passes skip the required exploration and
  mischief run", which is still open. [verified: `gh issue view 125`]
- **Talent did not raise this.** It ran eight passes with no case, although the pattern sits in
  the critic's verdicts, which its skill tells it to read. [observed: `python tools/staffing.py
  scorecard`, the talent digest] This counts as evidence for talent's own review.

## Smaller alternatives considered

- **Leave the skill as it is and rely on the critic's FIX findings.** That has been tried for
  three days, and the step is still skipped. The skill already says "then one mischief goal", so
  the wording is not the problem. What is missing is a consequence, and a pass that is still
  allowed to play nothing new.
- **Move the playtester from Sonnet to Opus.** That costs more, and it may not be needed once the
  step is enforced. If this change does not work, that is the next case.

## The proposal

A role change for the **playtester**. It is implemented in this PR:

1. **No new build, no report.** If no input to the build has changed since the last report's
   `sha` (`src`, `content`, `assets` (the served folder, which holds the rig and models),
   `index.html`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`), the
   playtester writes no report. It still runs the full suite once a day on an unchanged `main` and
   files any regression, so load timeouts like those of 2026-12-04 are still caught. Unchanged
   rechecks such as #169 and #173 stop.
2. **The mischief goal is required on every pass.** Re-running the suite does not count. A report
   without one is not committed, unless the goal truly could not run: then `## Mischief` says
   `blocked by <what>` with the inputs tried, and suite regressions are filed regardless. The report template gets a required `## Mischief` section: the
   goal, the exact inputs, and what happened.
3. **Frames are named and looked at again.** Every claim about a frame names the file and says
   only what is in it. Descriptions are never copied from an earlier report, and labels carry
   their source.
4. **The critic enforces it.** A report with no complete `## Mischief` section, or with a frame
   description the frame does not show (judged on the critic's own capture of the report's
   `sha`), is a BLOCKER. Today these are FIX findings.

It stops doing: rechecks of unchanged builds.

## Cost

The daily budget is unchanged. Passes on unchanged builds end early, which saves about one
Sonnet pass on a docs-only day. [agent-judgment]

## Risks

- **Mischief runs make passes longer.** The cap on a pass still holds; a goal cut off by it is
  reported as `blocked by`, not dropped.
- **Fewer reports on quiet days.** This is intended: a report on an unchanged build added nothing.
  The daily suite run on an unchanged `main` keeps the one useful thing those rechecks did.
- **No permission changes.**

## How it would be built

This PR:
- `.claude/skills/playtester-loop/SKILL.md`: the no-change check in §0, the required mischief
  goal in §1.3, the `## Mischief` section and the frame rule in §2.
- `.claude/skills/critic-loop/SKILL.md`: the BLOCKER rule for playtest reports.

## How we'll know it worked

By the review date, judged on at least three reports written under the change (fewer: the date
moves, `staffing/README.md` "Judge fast"):
- Every playtest report merged or opened after this case merges has a `## Mischief` section with
  a goal, inputs and a result. [verified: the reports]
- No playtest PR is opened on a build with no game change. [verified: `git diff` against each
  report's `sha`]
- The critic finds no copied or overstated frame descriptions in those reports.

If the playtester still skips the step under a BLOCKER, write the Sonnet-to-Opus case. Close #125
when this works.

## What the owner decides

Merge this PR to accept the case. Its implementation is in the same PR, so it takes effect on the
playtester's next pass. Close it to reject the case.
