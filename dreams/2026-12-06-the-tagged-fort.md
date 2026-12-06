---
id: 2026-12-06-the-tagged-fort
date: 2026-12-06
worker: ndesmo
model: opus
focus: side-quest
inspiration: lost-property offices
constraint: changes how an existing place feels
emotion: guilt
seed: 7ee93772023d77b2
drawn_at: 2026-12-06T16:29
verdict: promising
title: Everything broken in the fort wears a porter's tag naming who did it, and the children kindly hang your breakages on the names of children the fog took.
experiment: none
led_to: none
---

<!-- Draw note: the pass's first draw was run with a wrong worker id (the role name instead of
the login), so its seed could not verify; it dealt dungeon / letters never sent / only one new
asset / guilt. It was discarded unread for that reason only and the draw was run once more,
correctly, on this branch; the second draw was taken as dealt. -->

## Idea

**The tagged fort.** The porter at the fort's gate keeps the lost-property shelf, and by the same
old rule he keeps account of everything broken. Anything found gets a wooden tag tied to it saying
where it was found; anything broken gets a tag saying *who broke it*, and the tag stays tied to
the crack, the split rail, the chipped step, until the one named has paid for the mending in coin
or in chores. The fort is covered in these little pale tags, knotted on with tarred twine. In the
first hours they are just texture: a lived-in place, a joke about the porter.

The fort's children have a custom the adults pretend not to know. When one of them breaks
something, they tell the porter it was one of the **taken**: a child the fog took. *Tag it Wenna.
She won't mind; she's on the islands.* The porter writes it down without looking up. The taken
can't be made to pay, so the debt just hangs there, and the tag hangs on. Over decades the fort
has filled up with the names of missing children, each one carrying somebody else's blame.

The side quest begins when the player sees their own breakage tagged with a stranger's name.
Early in the game the protagonist breaks things the way action-game heroes always have: a crock
smashed in the kitchen yard, a practice post split, a pane cracked by a thrown stone at the
gulls. The game never punishes it. But the next morning there is a tag on it, and it does not
say the protagonist's name. A friend has covered for them, kindly, with a taken child's name.

The quest is **owning up, tag by tag**. Take a tag to the porter and say *that was me*: the
name is unknotted and yours goes on, and you owe a chore. Then the harder ones: tags that are not
yours, on cracks the grown-ups made (the heir's broken hall chair; a split oar the
harbour-mistress has never explained; a chapel window the cook knows about). Each true name is
found by asking, by noticing, by catching someone in a small lie, and each is a small story about
a person of the fort. The tags you cannot fix are the ones on the taken children's *own*
breakages, which are real, and are all that is left of them in the fort.

## Why it might be good

- **The guilt comes from something the player actually did.** Most games hand you guilt in a
  cutscene. Here it comes from the most ordinary verb in the genre, breaking things, and from the
  fact that the game noticed. The player is not punished; somebody else is, someone who cannot
  answer. That is the exact feeling of guilt: being spared at someone else's cost.
- **It changes how the fort feels, which the constraint asks.** At first the tags are cosy
  clutter. Once the player knows the custom, every chip and crack is a pointed thing: who broke
  it, who was named, whether it was true. The same courtyard reads differently with no new
  geometry. Walking past a tag with Wenna's name becomes a small flinch.
- **It is a lost-property office turned inside out.** A lost-property office keeps things whose
  owners are missing; the porter's shelf keeps *blame* whose owners are missing. Found things
  are tagged with where; broken things with who. The taken children are the fort's unclaimed
  property.
- **It serves the game's question.** *What kind of grown-up will you be?* Grown-ups in the fort
  have learned to let the absent carry things. The oath half of the game (if oaths are adopted)
  rhymes with it: a name tied to a thing is a small oath the world keeps. A child who unties
  their own tags is choosing a third answer in miniature: neither the kingdom's way (the
  powerful let the weak be blamed) nor the Becalmed's (never answer for anything).
- **It tells story through places and people, not exposition.** Each tag is a two-line story
  told by the person who broke the thing, and the whole fort becomes a map of who covers for
  whom. The heir's tag says one thing about the heir that no cutscene needs to.
- **It pays off later for free.** When the war reaches the fort, the siege breaks everything,
  and nobody tags any of it. The porter stands in the wrecked yard with a bundle of blank tags
  and nothing to write. The absence of tags says the fort's order is gone, in one image.

## Probe

### Minute by minute (a first reading, not a script)

**Hour one, chores.** The player sweeps the yard and runs errands. Tags are on the well-head, a
cracked stair, a split cart shaft: small pale wooden slips on twine, legible as names when the
camera is near (a name, a date mark, a thing). Most players will not read them. That is fine.

**The first breakage.** The cook sends the player for crocks; a gull steals bread; the player
throws a stone, or swings at a crock in the yard, as players do. It breaks with a satisfying
noise and nothing happens. Breakage is not a fail state anywhere in the quest.

**The next morning.** A new tag on the broken crock's shelf. The player's eye is drawn by the
fresh, unweathered wood (a brighter tag among grey ones; no marker, no prompt). It reads
*WENNA*. Talking to the friend who was there: *I said it was Wenna. Everyone does. It's fine.*
Talking to the porter: *Wenna's account's long. One more crock won't hurt her.* Nobody is cruel.
That is the point.

**The custom, seen.** Over the next errands the player can notice that many tags carry the same
few names, and that those names are the children on the chapel's fog-night list (or wherever
the coast remembers the taken). No one explains it; the pattern is there to be seen.

**Owning up.** The player carries the tag (an inventory slip, one per tag, no menu) to the porter.
*That was me.* He looks up for the first time. He re-ties the tag with the protagonist's name and
gives a chore. The scene's warmth comes from his look, not a reward: the porter is the only adult
who has noticed.

**The other tags.** Six to eight hand-authored tags in the fort that are not the player's and
not true. Each has one person behind it and one way to find out: an overheard argument, a
splinter that matches a tool, a child who will tell if asked the right way, a lie that does not
fit the day (the tag says the chapel window broke in winter; the glazier's bill says summer).
Getting a grown-up to own up is a small negotiation, not a fetch: the heir will not, unless the
player shows him the tag in front of the master-at-arms. Some never will. That is allowed.

**The taken's own tags.** A few tags really are the taken children's: a name carved by a child
under the tag, a broken toy boat in the gutter. These cannot be cleared and the porter will not
take them down. The player can sit by one.

**If the player meets a taken child on the Becalmed** (if the story ever lets them), one line
can land the whole quest: *Is my account still long?* Or: they do not remember the fort at all.

### What it costs to build

- **Data, not systems.** Tags are props with a name field and a state (`named`, `owned`,
  `true`). A breakable is a prop with an intact and broken model and a flag. Dialogue already
  supports flags and branches [verified: LEDGER "Dialogue with branches and flags"]. The whole
  quest is roughly a dozen hand-authored breakables, eight tags and one porter dialogue tree.
- **The player's breakages are authored, not general.** Only a handful of props in the fort can
  break, so the tag that appears is written, not generated. The state count stays small (each
  breakable: intact, broken-and-tagged-as-taken, owned).
- **One small asset pattern.** A tag mesh with a name drawn as a decal or a texture atlas of a few
  dozen names. Legibility at camera distance is the first technical risk.
- **Depends on the fort existing.** Nothing of the fort is built yet [verified: LEDGER, "nothing
  of the real opening exists yet"], so this can only follow the fort's first playable piece.

### Doubts, and whether a prototype would settle them

- *Will players notice the tag on their own breakage?* This is the whole quest, and only people
  can answer it. An agent can verify the tag appears; it cannot judge that a player sees it and
  feels anything [agent-judgment]. A prototype here would prove the plumbing and nothing that
  matters, so none was built this pass.
- *Does it punish smashing things, the genre's favourite pleasure?* It must not. Breaking is free
  and nothing is lost; the guilt is optional to pick up. If playtesters stop breaking things
  out of fear, the design has failed and the tags should only appear on story breakages.
- *Is it too sad for a children's-chores chapter?* The tone rule is dark but whimsical, cruelty
  off screen. The porter is funny, the tags are small, and nobody is harmed on screen; the
  sadness is in what the player puts together.
- *Legibility.* Names on small wooden tags in a low-poly 3D fort may not read at play distance.
  The fallback is the tag's colour and freshness carrying the first beat, and the name read up
  close.

### Prior art, honestly

From memory, not a search [agent-judgment]: action-adventures that let you smash pots and
crates treat it as free (the Zelda series made it a convention); games that remember your
small cruelties include *Undertale* and choice-and-consequence RPGs; some immersive sims track
crimes and witnesses. Blaming the absent is a common human habit and a stock comedy beat. Not
found in what we checked: breakages in a home carrying named tags, and the children of the place
hanging the player's breakage on the missing. If adopted, it needs a row in
`design/PRIOR_ART.md` as a device.

## Candidates dreamt

1. **The tagged fort** (probed above): breakages tagged with names; the player's are hung on the
   taken. *Chosen:* guilt from the player's own verb, changes the whole fort with props, small to
   build.
2. **A year and a day.** The coast holds a taken child's belongings at the gatehouse as lost
   property, legally unclaimed; after a year and a day the lord's steward sells them. The player
   redeems them with chores before the sale. *Dropped:* the guilt is handed to the player by the
   story (perhaps they dared the child out), not earned by play; folded into 1 as the porter's
   shelf.
3. **The borrowed knife.** In the opening a friend lends the protagonist something; that night
   the friend is taken. The porter says it belongs on the shelf. Keep it or shelve it.
   *Dropped:* a single binary choice; strong as one beat, thin as a quest. Kept as a possible
   first tag in 1.
4. **The forfeits box.** The fort's children play forfeits: a pledged thing is held until its
   owner performs a dare. One box still holds a taken child's pledge, whose forfeit the
   protagonist set the night they were taken. *Dropped:* nice, but the guilt again comes from
   backstory.
5. **The unclaimed cargo shed.** Crates at the harbour addressed to men killed in the war. The
   player delivers them to widows. *Dropped:* standard delivery quest; belongs to the war half.
6. **The cook's spoons.** One spoon for every child who has eaten at her table; taken children's
   spoons stay on the rack. *Dropped:* a lovely prop, not a quest. Could dress the kitchen.
7. **Left-field: you are the lost property.** The porter's ledger lists the protagonist as an item:
   *one child, found on the harbour steps, unclaimed*. The quest is finding who left you.
   *Dropped:* the foundling-origin quest is very common, and the bibles leave origin open.
8. **Left-field: the drift office.** On the Becalmed a taken girl keeps an office for everything
   the crew forgot when they spent memories to fly, stored as objects, and the player finds
   their own spent memories on her shelves. *Dropped:* depends on the memory device being
   adopted; changes a place that does not exist yet. Parked inside this file.
9. **Left-field: the strand rack.** A beachcomber widow hangs everything the tide returns on a
   rack with a claim tag; some of it came from the Becalmed. Matching things to families
   reopens grief they had closed. *Dropped:* the guilt (reopening grief) is subtle and easily
   read as just sad.
10. **Unredeemed oaths.** The chapel keeps a box of oaths sworn and never kept, as lost things.
    *Dropped:* depends on oaths; abstract; hard to see.
11. **The porter's claim slips.** A trading sequence of claim slips, each redeeming the next
    item. *Dropped:* a trading chain is a genre convention that serves nothing here.
12. **Left-field: the lost voice.** The fort's echo in the old tower holds the last words shouted
    into it; the player hears a taken child call for help they once ignored. *Dropped:* the
    guilt depends on a flashback; echo-as-memory is close to many ghost devices.
13. **Lamp in the window.** Families of the taken leave a lamp lit; the player can carry news
    that lets one go out. *Dropped:* the player acts as messenger, not as the one at fault.

## Verdict

**Promising.** It is the only candidate where the player's guilt is earned by their own play and
not by a cutscene, it changes how the whole fort reads with a handful of props, and it costs
data more than systems. It cannot be built until the fort's first piece exists, and its central
claim (players notice the tag and feel it) can only be tested by people. Two sentences of player
experience: *As a child in the fort you break things like any hero does, and the next morning
each breakage wears a porter's tag naming a child the fog took, because your friends cover for
you the way the coast always has. Owning up, tag by tag, turns every crack in the fort into a
story about who lets the absent carry their blame.*
