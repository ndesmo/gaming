# Role change: maker

**Kind:** change · **Proposed by:** owner (written with Claude) · **Date:** 2026-12-05 · **Review by:** 2026-12-08 · **Outcome:** pending

## Gap

The focus is now characters and models (#32, then #33 and #34). The maker can only make models by
stacking three.js primitives in code. Nothing tells it how to author, repaint, reduce, rig or
export a mesh, and until today no 3D tool was installed for it to use.

## Evidence

- [verified] The focus moved to #32 (owner, 2026-12-05). Its acceptance criteria, and those of
  #33 which depends on it, need work that code primitives cannot do: import the shared rig and its
  clips as glTF, skin authored low-poly parts to the rig ("made in code or Blender"), keep a
  triangle budget, and produce turntable and silhouette captures.
- [verified] #32, #33, #34 and #35 have been approved since 2026-12-04, and none has ever been
  claimed. #35, the request for base body meshes (`needs-human`), has had no comment at all.
- [verified] No skill in `.claude/skills/` mentions Blender or any mesh pipeline. `grep -rli blender
  .claude/skills` finds nothing. The only match in `tools/` is a test fixture.
- [observed] On #49 (the keeper's redesign), three of six critic verdicts blocked on how the
  figure's shapes read: a cap that read as hair, a peak that read as cat ears, a hood that read
  as a witch hat. These are the failures of shaping a figure blind in code, without seeing it
  from all sides while modelling.
- [verified] `staffing/TEAM.md`, "Known gaps": "No specialist owns art direction, writing or
  audio; the maker builds all of them."
- [verified] Blender 5.3.0 is now installed on the studio machine (owner, 2026-12-05) and runs
  without a window: `blender --background --factory-startup --python-expr ...` printed
  `5.3.0` and its Python version. It is not on `PATH`.

## Smaller alternatives considered

- **Keep modelling in code.** That is how the keeper was made, and #49 shows the cost: one
  critic round for each misread shape. It also cannot skin to a skeleton or import the rig's
  clips.
- **Only the owner's Blender MCP.** The owner and Claude can now shape models together in a live
  Blender window. That suits work the owner wants a hand in, but it needs the window open, so no
  unattended pass can use it.
- **A dedicated modeller role (a hire).** This is larger, and there is no evidence yet that
  modelling volume would starve the maker's other work. If the first character PRs show that,
  it becomes a job req with real data. This case is the step before it.

## The proposal

**Role:** maker.

**Change:** a new craft skill, `/model`, used by the maker for `art` work on meshes, rigs and
animation, and read by the critic when it reviews that work. It works the way `/playtest` does
for play. The maker's art discipline note gains one line: "Meshes, rigs and animation: follow
`/model`."

What `/model` says:

1. **Run Blender only through `python tools/blender.py <script> [args]`.** The wrapper finds
   Blender: `$BLENDER`, then the usual install paths, else a clear error. It always runs
   `--background --factory-startup`, so no add-ons load, including the owner's MCP add-on and
   its network features. It passes the script and arguments through and returns Blender's exit
   code.
2. **Every mesh is made by a script committed under `tools/blender/`, never by hand.** The
   script takes its inputs, which are registered assets or nothing, and writes its outputs. Anyone
   can re-run it, and the critic reads it like code.
3. **The pipeline** a script follows: import a source (a registered CC0 model, or primitives
   built in the script) → recolour to vertex colours from `src/render/palette.ts` (no textures)
   → reduce to the triangle budget → bind to the shared rig when there is one → export GLB to
   `assets/`, with its `registry.json` entry made in the same PR.
4. **Evidence:** the same script renders a turntable (front, side, back, three-quarter) and a
   black silhouette sheet to `.captures/`, for the PR body and the critic. The in-game capture
   (`npm run capture`) is still the final test.
5. **No network inside Blender.** Sources are downloaded and registered first, under the asset
   rules (`assets/README.md`: CC0 or CC BY with proof; never Mixamo, Hunyuan3D or ripped assets).
   Blender's paid generators are never used.

**Stops doing:** building characters from three.js primitives in `src/render/figures.ts` once
the shared rig lands. Props may still be built in code where that is simpler.

## Cost

No new budget, model or cadence. Art passes will take longer, and each Blender run takes
seconds, within the maker's $30 daily cap. Estimate: +$1–3 a day while the character focus lasts.

## Risks

- **Blender runs arbitrary Python.** So do `python tools/*` and `node tools/*`, which the maker
  already runs. `--factory-startup` keeps add-ons, and their network code, out. No permission
  beyond the existing roles' is granted, and `.claude/settings.json` is unchanged, because the
  wrapper is a `python tools/` command.
- **CI has no Blender.** CI only validates the exported GLB (`check_assets.py`, size limits,
  loading in the playtests). Scripts are re-run locally. A script that only runs on one machine
  is a finding.
- **Style drift** from imported packs. Repainting from the palette and the silhouette sheet are
  there to stop it. The critic judges it against `design/ART_DIRECTION.md`.

## How it would be built

- `.claude/skills/model/SKILL.md`: the craft skill above.
- `.claude/skills/maker-loop/SKILL.md`: one line in the art discipline note.
- `.claude/skills/critic-loop/SKILL.md` (or `critique`): for mesh PRs, read the script, judge the
  turntable and silhouette sheets, and re-run the script if the machine has Blender.
- `tools/blender.py` and `tools/test_blender.py`: finding Blender, the fixed flags, and a clear
  error when it is missing. Tests use a stub executable.
- `tools/blender/`: one example script that builds a primitive figure, exports it, and renders a
  turntable and silhouette (an end-to-end check).
- `staffing/TEAM.md`: the maker's "Produces" column adds "meshes and rigs via `/model`".

## How we'll know it worked

By the review date:
- #32's first PR lands with the rig and clips registered, produced through `tools/blender.py`,
  with turntable evidence.
- At least one character or body mesh reaches the game through a committed script. Its PR needs
  at most two critic rounds on shape reads, against three on #49.
- #35 is either answered by a person, or reworked to build on a registered CC0 base the pipeline
  can process.

If modelling work starts crowding out the maker's other approved work (unclaimed non-art issues
older than 72 hours while art PRs churn), revisit this as a job req for a modeller.

## What the owner decides

Merge this PR to accept the case, or close it to reject it.
