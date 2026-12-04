# Audio direction

Status: principles. Current audio is synthesised placeholder (`src/audio/audio.ts`); real music
comes from people through [music requests](../.github/ISSUE_TEMPLATE/music-request.yml).

## Music

- **Places have themes; people have motifs.** A theme should be hummable after one hearing.
  Short (60–120 s) loops with clean loop points; variations for states (night, danger, after).
- **Instrumentation of the world**, not of film: folk and early instruments for the coast (fiddle,
  whistle, bodhrán, hurdy-gurdy, harp, low brass for the houses), music-box and toy-piano
  colours twisted slightly out of tune for the Becalmed. Avoid epic-trailer choirs and wall-of-strings.
- **Modes over major/minor**: Dorian and Mixolydian for the coast, Lydian for wonder, Phrygian
  for the older age.
- **Silence is a tool.** Dungeons begin quiet; music enters with discovery.
- **No pastiche.** We never ask for music "in the style of" a named composer or game; the Suno
  prompt in a request names instruments, mode, tempo and feeling only.

## Leitmotifs (proposed, to be composed)

| Motif | For | Sketch |
|---|---|---|
| Home | the fort and the people who raised you | a rising fourth, then a step down; plain, like a work song |
| The Becalmed | the islands and their captain | the home motif's notes, reordered so it never resolves |
| The houses | the war, oaths and claimants | a slow drum figure under a fanfare that is a little too long |
| Older age | ruins and the depths | a drone and a modal melody with wide intervals |

## Sound

Every action that matters has a cue (hit, block, parry, dodge, pickup, door, puzzle progress,
danger telegraph). Telegraph sounds lead the attack by the same 300 ms as the animation.
Ambience is layered by place (wind, sea, gulls, rigging, a distant bell). Mix: dialogue and
telegraphs on top; music ducks under speech.

## Delivery

OGG Vorbis (q5–6) or MP3 192k, 44.1 kHz, about −16 LUFS integrated; files in `assets/music/`
and `assets/sfx/`, registered in `assets/registry.json` with proof of redistribution rights.
