# Staffing cases

How the studio changes its own team. The **talent** role (`.claude/skills/talent-loop/`) looks
for gaps every few hours and writes a case here, one file per case, in a PR. The critic reviews
the case like any other PR. **Merging it is the owner's decision**: the merge bot cannot merge
this folder. A case closed unmerged is rejected, and talent does not raise it again for 7 days
without new evidence.

After a case merges, talent files a `Staffing: implement ...` issue. Once the owner approves it,
the maker builds the change (a skill, the supervisor's role tables and their tests, the docs) in
an ordinary PR, which the critic reviews and the owner merges, since it touches `.claude/` and
`tools/`. The owner then runs `python tools/agents.py setup` (for a new role) and restarts the
supervisor. A termination can take effect at once: restart the supervisor with `--roles`
leaving the role out.

People can write cases too, in the same format. A case the owner writes may carry its
implementation in the same PR (a skill edit, say), so it takes effect when it merges; there is
then no implementation issue. [`TEAM.md`](TEAM.md) is the current team:
who owns what and how work passes between roles. An accepted case updates it.

## Judging a case, and judging talent

On or after a case's `Review by` date, talent writes its outcome in a PR on a `staff/` branch:
it sets `**Outcome:**` to `worked`, `did-not-work` or `inconclusive`, and adds a section
`## Outcome` comparing "How we'll know it worked" with what happened, with labelled evidence.
The critic reviews that PR like the case itself, and the owner merges it. A case the owner
accepted but never implemented is `inconclusive`.

**Judge fast.** The agents run many passes a day, so a case is judged in days, not weeks. The
wait is for evidence, not for people: the changed role has to run enough passes under the new
rules to show a difference. `Review by` is **three days after the change takes effect** (its
implementation merges). A case not yet in effect on its date is not judged: talent moves the date
three days on, in a one-line PR saying what it waits for. Count only passes that produced work
under the change (a report, a PR, a case), not passes that skipped: with fewer than three on the
date, move it three days on again, and after two moves judge it `inconclusive`. A case whose
evidence is already clear (three or more such passes, or the same failure again) may be judged
before its date. Dates count in UTC.

`python tools/staffing.py scorecard` is how talent itself is judged: cases by kind and outcome,
the hit rate (worked out of worked plus did-not-work), overdue reviews, and its PR record (cases
the owner accepted and rejected, and how many passed the critic's first review). Read it with
talent's spend in `python tools/agents.py usage`. A talent that files few cases, mostly rejected,
or whose accepted cases do not work, is itself a candidate for a termination case, which the
owner or the director may write.

## File name

`<YYYY-MM-DD>-<kind>-<slug>.md`, where kind is `hire` (a job req), `change` (a role change:
retrain or re-pace) or `retire` (a termination case).

## Format

Every case has these sections. Label each piece of evidence (`/studio`: `verified`, `observed`,
`agent-judgment`, `human`).

```markdown
# <Job req | Role change | Termination case>: <role>

**Kind:** hire · **Proposed by:** <role or person> · **Date:** <YYYY-MM-DD> · **Review by:** <YYYY-MM-DD> · **Outcome:** pending

## Gap
What work is not getting done well, in one or two sentences.

## Evidence
At least two independent pieces from different sources, each linked and labelled.

## Smaller alternatives considered
What smaller change was considered (a skill edit before a hire; a re-pace before a termination)
and why it is not enough.

## The proposal
<kind-specific section, below>

## Cost
The daily budget added or saved, in estimated USD, and the model.

## Risks
What could go wrong; for any change to permissions: none may be granted beyond the existing
roles' (no approving, merging, pushing to main, owner labels, settings or workflows).

## How it would be built
The files the implementing PR changes.

## How we'll know it worked
What should change in the digest, the critic's verdicts or the backlog by the review date, and when
to revisit the case.

## What the owner decides
Merge this PR to accept the case, or close it to reject it.
```

`Kind` is one of `hire`, `change`, `retire`. `Review by` is when the case is judged: three days
after the change takes effect ("Judge fast", above). `Outcome` stays `pending` until then.

`python tools/staffing.py check` validates every case; talent runs it before every
staffing PR, and the critic on every staffing PR.

The proposal section by kind:

- **Job req (hire):** the role's name; what one pass does, step by step; which issues it takes
  (labels) and what it never does; its branch prefix; whether its PRs wake the critic; model,
  pass budget, daily budget and cadence; how it overlaps existing roles and how the overlap is
  resolved.
- **Role change:** the role; the exact change (the skill text before and after, or the old and
  new cadence, model or budget); what it stops doing, if anything.
- **Termination case:** the role; what it did in the last 7 days (passes, spend, merged work);
  who picks up its remaining duties, or why none are needed; its open PRs and claims and what
  happens to them; how to bring it back.
