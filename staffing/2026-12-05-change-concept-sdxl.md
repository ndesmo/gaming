# Role change: maker, dreamer and director

**Kind:** change · **Proposed by:** owner (written with Claude) · **Date:** 2026-12-05 · **Review by:** 2026-12-19 · **Outcome:** pending

## Gap

Nobody draws a character or a place before it is built. Characters go straight from a paragraph
to code or a Blender script, and their shape is first judged in the game view, where every
misread costs a critic round. The character focus (#32, then #33, #34 and #149) is about to make
seven people this way.

## Evidence

- [observed] On #49, the keeper's redesign, three of six critic verdicts blocked on shapes that
  read wrong in the game view: a cap read as hair, a peak as cat ears, a hood as a witch hat.
  Each was found only after building, and none could have been checked against a picture of the
  intended look, because none existed.
- [observed] On #157, the player on the shared rig, the critic blocked on looks: "a faceless,
  small-headed, adult-proportioned test dummy", "off the people bible". Again, no target image to
  build towards.
- [verified] #34, the character design sheets, accepts "simple 2D silhouette sheets" before the
  pipeline exists. It has been approved since 2026-12-04 and never claimed. No skill tells any
  role how to make a 2D image: `grep -rli "concept\|sdxl\|image gen" .claude/skills` finds
  nothing.
- [verified] The studio machine can run an image model locally: `nvidia-smi` reports an NVIDIA
  GeForce RTX 4060 Laptop GPU with 8188 MiB, enough for SDXL at 1024×1024 in half precision. No
  agent uses the GPU (playtests render on the CPU), so nothing competes for it.
- [human] The owner, 2026-12-05: "Should we have a role for artist that generates art with
  local sdxl to inspire character and settings etc in blender".

## Smaller alternatives considered

- **A new artist role (a hire).** A role brings its own cadence and budget. Concept work is not
  continuous: it is a step before specific units (a character, a place, a dream). Talent's
  look-ahead (#153) and its scorecard would show if concept work later queues up unclaimed, and
  that would be the evidence for a hire.
- **No images; describe the look in words.** That is what happens now, and #49 and #157 show the
  cost.
- **A hosted image service.** It costs money per image, and its terms vary by plan. A local model
  costs nothing per image and sends nothing off the machine.

## The proposal

**Roles:** maker, dreamer and director (one shared craft skill, not a new role).

**Change:** a new craft skill, `/concept`, like `/model`:

1. **Run it only through `python tools/concept.py <prompt-file.json> [out_dir]`.** It runs the
   **SDXL 1.0 base model** locally (diffusers), windowless, from a committed prompt file under
   `tools/concept/prompts/`: the prompt, the negative prompt, the seed, the size and the steps.
   It writes images and a manifest to `.captures/concept/<name>/` (git-ignored). It refuses any
   model other than the configured local base checkpoint, and it makes no network request at
   generation time.
2. **No community checkpoints, LoRAs or embeddings** unless the owner adds one by name, with its
   licence, to the allow-list (#13). Many are non-commercial, or trained on artists who did not
   agree to it.
3. **Prompts never name an artist, a studio, a game or a character from another work**
   (`design/PRIOR_ART.md`). `tools/concept.py` checks prompt files against a deny-list, and the
   critic reads every prompt file.
4. **Images stay on the studio machine.** They are reference for the studio's own roles, never
   committed, never attached to GitHub, and never shipped in the game. What is committed is the
   prompt file and what was decided from the images: a written character or place sheet in
   `design/` (proportions, silhouette, costume, palette slots), which the model script then builds
   to. The critic, which runs on the same machine, opens the images in `.captures/concept/`.
   Reason: SDXL's licence (CreativeML Open RAIL++-M, 2023-07-26) grants broad rights and says the
   licensor "claims no rights in the Output", but the model card says "intended for research
   purposes only". Until the owner settles that, nothing generated is redistributed.
5. **How each role uses it:**
   - **Maker:** before a `/model` script for a person or a large prop, generate a small sheet of
     candidates (front view, plain background). Pick one and write down why. The PR links the
     prompt file and names the chosen image.
   - **Director:** for #34 and new places, generate options and write the sheets the maker builds
     from. The owner accepts sheets into canon.
   - **Dreamer:** at most one image set per dream, to picture a place or mood while probing it.
6. **Style warning:** SDXL will not produce the carved-toy look on its own, and its images read
   as AI-generated. Use them for silhouette, costume, proportion and palette ideas, never as a
   style to copy. Colours in the game still come only from `src/render/palette.ts`.

**Stops doing:** nothing.

## Cost

No change to any budget, model or cadence. Generation is local and free, about 10–30 s an
image. Agent spend rises slightly while roles read and pick images: an estimated $0.5–2 a day
across the maker and director during the character focus.

**One owner action:** install the image tooling and the model once. Install `torch` with CUDA and
`diffusers` in a dedicated virtual environment, and download the SDXL 1.0 base model (about 7 GB)
from Hugging Face, accepting its licence there. Then set `SDXL_MODEL` to the local folder. Agents
never download models.

## Risks

- **Licence ambiguity.** This is handled by keeping images off GitHub (point 4). If the owner
  later confirms that SDXL outputs may be redistributed, a separate decision may allow committing
  chosen concept images with a registry entry.
- **Copying.** Base-model images can echo existing works. The prompt deny-list, the critic
  reading the prompts, and "reference, never shipped" all limit this. Shapes are always rebuilt
  by hand in a script.
- **An AI-looking game.** The images are a step before building, not part of the game. The critic
  keeps judging the game view against `design/ART_DIRECTION.md`.
- **Permissions.** `python tools/concept.py` is already allowed (`python tools/*`). No permission
  beyond the existing roles' is granted, and `.claude/settings.json` is unchanged.
- **Machine load.** On the 8 GB laptop GPU, generation is a burst of seconds. The wrapper runs one
  image at a time and refuses to start if another generation is running.

## How it would be built

- `.claude/skills/concept/SKILL.md`: the skill above.
- `tools/concept.py` and `tools/test_concept.py`: loading the prompt file, the prompt deny-list,
  the model allow-list (the base checkpoint only, from `SDXL_MODEL`), the one-at-a-time lock,
  the output folder and manifest, and refusing to run without the model. Tests stub the
  pipeline. An end-to-end test runs only where the model is installed.
- `tools/concept/prompts/example-child.json`: one example prompt.
- `.claude/skills/maker-loop/SKILL.md`, `director-loop`, `dreamer-loop`: one line each pointing
  to `/concept`. `critic-loop`: open the images and read the prompts for any PR that names a
  prompt file.
- `assets/README.md` and #13's allow-list: SDXL 1.0 base is allowed for local reference images
  only, never committed or shipped.
- `staffing/TEAM.md`: the maker's, director's and dreamer's rows add "concept images via
  `/concept` (local, never committed)".

## How we'll know it worked

By 2026-12-19:
- Every character `/model` PR in that time names a prompt file and a chosen concept, and a written
  sheet [verified: the PRs].
- Character PRs need fewer critic rounds on shape and looks than #49 (three blocking rounds) and
  #157. Target: at most one round on shape per character.
- #34 has at least three sheets written from concepts and accepted or rejected by the owner.
- No concept image is committed or attached to GitHub [verified: `git log --stat`, PR bodies].

If the roles rarely use it, or the images do not change the decisions, retire the skill.

## What the owner decides

Merge this PR to accept the case, or close it to reject it.
