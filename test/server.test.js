import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const cli = join(root, 'cli.js');
const project = mkdtempSync(join(tmpdir(), 'ai-qa-inbox-test-'));
const temporaryRoot = resolve(tmpdir()).toLowerCase() + '\\';
let server;
let origin;

function addEntry(summary, commit, image, beforeImage) {
  const args = [cli, 'add', '--summary', summary, '--url', 'http://127.0.0.1:4317/', '--commit', commit];
  if (image) args.push('--image', image);
  if (beforeImage) args.push('--before-image', beforeImage);
  execFileSync(process.execPath, args, {
    cwd: project,
    stdio: 'pipe',
  });
}

function imageFixture(format, width, height) {
  if (format === 'png') {
    const data = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64');
    data.writeUInt32BE(width, 16);
    data.writeUInt32BE(height, 20);
    return data;
  }
  if (format === 'jpeg') {
    const data = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x07, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0xff, 0xd9]);
    return data;
  }
  if (format === 'webp-vp8l') {
    const data = Buffer.alloc(25);
    data.write('RIFF', 0);
    data.writeUInt32LE(17, 4);
    data.write('WEBP', 8);
    data.write('VP8L', 12);
    data.writeUInt32LE(5, 16);
    data[20] = 0x2f;
    data[21] = (width - 1) & 0xff;
    data[22] = (((width - 1) >> 8) & 0x3f) | (((height - 1) & 0x03) << 6);
    data[23] = (height - 1) >> 2;
    data[24] = ((height - 1) >> 10) & 0x0f;
    return data;
  }
  if (format === 'webp-vp8') {
    const data = Buffer.alloc(30);
    data.write('RIFF', 0);
    data.writeUInt32LE(22, 4);
    data.write('WEBP', 8);
    data.write('VP8 ', 12);
    data.writeUInt32LE(10, 16);
    data[23] = 0x9d;
    data[24] = 0x01;
    data[25] = 0x2a;
    data.writeUInt16LE(width, 26);
    data.writeUInt16LE(height, 28);
    return data;
  }
  const data = Buffer.alloc(30);
  data.write('RIFF', 0);
  data.writeUInt32LE(22, 4);
  data.write('WEBP', 8);
  data.write('VP8X', 12);
  data.writeUInt32LE(10, 16);
  data.writeUIntLE(width - 1, 24, 3);
  data.writeUIntLE(height - 1, 27, 3);
  return data;
}

function startServer() {
  server = spawn(process.execPath, [cli, 'serve', '--port', '0'], {
    cwd: project,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolveOrigin, reject) => {
    let output = '';
    let errors = '';
    const timer = setTimeout(() => reject(new Error(`Server did not start. ${errors}`)), 10_000);
    server.stdout.setEncoding('utf8');
    server.stderr.setEncoding('utf8');
    server.stdout.on('data', chunk => {
      output += chunk;
      const match = /AI QA Inbox: (http:\/\/127\.0\.0\.1:\d+)\//.exec(output);
      if (match) {
        clearTimeout(timer);
        resolveOrigin(match[1]);
      }
    });
    server.stderr.on('data', chunk => { errors += chunk; });
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => {
      if (!origin) {
        clearTimeout(timer);
        reject(new Error(`Server exited before it reported a URL (code ${code}). ${errors}`));
      }
    });
  });
}

before(async () => {
  addEntry('Individual delete fixture', 'test-delete-fixture');
  origin = await startServer();
});

test('init refreshes the bundled skill only when explicitly requested', () => {
  const initProject = join(project, 'init-fixture');
  mkdirSync(initProject);
  const runInit = (...args) => execFileSync(process.execPath, [cli, 'init', ...args], { cwd: initProject, encoding: 'utf8' });
  const skillPath = join(initProject, '.agents', 'skills', 'ai-qa-inbox', 'SKILL.md');
  const bundledSkill = readFileSync(join(root, 'skills', 'ai-qa-inbox', 'SKILL.md'), 'utf8');

  assert.match(runInit(), /Installed agent skill/);
  assert.match(readFileSync(join(initProject, '.gitignore'), 'utf8'), /\.ai-qa-inbox\//);
  assert.equal(existsSync(join(initProject, '.ai-qa-inbox')), false);
  writeFileSync(skillPath, 'custom skill');
  assert.match(runInit(), /Kept existing agent skill/);
  assert.equal(readFileSync(skillPath, 'utf8'), 'custom skill');
  assert.match(runInit('--update-skill'), /Updated agent skill/);
  assert.equal(readFileSync(skillPath, 'utf8'), bundledSkill);
  assert.equal(existsSync(join(initProject, '.ai-qa-inbox')), false);
});

test('CLI subcommand help shows relevant options without parsing them as arguments', () => {
  assert.match(execFileSync(process.execPath, [cli, '--help'], { cwd: project, encoding: 'utf8' }), /ai-qa-inbox doctor/);
  const output = execFileSync(process.execPath, [cli, 'add', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(output, /Usage: ai-qa-inbox add/);
  assert.match(output, /--details-file <path>/);
  assert.match(output, /--image <path>/);
  assert.match(output, /--before-image <path>/);
  assert.match(output, /--visuals-file <path>/);
  assert.match(output, /--commit-url <url>/);
  assert.match(output, /Local preview URLs get a brief reachability check/);
  assert.match(execFileSync(process.execPath, [cli, 'capture', '--help'], { cwd: project, encoding: 'utf8' }), /--storage-state <file>/);
  assert.match(execFileSync(process.execPath, [cli, 'doctor', '--help'], { cwd: project, encoding: 'utf8' }), /read-only/);
  assert.match(execFileSync(process.execPath, [cli, 'doctor', '--help'], { cwd: project, encoding: 'utf8' }), /local-inbox-url/);
  assert.match(execFileSync(process.execPath, [cli, 'doctor', '--help'], { cwd: project, encoding: 'utf8' }), /--previews/);
  assert.match(execFileSync(process.execPath, [cli, 'clear', '-h'], { cwd: project, encoding: 'utf8' }), /--dry-run/);
  assert.equal(execFileSync(process.execPath, [cli, '--version'], { cwd: project, encoding: 'utf8' }).trim(), JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
});

test('doctor checks project setup without creating or changing files', () => {
  const doctorProject = join(project, 'doctor-fixture');
  mkdirSync(doctorProject);
  const runDoctor = () => execFileSync(process.execPath, [cli, 'doctor'], { cwd: doctorProject, encoding: 'utf8' });
  const database = join(doctorProject, '.ai-qa-inbox', 'queue.sqlite');
  const missingSetup = runDoctor();
  assert.match(missingSetup, /PASS Node\.js/);
  assert.match(missingSetup, /Built-in SQLite module is available/);
  assert.match(missingSetup, /not ignored by Git/);
  assert.match(missingSetup, /Agent Skill is not installed/);
  assert.match(missingSetup, /Optional screenshot capture is not set up/);
  assert.match(missingSetup, /database will be created/);
  assert.equal(existsSync(database), false);

  const runInit = (...args) => execFileSync(process.execPath, [cli, 'init', ...args], { cwd: doctorProject, encoding: 'utf8' });
  runInit();
  const skill = join(doctorProject, '.agents', 'skills', 'ai-qa-inbox', 'SKILL.md');
  writeFileSync(skill, 'custom skill');
  const customSkill = runDoctor();
  assert.match(customSkill, /installed Agent Skill differs/);
  assert.equal(readFileSync(skill, 'utf8'), 'custom skill');
  assert.equal(existsSync(database), false);

  runInit('--update-skill');
  assert.match(runDoctor(), /installed Agent Skill matches this package/);
  assert.equal(existsSync(database), false);

  const playwrightPath = join(doctorProject, 'node_modules', 'playwright');
  mkdirSync(playwrightPath, { recursive: true });
  writeFileSync(join(playwrightPath, 'package.json'), JSON.stringify({ name: 'playwright', main: 'index.js' }));
  writeFileSync(join(playwrightPath, 'index.js'), 'exports.chromium = { launch() {} };');
  assert.match(runDoctor(), /Playwright is installed for optional screenshot capture/);
  assert.equal(existsSync(database), false);
});

test('doctor checks an existing queue database without mutating its entries', () => {
  const before = new DatabaseSync(join(project, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  const beforeCount = before.prepare('SELECT count(*) AS count FROM entries').get().count;
  before.close();
  const output = execFileSync(process.execPath, [cli, 'doctor'], { cwd: project, encoding: 'utf8' });
  assert.match(output, new RegExp(`Queue database is healthy \\(${beforeCount} ${beforeCount === 1 ? 'entry' : 'entries'}\\)`));
  const after = new DatabaseSync(join(project, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  assert.equal(after.prepare('SELECT count(*) AS count FROM entries').get().count, beforeCount);
  after.close();
});

test('doctor fails safely on a corrupt queue database without changing it', () => {
  const doctorProject = join(project, 'doctor-corrupt-fixture');
  const queueDirectory = join(doctorProject, '.ai-qa-inbox');
  const database = join(queueDirectory, 'queue.sqlite');
  mkdirSync(queueDirectory, { recursive: true });
  const corruptBytes = Buffer.from('not a SQLite database');
  writeFileSync(database, corruptBytes);

  assert.throws(() => execFileSync(process.execPath, [cli, 'doctor'], { cwd: doctorProject, encoding: 'utf8' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stdout, /FAIL Could not read the queue database/);
    return true;
  });
  assert.deepEqual(readFileSync(database), corruptBytes);
});

test('doctor compares an explicitly requested local server version', async () => {
  const current = execFileSync(process.execPath, [cli, 'doctor', '--url', `${origin}/`], { cwd: project, encoding: 'utf8' });
  const appVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  assert.match(current, new RegExp(`Local inbox server is running version ${appVersion}`));

  const staleServer = createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Old inbox</title>');
  });
  const listening = once(staleServer, 'listening');
  staleServer.listen(0, '127.0.0.1');
  await listening;
  const stalePort = staleServer.address().port;
  const url = `http://127.0.0.1:${stalePort}/`;
  try {
    const stale = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [cli, 'doctor', '--url', url], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      let errors = '';
      child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
      child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
      child.once('error', reject);
      child.once('close', code => code === 1 ? resolve(output) : reject(new Error(`doctor exited ${code}: ${errors}`)));
    });
    assert.match(stale, /FAIL This server does not report its AI QA Inbox version/);
    assert.match(stale, /Restart it with `npx ai-qa-inbox serve`/);
    assert.match(stale, /1 check failed/);
  } finally {
    const closed = once(staleServer, 'close');
    staleServer.close();
    await closed;
  }

  const mismatchedServer = createServer((request, response) => {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-AI-QA-Inbox-Version': '0.0.1',
    }).end('<!doctype html><title>Old inbox</title>');
  });
  const mismatchedListening = once(mismatchedServer, 'listening');
  mismatchedServer.listen(0, '127.0.0.1');
  await mismatchedListening;
  try {
    const mismatchedUrl = `http://127.0.0.1:${mismatchedServer.address().port}/`;
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [cli, 'doctor', '--url', mismatchedUrl], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      let errors = '';
      child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
      child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
      child.once('error', reject);
      child.once('close', code => code === 1 ? resolve(output) : reject(new Error(`doctor exited ${code}: ${errors}`)));
    });
    assert.match(result, /FAIL This server runs AI QA Inbox 0\.0\.1/);
    assert.match(result, /Restart it with `npx ai-qa-inbox serve`/);
  } finally {
    const closed = once(mismatchedServer, 'close');
    mismatchedServer.close();
    await closed;
  }

  const unreachable = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, 'doctor', '--url', `http://127.0.0.1:${stalePort}/`], { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let errors = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
    child.once('error', reject);
    child.once('close', code => code === 1 ? resolve(output) : reject(new Error(`doctor exited ${code}: ${errors}`)));
  });
  assert.match(unreachable, /FAIL Could not reach the local inbox server/);

  assert.throws(() => execFileSync(process.execPath, [cli, 'doctor', '--url', 'https://example.com/'], { cwd: project, encoding: 'utf8' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr, /must be the root of a local inbox/);
    return true;
  });
});

test('capture uses the project Playwright package and writes a bounded PNG', () => {
  const captureProject = join(project, 'capture-command');
  const playwrightDirectory = join(captureProject, 'node_modules', 'playwright');
  mkdirSync(playwrightDirectory, { recursive: true });
  writeFileSync(join(captureProject, 'package.json'), JSON.stringify({ name: 'capture-fixture' }));
  writeFileSync(join(playwrightDirectory, 'package.json'), JSON.stringify({ name: 'playwright', main: 'index.cjs' }));
  writeFileSync(join(captureProject, 'storage-state.json'), JSON.stringify({ cookies: [], origins: [] }));
  const logPath = join(captureProject, 'playwright-log.json');
  const screenshot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64');
  writeFileSync(join(playwrightDirectory, 'index.cjs'), `
    const fs = require('node:fs');
    const png = Buffer.from('${screenshot.toString('base64')}', 'base64');
    const note = (key, value) => {
      let log = {};
      try { log = JSON.parse(fs.readFileSync(process.env.QA_CAPTURE_LOG, 'utf8')); } catch {}
      log[key] = value;
      fs.writeFileSync(process.env.QA_CAPTURE_LOG, JSON.stringify(log));
    };
    exports.chromium = { launch: async options => {
      note('launch', options);
      return {
        newContext: async options => {
          note('context', options);
          return { newPage: async () => ({
            goto: async (url, options) => note('goto', { url, options }),
            locator: selector => ({
              count: async () => Number(process.env.QA_CAPTURE_MATCHES || 1),
              waitFor: async options => note('waitFor', { selector, options }),
              screenshot: async options => { note('elementScreenshot', { selector, options }); return png; },
            }),
            screenshot: async options => { note('pageScreenshot', options); return png; },
          }) };
        },
        close: async () => note('closed', true),
      };
    } };
  `);
  const output = join(captureProject, 'artifacts', 'profile.png');
  const result = execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/', '--output', output,
    '--selector', '[data-qa="profile-card"]', '--wait-for', '#profile-ready',
    '--viewport', '390x844', '--storage-state', 'storage-state.json', '--timeout', '8000',
  ], { cwd: captureProject, encoding: 'utf8', env: { ...process.env, QA_CAPTURE_LOG: logPath } });
  const log = JSON.parse(readFileSync(logPath, 'utf8'));
  assert.deepEqual(log.launch, { headless: true });
  assert.deepEqual(log.context.viewport, { width: 390, height: 844 });
  assert.equal(log.context.storageState, join(captureProject, 'storage-state.json'));
  assert.deepEqual(log.goto, { url: 'http://localhost:3000/profile/', options: { waitUntil: 'domcontentloaded', timeout: 8000 } });
  assert.deepEqual(log.waitFor, { selector: '#profile-ready', options: { state: 'visible', timeout: 8000 } });
  assert.equal(log.elementScreenshot.selector, '[data-qa="profile-card"]');
  assert.equal(log.elementScreenshot.options.timeout, 8000);
  assert.equal(log.closed, true);
  assert.deepEqual(readFileSync(output), screenshot);
  assert.match(result, /Captured element/);
  assert.equal(existsSync(join(captureProject, '.ai-qa-inbox')), false);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'https://example.test/', '--output', 'multiple.png', '--selector', '.row',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath, QA_CAPTURE_MATCHES: '3' } }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /matched 3.*more specific CSS selector/);
    return true;
  });
  assert.equal(existsSync(join(captureProject, 'multiple.png')), false);

  rmSync(logPath);
  execFileSync(process.execPath, [cli, 'capture', '--url', 'https://example.test/', '--output', 'page.png'], {
    cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath },
  });
  assert.ok(JSON.parse(readFileSync(logPath, 'utf8')).pageScreenshot);
});

test('Reveal paints the clipped before image above the after image', () => {
  const dashboard = readFileSync(join(root, 'dashboard.html'), 'utf8');
  assert.match(dashboard, /\.visual-panel\s*\{[^}]*margin:\s*0;/);
  assert.match(dashboard, /\.comparison-wipe-before-clip\s*\{[^}]*z-index:\s*1;[^}]*background:\s*#e9eeea;/);
  assert.match(dashboard, /\.comparison-wipe\s*\{[^}]*background:\s*#e9eeea;/);
  assert.match(dashboard, /\.comparison-wipe-divider, \.comparison-wipe-label\s*\{\s*z-index:\s*2;/);
  assert.match(dashboard, /<div class="comparison-wipe-before-clip"><img id="comparison-wipe-before"[^>]*><\/div>\s*<img id="comparison-wipe-after"/);
});

after(async () => {
  if (server && server.exitCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 2_000))]);
  }
  if (!project.toLowerCase().startsWith(temporaryRoot)) throw new Error('Refusing to remove a project outside the temporary directory.');
  rmSync(project, { recursive: true, force: true });
});

test('delete and reviewed cleanup require same-origin action headers', async () => {
  const page = await fetch(origin);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-ai-qa-inbox-version'), JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
  const html = await page.text();
  assert.match(html, new RegExp(`<title>QA Inbox · ${basename(project)} · AI QA Inbox v${JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version}</title>`));
  assert.match(html, new RegExp(`<span class="project-name" id="project-name" title="Project: ${basename(project)}">${basename(project)}</span>`));
  assert.match(html, /id="confirm-dialog"/);
  assert.match(html, /id="undo-delete"/);
  assert.match(html, /id="export-view"/);
  assert.match(html, /placeholder="Summary, notes, labels, commit or URL"/);
  assert.match(html, /entry\.image_label,[\s\S]*\.\.\.\(entry\.visuals \|\| \[\]\)\.map\(capture => capture\.label\)/);
  assert.match(html, /normalizeSearch\(searchControl\.value\)\.split\(\/\\s\+\/\)\.filter\(Boolean\)/);
  assert.match(html, /terms\.every\(term => searchable\.includes\(term\)\)/);
  assert.match(html, /Changes in this view:/);
  assert.match(html, /captures\.map\(capture => markdownText\(capture\.label\)\)/);
  assert.match(html, /entry-delete/);
  assert.match(html, /href="\/settings"/);
  assert.match(html, /Copy agent setup prompt/);
  assert.match(html, /visual-comparison/);
  assert.match(html, /Visual comparison for/);
  assert.match(html, /id="comparison-dialog"/);
  const settingsPage = await fetch(`${origin}/settings`);
  assert.equal(settingsPage.headers.get('x-ai-qa-inbox-version'), page.headers.get('x-ai-qa-inbox-version'));
  assert.equal(settingsPage.status, 200);
  const settingsHtml = await settingsPage.text();
  const appVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  assert.ok(html.includes(`<span class="app-version" id="app-version" title="AI QA Inbox v${appVersion}">v${appVersion}</span>`));
  assert.ok(settingsHtml.includes(`document.title = \`Settings · \${document.querySelector('#project-name').textContent} · AI QA Inbox v${appVersion}\`;`));
  assert.match(html, /id="comparison-capture-switch" role="group" aria-label="Choose viewport"/);
  assert.match(html, /id="comparison-before"/);
  assert.match(html, /id="comparison-after"/);
  assert.match(html, /id="comparison-reveal"/);
  assert.match(html, /id="comparison-wipe-range" type="range"/);
  assert.match(html, /id="comparison-image-info" aria-live="polite"/);
  assert.match(html, /id="comparison-zoom-in"/);
  assert.match(html, /id="comparison-pan" aria-pressed="false" disabled/);
  assert.match(html, /id="comparison-reset-view"/);
  assert.match(html, /aria-label="Reveal the before screenshot"/);
  assert.match(html, /aspect-ratio: var\(--comparison-aspect/);
  assert.match(html, /Different screenshot sizes:/);
  assert.match(html, /Each side shows its saved capture as-is; pixels visible in Before are part of the before image/);
  assert.match(html, /comparisonView === 'reveal'/);
  assert.match(html, /function updateComparisonAspect\(\)/);
  assert.match(html, /function updateComparisonViewport\(\)/);
  assert.match(html, /function onComparisonPointerMove\(event\)/);
  assert.match(html, /function comparisonCaptures\(entry\)/);
  assert.match(html, /Compare before and after for/);
  assert.match(html, /ArrowLeft/);
  assert.doesNotMatch(html, /id="order"|id="filter"|id="auto-refresh"/);
  assert.match(settingsHtml, /id="settings-page"/);
  assert.match(settingsHtml, /Auto-remove when marked reviewed/);
  assert.match(settingsHtml, /id="settings-order"/);
  assert.match(settingsHtml, /id="settings-filter"/);
  assert.match(settingsHtml, /id="settings-auto-refresh"/);

  const list = async () => fetch(`${origin}/entries`).then(response => response.json());
  let [entry] = await list();
  assert.equal(entry.summary, 'Individual delete fixture');

  const forbiddenDelete = await fetch(`${origin}/entries/${entry.id}`, { method: 'DELETE' });
  assert.equal(forbiddenDelete.status, 403);
  assert.equal((await list()).length, 1);

  const wrongOrigin = await fetch(`${origin}/entries/${entry.id}`, {
    method: 'DELETE',
    headers: { Origin: 'http://example.test', 'X-QA-Action': 'delete' },
  });
  assert.equal(wrongOrigin.status, 403);
  assert.equal((await list()).length, 1);

  const deleted = await fetch(`${origin}/entries/${entry.id}`, {
    method: 'DELETE',
    headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(deleted.status, 200, await deleted.clone().text());
  const { token } = await deleted.json();
  assert.match(token, /^[a-f0-9-]{36}$/);
  assert.deepEqual(await list(), []);
  const undoAvailability = await fetch(`${origin}/undo-delete`);
  assert.equal(undoAvailability.status, 200);
  assert.equal((await undoAvailability.json()).token, token);
  const forbiddenUndo = await fetch(`${origin}/undo-delete/${token}`, { method: 'POST' });
  assert.equal(forbiddenUndo.status, 403);
  const restored = await fetch(`${origin}/undo-delete/${token}`, {
    method: 'POST',
    headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  });
  assert.equal(restored.status, 204);
  assert.equal((await list())[0].summary, 'Individual delete fixture');
  assert.equal((await fetch(`${origin}/undo-delete`)).status, 404);
  assert.equal((await fetch(`${origin}/undo-delete/${token}`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  })).status, 404);
  const removedAgain = await fetch(`${origin}/entries/${entry.id}`, {
    method: 'DELETE', headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(removedAgain.status, 200);
  const expiringUndo = await removedAgain.json();
  const db = new DatabaseSync(join(project, '.ai-qa-inbox', 'queue.sqlite'));
  db.prepare('UPDATE undo_entry SET deleted_at = ? WHERE slot = 1').run(Date.now() - 31_000);
  db.close();
  const expired = await fetch(`${origin}/undo-delete/${expiringUndo.token}`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  });
  assert.equal(expired.status, 404);
  assert.equal((await fetch(`${origin}/undo-delete`)).status, 404);
  const missing = await fetch(`${origin}/entries/${entry.id}`, {
    method: 'DELETE',
    headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(missing.status, 404);

  addEntry('Reviewed cleanup fixture', 'test-clear-fixture');
  [entry] = await list();
  const review = await fetch(`${origin}/entries/${entry.id}/1`, {
    method: 'POST',
    headers: { Origin: origin, 'X-QA-Action': 'review' },
  });
  assert.equal(review.status, 204);

  const forbiddenClear = await fetch(`${origin}/clear-reviewed`, { method: 'POST' });
  assert.equal(forbiddenClear.status, 403);
  assert.equal((await list()).length, 1);

  const cleared = await fetch(`${origin}/clear-reviewed`, {
    method: 'POST',
    headers: { Origin: origin, 'X-QA-Action': 'clear-reviewed' },
  });
  assert.equal(cleared.status, 200);
  assert.deepEqual(await cleared.json(), { removed: 1 });
  assert.deepEqual(await list(), []);
});

test('add enforces the dashboard summary limit', async () => {
  const maximumSummary = 'x'.repeat(500);
  addEntry(maximumSummary, 'test-max-summary');
  const entries = await fetch(`${origin}/entries`).then(response => response.json());
  const accepted = entries.find(entry => entry.commit_ref === 'test-max-summary');
  assert.equal(accepted.summary.length, 500);
  const removed = await fetch(`${origin}/entries/${accepted.id}`, {
    method: 'DELETE', headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(removed.status, 200);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'x'.repeat(501), '--url', 'http://127.0.0.1:4317/',
  ], { cwd: project, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Keep the summary under 500 characters/);
    return true;
  });
});

test('add warns about mismatched screenshot dimensions for PNG, JPEG, all WebP variants, and labelled captures', () => {
  const fixture = join(project, 'dimension-warning-fixture');
  mkdirSync(fixture);
  for (const [format, extension] of [['png', 'png'], ['jpeg', 'jpg'], ['webp-vp8x', 'webp'], ['webp-vp8l', 'webp'], ['webp-vp8', 'webp']]) {
    const before = join(fixture, `before.${extension}`);
    const after = join(fixture, `after.${extension}`);
    writeFileSync(before, imageFixture(format, 40, 24));
    writeFileSync(after, imageFixture(format, 48, 24));
    const output = execFileSync(process.execPath, [
      cli, 'add', '--summary', `Compare ${format} captures`, '--url', `${origin}/preview`,
      '--before-image', before, '--image', after, '--commit', `test-dimensions-${format}`,
    ], { cwd: fixture, encoding: 'utf8' });
    assert.match(output, /WARN Screenshot dimensions differ: Before \/ after: before 40 × 24, after 48 × 24/);
  }

  const matchedBefore = join(fixture, 'matched-before.png');
  const matchedAfter = join(fixture, 'matched-after.png');
  writeFileSync(matchedBefore, imageFixture('png', 40, 24));
  writeFileSync(matchedAfter, imageFixture('png', 40, 24));
  const matched = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare matching captures', '--url', `${origin}/preview`,
    '--before-image', matchedBefore, '--image', matchedAfter, '--commit', 'test-dimensions-match',
  ], { cwd: fixture, encoding: 'utf8' });
  assert.doesNotMatch(matched, /WARN Screenshot dimensions differ/);

  const manifestPath = join(fixture, 'captures.json');
  writeFileSync(manifestPath, JSON.stringify({ captures: [{ label: 'Mobile', before: 'before.png', after: 'after.png' }] }));
  const manifest = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare labelled captures', '--url', `${origin}/preview`,
    '--visuals-file', manifestPath, '--commit', 'test-dimensions-manifest',
  ], { cwd: fixture, encoding: 'utf8' });
  assert.match(manifest, /WARN Screenshot dimensions differ: Mobile: before 40 × 24, after 48 × 24/);
});

test('add warns about a broken local preview without blocking the inbox entry', async () => {
  const fixture = join(project, 'preview-health-fixture');
  mkdirSync(fixture);
  const preview = createServer((request, response) => {
    response.writeHead(request.url === '/missing' ? 404 : 200).end();
  });
  await new Promise((resolve, reject) => {
    preview.once('error', reject);
    preview.listen(0, '127.0.0.1', resolve);
  });
  const port = preview.address().port;
  const liveCheck = await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD' });
  assert.equal(liveCheck.status, 200);
  const runCli = (...args) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args], { cwd: fixture, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let errors = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve(output) : reject(new Error(`${args[0]} exited ${code}: ${errors}`)));
  });
  const add = (path, commit) => runCli(
    'add', '--summary', 'Check local preview', '--url', `http://127.0.0.1:${port}${path}`, '--commit', commit,
  );

  try {
    const reachable = await add('/', 'test-preview-reachable');
    assert.match(reachable, /Added to the QA inbox/);
    assert.doesNotMatch(reachable, /WARN Local preview/);

    const missingRoute = await add('/missing', 'test-preview-missing-route');
    assert.match(missingRoute, /WARN Local preview returned HTTP 404/);

    const queuedChecks = await runCli('doctor', '--previews');
    assert.match(queuedChecks, /PASS Local preview for Check local preview: responded successfully\./);
    assert.match(queuedChecks, /WARN Local preview for .*Local preview returned HTTP 404/);
  } finally {
    await new Promise((resolve, reject) => preview.close(error => error ? reject(error) : resolve()));
  }

  const offline = await add('/', 'test-preview-offline');
  assert.match(offline, /WARN Local preview could not be reached/);
  const offlineChecks = await runCli('doctor', '--previews');
  assert.match(offlineChecks, /WARN Local preview for .*Local preview could not be reached/);
  const external = await runCli('add', '--summary', 'External preview', '--url', 'https://example.test/', '--commit', 'test-preview-external');
  assert.match(external, /Added to the QA inbox/);
  assert.doesNotMatch(external, /WARN Local preview/);
  const allChecks = await runCli('doctor', '--previews');
  assert.doesNotMatch(allChecks, /example\.test/);
  const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  assert.equal(database.prepare('SELECT count(*) AS count FROM entries').get().count, 4);
  database.close();
});

test('labelled viewport comparisons are served and survive undo', async () => {
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64');
  const captures = [
    { label: 'Desktop', before: '../desktop-before.png', after: '../desktop-after.png' },
    { label: 'Mobile', before: '../mobile-before.png', after: '../mobile-after.png' },
  ];
  for (const imagePath of ['desktop-before.png', 'desktop-after.png', 'mobile-before.png', 'mobile-after.png']) {
    writeFileSync(join(project, imagePath), image);
  }
  const manifestDirectory = join(project, 'qa');
  mkdirSync(manifestDirectory);
  const manifestPath = join(manifestDirectory, 'visual-captures.json');
  writeFileSync(manifestPath, JSON.stringify({ captures }, null, 2));
  execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare desktop and mobile layouts', '--url', `${origin}/preview`,
    '--visuals-file', manifestPath, '--commit', 'test-viewport-comparison',
  ], { cwd: project, stdio: 'pipe' });

  const entries = await fetch(`${origin}/entries`).then(response => response.json());
  const entry = entries.find(item => item.commit_ref === 'test-viewport-comparison');
  assert.equal(entry.image_label, 'Desktop');
  assert.equal(entry.visuals.length, 1);
  assert.equal(entry.visuals[0].label, 'Mobile');
  for (const url of [entry.before_image_url, entry.image_url, entry.visuals[0].before_image_url, entry.visuals[0].image_url]) {
    const response = await fetch(new URL(url, origin));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), image);
  }

  const deleted = await fetch(`${origin}/entries/${entry.id}`, {
    method: 'DELETE', headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  const { token } = await deleted.json();
  assert.equal((await fetch(new URL(entry.visuals[0].image_url, origin))).status, 404);
  const restored = await fetch(`${origin}/undo-delete/${token}`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  });
  assert.equal(restored.status, 204);
  const restoredEntry = (await fetch(`${origin}/entries`).then(response => response.json())).find(item => item.id === entry.id);
  assert.deepEqual(restoredEntry.visuals.map(visual => visual.label), ['Mobile']);
  assert.equal((await fetch(new URL(restoredEntry.visuals[0].image_url, origin))).status, 200);
  assert.equal((await fetch(`${origin}/entries/${entry.id}/1`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'review' },
  })).status, 204);
  const cleared = await fetch(`${origin}/clear-reviewed`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'clear-reviewed' },
  });
  assert.deepEqual(await cleared.json(), { removed: 1 });
  assert.equal((await fetch(new URL(restoredEntry.visuals[0].image_url, origin))).status, 404);
});

test('invalid add data and serve ports do not create an inbox', () => {
  const invalidAddProject = join(project, 'invalid-add');
  const invalidServeProject = join(project, 'invalid-serve');
  mkdirSync(invalidAddProject);
  mkdirSync(invalidServeProject);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'A change', '--url', 'javascript:alert(1)',
  ], { cwd: invalidAddProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /absolute HTTP or HTTPS/);
    return true;
  });
  assert.equal(existsSync(join(invalidAddProject, '.ai-qa-inbox')), false);

  const validCapture = join(invalidAddProject, 'valid-capture.png');
  writeFileSync(validCapture, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64'));
  const invalidVisuals = join(invalidAddProject, 'invalid-visuals.json');
  writeFileSync(invalidVisuals, JSON.stringify({ captures: [
    { label: 'Desktop', before: 'valid-capture.png', after: 'valid-capture.png' },
    { label: 'desktop', before: 'valid-capture.png', after: 'valid-capture.png' },
  ] }));
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'A change', '--url', 'https://example.test/preview', '--visuals-file', invalidVisuals,
  ], { cwd: invalidAddProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Capture labels must be unique/);
    return true;
  });
  assert.equal(existsSync(join(invalidAddProject, '.ai-qa-inbox')), false);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'A change', '--url', 'https://example.test/preview', '--before-image', 'before.png',
  ], { cwd: invalidAddProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Provide --image with --before-image/);
    return true;
  });
  assert.equal(existsSync(join(invalidAddProject, '.ai-qa-inbox')), false);

  const oversizedBefore = join(invalidAddProject, 'oversized-before.png');
  const afterImage = join(invalidAddProject, 'after.png');
  writeFileSync(oversizedBefore, Buffer.alloc(3 * 1024 * 1024 + 1));
  writeFileSync(afterImage, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64'));
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'A change', '--url', 'https://example.test/preview', '--before-image', oversizedBefore, '--image', afterImage,
  ], { cwd: invalidAddProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Keep each screenshot under 3 MB/);
    return true;
  });
  assert.equal(existsSync(join(invalidAddProject, '.ai-qa-inbox')), false);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'A change', '--url', 'https://reviewer:secret@example.test/preview',
  ], { cwd: invalidAddProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Remove embedded username or password/);
    return true;
  });
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'A change', '--url', 'https://example.test/preview', '--commit', 'credential-url',
    '--commit-url', 'https://reviewer:secret@example.test/commit/credential-url',
  ], { cwd: invalidAddProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Remove embedded username or password/);
    return true;
  });
  assert.equal(existsSync(join(invalidAddProject, '.ai-qa-inbox')), false);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'serve', '--port', 'not-a-port',
  ], { cwd: invalidServeProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Invalid port/);
    return true;
  });
  assert.equal(existsSync(join(invalidServeProject, '.ai-qa-inbox')), false);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'javascript:alert(1)', '--output', 'capture.png',
  ], { cwd: invalidServeProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /absolute HTTP or HTTPS/);
    return true;
  });
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'https://example.test/', '--output', 'capture.jpg', '--viewport', '10x10',
  ], { cwd: invalidServeProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /PNG files/);
    return true;
  });
  assert.equal(existsSync(join(invalidServeProject, '.ai-qa-inbox')), false);
});

test('upgrades an existing queue schema without losing entries', () => {
  const legacyProject = join(project, 'legacy-schema');
  const queueDirectory = join(legacyProject, '.ai-qa-inbox');
  mkdirSync(queueDirectory, { recursive: true });
  const database = new DatabaseSync(join(queueDirectory, 'queue.sqlite'));
  database.exec(`
    CREATE TABLE entries (
      id TEXT PRIMARY KEY, summary TEXT NOT NULL, url TEXT NOT NULL,
      commit_ref TEXT UNIQUE, commit_url TEXT NOT NULL DEFAULT '', reviewed INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL DEFAULT '', image_mime TEXT NOT NULL DEFAULT '', image_data BLOB
    );
    CREATE TABLE undo_entry (
      slot INTEGER PRIMARY KEY CHECK(slot = 1), token TEXT NOT NULL, deleted_at INTEGER NOT NULL,
      id TEXT NOT NULL, summary TEXT NOT NULL, url TEXT NOT NULL, commit_ref TEXT,
      commit_url TEXT NOT NULL, reviewed INTEGER NOT NULL, details TEXT NOT NULL,
      image_mime TEXT NOT NULL, image_data BLOB
    );
    INSERT INTO entries (id, summary, url, commit_ref, commit_url, reviewed, details)
    VALUES ('legacy-entry', 'Existing queued change', 'http://127.0.0.1:4317/', 'legacy-commit', '', 0, 'Keep this note.');
  `);
  database.close();

  const beforePath = join(legacyProject, 'before.png');
  const afterPath = join(legacyProject, 'after.png');
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64');
  writeFileSync(beforePath, image);
  writeFileSync(afterPath, image);
  execFileSync(process.execPath, [
    cli, 'add', '--summary', 'New visual change', '--url', 'http://127.0.0.1:4317/',
    '--before-image', beforePath, '--image', afterPath, '--commit', 'new-visual-commit',
  ], { cwd: legacyProject, stdio: 'pipe' });

  const upgraded = new DatabaseSync(join(queueDirectory, 'queue.sqlite'));
  try {
    const entries = upgraded.prepare('SELECT summary, details, before_image_data, image_data, image_label FROM entries ORDER BY rowid').all();
    const undoColumns = upgraded.prepare('PRAGMA table_info(undo_entry)').all().map(column => column.name);
    const visualTables = upgraded.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('entry_visuals', 'undo_visuals')").all().map(row => row.name);
    assert.equal(entries.length, 2);
    assert.equal(entries[0].summary, 'Existing queued change');
    assert.equal(entries[0].details, 'Keep this note.');
    assert.equal(entries[0].image_label, 'Before / after');
    assert.deepEqual(Buffer.from(entries[1].before_image_data), image);
    assert.deepEqual(Buffer.from(entries[1].image_data), image);
    assert.ok(undoColumns.includes('before_image_mime'));
    assert.ok(undoColumns.includes('before_image_data'));
    assert.ok(undoColumns.includes('image_label'));
    assert.deepEqual(visualTables.sort(), ['entry_visuals', 'undo_visuals']);
  } finally {
    upgraded.close();
  }
});

test('editing validates fields, protects the route, and preserves review state', async () => {
  const screenshot = join(project, 'screenshot.png');
  const screenshotData = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64');
  const beforeScreenshot = join(project, 'before-screenshot.png');
  const beforeScreenshotData = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=', 'base64');
  writeFileSync(screenshot, screenshotData);
  writeFileSync(beforeScreenshot, beforeScreenshotData);
  addEntry('Editable change', 'test-edit-fixture', screenshot, beforeScreenshot);
  addEntry('Commit conflict change', 'test-conflict-fixture');
  const list = async () => fetch(`${origin}/entries`).then(response => response.json());
  const entries = await list();
  const editable = entries.find(entry => entry.commit_ref === 'test-edit-fixture');
  const conflict = entries.find(entry => entry.commit_ref === 'test-conflict-fixture');
  const headers = { Origin: origin, 'X-QA-Action': 'edit', 'Content-Type': 'application/json' };
  const payload = {
    summary: 'Updated change summary',
    url: 'https://example.test/preview',
    details: 'Check the corrected preview and instructions.',
    commit_ref: 'test-edit-updated',
    commit_url: 'https://example.test/commit/test-edit-updated',
  };

  assert.match(await (await fetch(origin)).text(), /id="edit-dialog"/);
  assert.equal((await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-QA-Action': 'edit' }, body: JSON.stringify(payload),
  })).status, 403);
  assert.equal((await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH', headers: { ...headers, Origin: 'http://example.test' }, body: JSON.stringify(payload),
  })).status, 403);

  const marked = await fetch(`${origin}/entries/${editable.id}/1`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'review' },
  });
  assert.equal(marked.status, 204);
  const edited = await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH', headers, body: JSON.stringify(payload),
  });
  assert.equal(edited.status, 204);
  const saved = (await list()).find(entry => entry.id === editable.id);
  assert.equal(saved.summary, payload.summary);
  assert.equal(saved.url, payload.url);
  assert.equal(saved.details, payload.details);
  assert.equal(saved.commit_ref, payload.commit_ref);
  assert.equal(saved.commit_url, payload.commit_url);
  assert.equal(saved.reviewed, 1);
  assert.equal(saved.image_url, `/entries/${editable.id}/image`);
  assert.equal(saved.before_image_url, `/entries/${editable.id}/before-image`);
  const preservedScreenshot = await fetch(`${origin}${saved.image_url}`);
  assert.equal(preservedScreenshot.status, 200);
  assert.equal(preservedScreenshot.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await preservedScreenshot.arrayBuffer()), screenshotData);
  const preservedBeforeScreenshot = await fetch(`${origin}${saved.before_image_url}`);
  assert.equal(preservedBeforeScreenshot.status, 200);
  assert.deepEqual(Buffer.from(await preservedBeforeScreenshot.arrayBuffer()), beforeScreenshotData);

  const invalidUrl = await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ ...payload, url: 'javascript:alert(1)' }),
  });
  assert.equal(invalidUrl.status, 400);
  const credentialUrl = await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ ...payload, commit_url: 'https://reviewer:secret@example.test/commit/updated' }),
  });
  assert.equal(credentialUrl.status, 400);
  assert.match((await credentialUrl.json()).error, /embedded username or password/);
  const longNotes = await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ ...payload, details: 'x'.repeat(1001) }),
  });
  assert.equal(longNotes.status, 400);
  const duplicateCommit = await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH', headers, body: JSON.stringify({ ...payload, commit_ref: conflict.commit_ref }),
  });
  assert.equal(duplicateCommit.status, 409);
  assert.match((await duplicateCommit.json()).error, /already belongs/);
  const deleted = await fetch(`${origin}/entries/${editable.id}`, {
    method: 'DELETE', headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(deleted.status, 200, await deleted.clone().text());
  const undoToken = (await deleted.json()).token;
  assert.deepEqual(await list(), [conflict]);
  const restored = await fetch(`${origin}/undo-delete/${undoToken}`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  });
  assert.equal(restored.status, 204);
  const restoredEntry = (await list()).find(entry => entry.id === editable.id);
  assert.equal(restoredEntry.reviewed, 1);
  assert.equal(restoredEntry.image_url, saved.image_url);
  assert.equal(restoredEntry.before_image_url, saved.before_image_url);
  assert.equal((await fetch(`${origin}${saved.image_url}`)).status, 200);
  assert.equal((await fetch(`${origin}${saved.before_image_url}`)).status, 200);
  assert.equal((await fetch(`${origin}/entries/00000000-0000-0000-0000-000000000000`, {
    method: 'PATCH', headers, body: JSON.stringify(payload),
  })).status, 404);
});
