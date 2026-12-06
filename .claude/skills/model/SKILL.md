---
name: model
description: How to make meshes, characters and rigs for the game with Blender, unattended - every model is a committed script run windowless through python tools/blender.py, recoloured from the game's palette, kept to a triangle budget, exported as GLB with a registry entry, and shown to the critic as a turntable and a silhouette sheet. Used by the maker for art work on meshes, rigs and animation, and by the critic when it reviews that work.
---

# /model: models are scripts

Follow `/studio`. The art bar is `design/ART_DIRECTION.md` (People: carved-toy proportions, large
heads and hands, simple faces, costume silhouettes that say what someone does). Colours come only
from `src/render/palette.ts`.

## Tools

- `python tools/blender.py tools/blender/<script>.py [args]` is the **only** way to run Blender.
  It finds Blender itself (`python tools/blender.py --where`) and always runs it windowless with
  factory settings, so no add-on loads. It runs only scripts under `tools/blender/`. Never start
  Blender any other way, never pass it `--python-expr`, and never open a window.
- `tools/blender/_studio.py` holds the shared helpers: `palette()`, `paint()`, `join()`,
  `triangles()`, `export_glb()`, `evidence()` (turntable and silhouette sheets) and `report()`.
- `tools/blender/example_figure.py` is the working pattern: a toy-proportioned child from
  primitives, exported, with its sheets. Copy its shape for a new script.
- No Blender on this machine (`--where` says so)? Then the unit is blocked on it. Say so on the
  issue and take other work; never fall back to hand-placing three.js primitives for a character.

## Make a model

1. **Write the script**, `tools/blender/<thing>.py`. It takes its inputs and writes its outputs;
   nothing is done by hand. Inputs are either primitives built in the script or a file that is
   already registered in `assets/registry.json`.
2. **Sources.** Download and register a source before any script uses it (`assets/README.md`):
   CC0 or CC BY with proof, recorded in `registry.json` in the same PR. Never Mixamo files,
   meshes from Hunyuan3D, ripped game assets, or anything whose licence you cannot link. Blender
   gets no network: no downloads, add-ons or generators inside a script.
3. **Shape** to the art direction: say in the PR which proportions you chose and why (head
   height against body height, hand size). Big head and hands, a silhouette that names the job.
4. **Colour** with `paint()` from palette names only. No textures and no new hex values; a colour
   the palette lacks is a palette change in `src/render/palette.ts`, made deliberately.
5. **Budget.** A person is at most 3,000 triangles (hands separate, at most 300 each), a prop at
   most 800. Print the count with `report()`. Reduce imported meshes (Decimate, or remodel) until
   they fit.
6. **Rig** characters to the shared skeleton (`assets/models/ual/`, #32): keep bone names, parent
   with weights, and check the idle, walk, attack and roll clips in the sheets: nothing tears or
   clips through.
7. **Export** to `assets/models/<group>/<thing>.glb` with `export_glb()` (the vertex colours go
   out as `COLOR_0`), and add its registry entry: `source` is the script's path, `licence` that of
   its inputs, `notes` naming the inputs. `python tools/check_assets.py` passes.
8. **Evidence.** `evidence()` writes `<name>-turntable.png` (front, three-quarter, side, back) and
   `<name>-silhouette.png` into `.captures/blender/<name>/`. **Look at both yourself.** Attach
   them to the PR, and add the in-game view (`npm run capture`), which is the final test. The
   silhouette must say what the character is with no colour at all.

## The PR

Body: the script, the `STUDIO-REPORT` line (triangles, size, height), the two sheets and the
in-game capture, each labelled (`/studio`). Re-running the script must reproduce the GLB; if it
does not, say why.

## For the critic

Read the script like code. Open both sheets and the in-game capture, and judge them against
`design/ART_DIRECTION.md` (People) and the characters already in the game. If this machine has
Blender, re-run the script into a temporary folder and compare the triangle count and sheets. A
model that only its author's machine can rebuild is a finding. Shape problems found only in the
game view (a hood that reads as hair) are the usual blockers; name the view and the shape.
