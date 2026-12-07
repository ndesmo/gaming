import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../../tools/port.mjs';

// #70's promise, under test (critic, #202): a capture never shoots a server it did not start or
// whose build stamp is not this worktree's. A foreign server here answers like vite preview
// would with no version.txt: an HTML page for every path.
describe('capture refuses a foreign server', () => {
  let server: Server;
  let port = 0;
  const out = mkdtempSync(join(tmpdir(), 'capture-guard-'));
  // Async, so this process's own dummy server can answer while capture runs.
  const capture = (...extra: string[]) => new Promise<{ status: number | null; stderr: string }>((resolve) => {
    const child = spawn(process.execPath, [join(REPO_ROOT, 'tools', 'capture.mjs'), '--out', out, ...extra]);
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('exit', (status) => resolve({ status, stderr }));
  });

  beforeAll(async () => {
    server = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><html></html>'); });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    port = (server.address() as { port: number }).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('fails, without building, when something already answers on its port', async () => {
    const run = await capture('--port', String(port));
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('already answers');
  });

  it('fails with --reuse when the server does not serve this build', async () => {
    const run = await capture('--port', String(port), '--reuse');
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("is not serving this worktree's build");
  });

  it('rejects an option with no value instead of misreading it', async () => {
    const run = await capture('--views');
    expect(run.status).toBe(2);
    expect(run.stderr).toContain('--views needs a value');
  });
});
