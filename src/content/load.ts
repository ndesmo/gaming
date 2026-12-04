/**
 * Loads and validates all authored content. Content is bundled at build time (import.meta.glob),
 * so a static site needs no fetches, and invalid content fails loudly at startup in dev and tests.
 */
import { Cutscene, Dialogue, Region, Speakers, type CutsceneDef, type DialogueDef, type RegionDef } from './schema';

export interface Content {
  regions: Record<string, RegionDef>;
  dialogue: Record<string, DialogueDef>;
  cutscenes: Record<string, CutsceneDef>;
  speakers: Record<string, { name: string; color: string }>;
}

function byId<T extends { id: string }>(mods: Record<string, unknown>, parse: (v: unknown) => T): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [path, mod] of Object.entries(mods)) {
    const v = parse((mod as { default?: unknown }).default ?? mod);
    if (out[v.id]) throw new Error(`duplicate content id ${v.id} (${path})`);
    out[v.id] = v;
  }
  return out;
}

export function loadContent(): Content {
  return {
    regions: byId(import.meta.glob('../../content/regions/*.json', { eager: true }), (v) => Region.parse(v)),
    dialogue: byId(import.meta.glob('../../content/dialogue/*.json', { eager: true }), (v) => Dialogue.parse(v)),
    cutscenes: byId(import.meta.glob('../../content/cutscenes/*.json', { eager: true }), (v) => Cutscene.parse(v)),
    speakers: Speakers.parse((import.meta.glob('../../content/speakers.json', { eager: true })['../../content/speakers.json'] as { default: unknown }).default),
  };
}
