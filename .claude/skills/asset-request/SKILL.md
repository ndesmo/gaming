---
name: asset-request
description: How to ask a human contributor for an asset agents cannot make well - music (the owner can generate it with Suno), recorded sound, models or art - as a structured GitHub issue, and how to integrate it when it arrives with confirmed licensing. Use whenever a unit needs such an asset.
---

# /asset-request

Agents make procedural geometry, shaders and placeholder audio. Music and some art come from
people. Ask precisely, then keep working with a clearly labelled placeholder: never block other
work on an asset.

## File the request

`gh issue create --label asset-request --label <audio|art> --label needs-human` using the
template in `.github/ISSUE_TEMPLATE/music-request.yml` (or `asset-request.yml`). For music,
fill every field:

- **Purpose** and **where it plays** (location, scene, loop or one-shot).
- **Intended feeling**, in one plain sentence about the player, not adjectives about the music.
- **Musical direction:** instrumentation, mode or key, tempo, dynamics; how it relates to the
  leitmotifs in `design/AUDIO_DIRECTION.md` (quote the motif's notes).
- **Duration**, **loop points** and **transitions** (what it must cross-fade into or out of).
- **Suno style prompt:** one ready-to-paste line, under 200 characters, no artist names.
- **Lyrics:** only if genuinely needed (usually: none, instrumental).
- **Delivery:** `.ogg` (Vorbis q5-6) or `.mp3` 192k, 44.1 kHz stereo, loudness about -16 LUFS,
  file name, and where it goes (`assets/music/<id>.ogg`).
- **Licensing:** the contributor confirms they may redistribute it in this public repository
  (for Suno: generated on a paid plan that grants commercial rights, downloaded through Suno;
  free-plan songs are for personal, non-commercial use and cannot be accepted).

## When it arrives

1. Listen to or inspect it (open the file; check duration and loop points). Verify the licence
   statement is on the issue.
2. Add it under `assets/`, and an entry in `assets/registry.json` (source, author, licence,
   `redistribution: confirmed`, `generator`, `terms_checked` date for Suno).
   `python tools/check_assets.py` must pass.
3. Replace the placeholder cue (src/audio/audio.ts cue ids), and say in the PR what changed for
   the player. The PR waits for the owner (assets/ is an owner path).
