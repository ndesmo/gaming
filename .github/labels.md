# Labels

Agents cannot create labels (it is denied in `.claude/settings.json`); the owner creates them
once. Labels marked **owner** may only be added by the owner: agents are denied them.

| Label | Meaning |
|---|---|
| approved **owner** | work may start |
| rejected **owner** | will not be done |
| focus **owner** | the owner's current focus; agents prefer it |
| priority:high, priority:low **owner** | ordering |
| pause-agents **owner** | pause all agents while open |
| proposal | an idea awaiting the owner |
| in-progress, blocked, needs-human | work state |
| follow-up, correction, regression, weakness | kinds of problems |
| severity:critical, severity:major, severity:minor | how bad a weakness is |
| feature, polish, experiment, playtest, human-feedback, dream | kinds of work |
| engine, combat, dungeon, overworld, sea, narrative, npc, cinematic, art, audio, accessibility, performance, tooling | discipline |
| asset-request | an asset only a person can provide |
| canon | changes the bibles (owner review) |
| gate | a quality-gate criterion |
| governance | process or policy (owner review) |
| long-haul, major-creative | large or direction-setting work (owner review) |

Create them all (bash):

```
for l in approved rejected focus priority:high priority:low pause-agents proposal in-progress blocked \
  needs-human follow-up correction regression weakness severity:critical severity:major severity:minor \
  feature polish experiment playtest human-feedback dream engine combat dungeon overworld sea narrative \
  npc cinematic art audio accessibility performance tooling asset-request canon gate governance \
  long-haul major-creative; do gh label create "$l" --force; done
```
