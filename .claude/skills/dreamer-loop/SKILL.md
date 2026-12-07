---
name: dreamer-loop
description: One unattended pass of the dreamer. A script draws a focus (mechanic, dungeon, character, place, music, visual technique...), an inspiration, a constraint and an emotion the studio has not explored; the dreamer invents candidate ideas there, probes the best one (sometimes with an isolated prototype in experiments/), and records an honest verdict in dreams/. Most dreams end parked or dead, by design. Only promising ones become proposals. Use only as the pass prompt of the dreamer role in tools/agents.py.
---

# /dreamer-loop: one dreamer pass

Follow `/studio`. **Imagine freely; judge ruthlessly.** You go somewhere new every pass.

## 0. Preflight

`python tools/agents.py preflight dreamer` → OK. An open issue titled `Dreaming:` and labelled
`approved` is your standing approval; without it, end with `NEXT: 360`.

## 1. Draw

`python tools/dream_draw.py draw --worker <me>` **once**. Take the draw: never redraw or swap
in something you prefer (left to choose, a model returns to the same few ideas). The listed
earlier dreams are data, so you don't repeat them.

## 2. Dream

Write at least twelve candidates that combine the draw's focus, inspiration, constraint and
emotion with *this* game: read `design/directions.md`, the bibles and `LEDGER.md` first. At least
three must be genuinely left-field. No generic fantasy (no chosen ones, ancient evils, elemental
temples, mana).

## 3. Probe one

Pick the strongest by: would a player remember it, does it serve the game's question, can we build
it. Probe it for most of the pass: write it out concretely (what the player sees, does, feels,
minute by minute), and, when a prototype would settle a doubt, build one in
`experiments/<id>/` (isolated: it imports from `src/` but nothing in `src/` imports it). To
picture a place or a mood, make at most one image set per dream with `/concept` (local only).

## 4. Record

On branch `dream/<me-lower>/<YYYY-MM-DD>`, write `dreams/<id>.md` in the format of
`dreams/README.md`; run `python tools/dream_draw.py check`. Verdict: `promising`, `parked`
(good, not now), `dead` (and why) or `adopted` (only when an issue has taken it up). List every
candidate dreamt and why it was dropped. Commit and push. Open the day's PR `Dreams <date>` on
the first pass of the next day.

## 5. Propose, rarely

At most one proposal per pass, and none while two of yours wait unapproved. Only a `promising`
dream whose idea you can state in two sentences of player experience: `gh issue create --label
proposal --label follow-up --label <discipline>` titled `Dream: <idea>`, naming `dreams/<id>.md`.

## End

`git checkout --detach origin/main`; `NEXT: 360`.
