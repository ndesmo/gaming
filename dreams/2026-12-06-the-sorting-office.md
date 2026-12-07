---
id: 2026-12-06-the-sorting-office
date: 2026-12-06
worker: Dreamer
model: opus
focus: dungeon
inspiration: lost-property offices
constraint: works with the sound off
emotion: giddiness
seed: 6cddb3b1ebbbc88a
drawn_at: 2026-12-06T19:40
verdict: promising
title: Deep in the fog stands the office where the sea shelves everything it takes, and the child gets through it by tagging crates, crabs and finally themselves.
experiment: none
led_to: none
---

**A note on the draw.** As in this branch's earlier passes, the draw was run once with
`--worker Dreamer` instead of the studio's GitHub login, so `worker` records the name the seed was
made from. I then made a mistake worth recording: I recomputed the draw for the real login at the
same minute (it dealt *sundials*, then with my unmerged dreams counted, *dungeon / sundials / the
player must lose something / wonder*) and began a sundial probe. That recompute was a redraw by
another name, so I threw the probe away (nothing of it is committed) and went back to the cards
the tool printed. Everything below answers the original draw.

## Idea

On the coast they say the sea takes its due. In the fog it keeps what it takes, and keeps it
*properly*: a vast lost-property office, built into a sea cave on one of the Becalmed islands,
where three hundred years of things lost overboard and washed off quays are received, tagged,
sorted down chutes and conveyors, and shelved. Rowing boats on racks. A church bell in a
pigeonhole. Thirty thousand single gloves. A ship's figurehead with a tag round her neck. Nobody
claims anything; the machinery keeps working anyway.

The dungeon's item is the **office punch**: a brass ticket punch and a roll of tags. Each tag is
punched with a shape (crescent, ladder, fish, key, and so on). Anything wearing a tag is taken by
the office's machinery (hooks, belts, chutes, rolling stacks) and carried to the aisle painted
with that shape. The child solves the dungeon by deciding what to lose, and where to.

The constraint shapes everything: the office speaks no words and makes no sound the player needs.
Every destination is a painted shape, every route is visible machinery, every jam is a visible
pile-up.

## Why it might be good

- **It is giddy for a real reason.** The joy is in watching your decision travel: you tag a crate
  and follow it with your eyes up a belt, over a sorter, down the crescent chute and onto the
  plate you needed. Then you tag a crab that has been chasing you and it is whisked off, kicking,
  and shelved in aisle fish. Then you tag *yourself*.
- **It gives the Becalmed a place with a reason to exist.** The coast's grief ("the sea takes its
  due") becomes a building with a system, which is exactly how the game wants dungeons to be:
  places with a purpose. It also quietly asks the story's question: the sea keeps everything and
  lets nothing grow old, including what nobody comes back for.
- **It asks for reasoning, not a signposted answer** (the studio's known weakness, #25). A tag
  decides *where*, the machinery decides *how*, and the same room offers several things to tag
  and several shapes; most combinations do something visible and wrong, which is how players
  learn the routing.
- **It works with the sound off by construction.** Shapes on tags match shapes painted on chutes,
  on aisle ends and on the floor at junctions. Nothing depends on a cue.
- **Buildable with the engine we have.** Tagged things are kinematic bodies on authored splines;
  sorters are switches keyed by tag shape; rolling stacks are moving colliders. No new physics.

## Probe

### The place

A sea cave behind a fog bank, its mouth a receiving dock where the tide brings things in. Inside:
an intake hall with a clerk's counter, a sorting floor of belts and drop-chutes three storeys
high, and the stacks: aisles of shelving running back into the rock, some holding small things
in pigeonholes, some holding whole boats. Lit by daylight through cracks and by lamps the
machinery trims itself. Colour language: everything untagged is weathered grey-green; tags are
buff card with a single bright shape; each aisle's shape is painted large and in its own colour
at the aisle end and repeated along its chutes.

### Minute by minute (a first run, about 35 minutes)

- **0 to 3. The dock.** The child wades in among floating debris. A barrel bobs to the dock, a
  hook comes down on a chain, tags it (a clerk's arm, mechanical, stamping), lifts it onto a
  belt, and it vanishes up into the sorting floor. The player has just watched the whole rule
  happen without being told it. The arm then tries to tag the child; the child ducks (a
  telegraphed swing, the combat grammar we already have). Comic, slightly alarming.
- **3 to 8. The counter: getting the punch.** Behind the counter, a clerk's empty stool and the
  punch on a chain. A pigeonhole wall faces the counter, each hole marked with a shape. The first
  tag the player punches is forced: only the crescent die is loose. They hang it on the nearest
  thing (a crate, a broom, the clerk's stool; all work) and the office takes it to aisle
  crescent. Following it is the first route.
- **8 to 15. Uses one and two: send a thing; send a menace.** A door held by a weighted plate in
  aisle crescent. The player tags a crate *crescent*; it travels and lands on the plate (use 1).
  Then the first enemy: shore crabs the size of dogs that pinch and drag. Fighting works; tagging
  works better. Punch, hang, and the crab is hooked and carried off, its legs going, and shelved
  in a pigeonhole where it stays, rattling (use 2). Giddiness peak one: removing an enemy by
  filing it.
- **15 to 22. Use three: send yourself.** A gallery the child cannot reach. The key insight:
  *tag yourself*. The hook takes the child (the camera pulls back to show the whole route first,
  half a second, so the player can predict it), up the belt, through two sorters, a short free
  fall down a chute, out onto a shelf in aisle ladder. Riding the office is the dungeon's signature
  traversal and the closest thing it has to a fairground. Here the player learns to read a route
  before committing to it: tag the wrong shape and you ride somewhere useless, then walk back.
  No death, no softlock: every aisle has a walking route back to the sorting floor.
- **22 to 28. Use four: claim.** Some things are already shelved and the player needs them: a
  ship's lantern, a key, a ladder. A claim is a tag hung on the *counter's* bell-pull with the
  shape of the aisle; the rolling stacks crank open to bring that aisle's shelf to the counter.
  But rolling stacks close one aisle to open another (real compact shelving), so claiming the
  ladder shuts the aisle the crab-filled pigeonholes are in, and opening it again lets them out.
  Order matters; the room has two wrong orders and one right one, all visible.
- **28 to 35. The boss: the Clerk.** In the deepest stack, the office's keeper: a tall thing of
  arms, chains and a counter-front body, which tags anything untagged. It is not hostile in its
  own mind; it is filing you. Its attack is the tag swing (telegraphed, 0.55 s, as the briar's);
  being tagged sends the child off on a ride and back to the arena edge, costing time not health,
  while its other arms do the damage. The fight is won by punching tags for *its own parts*:
  stun it with a parry, hang a tag on an arm, and the office it serves carries the arm away to
  aisle fish. Arm by arm, the Clerk is sorted. The last part is its punch-hand; the player has to
  decide which aisle to send it to, and every aisle is fine. Giddy, a little sad, nobody hurt.

### After: the world outside

The punch keeps working beyond the office, because the sea does: a tag hung on a thing dropped
in the sea sends it to the office, and a claim made at the office's counter on a later visit
returns lost things to the coast (people's lost belongings become small side quests with no
words: an object, a shape, a face that lights up). Whether a tag on the child, thrown into the
sea, carries them anywhere is a deliberate open question: it is tempting as sea travel and is
also how children go missing on this coast. That is a story decision, not mine.

### Rules to keep it honest

- One tag shape per destination; at most six shapes in the whole dungeon; the punch's dies are
  found one or two at a time, so each new shape opens a new room's possibilities.
- Every route is visible before it is ridden, and the half-second route preview is the only
  camera move the player does not control.
- A tagged thing can be untagged before the hook arrives (about 1.5 s), so mistakes are cheap.
- No timers that the player must beat by ear; nothing relies on sound.

### Prior art, checked from memory (not researched)

- *Monsters, Inc.*'s door-vault chase: riding rails through a giant warehouse. The set piece is
  a chase on doors; ours is routing by tags you chose. The ride must not become a chase on rails.
- Sorting and routing puzzle games (conveyor and pipe puzzles, logistics games): the routing logic
  is genre ground. Ours puts the player's own body and enemies into the routing.
- Lost-property offices as minor hubs (a lost-and-found counter in life sims): a counter, not a
  dungeon.
- This studio's *The tagged fort* (2026-12-06) used porter's tags on breakages for guilt. Same
  drawn inspiration, different object: there a tag is blame, here a tag is a destination. If both
  were built, the tag look should be shared on purpose, or one of them should change.
- Nothing in `design/PRIOR_ART.md`'s banned list: the punch is not a hookshot (it does not pull
  the player to a point; the office moves you along its own routes), and there is no water level.

### Doubts the probe did not settle

- **Whether riding feels giddy or merely passive.** The answer is feel: speed, camera, the short
  free fall. Only a prototype with real input can tell, and only people can say it is fun.
- **Whether tagging enemies trivialises combat.** Proposed limit: tagging needs a stun or a
  parry first, so it is a finisher, not a skip.
- **Scale and cost.** Belts, sorters and stacks are a lot of moving geometry to author; a first
  build should be one sorting floor and three aisles.

## Candidates dreamt

1. **The sorting office** (probed). Chosen: the strongest player-visible verb (tag a thing, watch
   it travel), giddy by nature, sound-off by construction, and a reason for the Becalmed to have a
   building.
2. **The claim hall.** Doors open only for the owner of something; you claim items on behalf of
   others to pass. Dropped: claiming needs proof of ownership, which needs words or a heavy
   matching system; folded into use four instead.
3. **The unclaimed auction.** After a year and a day, unclaimed things go to the ageless crew, who
   play with them in a fairground dungeon. Dropped: fun scene, no item or verb of its own.
4. **The index.** A warehouse navigated by its numbering (aisle, bay, shelf), like reading a
   library. Dropped: reasoning by numbers is text by another name and not giddy.
5. **Rolling library ladders.** Ride sliding ladders along shelf rails at speed. Dropped as a
   dungeon, kept as a possible traversal detail inside the office.
6. **Compact shelving alone.** Crank wheels to roll stacks; opening one aisle closes another.
   Dropped as too small for a whole dungeon; kept as use four.
7. **Single gloves.** A room of thousands of single gloves; reunite pairs. Dropped: a matching
   chore.
8. **The office of lost places** (left-field). The Becalmed islands are themselves lost property:
   islands, chapels, a lighthouse, each tagged, shelved by the sea. Parked inside this dream as
   lore the story might use; too large and too decisive about the Becalmed to dream on its own.
9. **Charades at the counter** (left-field). The clerk accepts a claim only if you show the shape
   of the lost thing with your body or props in silhouette. Dropped: lovely sound-off idea, but
   posing is hard to make readable in third-person 3D and easy to make fiddly.
10. **Umbrella descent.** Open one of a hundred lost umbrellas and float down a shaft. Dropped:
    umbrella flight is too strongly another work's signature image.
11. **Things you will lose** (left-field). Tags dated next year, for things the child has not lost
    yet. Dropped: eerie, not giddy, and it leans on reading dates.
12. **Finders keepers.** Crew children steal your gear and you chase them through the shelves.
    Dropped: a chase, not a dungeon; might be one scene inside the office.
13. **The hat stack.** Lost hats as disguises that change how the crew treat you. Dropped: a
    costume system for one gag.

## Verdict

**Promising.** It gives a dungeon a place with a purpose, an item with at least four uses before
the boss (send a thing, file an enemy, send yourself, claim) and one after (return lost things to
the coast), and it obeys the sound-off constraint without trying. Its central claim, that riding
your own routing decisions is giddy, is untested: it needs a feel prototype and then people.
Not proposed this pass: two of this worker's proposals (#168, #172) are waiting for approval.
Two sentences of player experience, for when it is: *In the fog there is an office where the sea
shelves everything it takes, and the child gets through it with a clerk's ticket punch: tag a
crate and it rides to the plate you need, tag a crab and it is filed away kicking. Then you tag
yourself and the whole building carries you, and the last thing you sort is the Clerk.*
