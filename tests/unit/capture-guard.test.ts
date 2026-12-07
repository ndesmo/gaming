import { spawn } from 'node:child_process';
import { lookup } from 'node:dns/promises';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPO_ROOT, staleAgainstHead } from '../../tools/port.mjs';

// #70's promise, under test (critic, #202): a capture never shoots a server it did not start or
// whose build stamp is not this worktree's. The foreign server here is another build: it serves
// a well-formed stamp of its own, and an HTML page for every other path.
describe('capture refuses a foreign server', () => {
  const out = mkdtempSync(join(tmpdir(), 'capture-guard-'));
  // This run's build, as the --reuse case sees it: a real stamp on disk that the server does not
  // serve, so the check must fail on the mismatch, not on a missing stamp (critic, #202).
  const dist = mkdtempSync(join(tmpdir(), 'capture-guard-dist-'));
  const mine = '0123456789abcdef0123456789abcdef01234567 11111111-1111-4111-8111-111111111111';
  const theirs = '0123456789abcdef0123456789abcdef01234567+dirty 22222222-2222-4222-8222-222222222222';
  writeFileSync(join(dist, 'version.txt'), mine + '\n');

  const foreign = () => createServer((req, res) => {
    if (req.url?.startsWith('/version.txt')) { res.writeHead(200, { 'content-type': 'text/plain' }); res.end(theirs + '\n'); return; }
    res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><html></html>');
  });
  const listen = (s: Server, host: string) => new Promise<number>((r) => s.listen(0, host, () => r((s.address() as { port: number }).port)));
  // One on IPv4 loopback only: capture must notice it even when `localhost` resolves to ::1.
  const v4 = foreign();
  // One where `localhost` resolves, so the stamp check reads its stamp.
  const local = foreign();
  let v4Port = 0, localPort = 0;

  // Async, so this process's own dummy servers can answer while capture runs.
  const capture = (...extra: string[]) => new Promise<{ status: number | null; stderr: string }>((resolve) => {
    const child = spawn(process.execPath, [join(REPO_ROOT, 'tools', 'capture.mjs'), '--out', out, ...extra]);
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('exit', (status) => resolve({ status, stderr }));
  });

  beforeAll(async () => {
    v4Port = await listen(v4, '127.0.0.1');
    localPort = await listen(local, (await lookup('localhost')).address);
  });
  afterAll(() => Promise.all([v4, local].map((s) => new Promise<void>((r) => s.close(() => r())))));

  it('fails, without building or leaving an output folder, when something already answers on its port', async () => {
    const fresh = join(out, 'refused');
    const builds = join(REPO_ROOT, 'dist-capture');
    const before = existsSync(builds) ? readdirSync(builds).sort() : [];
    const run = await capture('--port', String(v4Port), '--out', fresh);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('already answers');
    // The refusal comes before any build starts: no new build directory, no output folder.
    expect(existsSync(builds) ? readdirSync(builds).sort() : []).toEqual(before);
    expect(existsSync(fresh)).toBe(false);
  });

  it('refuses --reuse without the --dist it checks against, and --dist without --reuse', async () => {
    const reuse = await capture('--reuse');
    expect(reuse.status).toBe(2);
    expect(reuse.stderr).toContain('--reuse needs --dist');
    const lone = await capture('--dist', dist);
    expect(lone.status).toBe(2);
    expect(lone.stderr).toContain('--dist only goes with --reuse');
  });

  it('fails with --reuse when the server serves another build', async () => {
    const run = await capture('--port', String(localPort), '--reuse', '--dist', dist);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`expected stamp "${mine}", served "${theirs}"`);
  });

  it('rejects an option with no value instead of misreading it', async () => {
    const run = await capture('--views');
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('--views needs a value');
  });
});

// A reused server can serve a build that matches its disk and still predate the checkout: say so.
describe('a build older than HEAD', () => {
  const head = 'a'.repeat(40), old = 'b'.repeat(40), nonce = '11111111-1111-4111-8111-111111111111';
  it('passes quietly when the stamp is HEAD, dirty or not, or git cannot say', () => {
    expect(staleAgainstHead(`${head} ${nonce}`, head)).toBeNull();
    expect(staleAgainstHead(`${head}+dirty ${nonce}`, head)).toBeNull();
    expect(staleAgainstHead(`${old} ${nonce}`, '')).toBeNull();
  });
  it('names both commits when the stamp is another commit', () => {
    expect(staleAgainstHead(`${old} ${nonce}`, head)).toContain('built from bbbbbbb, but HEAD is aaaaaaa');
  });
});
