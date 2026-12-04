/**
 * Development and test hooks: `window.__game`. Present only when __TEST_HOOKS__ is true (dev and
 * `--mode test` builds); the production build compiles this module out.
 *
 * Rules for using them (tests/README.md):
 * - Drive the player with real input (page.keyboard / page.mouse). Use setup hooks only to put the
 *   game in a documented starting state (a checkpoint), never to perform the thing under test.
 * - Time advances only through step(); with ?test=1 nothing runs on its own.
 */
import type { Game } from '../game/game';

export interface TestApi {
  ready: true;
  step(ticks: number): ReturnType<Game['snapshot']>;
  state(): ReturnType<Game['snapshot']>;
  events(since?: number): Game['events'];
  /** Checkpoint setup: place the player (feet on the ground). */
  teleport(x: number, z: number, yaw?: number): void;
  /** Checkpoint setup: set world flags as if earlier events had happened. */
  setFlags(flags: string[]): void;
  /** Checkpoint setup: aim the camera. */
  setCamera(yaw: number, pitch?: number): void;
  saveData(): unknown;
  loadSave(data: unknown): void;
}

export function installHooks(game: Game, migrate: (raw: unknown) => import('../game/save').SaveData): void {
  const g = game as unknown as Record<string, any>;
  const api: TestApi = {
    ready: true,
    step: (n) => { game.loop.step(n); return game.snapshot(); },
    state: () => game.snapshot(),
    events: (since = 0) => game.events.filter((e) => e.tick >= since),
    teleport: (x, z, yaw) => {
      const y = game.world.terrain.heightAt(x, z);
      Object.assign(game.player, { x, y, z, vx: 0, vz: 0 });
      if (yaw !== undefined) game.player.yaw = yaw;
      game.physics.teleportCharacter({ x, y: y + 0.05, z });
    },
    setFlags: (flags) => { for (const f of flags) game.flags.add(f); g.spawnEncounters(); },
    setCamera: (yaw, pitch) => { g.cam.yaw = yaw; if (pitch !== undefined) g.cam.pitch = pitch; },
    saveData: () => game.snapshotSave(),
    loadSave: (data) => game.applySave(migrate(data)),
  };
  (window as unknown as { __game: TestApi }).__game = api;
}
