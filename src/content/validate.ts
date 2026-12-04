/**
 * Cross-reference checks the schemas cannot express: every id a piece of content names exists,
 * and every flag a condition tests is set by something. A condition on a flag nothing sets is a
 * branch that can never play, the most common authoring bug in a flag-driven story.
 */
import { Cutscene, Dialogue, Region, Speakers } from './schema.ts';

export interface RawContent { regions: unknown[]; dialogue: unknown[]; cutscenes: unknown[]; speakers: unknown }

export function validateContent(raw: RawContent): string[] {
  const problems: string[] = [];
  const parse = <T>(schema: { safeParse(v: unknown): { success: boolean; data?: T; error?: { issues: { path: PropertyKey[]; message: string }[] } } }, v: unknown, what: string): T | null => {
    const r = schema.safeParse(v);
    if (!r.success) { for (const i of r.error!.issues) problems.push(`${what}: ${i.path.join('.')}: ${i.message}`); return null; }
    return r.data!;
  };
  const regions = raw.regions.map((r, i) => parse(Region, r, `region[${i}]`)).filter((x) => x !== null);
  const dialogue = raw.dialogue.map((d, i) => parse(Dialogue, d, `dialogue[${i}]`)).filter((x) => x !== null);
  const cutscenes = raw.cutscenes.map((c, i) => parse(Cutscene, c, `cutscene[${i}]`)).filter((x) => x !== null);
  const speakers = parse(Speakers, raw.speakers, 'speakers') ?? {};

  const ids = (xs: { id: string }[], kind: string) => {
    const seen = new Set<string>();
    for (const x of xs) { if (seen.has(x.id)) problems.push(`duplicate ${kind} id ${x.id}`); seen.add(x.id); }
    return seen;
  };
  const dialogueIds = ids(dialogue, 'dialogue');
  const cutsceneIds = ids(cutscenes, 'cutscene');
  ids(regions, 'region');

  const setters = new Set<string>();
  const tested: { flag: string; where: string }[] = [];
  for (const d of dialogue) for (const b of d.branches) {
    b.sets.forEach((f) => setters.add(f));
    for (const f of Object.keys(b.when)) tested.push({ flag: f, where: `dialogue ${d.id}/${b.id}` });
    for (const l of b.lines) if (!speakers[l.speaker]) problems.push(`dialogue ${d.id}/${b.id}: unknown speaker ${l.speaker}`);
  }
  for (const c of cutscenes) {
    setters.add(c.endsWith);
    for (const s of c.steps) {
      if (s.do === 'flag') setters.add(s.set);
      if (s.do === 'say' && !speakers[s.speaker]) problems.push(`cutscene ${c.id}: unknown speaker ${s.speaker}`);
    }
  }
  for (const r of regions) {
    r.encounters.forEach((e) => setters.add(e.clearsFlag));
    setters.add(r.puzzle.solvesFlag);
    r.secrets.forEach((s) => setters.add(s.flag));
    for (const n of r.npcs) if (!dialogueIds.has(n.dialogue)) problems.push(`region ${r.id}: npc ${n.id} names missing dialogue ${n.dialogue}`);
    for (const s of r.secrets) if (!dialogueIds.has(s.dialogue)) problems.push(`region ${r.id}: secret ${s.id} names missing dialogue ${s.dialogue}`);
    if (!cutsceneIds.has(r.exit.cutscene)) problems.push(`region ${r.id}: exit names missing cutscene ${r.exit.cutscene}`);
    tested.push({ flag: r.exit.requires, where: `region ${r.id} exit` });
    const half = r.terrain.size / 2;
    const inside = (p: { x: number; z: number }, what: string) => { if (Math.hypot(p.x, p.z) > half * 0.8) problems.push(`region ${r.id}: ${what} is outside the playable area`); };
    inside(r.spawn.at, 'spawn'); inside(r.exit.at, 'exit'); inside(r.puzzle.lanternStart, 'lantern');
    r.npcs.forEach((n) => inside(n.at, `npc ${n.id}`));
    r.secrets.forEach((s) => inside(s.at, `secret ${s.id}`));
  }
  for (const t of tested) if (!setters.has(t.flag)) problems.push(`${t.where}: tests flag "${t.flag}", which nothing sets`);
  return problems;
}
