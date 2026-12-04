# What the best AI-built games do, and what we should copy

Research date: 2026-12-04. Scope: games built mostly by coding agents or LLM pipelines (2024–2026),
the open harnesses and skill packs behind them, how agents judge game quality, and the techniques
for a 3D browser action-adventure. **We copy techniques, not content.**

How to read this:

- Every claim has a source. **[unverified]** marks claims that rest on one secondary source, a
  vendor page, or a page we could not fully read. Star counts are what the GitHub page showed on
  the research date.
- Most coverage of "AI-made games" is secondary and promotional. Primary sources (repos, READMEs,
  the makers' own write-ups, papers) are preferred and marked as such.
- This complements [`../RESEARCH.md`](../RESEARCH.md), which already records what the studio took
  from the first round (deterministic `__game.step`, `__game.state()`, contact sheets, seeded
  fuzzing). Items already done are noted as "have" below so we do not re-adopt them.

---

## The 10 most valuable takeaways

| # | Takeaway | What to adopt | Where it goes |
|---|---|---|---|
| 1 | **Agents build tools first, then the game.** The 2026 Vibe Jam winner credits most of its speed to Claude Code building a level editor, road editor, cutscene editor and a sandbox tuning map with a live debug panel. Generating the whole city directly had failed (uncontrollable placement, detail degrading up close). [36kr] | A small in-browser **authoring layer** for regions (place/rotate/scale props, paint vertex colour, spline paths), writing the same JSON that `content/regions/*.json` already uses, plus a **feel sandbox** scene with live sliders for controller, camera and combat tuning that writes back to a constants file. Placement then stays data that agents can diff and critics can review. | harness, art pipeline |
| 2 | **Text state must agree with pixels, and the agent must actually look.** OpenAI's `develop-web-game` skill requires a `render_game_to_text()` JSON and a deterministic `advanceTime(ms)`, and states "treat the screenshots as the source of truth"; agents must open the screenshots, not just produce them, and must confirm the text state matches what is on screen. [openai-skill] | We have `state()` and `step()`. Add an explicit **state-vs-frame agreement check** to the `playtest` skill: after each scripted beat, the agent records what `state()` says is visible (enemy, prompt, door) and confirms it in the frame; mismatches are bugs (off-screen UI, invisible enemy, camera inside a wall). | skills (`playtest`, `critique`) |
| 3 | **Cheap pixel metrics catch "blank/washed-out/broken" frames before any model looks.** `threejs-game-skills` ships `inspect-threejs-canvas.mjs` reporting colour entropy, edge density, luminance contrast and render-budget rows per capture. [tgs] | Extend `tools/capture.mjs` to write per-view metrics (entropy, edge density, luminance histogram, % near-black/near-white, draw calls, triangles) to JSON next to the contact sheet, and flag large deltas vs. the base run. A drop in edge density at a view is a strong "something vanished" signal; a contrast collapse is the fog/tonemap regression signal. | harness, quality |
| 4 | **Vision models are decent glitch spotters and poor judges of subtle problems.** Frontier VLMs reach up to ~83% on image glitch detection but struggle with body configuration, intricate clipping and common-sense reasoning, and are much weaker at visual regression. [vgqa] [glitchbench] | Use VLM critique for **obvious** breakage and composition, and pair it with deterministic checks for the categories models miss: capsule-vs-mesh penetration tests, camera-inside-collider checks, limb/bone sanity on animated rigs. Do not let a VLM sign off on animation quality. | quality, harness |
| 5 | **Compare, don't score.** GPT-4V judged text-to-3D outputs in line with human preference when asked for **pairwise** comparisons against stated criteria, aggregated into Elo. [gpteval3d] | Have the critic judge **before/after pairs** of the same view (and current vs. a reference board) against named criteria from `QUALITY.md`, rather than asking for a 1–10 score. Keep a running Elo/ranking per view across PRs to see whether the look is actually improving. | skills (`critique`), quality |
| 6 | **The author's model favours its own work; humans beat automated reward.** LLM evaluators recognise and prefer their own generations [selfpref]. AAAWorld (51 authors, Nov 2026) found human player feedback beat self-improvement driven by automated reports for fixing playability and overall experience [aaaworld]. Generated ideas also converge: individually better, collectively more similar [doshi]. | Keep the critic independent (we do) and go further: critic prompts never include the author's PR text before the verdict on frames; run the critic on a **different model family or a fresh model where possible**; treat human playtest notes as the top evidence class for "fun"; add a **sameness check** (does this new place/enemy resemble one we already have? compare captures side by side). | quality, skills |
| 7 | **LLM agents can measure difficulty even when they play badly.** Agent performance correlated strongly with human-reported difficulty in Wordle and Slay the Spire. [difficulty] | Use the playtester's success rate, deaths, time-to-solve and retries per encounter/puzzle as a **relative difficulty curve** across the slice (not as a fun score). Flag spikes and flat stretches. | harness, quality |
| 8 | **More process documents did not make a better game.** Claude Code Game Studios measured its own "standard" rigor mode: 30 documents and 58 minutes before the first line of game code, and blind reviewers ranked that build last; "traceability, not a better game". [ccgs] | Keep the per-unit paperwork minimal; spend agent time on playable increments and evidence (frames, play), not on design docs. Audit our skills for steps that produce documents nobody reads. | skills, process |
| 9 | **Stylisation comes from a few passes done well.** The best-looking Three.js work uses one strong post pass (Kuwahara painterly; Sobel on depth+normals for ink lines), fog and a LUT, rather than many effects. [heckel-painterly] [heckel-moebius] [susurrus] [lutpass] | Add, in order: (a) **depth+normal Sobel outline pass** with slight hand-drawn wobble, tuned subtle; (b) **3D LUT colour grade per palette/time of day** (`LUTPass`, WebGL2 only); (c) optional **Kuwahara pass** at low quality cost for a painterly "far" look. Each behind the quality setting, each judged in before/after captures. | rendering |
| 10 | **Licences of generator tools are the hidden trap.** Hunyuan3D outputs may not be used or distributed in the EU, UK or South Korea [hunyuan-lic]; Meshy free output is owned by Meshy and offered as CC BY 4.0 with credit [meshy]; Tripo's own pages contradict each other [tripo]; ElevenLabs free output cannot be used commercially and requires credit [eleven]; Suno free output is Suno's and non-commercial [suno]. TRELLIS.2 is MIT (code and model) but needs a 24 GB NVIDIA GPU [trellis2]. Quaternius' Universal Animation Library 1 and 2 are CC0 [ual]. ZzFX procedural SFX is MIT [zzfx]. | Add a **tool allow/deny list** to `asset-request` and `check_assets.py`: deny Hunyuan3D outputs outright (our players are worldwide); allow TRELLIS.2 outputs (MIT) and Quaternius UAL (CC0) for animation; allow ZzFX-style code-generated SFX; require paid-plan proof for Suno/ElevenLabs/Tripo/Meshy, recorded in `assets/registry.json`. | art pipeline, quality |

Runner-up ideas worth a unit each: Celeste-style forgiveness (coyote time, jump buffer, corner
correction) applied to 3D [celeste]; hitstop that freezes **both** attacker and target [hitstop];
a spring-arm camera that sweeps a **shape**, not a ray [godot-spring]; "instant start" as a hard
budget, as the Vibe Jam rules demand [vibejam25] [vibejam26].

---

## 1. The most impressive AI-built games (2024–2026), and what made them good

### Jams and showcases

- **Vibe Coding Game Jam 2025** (organised by Pieter Levels): rules required at least 80% of the
  game to be written by AI, instantly playable on the web with **no logins, signups or loading
  screens**, Three.js recommended. 1,000+ entries. Winners: *The Great Taxi Assignment* (gold),
  *Vibeware* (silver), *Vector Tango* (bronze). [vibejam25] Entry counts conflict between sources
  (500+, 1,000+, 1,170). [jam-pieter] [ih-vibejam]
- **Cursor Vibe Jam 2026**: at least 90% AI-written code; free, web, no login; "No loading screens
  or heavy downloads. The game should start almost instantly"; judges included game developers
  (e.g. the director of *The Last Night*). [vibejam26] Reported 945 games and 242,000 players
  **[unverified: vendor guide]** [summer-guide]. Colyseus counted 48 entries using its multiplayer
  server and says multiplayer entries were more polished than in 2025, with more progression,
  persistence and full loops. [colyseus]
- **2026 gold winner, *A Game About Capybaras Delivering Food*** (Three.js, Claude Code). The most
  useful process write-up we found (Chinese-language interview, paraphrased) [36kr]; English
  coverage agrees on the main facts [macobserver] [wccftech]:
  - 2–3 Claude Code sessions in parallel, **each owning one module** to avoid edit conflicts;
    a **fresh session per feature**; one long-lived session for bug fixing.
  - ~27,000 lines, 188+ commits, almost all written by Claude; the human planned, prompted,
    playtested and decided.
  - **Claude built the tools**: level editor (terrain, material painting, prop transforms,
    automatic roads), road editor from a few control points (asphalt, sidewalks, lights, rails,
    markings), timeline cutscene editor, and a sandbox test map with a live debug panel for
    driving, drift, collisions, camera follow and boost. AI-generating the whole city directly
    failed.
  - Art: PS1-inspired low-res textures and limited palettes; GPT image models and Grok for
    concepts/textures; **Tripo** image-to-3D with front/back/side views supplied. Audio: Suno and
    ElevenLabs on free tiers **[licence concern: see §2.4]**.
  - No automated tests described; quality came from constant play and parameter tuning;
    **gameplay first in week one, visuals later**; physics deliberately made less realistic
    because that was more fun.
- **fly.pieter.com** (2025): browser MMO flight sim, made with Cursor and Three.js, reportedly
  first built in 30 minutes to 3 hours. Revenue claims ($50k–$87k/month at peak) are the
  creator's own and inconsistent even within one article. [404media] [devto-fly] Its lesson for us
  is distribution and instant start, not technique; one secondary blog claims revenue later fell
  to zero **[unverified]**. [devto-fly]
- **three-quake** (mrdoob, creator of Three.js): Quake's shareware episode ported to Three.js,
  README credits "port by @mrdoob with @claude"; GPL-2.0, 303 commits, includes a `tests` folder.
  [three-quake] A port shows that agents are strong when the **spec is an existing, exact
  reference** (here, the original engine's behaviour).
- **Rose & Blade** (Three.js + Rapier, AI-assisted code, graphics, sound and text): active
  ragdoll knights "with muscles pulling on a real body", blades that bite and stick, P2P
  encrypted multiplayer with no server, GPU-adaptive settings and FSR upscaling; human model from
  MakeHuman (CC0). [rose-blade] The tooling (Claude Code) is claimed only by a community list.
  [awesome-ai-games]
- Curated lists of AI-built games (community-maintained, quality varies): [awesome-ai-games]
  (151 stars) lists ~15 notable Three.js titles (Eyrie, FragByte, Undersphere, Formula Minus One
  on WebGPU, Halcyon, Kart Rush…) but **almost none publish source**.
- Counter-examples: *Codex Mortis*, a roguelite bullet hell advertised as "100% AI-made", drew a
  "milestone for slop" reaction in the press. [pcgamer-slop] [tweaktown] (Both pages could only be
  partly read.)

### What made the good ones good (pattern across sources)

1. **One strong hook, instantly playable.** Jam rules and judges reward a game understood in
   seconds with no loading screen. [vibejam26] [summer-guide]
2. **Human taste stayed in the loop.** Every credible write-up says the agent wrote the code but
   the human decided what was fun, playtested, and tuned. [36kr] [retro-dailydev]
3. **Tooling and tuning surfaces** (editors, debug panels, sandboxes) beat one-shot generation
   of content. [36kr]
4. **Constrained art styles** (PS1 low-res, locked palettes) hide generator weaknesses and keep
   things consistent. [36kr] [voidballs]
5. **Exact references** (ports, known genres) let agents excel. [three-quake]

---

## 2. Repos and harnesses: structure, testing, art, audio, animation, levels

### 2.1 How they structure agent work

- **Claude Code Game Studios** (Donchitos, MIT, 42.0k stars as shown): 49 agents in three tiers
  (directors, leads, specialists), 75 slash-command skills, 15 hooks, 14 path-scoped rules,
  62 templates; `CLAUDE.md` plus `project.yaml` as the single source of truth. Hooks validate
  commits (hard-coded values, TODO format, JSON validity). Stories that change what the player
  sees **need a screenshot in `production/qa/evidence/`** because "a passing test says nothing
  about a menu drawn off-screen". It **tests its own skills** (`/skill-test`, and
  `/skill-improve`, a "test-fix-retest loop; keeps or reverts on score change"). It honestly
  reports that heavier rigor produced the worst-ranked build in blind review. [ccgs]
- **threejs-game-skills** (majidmanzarpour, MIT, 3.4k stars): 10 skills routed by a
  `threejs-game-director`; gameplay, graphics, VFX, UI, debug/profiler, QA/release, and three
  generator skills (Tripo 3D, Gemini images, ElevenLabs audio) that **degrade to procedural
  assets when keys are missing and report the limitation**. Generated games ship
  `__THREE_GAME_TEST_HOOKS__`, a seeded RNG, Playwright smoke tests, visual-regression baselines
  and bot playtests; an evidence manifest checker validates that the declared capture set exists
  for a run ID (and says it replaces neither visual inspection nor gameplay tests). It also has a
  "visual scorecard" with **calibration anchors** and technical-art budgets, and VFX built on
  "five-beat choreography: anticipation, impact, aftermath". [tgs]
- **game-creator** (OpusGameLabs / PlayableIntelligence, MIT, 396 stars; skill listings show
  other star counts and owners, so the canonical repo is unclear **[unverified]**): orchestrator
  delegates all code writing to subagents; after every code-changing step a QA subagent runs five
  phases (build, runtime errors, **gameplay action replay with score/death checks**, architecture,
  **screenshot visual review** over Chrome DevTools Protocol); failures go to an autofix subagent,
  **max three attempts**. Games expose `render_game_to_text()`. Multi-session work keeps
  milestones, ADRs and `docs/STATE.md`. [game-creator] Note: music via Strudel forces
  AGPL-compatible licensing on the game.
- **OpenAI `develop-web-game` skill**: loop "implement → act → pause → observe → adjust"; one
  small goal per iteration; a provided Playwright client and an action-payload reference ("build
  action bursts … rather than guessing key names"); fix the first new console error before
  continuing; test every interaction as a cause → intermediate → outcome chain; reset state
  between scenarios; "change one variable at a time"; keep `progress.md` with the original prompt
  at the top and notes for the next agent. [openai-skill] (Licence of the openai/skills repo not
  verified.)
- **cloudai-x/threejs-skills** (MIT, 4.8k stars): 13 reference skills that give the agent current
  Three.js API knowledge (r186), including performance and an asset pipeline with gltf-transform
  (Draco, meshopt, KTX2). [cloudai-skills] Useful as reference, not as process.
- **VibeGame** (Hugging Face, MIT, 97 stars): a declarative, HTML-like engine on Three.js +
  Rapier + bitECS with an `llms.txt`. Its author's lessons: context fills fast and degrades
  output, the web stack is what models know best, high-level abstractions keep code lean, and
  "one-shot" vibe coding fails while treating it as a high-level language works. [vibegame-blog]
  [vibegame]
- **ThreeDog.js** (MIT, announced 2026-11-07, early development): an engine "designed
  specifically for AI coding agents" with hooks to control characters, advance time, take
  screenshots and inspect errors, plus CLI and MCP tooling. [threedog]
- Anthropic's own guidance names the failure we design against: "Claude said it was done and it
  wasn't quite, usually because it had no way to check its own work." [cc-best]

**What we already have that matches the best of these:** independent critic, deterministic
stepping, text state, contact sheets, fuzzing, role loops. **What we lack:** skill self-tests
(CCGS), an evidence-manifest check per PR (tgs), a capped autofix loop (game-creator), action
payload references for the playtester (openai-skill), pixel metrics (tgs).

### 2.2 How they test

| Technique | Who does it | Our status |
|---|---|---|
| Deterministic time stepping (`advanceTime`/`step`) | openai-skill, tgs, ThreeDog | have |
| Game state as text/JSON | openai-skill, game-creator | have; add agreement check vs. frame |
| Playwright smoke + console-error gate | openai-skill, tgs | partly; make "first new console error blocks" explicit |
| Screenshot review that the agent must open | openai-skill, game-creator, CCGS evidence rule | have (critic); enforce in maker |
| Visual-regression baselines | tgs | no; pixel baselines are brittle under SwiftShader — prefer metrics + pairwise VLM |
| Canvas pixel metrics (entropy, edges, contrast) | tgs | **adopt** |
| Bot playtests / action replay with score/death checks | tgs, game-creator | have (playtest specs); add per-encounter difficulty stats |
| Evidence manifest per run | tgs, CCGS | **adopt** (CI check that the PR's declared captures exist) |
| Skill self-tests | CCGS | **adopt** for our loop skills (lint descriptions, dry-run) |
| Seeded fuzzing | (ours) | have |

For pixel tests under headless Chromium: wait for an app-level "scene ready" signal, pin the
ANGLE/SwiftShader flags and the container image, generate baselines in the same environment, and
only loosen thresholds after removing nondeterminism. [argos] [microlink] Disabling CSS
animations does not control a WebGL loop. [freedom251 — low-quality source, **unverified**]

### 2.3 Art

- **Procedural first, generators optional**: tgs falls back to procedural assets; game-creator
  templates draw procedurally; Void Balls locks a 7-colour palette for all generated sprites.
  [tgs] [game-creator] [voidballs]
- **Image-to-3D**: Tripo (capybara game; tgs), with the tip to give front, back and side views.
  [36kr] [tgs] **TRELLIS.2** (Microsoft, MIT, 13.4k stars): 4B-parameter image-to-3D with full
  PBR (base colour, roughness, metallic, opacity), GLB output, ~3–60 s per asset on an H100,
  **24 GB+ NVIDIA GPU, Linux only**; dependencies nvdiffrast/nvdiffrec carry separate NVlabs
  licences. [trellis2] For our low-poly, vertex-coloured look, generated meshes would need
  decimation and repainting; treat them as blockout or reference, not final.
- **Hunyuan3D 2.x**: licence territory excludes the EU, UK and South Korea, and outputs may not be
  used or distributed outside the territory; >1M MAU needs a separate licence. [hunyuan-lic]
  **Unsuitable for a public worldwide game.**
- **Meshy**: free plan — Meshy owns output, made available as CC BY 4.0 with credit to Meshy;
  paid plan — customer owns output. [meshy]
- **Tripo**: its own help pages and blogs contradict each other on free-tier rights. [tripo]
  Treat as paid-only, with proof.

### 2.4 Audio

- **ZzFX** (MIT, <1 KB): 20-parameter procedural SFX from a parameter array; ZzFXM adds music.
  [zzfx] Ideal for agents: SFX become reviewable data in the repo.
- **Strudel** (live-coded patterns) used by game-creator; AGPL implications. [game-creator]
- **ElevenLabs**: free plan has no commercial licence; published free content must credit
  "elevenlabs.io"; paid plans include commercial use. Sound-effects-specific exhibit not fully
  read **[unverified]**. [eleven]
- **Suno**: free songs are owned by Suno and non-commercial. Suno's help page (edited
  2026-01-07; read by the critic for PR #2) says: "If you were subscribed with a Pro or Premier
  plan when the song was created, you are considered the owner of the song. You also retain the
  rights to commercial use for the song, even if you end your subscription." [suno] A search
  snippet suggested newer terms (2026-09-03) say subscribers are "generally not considered the
  owner" and add download limits; that page could not be read **[unverified]**. Until a read
  source says otherwise, `RESEARCH.md`'s "paid plans grant ownership" stands.

### 2.5 Animation

- **Quaternius Universal Animation Library** 1 and 2: CC0, 120+ / 130 animations on one universal
  humanoid rig, glTF available, built for retargeting; UAL2 released Jan 2026 with source .blend.
  [ual] [ual2] **The best Mixamo replacement for a public repo.**
- **Procedural**: Rose & Blade's active ragdolls (physics-driven bodies with "muscles"). [rose-blade]
  For us: procedural secondary motion (look-at, foot IK on slopes, lean into turns, hit reactions
  as additive impulses) layered over a small CC0 clip set.
- **Auto-rigging / text-to-motion**: UniRig (VAST) — licence not confirmed **[unverified]**;
  HY-Motion 1.0 (Tencent) — reports conflict, one says a community licence that excludes the EU,
  UK and South Korea **[unverified]**. [unirig-hymotion] Avoid until licences are read.

### 2.6 Level design

- Capybara game: **authored** map, built by a human with agent-made editors; procedural only
  inside tools (roads from control points). [36kr]
- VibeGame: declarative scene markup that agents read and write well. [vibegame-blog]
- Research surveys of PCG with LLMs exist [pcg-survey] [llm-games-survey]; none show LLMs
  designing good 3D action-adventure spaces end to end. Our existing approach (authored region
  JSON validated by `tools/validate-content.ts`) matches the pattern that works; the gap is a
  visual editor (takeaway 1).

---

## 3. How agents judge game quality

### Evidence from research

- **Glitch detection**: GlitchBench (CVPR 2024, 593 glitches from r/GamePhysics): best model 43–65%
  depending on version; models catch violations of simple physics better than subtle ones like
  implausible limb poses. [glitchbench] VideoGameQA-Bench (NeurIPS 2025 D&B): up to 82.8% (images)
  / 78.1% (video) on glitch detection, but all models struggle with body configuration,
  intricate clipping and common sense; visual regression is far weaker; useful bug reports for
  up to ~50% of real glitches (v1). [vgqa]
- **Difficulty**: LLM agents play worse than humans but their performance correlates strongly
  with human-reported difficulty. [difficulty]
- **Naive "LLM plays the game" is unreliable**: brittle perception, prompt sensitivity and
  contamination; lightweight perception and memory scaffolds help. [lmgame] GPT-4 struggled to
  read match-3 boards from images. [lap]
- **Pairwise VLM judging aligns with humans** for 3D asset quality (Elo over pairwise
  comparisons). [gpteval3d]
- **Self-preference bias**: models recognise and favour their own outputs. [selfpref]
- **Single-prompt game generation vs. humans**: AAAWorld (1,001 games, 11,794 human ratings,
  play-before-judge protocol): player feedback beats automated-report-driven self-improvement;
  a trained reviewer agent gets within ~7 points (MAE) of human scores. Abstract only read;
  very recent **[treat as preliminary]**. [aaaworld]
- **Homogenisation**: AI-assisted creative work is rated better individually but is more similar
  across people. [doshi] This is the measurable form of "AI slop sameness".
- Broader surveys: [llm-games-survey] (IEEE ToG 2024), [pcg-survey].

### Feel metrics agents can compute (proposals, built from the techniques above)

These are not from a single source; they combine the cited techniques into checks we can run
headless with `step()`:

- **Input-to-motion latency in frames**: press → first frame with velocity change / animation
  state change. Target 0–1 sim frames; attack wind-ups are deliberate and separate.
- **Camera health**: % of frames where the player is occluded, camera-inside-collider count,
  max angular velocity per frame (jerk), time to re-centre after a turn.
- **Forgiveness coverage**: scripted tests that jump N frames after leaving a ledge and press
  jump N frames before landing (coyote time, buffering) [celeste].
- **Telegraph timing**: wind-up ≥ 300 ms before damage (already in `QUALITY.md`), measured from
  event logs.
- **Hit feedback checklist per hit**: hitstop frames on both parties, flash, knockback, sound,
  camera impulse, all present and within bounds [hitstop] [juice].
- **Difficulty curve**: deaths, retries and time per encounter across the slice [difficulty].

### Known failure modes and the counter for each

| Failure | Evidence | Counter |
|---|---|---|
| Agent claims it is fun | [retro-dailydev] [howtogardner] [selfpref] | Fun is a human-evidence claim; agents report observations only (have, in `QUALITY.md`) |
| "Done" without checking | [cc-best] [openai-skill] | Evidence manifest per PR; agent must open frames |
| Sameness / generic look | [doshi] [pcgamer-slop] | Sameness review against existing captures; reference boards; constrained palettes |
| Subtle regressions while fixing other things | [retro-dailydev] [howtogardner] | Commit small; replay scripted routes every PR; capped autofix (3 tries) |
| Silent logic bugs (no error raised) | World of Claudecraft's party-size cap ignored players 6–10 in loot [woc] | Invariant checks in state (counts, sums) asserted in playtests |
| Scope creep / doc overhead | [ccgs] [woc] | Narrow units; minimal rigor by default |
| Vague aesthetic prompts | "make it really pretty" gives bad results [retro-dailydev] | Units name concrete visual targets and reference captures |
| Context loss in big codebases | [vibegame-blog] [retro-dailydev] | Module ownership, fresh session per unit, architecture docs (have) |

---

## 4. Techniques for a 3D browser action-adventure

### Character controller

- **Rapier `KinematicCharacterController`**: set offset at creation only; `setMaxSlopeClimbAngle`,
  `setMinSlopeSlideAngle`, `enableAutostep(maxHeight, minWidth, includeDynamic)`,
  `enableSnapToGround(distance)`, `setApplyImpulsesToDynamicBodies`; read
  `computedCollision(i)`; translation only, so **gravity is added by us**; autostep only works
  when grounded. [rapier-kcc]
- **ecctrl** (pmndrs, MIT, 825 stars, R3F): a **floating** controller on a spring-damper with
  shape-cast ground detection, moving-platform following, and exposed state (grounded, speed,
  falling) for animation. [ecctrl] Worth copying the idea (spring float smooths small bumps and
  stairs) even though we use vanilla Three.js.
- **Forgiveness** (Celeste): coyote time, jump buffering, halved gravity at jump peak, corner
  correction ("wiggle you to the side"). [celeste] In 3D: ledge coyote time, attack buffering
  during recovery, and a slight snap toward the lock-on target.

### Camera

- **Spring arm that sweeps a shape**, not a ray: Godot's docs warn that a plain ray is inaccurate
  for camera collision. [godot-spring] A forum recipe pulls the camera in short of the hit point.
  [threejs-cam] Smooth collision-return separately from collision-push-in (fast in, slow out).
  [springarm-unity]
- **Juicing cameras with math** (GDC 2016, Squirrel Eiserloh): framing, smoothed motion types,
  camera shake, dynamic split-screen. [gdc-camera]

### Combat feel

- **Hitstop** on both attacker and target, a few frames, tuned per attack; too long feels like a
  bug. Monster Hunter Wilds' beta was criticised for weak hitstop; Obsidian tunes it per
  animation. [hitstop] [pcgamer-mh] (Frame counts are practitioners' rules of thumb.)
- **Juice in layers**: particles, shake, sound, animation added one at a time, with moderation.
  [juice] [gamefeel-survey]
- **VFX beats**: anticipation, impact, aftermath; HDR soft particles; impact post pass. [tgs]

### Stylised rendering that makes low-poly look great

- **Ink outlines**: Sobel edge detection on depth (outer lines) and normals (inner lines),
  wobble via hashed UV offsets, crosshatched shadows from luma thresholds, stylised specular.
  [heckel-moebius] Inverted hull is cheaper but breaks on hard-edged concave low-poly meshes.
  [toon-outline]
- **Painterly**: Kuwahara filter as a post pass. [heckel-painterly] The Codrops *Susurrus*
  watercolour world uses Kuwahara as its **only** post pass. [susurrus]
- **Toon/rim**: `MeshToonMaterial` with a `NearestFilter` gradient map; rim terms in a custom
  shader or post pass. [toon-outline]
- **Colour grading**: `LUTPass` with `.cube`/`.3dl` LUTs; 3D textures need WebGL2. [lutpass]
- **WebGPU/TSL**: Bruno Simon's 2025 portfolio runs on WebGPU via TSL when available, falling back
  otherwise (case study). [bruno] Our WebGL2 choice remains sound; TSL is the migration path.

### Performance budgets

- Community rules of thumb: under ~100 draw calls ideal, under 500 maximum; use `InstancedMesh`
  for repeats and `BatchedMesh` for different geometries sharing a material; read
  `renderer.info.render.calls`; KTX2 for big textures; on mobile cut pixel ratio, shadows,
  transparency and post. [utsubo] [threejs-forum-perf] **[rules of thumb, not official]**
- Our `QUALITY.md` budgets (≤ 320 draw calls, ≤ 200k triangles, ≤ 3 MB opening download, ≤ 5 s
  to first playable frame) are consistent with these. The Vibe Jam's "start almost instantly"
  rule suggests tightening first-playable to ≤ 3 s once measured. [vibejam26]

---

## Repos

| Name | URL | What it is | Licence | Stars | What to take |
|---|---|---|---|---|---|
| threejs-game-skills | https://github.com/majidmanzarpour/threejs-game-skills | Director-routed skill pack for Three.js games | MIT | 3.4k | Canvas pixel metrics; evidence manifest; graceful fallback when generator keys are missing; VFX beats; scorecard calibration anchors |
| Claude-Code-Game-Studios | https://github.com/Donchitos/Claude-Code-Game-Studios | 49-agent studio template | MIT | 42.0k (as shown) | Screenshot-evidence rule; skill self-tests; its own finding that heavy rigor hurt |
| game-creator | https://github.com/opusgamelabs/game-creator | Claude plugin for Phaser/Three.js games | MIT (Strudel → AGPL) | 396 | 5-phase QA subagent; autofix capped at 3; action replay checks |
| openai/skills develop-web-game | https://skills.sh/openai/skills/develop-web-game | Playwright loop skill | not verified | n/a | `render_game_to_text` + `advanceTime`; action payload reference; "screenshots are the source of truth"; progress.md |
| threejs-skills | https://github.com/cloudai-x/threejs-skills | Three.js API reference skills (r186) | MIT | 4.8k | Performance and asset-pipeline references |
| vibegame | https://github.com/dylanebert/vibegame | Declarative engine for AI (Three.js+Rapier+bitECS) | MIT | 97 | llms.txt; lessons on context and abstraction |
| ThreeDog.js | https://github.com/penstic123-code/ThreeDog.js-Game-Engine | Agent-oriented Three.js engine | MIT | not checked | Agent control/screenshot hooks, MCP tooling ideas |
| three-quake | https://github.com/mrdoob/three-quake | Quake port, made with Claude | GPL-2.0 | 342 | Port-to-spec workflow; do not copy code (GPL) |
| TRELLIS.2 | https://github.com/microsoft/TRELLIS.2 | Image-to-3D with PBR | MIT (deps vary) | 13.4k | Optional blockout/reference model generation on a 24 GB GPU |
| ecctrl | https://github.com/pmndrs/ecctrl | Floating Rapier character controller (R3F) | MIT | 825 | Spring-float controller idea, platform following |
| awesome-ai-built-games | https://github.com/lappemic/awesome-ai-built-games | Curated list | not checked | 151 | Reference games to play and study |
| ZzFX | https://github.com/KilledByAPixel/ZzFX | Tiny procedural SFX | MIT | ~500 (stale) | SFX as data |

---

## Annotated sources

Primary sources are marked **(P)**.

- [36kr] https://www.36kr.com/p/3896358295029383 — interview with the 2026 Vibe Jam winner; detailed workflow (parallel sessions, editors, art tools). Chinese, read via translation.
- [macobserver] https://www.macobserver.com/news/ios-developer-wins-25000-after-building-entire-game-with-claude-code-in-two-weeks/ — English coverage, consistent with 36kr (search snippet).
- [wccftech] https://wccftech.com/ios-developer-made-capybara-game-using-vibe-coding-and-won-25000/ — same story (search snippet).
- [vibejam25] http://vibejam.com/2025/ **(P)** — 2025 rules and winners.
- [vibejam26] https://vibejam.com/2026/ **(P)** — 2026 rules and jury; winners not listed on the page when read.
- [jam-pieter] https://jam.pieter.com — original 2025 jam page (search snippet).
- [ih-vibejam] https://www.indiehackers.com/post/Uz0wHG4pI3KBOiFhP5YR — entry count (search snippet).
- [summer-guide] https://www.summerengine.com/blog/cursor-vibe-jam-2026-guide — vendor guide; entry and player counts **[unverified]**.
- [colyseus] https://colyseus.io/blog/vibe-jam-2026/ — multiplayer stats from 2026 entries (vendor).
- [404media] https://404media.co/this-game-created-by-ai-vibe-coding-makes-50-000-a-month-yours-probably-wont — fly.pieter.com, skeptical framing, inconsistent revenue figures.
- [devto-fly] https://dev.to/promptway/he-built-a-flight-simulator-in-three-hours-and-hit-1m-a-year-in-17-days-then-it-went-to-zero-1b1l — secondary; "went to zero" claim unverified.
- [three-quake] https://github.com/mrdoob/three-quake **(P)**
- [rose-blade] https://danielv8.itch.io/rose-and-blade **(P)** — active ragdolls, P2P netcode.
- [awesome-ai-games] https://github.com/lappemic/awesome-ai-built-games — community list.
- [pcgamer-slop] https://www.pcgamer.com/games/roguelike/this-roguelite-claims-to-have-the-dubious-honor-of-being-the-worlds-first-fully-playable-game-created-100-percent-through-ai-in-a-milestone-for-slop-everywhere/ — headline only readable.
- [tweaktown] https://www.tweaktown.com/news/109355/codex-mortis-is-a-100-percent-ai-made-roguelite-bullet-hell-and-its-proving-divisive-as-hell-too/index.html — blocked; search snippet only.
- [voidballs] https://loopedingames.itch.io/void-balls/devlog/1464676/void-balls-is-live-how-one-dev-ai-built-a-roguelite-in-10-days **(P)** — 8 agents, locked palette, Unity MCP; no failures reported.
- [woc] https://dev.to/woclaudecraft/i-have-been-building-an-open-source-mmorpg-mostly-with-claude-it-just-shipped-its-first-10-man-raid-59k1 **(P)** — silent hard-coded cap bug; scope as constraint.
- [retro-dailydev] https://daily.dev/posts/gamedev-with-claude-code---a-retrospective-olah9ofly — retrospective on two 3D mobile games; visual debugging blind spot.
- [howtogardner] https://www.howtogardner.com/blog/zero-to-game-builder — Playwright MCP less helpful for games; commit often (search snippet).
- [tgs] https://github.com/majidmanzarpour/threejs-game-skills **(P)**
- [ccgs] https://github.com/Donchitos/Claude-Code-Game-Studios **(P)**
- [game-creator] https://github.com/opusgamelabs/game-creator **(P)**
- [openai-skill] https://cdn.jsdelivr.net/npm/claude-code-skills@0.5.0/data/skills/develop-web-game/SKILL.md — mirror of OpenAI's skill; also https://skills.sh/openai/skills/develop-web-game. Mirror may differ from upstream.
- [cloudai-skills] https://github.com/cloudai-x/threejs-skills **(P)**
- [vibegame-blog] https://huggingface.co/blog/vibegame **(P)** — lessons on engines for LLMs.
- [vibegame] https://github.com/dylanebert/vibegame **(P)**
- [threedog] https://discourse.threejs.org/t/threedog-js-an-open-source-three-js-game-engine-built-for-ai-coding-agents/96718 **(P)**
- [cc-best] https://code.claude.com/docs/en/best-practices **(P)** — "give Claude a check to run".
- [glitchbench] https://arxiv.org/abs/2312.05291 **(P)** — CVPR 2024.
- [vgqa] https://arxiv.org/abs/2505.15952 **(P)** — NeurIPS 2025 D&B; figures differ between v1 and v2.
- [difficulty] https://arxiv.org/abs/2410.02829 **(P)** — LLM performance tracks human difficulty.
- [lmgame] https://arxiv.org/abs/2505.15146 **(P)** — harness scaffolds; naive evaluation fails.
- [lap] https://arxiv.org/html/2507.09490v1 **[unverified: search snippet]** — GPT-4 struggles to read match-3 boards (search snippet).
- [gpteval3d] https://arxiv.org/abs/2401.04092 **(P)** — pairwise VLM judging aligned with humans.
- [selfpref] https://arxiv.org/abs/2404.13076 **(P)** — self-preference bias.
- [aaaworld] https://arxiv.org/abs/2611.38800 **(P)** — abstract only; very recent.
- [doshi] https://pubmed.ncbi.nlm.nih.gov/38996021/ **(P)** — Science Advances 2024, homogenisation.
- [llm-games-survey] https://arxiv.org/abs/2402.18659 **(P)** — LLMs and games survey (IEEE ToG).
- [pcg-survey] https://arxiv.org/abs/2410.15644 **(P)** — PCG survey with LLM integration (AIIDE 2024).
- [hunyuan-lic] https://huggingface.co/tencent/Hunyuan3D-2/blob/main/LICENSE **(P)**
- [trellis2] https://github.com/microsoft/TRELLIS.2 **(P)**
- [meshy] https://www.meshy.ai/terms-of-use **(P)**
- [tripo] https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially — Tripo's own pages conflict; see also https://www.tripo3d.ai/blog/commercial-use-ai-3d-models.
- [suno] https://help.suno.com/en/articles/2416769 **(P)** (read by the critic, PR #2: paid plans confer ownership) and https://about.suno.com/blog/suno-updates-tos **[unverified: search snippet; not readable]**.
- [eleven] https://help.elevenlabs.io/hc/en-us/articles/13313564601361 **[unverified: search snippet]** (search snippet); https://elevenlabs.io/sound-effects-terms not fully read.
- [zzfx] https://www.npmjs.com/package/zzfx — MIT (search snippet).
- [ual] https://quaternius.com/packs/universalanimationlibrary.html **[unverified: search snippet]** — CC0 (search snippet).
- [ual2] https://quaternius.com/packs/universalanimationlibrary2.html **[unverified: search snippet]** — CC0, Jan 2026 (search snippet).
- [unirig-hymotion] https://github.com/Tencent-Hunyuan/HY-Motion-1.0/issues/49 — licence-territory question; UniRig licence not confirmed.
- [rapier-kcc] https://rapier.rs/docs/user_guides/javascript/character_controller/ **(P)**
- [ecctrl] https://github.com/pmndrs/ecctrl **(P)**
- [celeste] https://maddymakesgames.com/articles/celeste_and_forgiveness/ **(P)**
- [godot-spring] https://docs.godotengine.org/en/stable/tutorials/3d/spring_arm.html **(P)**
- [threejs-cam] https://discourse.threejs.org/t/navigation-in-third-person-view-with-obstacles-and-occluders-looking-for-ideas/46540 — forum recipe.
- [springarm-unity] https://github.com/GloriousPtr/SpringArmComponent — collision smoothing parameters.
- [gdc-camera] https://gdcvault.com/play/1023146/Math-for-Game-Programmers-Juicing **(P)** — talk listing.
- [hitstop] https://www.pcgamer.com/games/rpg/if-youve-been-worried-about-avowed-not-looking-punchy-enough-obsidians-combat-designer-has-a-hitstop-animation-superpower-that-might-reassure-you ; https://gamejuice.pages.dev/articles/hit-stop-frame-trick (rules of thumb).
- [pcgamer-mh] https://www.pcgamer.com/games/rpg/capcom-if-youre-listening-monster-hunter-wilds-needs-its-hitstop-back
- [juice] https://roblog.co.uk/2024/03/juicy-games/ — on "Juice it or lose it" (Jonasson & Purho, 2012).
- [gamefeel-survey] https://arxiv.org/abs/2011.09201 **(P)** — academic review of game feel.
- [heckel-moebius] https://blog.maximeheckel.com/posts/moebius-style-post-processing **(P)**
- [heckel-painterly] https://blog.maximeheckel.com/posts/on-crafting-painterly-shaders **(P)**
- [susurrus] https://tympanus.net/codrops/2026/04/24/susurrus-crafting-a-cozy-watercolor-world-with-three-js-and-shaders/ **[unverified: search snippet]** (search snippet).
- [toon-outline] https://discourse.threejs.org/t/how-to-create-this-smooth-cartoon-style-with-outlines-in-three-js/60862 ; https://threejs.org/docs/pages/OutlineEffect.html
- [lutpass] https://threejs.org/docs/pages/LUTPass.html **(P)**
- [bruno] https://www.awwwards.com/brunos-portfolio-case-study.html — WebGPU via TSL (search snippet).
- [utsubo] https://www.utsubo.com/blog/threejs-best-practices-100-tips — rules of thumb.
- [threejs-forum-perf] https://discourse.threejs.org/t/cutting-webgl-draw-calls-with-instancedmesh-and-explicit-geometry-disposal/97954
- [argos] https://argos-ci.com/blog/fix-flaky-visual-tests ; [microlink] https://microlink.io/blog/webgl-without-a-gpu ; [freedom251] https://freedom251.com/how-to-screenshot-a-webgl-page-in-playwright/ (low quality).

### Could not verify

- Official 2026 Vibe Jam silver/bronze winners (the official page showed none when read).
- Whether the capybara game's free-tier Suno/ElevenLabs use complied with their terms.
- Contents of `threejs-game-skills`' scorecard and calibration-anchor files (folder listing only).
- Licence of the openai/skills repository; UniRig and HY-Motion licences.
- Claude Code Game Studios' 42k star count looks very high for a 44-commit template; reported as shown.
- fly.pieter.com's current revenue.
