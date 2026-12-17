import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const cli = join(root, 'cli.js');
const project = mkdtempSync(join(tmpdir(), 'ai-qa-inbox-test-'));
const temporaryRoot = resolve(tmpdir()).toLowerCase() + '\\';
let server;
let origin;

function addEntry(summary, commit) {
  execFileSync(process.execPath, [cli, 'add', '--summary', summary, '--url', 'http://127.0.0.1:4317/', '--commit', commit], {
    cwd: project,
    stdio: 'pipe',
  });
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
  const html = await page.text();
  assert.match(html, /id="confirm-dialog"/);
  assert.match(html, /entry-delete/);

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
  assert.equal(deleted.status, 204);
  assert.deepEqual(await list(), []);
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
