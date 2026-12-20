import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { resolveInstalledPackageRoot } from './resolve-installed-package.mjs';

const packageRoot = resolveInstalledPackageRoot();
const project = mkdtempSync(join(tmpdir(), 'ai-qa-inbox-package-smoke-'));
const cli = join(packageRoot, 'cli.js');
const serverOutput = { stdout: '', stderr: '' };
let server;

function runCli(args) {
  const output = execFileSync(process.execPath, [cli, ...args], { cwd: project, encoding: 'utf8' });
  process.stdout.write(output);
  return output;
}

async function waitForDashboard() {
  return new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error(`serve did not print its URL within 10 seconds.\n${serverOutput.stderr}`)), 10_000);
    const onData = chunk => {
      serverOutput.stdout += chunk.toString();
      const match = /AI QA Inbox: (http:\/\/127\.0\.0\.1:\d+\/)/.exec(serverOutput.stdout);
      if (!match) return;
      clearTimeout(timer);
      resolveUrl(match[1]);
    };
    server.stdout.on('data', onData);
    server.stderr.on('data', chunk => { serverOutput.stderr += chunk.toString(); });
    server.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    server.once('exit', code => {
      clearTimeout(timer);
      reject(new Error(`serve exited before becoming ready (${code}).\n${serverOutput.stderr}`));
    });
  });
}

async function waitForExit() {
  if (server.exitCode !== null || server.signalCode !== null) return [server.exitCode, server.signalCode];
  return new Promise((resolveExit, reject) => {
    const timer = setTimeout(() => reject(new Error('serve did not stop after the termination signal.')), 5_000);
    server.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolveExit([code, signal]);
    });
  });
}

try {
  assert.ok(existsSync(cli), 'Run this script from a project with ai-qa-inbox installed; cli.js was not found.');
  const { version } = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));

  runCli(['--help']);
  runCli(['init']);
  runCli(['doctor']);

  const initHelp = runCli(['init', '--help']);
  if (/--agent agents\|codex\|gemini\|antigravity\|roo\|devin\|opencode\|claude\|copilot\|cursor\|cline/.test(initHelp)) {
    const skillTargets = [
      ['codex', '.agents/skills'],
      ['gemini', '.agents/skills'],
      ['antigravity', '.agents/skills'],
      ['roo', '.roo/skills'],
      ['devin', '.devin/skills'],
      ['opencode', '.opencode/skills'],
      ['claude', '.claude/skills'],
      ['copilot', '.github/skills'],
      ['cursor', '.cursor/skills'],
      ['cline', '.cline/skills'],
    ];
    for (const [agent, directory] of skillTargets) {
      runCli(['init', '--agent', agent]);
      assert.ok(existsSync(join(project, directory, 'ai-qa-inbox', 'SKILL.md')), `The installed package did not create its ${agent} skill.`);
    }
    const doctorOutput = runCli(['doctor']);
    for (const label of ['Agent Skill', 'Roo Code skill', 'Devin Desktop skill', 'OpenCode skill', 'Claude Code skill', 'GitHub Copilot skill', 'Cursor skill', 'Cline skill']) {
      assert.ok(doctorOutput.includes(`The installed ${label} matches this package`), `doctor did not verify the installed ${label}.`);
    }
  }

  const added = JSON.parse(runCli([
    'add', '--summary', 'Published package smoke test', '--url', 'https://example.test/',
    '--details', 'Added by the package smoke test.', '--commit', 'package-smoke-commit', '--json',
  ]));
  assert.equal(added.result, 'added', 'The installed add --json command did not create an entry.');
  assert.equal(added.commit, 'package-smoke-commit');
  assert.deepEqual(added.warnings, []);
  const updated = JSON.parse(runCli([
    'update', '--commit', 'package-smoke-commit', '--details', 'Updated by the package smoke test.', '--json',
  ]));
  assert.equal(updated.result, 'updated', 'The installed update --json command did not update the entry.');
  assert.equal(updated.id, added.id);
  assert.equal(updated.commit, 'package-smoke-commit');
  assert.deepEqual(updated.updated, ['details']);
  assert.deepEqual(updated.warnings, []);
  runCli(['doctor']);

  server = spawn(process.execPath, [cli, 'serve', '--port', '0'], {
    cwd: project,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const url = await waitForDashboard();
  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  const html = await response.text();
  assert.equal(response.status, 200, 'The installed serve command did not return HTTP 200.');
  assert.equal(response.headers.get('x-ai-qa-inbox-version'), version, 'The installed server reported the wrong package version.');
  assert.ok(html.includes(`AI QA Inbox v${version}`), 'The dashboard HTML does not identify the installed package version.');
  console.log(`Published package smoke test passed at ${url} (v${version}).`);

  if (process.platform === 'win32') {
    server.kill();
    await waitForExit();
  } else {
    server.kill('SIGTERM');
    await waitForExit();
  }
} finally {
  if (server && server.exitCode === null && server.signalCode === null) {
    server.kill(process.platform === 'win32' ? undefined : 'SIGKILL');
    await once(server, 'exit').catch(() => {});
  }
  const resolvedProject = resolve(project);
  const resolvedTempRoot = resolve(tmpdir()) + sep;
  assert.ok(resolvedProject.startsWith(resolvedTempRoot), 'Refusing to remove a smoke-test directory outside the system temp folder.');
  rmSync(resolvedProject, { recursive: true, force: true });
}
