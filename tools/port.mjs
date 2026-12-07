/**
 * Ports and build stamps that keep worktrees apart (#70).
 *
 * Several role worktrees build and serve the game on one machine. With one fixed port, a run
 * could find another worktree's `vite preview` already answering and test that build instead of
 * its own. Each worktree now gets its own pair of ports, derived from its path: playtests use
 * the even one, captures the odd one. `STUDIO_PORT` overrides the playtest port (capture uses
 * the next one).
 *
 * Every build also writes `version.txt` (see vite.config.ts): the commit, `+dirty` when the
 * working tree had changes, and a nonce unique to that build. A run compares the served stamp
 * with the one on disk, so a stale or foreign server is caught instead of trusted.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The worktree root (this file's parent's parent), whatever directory a command runs from. */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const PORT_BASE = 4200;
export const PORT_PAIRS = 400; // ports 4200-4999
/** A build stamp: `<sha>[+dirty] <uuid>` (vite.config.ts). */
export const STAMP = /^\S+ [0-9a-f-]{36}$/;

/** FNV-1a, 32-bit: a stable hash of a string. */
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** The playtest port for a worktree root: even, in [PORT_BASE, PORT_BASE + 2 * PORT_PAIRS). */
export function worktreePort(root = REPO_ROOT, env = process.env) {
  if (env.STUDIO_PORT) {
    // Capture uses the next port, so the playtest port may be at most 65534.
    const p = Number(env.STUDIO_PORT);
    if (!/^\d+$/.test(env.STUDIO_PORT.trim()) || p < 1 || p > 65534) {
      throw new Error(`STUDIO_PORT must be a whole number from 1 to 65534, not ${JSON.stringify(env.STUDIO_PORT)}`);
    }
    return p;
  }
  const key = resolve(root).replace(/\\/g, '/').toLowerCase();
  return PORT_BASE + 2 * (fnv1a(key) % PORT_PAIRS);
}

/** The build stamp written into `outDir`, or null when there is none. */
export function diskStamp(outDir) {
  try { return readFileSync(join(outDir, 'version.txt'), 'utf8').trim(); } catch { return null; }
}

/** The build stamp a server at `origin` serves, or null when it serves none. */
export async function servedStamp(origin) {
  try {
    const r = await fetch(`${origin}/version.txt`, { cache: 'no-store' });
    // vite preview answers a missing file with index.html: only a stamp-shaped body counts.
    const text = r.ok ? (await r.text()).trim() : '';
    return STAMP.test(text) ? text : null;
  } catch { return null; }
}

/** Throws unless the server at `origin` serves exactly the build in `outDir`. */
export async function assertServesBuild(origin, outDir) {
  const want = diskStamp(outDir), got = await servedStamp(origin);
  if (!want || want !== got) {
    throw new Error(`${origin} is not serving this worktree's build in ${outDir}: ` +
      `expected stamp ${JSON.stringify(want)}, served ${JSON.stringify(got)}. ` +
      "Another server may hold the port; stop it, or set STUDIO_PORT. If it is another worktree's " +
      'server, the two paths hash to the same port: give one of them STUDIO_PORT.');
  }
  const stale = staleAgainstHead(want);
  if (stale) console.warn(`warning: ${outDir} ${stale}`);
  return want;
}

/**
 * Why a matching build may still be old: null when the stamp's commit is HEAD (or git cannot
 * say), else a sentence. A reused server (`--reuse`, STUDIO_REUSE_SERVER) can serve a build that
 * matches its own disk and still predate the checkout (critic, #202).
 */
export function staleAgainstHead(stamp, head = gitHead()) {
  const sha = stamp.split(' ')[0].replace(/\+dirty$/, '');
  if (!head || sha === head) return null;
  return `was built from ${sha.slice(0, 7)}, but HEAD is ${head.slice(0, 7)}: rebuild unless you meant an older build.`;
}

function gitHead() {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; }
}
