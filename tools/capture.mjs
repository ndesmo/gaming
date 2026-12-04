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
 * Views are checkpoints, not gameplay: they teleport and aim the camera. Gameplay evidence comes
 * from playtests with real input (tests/playtest/).
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// name: [x, z, playerYaw, cameraYaw, cameraPitch, flags]
export const VIEWS = {
  start: [-27, 41, 2.6, 2.6, 0.3, []],
  'start-reverse': [-26, 38, -0.6, -0.6, 0.25, []],
  pell: [-21.5, 33.5, 2.4, 2.4, 0.2, []],
  glade: [-10, 22, 2.4, 2.4, 0.45, []],
  briars: [-6, 16, 2.8, 2.8, 0.35, ['met-pell']],
  'dim-ring': [24, -24, 1.57, 1.57, 0.35, ['met-pell', 'briars-cleared']],
  'great-tree': [0, -30, 3.14, 3.14, 0.05, []],
  secret: [-52, -27, 0.8, 0.8, 0.3, []],
};

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith('--') ? [...acc, [a.slice(2), arr[i + 1]]] : acc), []));
const views = (args.views ? args.views.split(',') : Object.keys(VIEWS));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = resolve(args.out ?? join('.captures', stamp));
const port = Number(args.port ?? 4175);
const url = `http://localhost:${port}/?test=1${args.quality === 'low' ? '&quality=low' : ''}`;
const gpu = process.env.STUDIO_GPU === '1';

async function up() {
  try { return (await fetch(`http://localhost:${port}`)).ok; } catch { return false; }
}

/** Stop the preview server and its children (on Windows, kill() would stop only the shell). */
function stopServer(child) {
  if (!child) return;
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill();
}

async function main() {
  mkdirSync(out, { recursive: true });
  let server = null;
  if (!(await up())) {
    const shell = process.platform === 'win32';
    const build = spawn('npm', ['run', 'build:test'], { stdio: 'inherit', shell });
    await new Promise((r, j) => build.on('exit', (c) => (c ? j(new Error('build failed')) : r())));
    server = spawn('npx', ['vite', 'preview', '--outDir', 'dist-test', '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: 'ignore', shell });
    for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch({
    headless: !gpu,
    args: gpu ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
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
  writeFileSync(join(out, 'captures.json'), JSON.stringify({ url, gpu, views: shots, errors }, null, 2));
  await browser.close();
  stopServer(server);
  if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exitCode = 1; }
  console.log(`contact sheet: ${join(out, 'sheet.png')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
