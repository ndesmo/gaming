# Role change: maker, dreamer and director

**Kind:** change · **Proposed by:** owner (written with Claude) · **Date:** 2026-12-05 · **Review by:** 2026-12-09 · **Outcome:** pending

> **Amended 2026-12-05 by the owner, before implementation:** the model is **FLUX.1 [schnell]**
> (Apache 2.0), run through the ComfyUI already installed on the studio machine, not SDXL 1.0
> with diffusers. Measured on the machine, it follows prompts far better and fits the 8 GB GPU
> (see Evidence). The file keeps its name so existing links still work.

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
- [observed] A test on the studio machine, 2026-12-05, used one prompt (a cook from the fort,
  carved-toy proportions, plain background) in ComfyUI run without a window.
  - SD 1.5 at 512 px: 4 s an image. It drew two generic modern chefs with white chef's hats
    and stray cookware, ignoring the setting, the single figure and the background.
  - FLUX.1 [schnell], compressed to Q4_K_S GGUF, at 1024 px: 27 s an image once loaded (44 s
    for the first, after an 18 s server start), with no out-of-memory error on the 8 GB GPU. It
    drew one full-body cook in period apron and tunic on a plain background, with a clean
    silhouette. Two seeds gave two distinct designs.
  - Both missed the carved-toy proportions. The prompt pattern must state them outright.
- [verified] FLUX.1 [schnell]'s model card: "Released under the `apache-2.0` licence, the model
  can be used for personal, scientific, and commercial purposes." The GGUF conversion
  (city96/FLUX.1-schnell-gguf) and the text encoders (comfyanonymous/flux_text_encoders) are
  Apache 2.0 too.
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

1. **Run it only through `python tools/concept.py <prompt-file.json> [out_dir]`.** It runs
   **FLUX.1 [schnell]** locally from a committed prompt file under `tools/concept/prompts/`
   (the prompt, the seed or seeds, the size; 4 steps, cfg 1). It starts the installed ComfyUI's
   own `main.py` from ComfyUI's existing Python environment, windowless, bound to `127.0.0.1` on
   a free port. Only the `gguf` loader add-on is loaded (`--disable-all-custom-nodes
   --whitelist-custom-nodes gguf`), the web front end is replaced by an empty folder, and output
   goes to `.captures/concept/<name>/` (git-ignored) with a manifest. It sends ComfyUI a
   committed API workflow, waits, and stops the server. The desktop app need not be open. Paths
   come from `COMFYUI_DIR` (default `~/Documents/ComfyUI2`) and `COMFYUI_APP` (the desktop
   install's `resources/ComfyUI`). It makes no network request beyond localhost.
2. **Only these model files**, by name, in ComfyUI's model folders:
   `unet/flux1-schnell-Q4_K_S.gguf`, `clip/t5xxl_fp8_e4m3fn.safetensors`,
   `clip/clip_l.safetensors` and `vae/ae.safetensors`. Everything else present (SD 1.5,
   Realistic Vision, community LoRAs, video models) is refused. FLUX.1 [dev] is never allowed:
   its licence is non-commercial. Another model is added only by the owner, by name, with its
   licence, to the allow-list (#13).
3. **Prompts never name an artist, a studio, a game or a character from another work**
   (`design/PRIOR_ART.md`). `tools/concept.py` checks prompt files against a deny-list, and the
   critic reads every prompt file.
4. **Images stay on the studio machine.** They are reference for the studio's own roles, never
   committed, never attached to GitHub, and never shipped in the game. What is committed is the
   prompt file and what was decided from the images: a written character or place sheet in
   `design/` (proportions, silhouette, costume, palette slots), which the model script then builds
   to. The critic, which runs on the same machine, opens the images in `.captures/concept/`.
   FLUX.1 [schnell]'s Apache 2.0 licence would allow committing images. Keeping them local is a
   choice, not a licence limit: it keeps the repository small and keeps generated pictures out
   of the public project. Committing chosen concept images, with registry entries, is a separate
   owner decision.
5. **How each role uses it:**
   - **Maker:** before a `/model` script for a person or a large prop, generate a small sheet of
     candidates (front view, plain background). Pick one and write down why. The PR links the
     prompt file and names the chosen image.
   - **Director:** for #34 and new places, generate options and write the sheets the maker builds
     from. The owner accepts sheets into canon.
   - **Dreamer:** at most one image set per dream, to picture a place or mood while probing it.
6. **Style warning:** FLUX will not produce the carved-toy look on its own (the test drew ordinary
   cartoon adults), and its images read as AI-generated. Prompts state proportions outright
   ("head a third of total height, oversized hands"). Use them for silhouette, costume, proportion and palette ideas, never as a
   style to copy. Colours in the game still come only from `src/render/palette.ts`.

**Stops doing:** nothing.

## Cost

No change to any budget, model or cadence. Generation is local and free: about 27 s an image at
1024 px, plus about 18 s to start the server. Agent spend rises slightly while roles read and pick images: an estimated $0.5–2 a day
across the maker and director during the character focus.

**Owner action: done on 2026-12-05.** The four model files above (12.3 GB) are installed in
ComfyUI's model folders. The VAE came from the gated FLUX.1 [schnell] page after the owner
accepted its terms. ComfyUI's environment already had torch with CUDA. Nothing else was
installed. Agents never download models. About 14 GB of disk remains free on C:.

## Risks

- **Licence.** Apache 2.0 throughout. The FLUX.1 [schnell] model card's out-of-scope uses
  (illegal content, harassment and similar) apply, and the prompt rules cover them.
- **Disk.** C: has about 14 GB free. The wrapper keeps no image cache beyond `.captures/` and
  refuses to start below 2 GB free.
- **Copying.** Base-model images can echo existing works. The prompt deny-list, the critic
  reading the prompts, and "reference, never shipped" all limit this. Shapes are always rebuilt
  by hand in a script.
- **An AI-looking game.** The images are a step before building, not part of the game. The critic
  keeps judging the game view against `design/ART_DIRECTION.md`.
- **Permissions.** `python tools/concept.py` is already allowed (`python tools/*`). No permission
  beyond the existing roles' is granted, and `.claude/settings.json` is unchanged.
- **Machine load.** On the 8 GB laptop GPU, a generation takes about half a minute. The wrapper runs one
  image at a time and refuses to start if another generation is running.

## How it would be built

- `.claude/skills/concept/SKILL.md`: the skill above.
- `tools/concept.py` and `tools/test_concept.py`: loading the prompt file, the prompt deny-list,
  the model allow-list (the four files above), the one-at-a-time lock, the server's flags,
  the workflow, the output folder and manifest, and refusing to run without the files. Tests
  stub ComfyUI's HTTP API. An end-to-end test runs only where ComfyUI and the files are installed.
- `tools/concept/flux-schnell.workflow.json`: the API workflow (GGUF loader, dual CLIP loader,
  VAE loader, sampler, decode, save).
- `tools/concept/prompts/example-child.json`: one example prompt.
- `.claude/skills/maker-loop/SKILL.md`, `director-loop`, `dreamer-loop`: one line each pointing
  to `/concept`. `critic-loop`: open the images and read the prompts for any PR that names a
  prompt file.
- `assets/README.md` and #13's allow-list: FLUX.1 [schnell] (Apache 2.0) is allowed for local
  reference images, not committed (until the owner decides otherwise) and never shipped.
  FLUX.1 [dev] is denied.
- `staffing/TEAM.md`: the maker's, director's and dreamer's rows add "concept images via
  `/concept` (local, never committed)".

## How we'll know it worked

By the review date:
- Every character `/model` PR in that time names a prompt file and a chosen concept, and a written
  sheet [verified: the PRs].
- Character PRs need fewer critic rounds on shape and looks than #49 (three blocking rounds) and
  #157. Target: at most one round on shape per character.
- #34 has at least three sheets written from concepts and accepted or rejected by the owner.
- No concept image is committed or attached to GitHub [verified: `git log --stat`, PR bodies].

If the roles rarely use it, or the images do not change the decisions, retire the skill.

## What the owner decides

Merge this PR to accept the case, or close it to reject it.
