/**
 * Saves: versioned, migrated forward, never silently discarded.
 *
 * A save is plain JSON. Every format change bumps SAVE_VERSION and adds a migration from the
 * previous version, so a player's save from any released build still loads. Migrations are pure
 * functions with tests (tests/unit/save.test.ts). A save that cannot be read is kept aside under a
 * backup key rather than deleted.
 */
import { z } from 'zod';

export const SAVE_VERSION = 4;
const KEY = 'kept-wood.save';

export interface SaveData {
  version: typeof SAVE_VERSION;
  region: string;
  position: { x: number; y: number; z: number };
  yaw: number;
  health: number;
  maxHealth: number;
  /** A ward from a secret, absorbing the next blow. Optional: older saves have none. */
  ward?: boolean;
  flags: string[];
  /** Total simulated play time, seconds. */
  playTime: number;
  /** Where the lantern is: carried, or a socket/ground position id. */
  lantern: { carried: boolean; socket: string | null; x: number; z: number };
}

type AnySave = { version: number } & Record<string, unknown>;

/** A finite number from an old save, or the fallback (guards against null, strings and NaN). */
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Migrations by the version they upgrade *from*. */
const MIGRATIONS: Record<number, (s: AnySave) => AnySave> = {
  // v1 stored health in quarter-units and had no lantern record.
  1: (s) => ({
    ...s,
    version: 2,
    health: Math.ceil(num(s.health, 12) / 4),
    maxHealth: Math.ceil(num(s.maxHealth, 12) / 4),
    lantern: { carried: false, socket: null, x: NaN, z: NaN },
  }),
  // v3: health became the four quarters of a shield (it was three or four whole units).
  2: (s) => {
    const max = Math.max(1, num(s.maxHealth, 3));
    const h = Math.min(max, Math.max(0, num(s.health, max)));
    return { ...s, version: 3, maxHealth: 4, health: Math.max(1, Math.round((h / max) * 4)) };
  },
  // v4: the friend NPC became the keeper; its flags were renamed.
  3: (s) => {
    const renamed: Record<string, string> = { 'met-pell': 'met-keeper' };
    const dropped = new Set(['has-lantern-permission']);   // set once, never read
    const flags = Array.isArray(s.flags) ? s.flags.filter((f): f is string => typeof f === 'string' && !dropped.has(f)) : [];
    return { ...s, version: 4, flags: [...new Set(flags.map((f) => renamed[f] ?? f))] };
  },
};

const finite = z.number();   // zod rejects NaN and Infinity
/** The lantern's ground position: NaN (or null, which is how JSON writes NaN) means "not placed". */
const coord = z.union([z.number(), z.nan(), z.null()]).transform((v) => v ?? NaN);

/** The shape a migrated save must have before the game may apply it. */
const SaveSchema = z.object({
  version: z.literal(SAVE_VERSION),
  region: z.string(),
  position: z.object({ x: finite, y: finite, z: finite }),
  yaw: finite,
  health: finite,
  maxHealth: finite.positive(),
  ward: z.boolean().optional(),
  flags: z.array(z.string()),
  playTime: finite.nonnegative(),
  lantern: z.object({ carried: z.boolean(), socket: z.string().nullable(), x: coord, z: coord }),
});

/**
 * Bring any older save forward to SAVE_VERSION and check its shape. Throws if the save cannot be
 * used, so that a save which parses but is missing fields takes the same "kept aside" path as one
 * that does not parse at all, instead of breaking the game at load.
 */
export function migrate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object' || typeof (raw as AnySave).version !== 'number') {
    throw new Error('not a save');
  }
  let s = raw as AnySave;
  if (s.version > SAVE_VERSION) throw new Error(`save is from a newer build (v${s.version})`);
  while (s.version < SAVE_VERSION) {
    const step = MIGRATIONS[s.version];
    if (!step) throw new Error(`no migration from v${s.version}`);
    s = step(s);
  }
  const checked = SaveSchema.safeParse(s);
  if (!checked.success) {
    const where = checked.error.issues.map((i) => i.path.join('.') || '(root)').join(', ');
    throw new Error(`save is missing or has bad fields: ${where}`);
  }
  return checked.data as SaveData;
}

export interface Storage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function writeSave(store: Storage, data: SaveData): void {
  store.setItem(KEY, JSON.stringify(data));
}

export function readSave(store: Storage): SaveData | null {
  const text = store.getItem(KEY);
  if (!text) return null;
  try {
    return migrate(JSON.parse(text));
  } catch (e) {
    try {
      store.setItem(`${KEY}.unreadable.${Date.now()}`, text);
      console.warn('save could not be read; kept a backup', e);
    } catch (backupError) {
      // Storage is full or refused the write. The original save is still under KEY, untouched,
      // until the player's first new save; the game must still start.
      console.warn('save could not be read, and the backup could not be written', e, backupError);
    }
    return null;
  }
}

export function clearSave(store: Storage & { removeItem?(k: string): void }): void {
  store.removeItem?.(KEY);
}
