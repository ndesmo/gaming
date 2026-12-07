---
name: concept
description: How to make concept images for the studio's own reference, locally and unattended - FLUX.1 [schnell] through the installed ComfyUI, run only by python tools/concept.py from a committed prompt file; images stay in .captures/concept/ and are never committed, attached to GitHub or shipped. What gets committed is the prompt and the written sheet decided from the images. Used by the maker before a /model character or large prop, by the director for character and place sheets, and by the dreamer (one set per dream); the critic reads the prompts and opens the images.
---

# /concept: pictures to decide from, never to ship

Follow `/studio`. The case behind this skill is `staffing/2026-12-05-change-concept-sdxl.md`. The
art bar is `design/ART_DIRECTION.md`; the originality rules are `design/PRIOR_ART.md`.

## Tools

- `python tools/concept.py --check` says whether ComfyUI and the four model files are installed.
  Missing? Then this step is blocked on the owner: say so and go on without images. Never
  download, install or swap a model, and never start ComfyUI any other way.
- `python tools/concept.py tools/concept/prompts/<name>.json` makes one image per seed into
  `.captures/concept/<name>/` with a `manifest.json`, and prints a `CONCEPT-REPORT` line. One
  generation runs at a time on the machine (about 20-40 s an image, plus ~20 s to start). If it
  says another is running, wait for your next pass or go on without.

## Make a set

1. **Write the prompt file** `tools/concept/prompts/<name>.json`:
   `{"name", "prompt", "seeds" (1-8), "width", "height" (multiples of 64, 512-1344)}`. Copy
   `example-child.json`. Plain light background, full body, front view for people.
2. **Say the proportions outright.** FLUX draws ordinary cartoon figures: it ignores "toy-like".
   Write "head a third of total height, oversized hands, short sturdy legs" and expect it to
   under-deliver anyway (the example's head comes out about a quarter).
3. **Never name** another work, its people or places, an artist, a studio or "in the style of".
   The tool refuses the obvious names; the critic reads every prompt for the rest.
4. **Run it and look at every image yourself.**
5. **Decide in words.** What is committed is the prompt file and a written sheet: for a character,
   `design/characters/<name>.md`; for a place, the region's design file. The sheet gives
   proportions (head to body height, hand size), the silhouette that names the job, costume
   pieces and palette slots from `src/render/palette.ts`. Name the image chosen
   (`.captures/concept/<name>/<file>`) and why; take silhouette, costume and proportion ideas,
   never the rendering style or colours.

## What never happens

- No image is committed, attached to a PR or issue, uploaded anywhere, or put in the game.
  (FLUX.1 [schnell] is Apache 2.0, so this is the owner's choice, not a licence limit; changing
  it is an owner decision with registry entries.)
- No other model: only the four files `tools/concept.py` allows. FLUX.1 [dev] is never allowed.
- No prompt aimed at a real person.

## By role

- **Maker:** before a `/model` script for a person or large prop, make a small set (2-4 seeds),
  pick one, write or update its sheet, and build the script to the sheet. The PR names the prompt
  file and the chosen image.
- **Director:** for character and place work (#34), make options and write the sheets the maker
  builds from. The owner accepts sheets into canon.
- **Dreamer:** at most one set per dream, to picture a place or mood while probing it.

## For the critic

For any PR that adds or names a prompt file: read the prompt against `design/PRIOR_ART.md`, run
`python tools/concept.py <file>` if this machine has it (`--check`), and open the images. Judge
the *sheet and the built model* against `design/ART_DIRECTION.md`, not the picture: a model that
copies the image's cartoon proportions instead of the sheet's is a finding. A committed image is
a BLOCKER.
