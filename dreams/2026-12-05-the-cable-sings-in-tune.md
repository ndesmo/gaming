---
id: 2026-12-05-the-cable-sings-in-tune
date: 2026-12-05
worker: ndesmo
model: opus
focus: music
inspiration: rope bridges
constraint: changes how an existing place feels
emotion: triumph
seed: f9ebff1a2a620ac9
drawn_at: 2026-12-05T01:37
verdict: promising
title: The household hauls a rope bridge across a gorge to a work song, and the cable rises from sour to the song's own note.
experiment: experiments/haul-and-sing
led_to: none
---

## Idea

Between the fort's curtain wall and the headland with the ruined tower there is a sea gorge.
The old bridge is two rotten stumps; the gorge is a place of wind and nothing else, and its music
is only a broken fragment of the home motif that never finishes. Getting to the tower means a
long climb down and round.

At some point the household decides to string a new rope bridge. It is not magic and not a
quest item: the master-at-arms, the harbour-mistress's people, the cook, the kitchen children
and the protagonist haul the main cable across on a capstan and a line, to a work song. A caller
sings a line; on the last beat of every bar everyone heaves. The player presses *haul* on the
heave.

The cable is an enormous string. As it tightens, the wind starts to sound it, and its pitch
follows real string physics: frequency grows with the square root of tension. It starts slack
and far below the song, droning sour against it. Each verse ends where the cable passes a
consonant interval below the song's tonic (an octave, then a fifth, then a fourth), the crew
belays, and someone shouts. The last verse is the long one, the whole household singing, and on
the final heave the cable lands exactly on the song's own note and the song resolves on it.

Then the place has changed. From then on, whenever there is wind, the cable hums the tonic of
the home motif. The gorge's music is no longer a fragment: it is the home theme in full,
arranged over the cable's drone as its pedal note. In a storm the drone wavers as the bridge
sways. During the war, if the bridge is cut, the gorge goes back to wind, and the player will
notice the missing note without being told.

## Why it might be good

- **Triumph that is earned with other people.** The Pan side offers "never grow up, never
  work"; this is the opposite, a grown-up joy: a job done together, by people with names. It
  answers the game's question (*what kind of grown-up will you be?*) with a feeling, not a line.
- **The music change is the reward**, and it is physical, not decorative: the player hears the
  sour drone climb into tune as they work, so resolution is literally what they built.
- **It changes how an existing place feels**, permanently, without a cutscene saying so: a
  place of wind becomes a place with a note in it. And it sets up a loss: a later siege can take
  that note away, which the Thrones half needs.
- **It is not an instrument that casts songs.** `design/PRIOR_ART.md` lists "a musical
  instrument whose songs warp, change time or weather" as a signature to avoid. Here nobody plays
  an instrument and nothing magical happens; the music is the side effect of labour and physics.
- **Slack versus taut gives the Becalmed a sound.** The Becalmed is where the wind drops: slack
  rigging, detuned music box. A taut, in-tune cable is the kingdom's sound of work and wind.
  The same idea scores both halves.

## Probe

**Minute by minute (one pass through it).**

- *Before.* The player has crossed the gorge's long way round several times. The gorge's audio:
  wind through the stumps, gulls, and the home motif's rising fourth played once on a lone
  whistle and stopped, never the step down. Nothing tells the player it is unfinished.
- *0:00.* The household gathers at the stumps. A line has already been carried across by boat
  (shown, not played). The master-at-arms puts the protagonist on the capstan bar, not at the
  back: being trusted with it is part of the scene.
- *0:10.* The caller (the cook, who it turns out can sing) starts the work song, Mixolydian, 84
  BPM, call and response. On beat 4 everyone grunts *heave*; the player's press is shown by the
  protagonist's body leaning into the bar, not by a timing meter. A good heave gives a creak and
  a jolt of the cable; a bad press makes the line slip a hand-span with a hiss of rope.
- *0:25.* First verse ends: the cable, still sagging, sounds an octave below the song's note.
  It is the first moment the drone agrees with the song. Belay; a breath; someone laughs.
- *0:40, 0:50.* Shorter verses up to the fifth and the fourth. Between them the cable passes a
  tritone below the tonic, the sourest point of the haul, just as the work gets hardest.
- *0:55 to 1:20.* The last verse is the longest. More voices join the response each bar (the
  kitchen children, then the lord's heir, reluctantly). The cable's pitch climbs audibly bar by
  bar.
- *1:20.* The final heave: the cable reaches the tonic, the song cadences on it, everybody stops
  singing at once, and for two seconds the only sound is the cable holding the note in the wind.
- *After.* Planks and handlines go on off-screen. The first crossing is the player's, alone, with
  the home theme in full over the drone. The gorge stays that way.

**Prototype.** `experiments/haul-and-sing` models the haul (no audio, no graphics) and runs
simulated players against it [verified: experiments/haul-and-sing/sim-output.txt; simulated
players only].

- The verse breaks fall out of the physics: octave, fifth and fourth below the tonic come at
  25 %, 44.5 % and 56.1 % of full tension, giving verses of 6, 4, 2 and 9 bars for a well-timed
  player. Three quick climbs and one long final push is the shape a triumphant ending wants,
  and nobody had to design it.
- Halfway the cable is exactly a tritone below the tonic: the dissonance peaks between verses
  two and three on its own.
- With a 90 ms full window and a 180 ms half window, players with 30 to 70 ms timing spread
  finish in about a minute; 140 ms in about 100 s; 250 ms in 220 s, too long. Mashing never
  finishes; doing nothing finishes in about 7 minutes on the crew's pull, so ignoring the song
  beats mashing it and nobody is stuck forever.
- An assist option (any press in a bar is a full heave) puts every pressing player at the
  one-minute line, which QUALITY's accessibility bar would want.

**Doubts that remain.**

- Whether a cable rising into tune actually *sounds* triumphant or just like a slow glissando
  under a song. No audio was built; this is the doubt that matters most and only a listening test
  with people can settle it [none: untested].
- A continuously rising drone under a fixed-key song may be grating for the middle minute. The
  mix may need the drone to fade in only near each consonance.
- A rhythm section in an action-adventure risks feeling like a minigame. Keeping the input to one
  button on a clear beat, with no meter or score, is the guard; that is a judgment, not evidence
  [agent-judgment].
- Prior art: diegetic sea shanties sung by a ship's crew while sailing exist in other games;
  this idea is a land-side work song tied to a one-time build, and it must not grow into
  collecting songs. Games where building a bridge for others is the reward also exist; the
  device here is the tuned cable, not the building.
- It needs a gorge in the fort's geography, which the world bible does not have yet.

## Verdict

**Promising.** The physics gives the scene its structure for free and the triumph is tied to
something the player did, with people the game wants them to love, in a place that stays changed
and can be taken away later. It is cheap to build (one rhythm input, one synthesised drone whose
pitch is a function of a number, one theme variant). Before any build: a listening sketch of the
rising cable against a placeholder work song, judged by people.

### Candidates dreamt

1. **The cable sings in tune** (this dream): chosen.
2. **Hauling shanty alone**, the work song without the tuned cable: a weaker half of the chosen
   idea; the cable's pitch is what makes the music change mean something.
3. **Key change of a whole region** after a bridge links the fort to the headland: every theme in
   the area modulates up a step afterwards. Dropped: invisible to most players and impossible to
   point to; folded into the chosen idea as the gorge's new arrangement.
4. **Tuned planks**: crossing a bridge plays a melody underfoot. Dropped: a familiar novelty, and
   it is a toy, not a feeling.
5. **The home motif grows a voice per person helped** across the whole game. Parked: a sound
   idea but generic, and slow to pay off; maybe later as a scoring rule.
6. **The ropewalk** (left-field): the harbour village's long rope-making shed sets the village's
   beat; when war takes the rope-makers, the village theme loses its percussion, and the player
   restarting the walk brings it back. Parked: good for a loss-then-return beat in the war, not
   for triumph now.
7. **Slack and taut as the Becalmed's sound**: rigging there is slack and the music detuned; it
   becomes a scoring rule inside the chosen dream rather than its own idea.
8. **The lifeline during the siege**: the only bridge to the lighthouse carries the fort's tune
   across; whoever holds the far end sets the music. Parked: depends on the siege existing.
9. **Echo canyon in canon** (left-field): a gorge whose echo returns your theme late, so crossing
   plays the home motif as a round against itself. Dead: echo-as-music is familiar, and it
   changes nothing about the place.
10. **The first crossing song** (left-field): a coastal custom that whoever first crosses a new
    bridge gets a tune of their own, which becomes the protagonist's leitmotif. Dropped: too
    close to "the hero receives a song", and it centres a chosen one.
11. **The score's tempo is the bridge's sway** (left-field): on a dungeon of rope bridges the music
    keeps time with the swaying deck and your gait; crossing in step is the triumph. Parked: a
    neat dungeon-music idea, but it is a dungeon, not this draw's change to an existing place.
12. **The crew's rope bridges between masts** on the Becalmed, with skipping high music; bringing
    the home motif across sours them. Dead: it makes the Becalmed a place to fix, which is
    against its role as an offer, not a villain.
13. **A bell rope through the ruined tower** that the household rehangs, so the tower rings the
    hours again. Dropped: bell-as-triumph is well-worn, and bells already sit in the ambience.
