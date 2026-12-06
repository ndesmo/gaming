---
id: 2026-12-06-the-post-field
date: 2026-12-06
worker: ndesmo
model: opus
focus: place
inspiration: salt marshes
constraint: uses only systems that already exist in the game
emotion: homesickness
seed: 7d45967b4e152a60
drawn_at: 2026-12-06T02:06
verdict: parked
title: On the salt marsh below the fort every coast child has a post notched with their height each year, and the taken children's notches stop.
experiment: experiments/post-field
led_to: none
---

## Idea

**The Post Field.** Across the bay from the fort, on the saltings, the coast keeps a custom: when
a child is born, the family drives a post into the marsh at the line of the highest spring tide,
and every midsummer the child is stood against it and notched. The posts stand in rows by family,
hundreds of them, grey and leaning, some generations old. It is the coast's own record of growing
up, which is the game's question (*what kind of grown-up will you be?*) put in wood.

Three things live there:

1. **The rows.** Reading a family's row is reading a household: a tall father's post, his
   children's posts beside it, a gap. Some posts have notches that stop at seven, nine, eleven:
   the children the sea took on fog nights. Their families keep the grass cut round them.
2. **The ward's post.** The protagonist is a ward of the fort, a foundling, and has no post; the
   coast children have teased them for it. At the far seaward edge, alone, there is one post
   with no family mark, notched every year to the protagonist's height. Someone at the fort (the
   cook is the obvious one; it should be whoever the story has made least likely) has walked out
   every midsummer and done it without saying.
3. **The crew child** (later, after the Becalmed is known). One of the captain's ageless crew is
   found at dusk walking the rows, looking for a post. They cannot remember their family's name.
   The player reads rows (each a short line), and finds a post whose notches stop at exactly the
   height the crew child stands now, eighty years of grass cut round it by people now dead. The
   crew child stands against it. It fits. They have not grown a notch since.

Homesickness both ways: the player, away from the fort, finds proof that someone there counts
them as a child of the coast; the crew child finds a home that kept them and that they cannot
go back to, because everyone who cut that grass is gone.

## Why it might be good

- **Remembered:** the crew child standing against their own post is a one-image scene that needs
  no explanation, and the ward's post is a quiet payoff for something the player was teased about
  in the opening hours.
- **Serves the question:** growing up made literal and countable; the Becalmed shown as notches
  that stop, not told. Both halves of the story (the kingdom's households, the Becalmed's taken
  children) meet on the same ground.
- **Buildable now** for everything except the marsh itself: posts are small standing-stone
  landmarks, reading a post is the secrets system (spot, dialogue, flag, reward: the ward's post
  can give the shield's ward), the crew child is an NPC with dialogue gated on the flags of the
  posts read, and the scene's close is a cutscene (camera, say, fade). No new code.
- **Originality:** height marks on a door frame are a common domestic image, not any one work's
  signature. We checked it against `design/PRIOR_ART.md`: it is not Pan's (no window, no
  shadow, no names from the book); the ageless crew is already our setting. The custom of
  marsh posts is ours [agent-judgment].

## Probe

**Minute by minute (the crew-child visit, about four minutes).**

- *0:00.* The player comes over the dyke at dusk. The bay is behind; the fort's lighthouse is
  lit across the water. Rows of leaning grey posts run away across the mud flats.
- *0:30.* A small figure walks the rows ahead, stopping at posts and moving on. Lock-on works on
  them as on any NPC; they do not fight. Talking: "I had a name on one of these. I'd know it if I
  saw it." They do not know it.
- *1:00 to 3:00.* The player walks the rows. Each post is a secret spot: a line like "Haddow.
  Notched to fourteen, then a man's height, then nothing: he went for a soldier." Some rows are
  long and full. Three posts stop in childhood. The player can tell the crew child about any of
  them (a dialogue branch per flag). Wrong ones get "No. That's not right," quietly, without
  failure.
- *3:00.* The right one is the post whose notches stop at the crew child's height. That has to
  be readable by eye, not by text: the crew child stands next to it and the top notch is at
  their crown. The player sees it before the dialogue says it.
- *3:30.* Cutscene: the crew child stands with their back to the post. Camera low, the lighthouse
  behind. A single line, then they lift off and go, and the post stays. The flag set here can
  change how that child acts when the player meets the crew later.

**The ward's post** is found any time, earlier, as a secret at the seaward edge: one line ("No
family mark. Notched every year. The last is this summer's.") and the ward reward. Back at the
fort, one character has a new branch if the flag is set; they deny it.

**The constraint, tested.** The draw asked for a place made only from systems the game already
has. The prototype (`experiments/post-field/`) built a marsh region in the unchanged schema and
mapped its floor with the real terrain code [verified: probe output, local run 2026-12-06]:

- 12% water, 16% mud, 71% grass on the inner floor;
- water only inside the single round pond: no creeks are possible, and 111 sampled points
  outside the pond lie below the water level as dry, mud-coloured hollows;
- the region's rim always rises in a ring, so the place is a bowl.

So, under today's systems, the Post Field is a treeless glade with a round pond in it, not a
salt marsh [agent-judgment: read from the map, no frame rendered]. A salt marsh is flatness to the
horizon, creeks that branch and fill, and the sea in sight; none of those exist. The posts, the
reading, the crew child and the ward's post all work with existing systems; the *place* does not.

**What it would need.** A water system that can draw more than one body (creeks as polylines,
not a circle), ground colouring for mud and salt-crusted grass, a rim that can open to the sea,
and, for the custom to make sense, a tide: the posts stand at the line of the highest spring
tide, so the player should see the water reach the foot of the oldest posts at least once.

## Verdict

**Parked.** The heart of it (posts notched with children's heights; a foundling's post kept in
secret; a crew child who has stopped growing finding the post that fits them) is the strongest
thing in this pass and could be built with existing systems. But the draw was a *place*, and the
probe shows the place cannot be made with what exists: it would be a glade with a pond and some
stones, which would cheapen the scene. Take it up when the coast gets a water system that draws
creeks and a tide; the crew-child scene also needs the Becalmed's crew to exist. If the fort's
opening is written first, the teasing about having no post belongs there, so the payoff is
earned.

A note on the draw: the first draw of this pass was run with the wrong `--worker` value (a role
name, not a login) and was discarded unused; this dream uses the single draw under the correct
login, taken as dealt.

### Every candidate dreamt

1. **The Post Field** (probed above). Parked.
2. **The tower's shadow points home**: at dusk a carried lamp casts the ruined tower's shadow
   along the one safe causeway through the creeks. Dropped: needs creeks (impossible now, per the
   probe), and it leans on a lamp-reveal like the earlier lying-down-city dream.
3. **The samphire picker**: a fort kitchen hand out on the marsh who talks only of home. Dropped:
   an errand and a person, not a place; better as a line inside the Post Field.
4. **The fort's salt pans**: the salt in every meal at home is raked here. Dropped: needs items
   to carry, which do not exist beyond the lantern.
5. **The lighthouse you cannot reach**: the fort lit across the marsh while every path winds
   away from it. Dropped: the bowl rim hides the horizon and a single pond cannot make the
   winding creeks.
6. **The fog line**: the marsh edge where the fog comes in and children were taken. Dropped: fog
   is not a play system, and it overlaps the Becalmed's own entrance.
7. **Left-field: the boat graveyard**: the fort's old boats rotting in the mud, each named for a
   household, one to sleep in. Dropped: needs hull meshes; landmark kinds are fixed.
8. **Left-field: mud that keeps footprints**: the player finds their own small footprints from
   years ago, set hard in a dried pan. Dropped: no footprint or decal system; also a tall claim
   for mud.
9. **Left-field: sea-lavender briars**: the marsh plants bloom at dusk and fight. Dropped: combat
   pulls against homesickness; the briar is the retired glade's creature.
10. **Left-field: the slack-water mirror**: at slack water the pool shows the fort upside down,
    and only there can you see your home whole. Dropped: no reflections in the renderer; new
    system.
11. **The captain's birthplace**: a tumbled cottage in the saltings the ageless captain visits on
    fog nights. Dropped: too close to Pan's return to a barred nursery (`design/PRIOR_ART.md`),
    and it centres the captain rather than the player.
12. **The drying lines**: the fort's washing pegged out across the marsh, a sheet for each
    person in the household. Dropped: no cloth; charming set dressing, not a place.
13. **The dyke walk**: walk the whole seawall circuit at evening while the fort's bell carries.
    Dropped: the region rim could serve as the dyke, but there is nothing to do or feel beyond
    the view, and the view is what the system cannot give.
