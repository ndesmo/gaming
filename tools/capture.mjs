#!/usr/bin/env node
/**
 * Capture reference views of the game for visual review: fixed viewpoints, rendered in the test
 * build, written as PNGs plus one contact sheet. The critic and art reviews look at these; a
 * before/after pair of runs is the evidence for a visual change (QUALITY.md, "Evidence").
 *
 *   npm run capture                       # all views -> .captures/<stamp>/
 *   npm run capture -- --views start,dim-ring --out .captures/mine
 *   npm run capture -- --quality low      # the low-quality renderer
 *   STUDIO_GPU=1 npm run capture          # real GPU (desktop session), else SwiftShader
 *
 * Each worktree captures on its own port (tools/port.mjs). The run always builds and starts its own
 * server, refuses a port something else already answers on (pass `--reuse` to accept a server
 * you started yourself), checks the served build stamp against its own build in dist-capture (never the playtests'
 * dist-test, so a capture and a playtest can run at once in one worktree), stops the server even
 * when a view throws, and records the stamp (commit, +dirty, nonce) in captures.json (#70).
 *
 * Views are checkpoints, not gameplay: they teleport and aim the camera. Gameplay evidence comes
 * from playtests with real input (tests/playtest/).
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assertServesBuild, REPO_ROOT, worktreePort } from './port.mjs';

// name: [x, z, playerYaw, cameraYaw, cameraPitch, flags]
export const VIEWS = {
  start: [-27, 41, 2.6, 2.6, 0.3, []],
  'start-reverse': [-26, 38, -0.6, -0.6, 0.25, []],
  keeper: [-21.5, 33.5, 2.4, 2.4, 0.2, []],
  glade: [-10, 22, 2.4, 2.4, 0.45, []],
  briars: [-6, 16, 2.8, 2.8, 0.35, ['met-keeper']],
  'dim-ring': [24, -24, 1.57, 1.57, 0.35, ['met-keeper', 'briars-cleared']],
  north: [0, -30, 3.14, 3.14, 0.05, []],
  secret: [-52, -27, 0.8, 0.8, 0.3, []],
};

const FLAGS = new Set(['reuse']); // flags that take no value
const OPTIONS = new Set(['views', 'out', 'port', 'quality', 'dist']);
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i], name = a.slice(2), next = process.argv[i + 1];
  if (!a.startsWith('--') || !(FLAGS.has(name) || OPTIONS.has(name))) usage(`unknown argument ${a}`);
  if (FLAGS.has(name)) { args[name] = true; continue; }
  if (next === undefined || next.startsWith('--')) usage(`${a} needs a value`);
  args[name] = next; i++;
}
function usage(why) {
  console.error(`${why}
usage: capture.mjs [--views a,b] [--out dir] [--port n] [--quality low] [--reuse] [--dist dir]`);
  process.exit(2);
}
const views = (args.views ? args.views.split(',') : Object.keys(VIEWS));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = resolve(args.out ?? join('.captures', stamp));
const port = Number(args.port ?? worktreePort() + 1);
const origin = `http://localhost:${port}`;
const url = `${origin}/?test=1${args.quality === 'low' ? '&quality=low' : ''}`;
const gpu = process.env.STUDIO_GPU === '1';
// Captures build into their own directory, not the playtests' dist-test, so a capture started
// while a playtest runs in the same worktree cannot rebuild that playtest's build under it.
// `--dist` names the build whose stamp a `--reuse` server must serve.
const dist = resolve(REPO_ROOT, args.dist ?? 'dist-capture');

/** Whether anything answers on the port, on either loopback: `localhost` may resolve to only one. */
async function up() {
  const hosts = ['localhost', '127.0.0.1', '[::1]'];
  const answers = await Promise.all(hosts.map(async (h) => {
    try { await fetch(`http://${h}:${port}/`); return true; } catch { return false; }
  }));
  return answers.some(Boolean);
}

/** Stop the preview server and its children (on Windows, kill() would stop only the shell), and wait. */
async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  const gone = new Promise((r) => child.once('exit', r));
  if (process.platform === 'win32') {
    const k = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    await new Promise((r) => k.once('exit', r));
  } else child.kill();
  await Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]);
}

async function main() {
  mkdirSync(out, { recursive: true });
  const reuse = args.reuse === true;
  if (await up() && !reuse) throw new Error(`${origin} already answers: not this run's server. Stop it, or pass --port (or --reuse for a server you started).`);
  let server = null;
  try {
    if (!reuse) {
      const shell = process.platform === 'win32';
      const build = spawn('npx', ['vite', 'build', '--mode', 'test', '--outDir', dist], { stdio: 'inherit', shell, cwd: REPO_ROOT });
      await new Promise((r, j) => build.on('exit', (c) => (c ? j(new Error('build failed')) : r())));
      server = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: 'ignore', shell, cwd: REPO_ROOT });
      for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
      if (!(await up())) throw new Error(`the preview server for ${dist} did not start on ${origin} within 30 s`);
    }
    const build = await assertServesBuild(origin, dist);
    console.log(`capturing build ${build} from ${origin}`);
    await shoot(build);
  } finally {
    await stopServer(server);
  }
}

async function shoot(build) {
  const browser = await chromium.launch({
    headless: !gpu,
    args: gpu ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    await shootWith(browser, build);
  } finally {
    await browser.close();
  }
}

async function shootWith(browser, build) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const shots = [];
  for (const name of views) {
    const v = VIEWS[name];
    if (!v) { console.error(`unknown view ${name}; known: ${Object.keys(VIEWS).join(', ')}`); continue; }
    await page.goto(url);
    await page.waitForFunction(() => window.__game?.ready, null, { timeout: 60000 });
    await page.keyboard.press('KeyE'); // leave the title screen with a real key press
    await page.evaluate(([x, z, py, cy, cp, flags]) => {
      const g = window.__game;
      g.setFlags(flags);
      g.step(1);
      g.teleport(x, z, py);
      g.setCamera(cy, cp);
      g.step(90); // let the camera and fades settle
    }, v);
    const file = join(out, `${name}.png`);
    await page.screenshot({ path: file });
    const state = await page.evaluate(() => window.__game.state());
    shots.push({ name, file, render: state.render });
    console.log(`${name}: ${file} (draw calls ${state.render.calls}, triangles ${state.render.triangles})`);
  }
  // A contact sheet: every view on one page, for a reviewer's first look.
  const sheet = `<html><body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(3,1fr);gap:4px">${shots
    .map((s) => `<figure style="margin:0;position:relative"><img src="${s.name}.png" style="width:100%"><figcaption style="position:absolute;left:6px;top:4px;color:#fff;font:14px sans-serif;text-shadow:0 1px 2px #000">${s.name}</figcaption></figure>`)
    .join('')}</body></html>`;
  writeFileSync(join(out, 'sheet.html'), sheet);
  const sp = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await sp.goto(`file://${join(out, 'sheet.html').replace(/\\/g, '/')}`);
  await sp.screenshot({ path: join(out, 'sheet.png'), fullPage: true });
  writeFileSync(join(out, 'captures.json'), JSON.stringify({ url, build, gpu, views: shots, errors }, null, 2));
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  console.log(`contact sheet: ${join(out, 'sheet.png')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
