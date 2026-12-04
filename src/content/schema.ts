/**
 * Contracts for authored content. Everything under content/ is validated against these schemas at
 * build time (tools/validate-content.ts, CI) and at load time. Ids are stable: saves, flags,
 * dialogue and tests refer to things by id, so an id is never reused for something else.
 */
import { z } from 'zod';

export const Id = z.string().regex(/^[a-z][a-z0-9-]*$/, 'ids are lower-case kebab');
const Vec2 = z.object({ x: z.number(), z: z.number() });

/** A condition on world flags: every listed flag must have the given truth value. */
export const Condition = z.record(Id, z.boolean());

export const DialogueLine = z.object({
  speaker: Id,
  text: z.string().min(1).max(240),
});

export const DialogueBranch = z.object({
  id: Id,
  when: Condition.default({}),
  lines: z.array(DialogueLine).min(1),
  sets: z.array(Id).default([]),
  /** Once a branch has been heard, prefer the next matching one (lets characters move on). */
  once: z.boolean().default(false),
});

export const Speakers = z.record(Id, z.object({ name: z.string(), color: z.string().regex(/^#[0-9a-f]{6}$/i) }));

export const Dialogue = z.object({
  id: Id,
  branches: z.array(DialogueBranch).min(1),
});

export const Npc = z.object({ id: Id, name: z.string(), at: Vec2, yaw: z.number(), dialogue: Id, look: Id });

export const Enemy = z.object({ id: Id, kind: z.enum(['briar']), at: Vec2 });
export const Encounter = z.object({ id: Id, enemies: z.array(Enemy).min(1), clearsFlag: Id });

export const CutsceneStep = z.discriminatedUnion('do', [
  z.object({ do: z.literal('camera'), from: z.tuple([z.number(), z.number(), z.number()]), to: z.tuple([z.number(), z.number(), z.number()]), look: z.tuple([z.number(), z.number(), z.number()]), seconds: z.number().positive() }),
  z.object({ do: z.literal('say'), speaker: Id, text: z.string().min(1).max(240), seconds: z.number().positive() }),
  z.object({ do: z.literal('wait'), seconds: z.number().positive() }),
  z.object({ do: z.literal('fade'), to: z.number().min(0).max(1), seconds: z.number().positive() }),
  z.object({ do: z.literal('flag'), set: Id }),
  z.object({ do: z.literal('title'), text: z.string().min(1).max(120), seconds: z.number().positive() }),
]);
export const Cutscene = z.object({ id: Id, skippable: z.boolean().default(true), steps: z.array(CutsceneStep).min(1), endsWith: Id });

export const Region = z.object({
  id: Id,
  name: z.string(),
  seed: z.number().int(),
  terrain: z.object({
    size: z.number().positive(),
    resolution: z.number().int().min(16).max(256),
    rimHeight: z.number(),
    roughness: z.number().min(0),
    /** Circles flattened to a height, for paths and placed structures. */
    flats: z.array(z.object({ at: Vec2, radius: z.number().positive(), height: z.number() })),
    pond: z.object({ at: Vec2, radius: z.number().positive(), depth: z.number().positive() }),
  }),
  spawn: z.object({ at: Vec2, yaw: z.number() }),
  trees: z.object({ count: z.number().int().min(0), keepClear: z.array(z.object({ at: Vec2, radius: z.number() })) }),
  landmarks: z.array(z.object({ id: Id, kind: z.enum(['great-tree', 'treehouse', 'standing-stone', 'canopy', 'rocks']), at: Vec2, scale: z.number().positive().default(1) })),
  npcs: z.array(Npc),
  encounters: z.array(Encounter),
  puzzle: z.object({
    id: Id,
    stone: z.object({ at: Vec2, radius: z.number().positive(), height: z.number().positive() }),
    sockets: z.array(z.object({ id: Id, at: Vec2 })).min(2),
    seal: z.object({ at: Vec2, radius: z.number().positive() }),
    lanternStart: Vec2,
    solvesFlag: Id,
  }),
  secrets: z.array(z.object({ id: Id, at: Vec2, radius: z.number().positive(), dialogue: Id, flag: Id, reward: z.enum(['ward', 'mend', 'none']) })),
  exit: z.object({ at: Vec2, radius: z.number().positive(), requires: Id, cutscene: Id }),
});

export type RegionDef = z.infer<typeof Region>;
export type DialogueDef = z.infer<typeof Dialogue>;
export type CutsceneDef = z.infer<typeof Cutscene>;
export type CutsceneStepDef = z.infer<typeof CutsceneStep>;
export type NpcDef = z.infer<typeof Npc>;
