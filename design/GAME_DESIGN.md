# Game design

Status: the **systems** below are implemented in the engine proof unless marked *planned*. The
**structure** (fort, sea, dungeons, time) follows direction F and is a proposal until the owner
accepts it ([`DECISIONS.md`](../DECISIONS.md) D6).

## Pillars

1. **Combat must feel good before it is complicated.** One sword, one shield, one dodge, lock-on,
   and enemies that each ask one clear question. New enemy types are added only when an existing
   one is good.
2. **Each dungeon is a place with a reason, and its item is its key.**
3. **Land and sea are one world.** Tides, fog and the boat connect them.
4. **Home changes.** What you do (and what you give up) changes the fort and its people.
5. **Story is told by places and people**, in few words.

## Controls (implemented)

Keyboard and mouse: WASD move; mouse or arrow keys look; J or left click attack; Space dodge;
E interact; Shift or right click guard; Q or Tab lock on; Esc pause; Enter skip. Gamepad: the
usual layout. All remappable (*planned*: an in-game remapping screen).

## Combat (implemented)

- **Lock-on** to the nearest enemy in view; the camera frames both; strafing replaces turning.
- **Sword**: a three-hit combo with input buffering (0.2 s).
- **Dodge**: 0.42 s, invulnerable from 0.03 to 0.32 s.
- **Guard** in an arc in front; **parry** when a hit lands within 0.18 s of the guard coming up
  from a press, which staggers the attacker for a long punish. A press only parries if the key
  rested released for 0.3 s before it; a re-press within 0.3 s of releasing guard only blocks. A
  landed parry re-arms the next press, with no rest needed; a plain block does not (a raise that
  parried still re-arms on release, even if it blocked a later blow). A guard held through a dodge, swing or
  hurt comes back up blocking only, while a rested press made during one (even on the same tick
  it starts) opens its window when the guard comes up; one press opens one window, even if a
  blow lands on that same tick. A pause, a conversation or a cutscene is not rest: the rest clock
  stops while the world does, so pausing between taps does not undo a lockout, and a release
  made during a pause counts from the resume.
  A block from a locked-out press sounds duller than a late press's block, so the player can tell
  "too soon after letting go" from "too late". Intended trade-off: the best blind mash we measured
  (rest 0.3 s, hold 10 ticks) parries about 36% of blows and takes the rest; a longer hold
  parries less and blocks more. Either is worse than reading the telegraph or simply holding guard
  (a unit test checks every cadence of rest 1–30 and hold 1–20 ticks stays under 40%). A blocked briar keeps the attack token through its
  recovery, so the next lunge lands at least 1.4 s later: letting go after a block and pressing
  again for the next lunge leaves ample rest.
- **Attack token**: one enemy attacks at a time, so groups are readable.
- **Telegraphs**: every attack winds up at least 300 ms (a gate criterion, tested).
- **Hitstop and shake** (reduced-shake option) sell impacts.
- First enemy, the briar: hit it during its wind-up to interrupt it, or dodge the lunge and
  punish the recovery.

## Puzzles (implemented in the engine proof)

Light and shadow: carry a lantern to a socket so a standing stone's shadow covers a seal. The
shadow region is computed in gameplay code, never read back from pixels, so puzzles are exact
and testable at any quality setting.

## Structure (proposed, direction F)

- **The fort** (the hub of act one): keep, yard, kitchens, harbour village, lighthouse point,
  the ruined tower. Chores teach the controls; people give reasons to explore.
- **The sea**: the boat is the overworld vehicle. *Planned*: oars first, sail and keel later;
  tides that open and close passages on a schedule the player can read; fog that hides the
  Becalmed until the player can see through it.
- **The land**: coast, marshes, a market town, the houses' castles, mountains of the older age.
- **Acts** follow the war's course on the mainland. A place's state is a function of the act
  and of the player's choices, so it is designed and tested per state.
- **Signature device**: not chosen. Candidates (memory spent for flight; oaths as powers with
  constraints) are in `design/directions.md`.
- **Pieces, not a map of dungeons.** Areas and dungeons are independent pieces, made one at a
  time to the standards in [`QUALITY.md`](../QUALITY.md#pieces-and-their-standards). An area need
  not contain a dungeon; a dungeon need not belong to a planned area. The world is assembled
  from finished pieces, not carved from a plan.

### The dungeon pattern

1. **Approach**: the dungeon is seen before it is reached, and its entrance is a small puzzle
   using tools you already have.
2. **Before the item**: rooms that show what you *cannot* do yet.
3. **The item**, introduced in a room where it cannot be misused.
4. **Four or more new uses**, each building on the last, combined with older items.
5. **The central space** you return to and see changed.
6. **The boss**, beaten with the item.
7. **The world opens**: at least two places outside need the item.

### Candidate items (proposals, not canon)

None yet. Each item is invented when its dungeon is designed, must give at least four uses no
earlier item gives, and must pass the prior-art check ([`PRIOR_ART.md`](PRIOR_ART.md)): no
renamed Zelda items. An earlier list (sling, grapnel, tide bell, mirror) was withdrawn as echoes.

## Progression and saves (implemented)

Flags drive everything: dialogue branches, encounters, puzzles and exits test and set flags,
and the content validator rejects a flag that is tested but never set. Saves are versioned
with migrations, so a player's progress survives updates.

## Difficulty and accessibility

Health as the four quarters of a heraldic shield, blank until the story gives it arms
(DECISIONS.md D10); no collectible maximum-health pieces; checkpoints at room entrances (*planned*); options for invert-Y, lock-on
toggle, reduced shake, text size and volume (implemented); subtitles for all speech.
