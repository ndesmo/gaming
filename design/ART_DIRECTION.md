# Art direction

Status: working principles, tested only in the engine-proof glade. The fort and the sea will
test them properly.

## The look in one line

**Low-poly forms, painterly light.** Simple, strongly silhouetted shapes, coloured mostly by
light, fog and vertex colour rather than detailed textures, in the spirit of late-1990s 3D games
seen through a modern renderer: soft shadows, tonemapping, atmospheric depth. Not a pastiche of
any one game's look.

Why: agents can keep it consistent for years (most of the look is light, palette and shape, all
in code); it is fast in a browser; and strong silhouettes make places memorable.

## Principles

1. **Silhouette first.** Every landmark is recognisable as a black shape against the sky. Test:
   the capture with lighting off still reads.
2. **Light tells the time and the mood.** Each place has a key time of day and a palette
   (`src/render/palette.ts`); fog colour and sky are part of the palette.
3. **Big, medium, small.** Every view has one big shape, a few medium ones and many small ones;
   no evenly scattered clutter.
4. **Warm inside, cold outside.** Interiors and lamps warm; sea, fog and night cool.
5. **Dark but whimsical.** Slightly exaggerated proportions (big heads and hands on people,
   leaning towers, crooked roofs); threat comes from scale and darkness, not gore.
6. **No textures that fight the shapes.** Vertex colour and gradients first; textures only
   where they add information (stone courses, planks, sails), CC0 sources only.

## Palettes

The glade's dawn palette is in `src/render/palette.ts`. *Planned:* the fort at morning (slate,
lichen, whitewash, rust, a hard sea-blue), the sea in fog (pearl, bone, a single warm light),
the Becalmed (over-saturated, nursery colours a shade too bright).

## People

Proportioned like carved toys: large heads and hands, simple faces that read at a distance,
costume silhouettes that say what someone does (cook's apron, harbour-mistress's oilskin,
master-at-arms's gambeson). Animation is snappy with strong anticipation (it is how telegraphs
read).

## Interface

Serif type for words in the world (dialogue, names, cards); minimal HUD (the health shield, a prompt,
the lock-on reticle). No colour-only cues: every state also has shape or text. Text size is an
option. Dialogue boxes are parchment-dark with light text, never full-screen.

## Reference practice

Agents compare captures before and after every visual change (`npm run capture`), and the
critic judges from frames, not descriptions. Reference images from other games are used to
study principles (composition, value structure), never traced or matched.
