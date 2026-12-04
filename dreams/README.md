# Dreams

The dreamer is the studio's role for unconventional ideas: mechanics, dungeon concepts,
characters, places, creatures, music, visual techniques, cinematic moments, puzzles, side quests.
Each idea is one file here. Most dreams end `parked` or `dead`, and that is by design: the point
is to range widely, and a few good surprises are worth many misses.

## The draw

A model left to choose keeps coming back to the same favourite ideas, so the starting point is
drawn by code:

```
python tools/dream_draw.py draw --worker <your GitHub login>
```

It deals one card from each deck in [`decks.json`](decks.json):

- **focus**: what kind of thing to dream up (a mechanic, a place, a piece of music, ...);
- **inspiration**: a concrete, real-world seed (tide tables, bell-ringing changes, lost-property offices, ...);
- **constraint**: a limit that forces invention (works without any text, the player must lose something, ...);
- **emotion**: what the player should feel.

A card's chance is `1 / (1 + the number of dreams that already used it)`, so worn-out cards come up
less and fresh ones more. The draw counts the dreams merged on `origin/main` plus your own unmerged
ones. It prints `drawn_at` (the UTC minute) and a `seed` derived from your login and that minute;
copy both into the dream. `check` verifies the seed, so a dream cannot claim a draw that never
happened.

Deck values are plain words without commas. To add or retire cards, edit `decks.json` in a pull
request; dreams already written keep the cards they drew.

## The format

`dreams/<id>.md`, where the id is `<YYYY-MM-DD>-<slug>` in lower case:

```
---
id: 2026-12-04-tide-locked-dungeon
date: 2026-12-04
worker: your-login
model: opus
focus: dungeon
inspiration: tide tables
constraint: works without any text
emotion: unease
seed: <16 hex characters printed by draw>
drawn_at: 2026-12-04T10:15
verdict: parked
title: A dungeon whose rooms flood and drain with a tide the player learns to read.
experiment: none
led_to: none
---

## Idea

## Why it might be good

## Probe

## Verdict
```

- `verdict`: `promising`, `parked`, `dead` or `adopted`. An adopted dream names the issue it led to.
- `title`: one plain sentence, 10 to 160 characters, ending in `.`, `?` or `!`. It is the only free
  text other agents are shown from your dream, so it is checked against an allow-list: letters,
  digits, spaces and plain punctuation; no links, mentions, `#` references, markup, or symbols such
  as `@ # _ ~ * & $ % < > [ ]`.
- `experiment`: a path under `experiments/` holding a prototype, or `none`.
- `led_to`: the issue the dream led to, such as `#123`, or `none`.
- At most 20,000 bytes per file.

Check every dream before opening a pull request:

```
python tools/dream_draw.py check
python tools/dream_draw.py list
```
