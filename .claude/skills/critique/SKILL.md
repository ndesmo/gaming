---
name: critique
description: Independent creative and technical critique of a change or of the whole game, using fresh subagents that are not anchored on the author's reasoning. Finds the weakest aspect first, judges against QUALITY.md's rubric with concrete evidence from rendered frames, play and text. Used by the critic on every PR and by the director for holistic critiques.
---

# /critique: find the weakest thing

Reviews only help if the reviewers are not anchored. Give them the work, never the author's
account of it.

## Inputs

Paths, not summaries: the diff or files; captures (before and after); playtest output; the
issue's intent and acceptance criteria; the relevant design document (`design/*.md`).
Never: the PR's self-assessment, the author's notes, or your own expectations.

## Two reviewers in parallel (general-purpose subagents, one message)

1. **Player's eye.** "You are an experienced game designer and a demanding player. Look at these
   frames and this description of what the player does. What is the weakest aspect? Would a
   player remember this tomorrow? Is the player deciding anything, or following instructions? What
   is the most obvious way this still looks or reads like an AI-generated game? Is anything
   unreadable, confusing, unfair, generic or ugly? Report only concrete observations, each tied to
   a frame, a line or a measured number."
2. **Craft and correctness.** "Review this change for bugs, regressions, performance (allocations
   per frame, draw calls), determinism (no Math.random in simulation), save compatibility,
   accessibility (text size, colour-only cues, remappable input), content validity and canon
   (design/STORY_BIBLE.md). Report only concrete problems."

For narrative work, add a third: "Read these lines aloud. Which are generic, expository or
overwritten? Does each character sound like themselves and no one else?"

For creative work (a mechanic, item, character, place, story beat or dungeon), add an
**originality** reviewer: "Name the closest existing games, films and books this resembles, and
how closely. Is it a genre convention (lock-on, an item per dungeon, a hub) or a signature
device of one work (an age-switching time jump, a hookshot, warp songs, a fairy guide, hearts
or heart containers)? When unsure, treat it as signature: the owner has twice found echoes the
studio called conventions. A renamed
signature device blocks." Check its answer against `design/PRIOR_ART.md`: a new signature device
not listed there, with its precedents and our difference, blocks the PR.

Each returns: location, problem, evidence, severity (blocks / fix / minor), suggested fix.

## Then

Verify every finding; drop what you cannot substantiate. Score the QUALITY.md dimensions that
apply, one line of evidence each. A score never replaces the observation behind it.
