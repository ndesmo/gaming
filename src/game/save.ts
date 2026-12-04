/**
 * Saves: versioned, migrated forward, never silently discarded.
 *
 * A save is plain JSON. Every format change bumps SAVE_VERSION and adds a migration from the
 * previous version, so a player's save from any released build still loads. Migrations are pure
 * functions with tests (tests/unit/save.test.ts). A save that cannot be read is kept aside under a
 * backup key rather than deleted.
 */
export const SAVE_VERSION = 2;
const KEY = 'kept-wood.save';

export interface SaveData {
  version: typeof SAVE_VERSION;
  region: string;
  position: { x: number; y: number; z: number };
  yaw: number;
  health: number;
  maxHealth: number;
  flags: string[];
  /** Total simulated play time, seconds. */
  playTime: number;
  /** Where the lantern is: carried, or a socket/ground position id. */
  lantern: { carried: boolean; socket: string | null; x: number; z: number };
}

type AnySave = { version: number } & Record<string, unknown>;

/** Migrations by the version they upgrade *from*. */
const MIGRATIONS: Record<number, (s: AnySave) => AnySave> = {
  // v1 stored health in quarter-hearts and had no lantern record.
  1: (s) => ({
    ...s,
    version: 2,
    health: Math.ceil(((s.health as number) ?? 12) / 4),
    maxHealth: Math.ceil(((s.maxHealth as number) ?? 12) / 4),
    lantern: { carried: false, socket: null, x: NaN, z: NaN },
  }),
};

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
  return s as unknown as SaveData;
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
    store.setItem(`${KEY}.unreadable.${Date.now()}`, text);
    console.warn('save could not be read; kept a backup', e);
    return null;
  }
}

export function clearSave(store: Storage & { removeItem?(k: string): void }): void {
  store.removeItem?.(KEY);
}
