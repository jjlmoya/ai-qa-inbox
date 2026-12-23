import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, afterEach, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext, Script } from 'node:vm';
import { resolveInstalledPackageRoot } from '../scripts/resolve-installed-package.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const cli = join(root, 'cli.js');
const project = mkdtempSync(join(tmpdir(), 'ai-qa-inbox-test-'));
const temporaryRoot = resolve(tmpdir()).toLowerCase() + sep;
const dashboardPath = join(root, 'dashboard.html');
let server;
let origin;
let serverStdout = '';
let serverStderr = '';

function readDashboard() {
  return readFileSync(dashboardPath, 'utf8').replace(/\r\n/g, '\n');
}

function sharedServerFailureDiagnostics(child, stdout, stderr) {
  if (!child || child.exitCode === null) return '';
  return `\nShared test server diagnostics (exit=${child.exitCode}, signal=${child.signalCode ?? 'none'}):\nstdout:\n${stdout.slice(-2_000)}\nstderr:\n${stderr.slice(-2_000)}`;
}

async function retryTransientRequest(request, { shouldStop = () => false, wait = delay => new Promise(resolve => setTimeout(resolve, delay)) } = {}) {
  let lastError;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      return await request();
    } catch (error) {
      lastError = error;
      if (attempt === 7 || shouldStop()) break;
      await wait(Math.min(100 * 2 ** attempt, 800));
    }
  }
  throw lastError;
}

test('transient local HTTP failures get a bounded retry window', async () => {
  let attempts = 0;
  const waits = [];
  const response = await retryTransientRequest(async () => {
    attempts++;
    if (attempts < 8) throw new Error('fetch failed');
    return { ok: true };
  }, { wait: async delay => waits.push(delay) });
  assert.equal(response.ok, true);
  assert.equal(attempts, 8);
  assert.deepEqual(waits, [100, 200, 400, 800, 800, 800, 800]);

  attempts = 0;
  waits.length = 0;
  await assert.rejects(retryTransientRequest(async () => {
    attempts++;
    throw new Error('fetch failed');
  }, { wait: async delay => waits.push(delay) }), /fetch failed/);
  assert.equal(attempts, 8);
  assert.deepEqual(waits, [100, 200, 400, 800, 800, 800, 800]);

  attempts = 0;
  await assert.rejects(retryTransientRequest(async () => {
    attempts++;
    throw new Error('fetch failed');
  }, { shouldStop: () => attempts === 1, wait: async () => assert.fail('must stop after the shared server exits') }), /fetch failed/);
  assert.equal(attempts, 1);
});

test('shared server failure diagnostics include process state and bounded output', () => {
  const diagnostics = sharedServerFailureDiagnostics(
    { exitCode: 1, signalCode: null },
    'server output',
    'server error',
  );
  assert.match(diagnostics, /exit=1, signal=none/);
  assert.match(diagnostics, /stdout:\nserver output/);
  assert.match(diagnostics, /stderr:\nserver error/);
  assert.equal(sharedServerFailureDiagnostics({ exitCode: null, signalCode: null }, '', ''), '');
  const bounded = sharedServerFailureDiagnostics({ exitCode: 1, signalCode: null }, 'x'.repeat(2_500), '');
  assert.equal(bounded.split('stdout:\n')[1].split('\nstderr:')[0].length, 2_000);
});

test('busy SQLite cleanup does not escape its background maintenance task', () => {
  const source = readFileSync(cli, 'utf8');
  const start = source.indexOf('function runDatabaseMaintenance(');
  const end = source.indexOf('\nfunction registerGracefulShutdown(', start);
  assert.ok(start >= 0 && end > start);
  const helper = source.slice(start, end);
  const errors = [];
  const run = runInNewContext(`${helper}; runDatabaseMaintenance`, {
    console: { error: message => errors.push(message) },
    terminalText: value => value,
  });
  let busyAttempted = false;
  assert.equal(run(() => {
    busyAttempted = true;
    throw Object.assign(new Error('database is locked'), { code: 'ERR_SQLITE_ERROR', errcode: 5 });
  }, 'expired undo cleanup'), undefined);
  assert.equal(busyAttempted, true);
  assert.deepEqual(errors, []);
  run(() => { throw Object.assign(new Error('disk I/O error'), { code: 'ERR_SQLITE_ERROR', errcode: 10 }); }, 'expired undo cleanup');
  assert.deepEqual(errors, ['Could not complete expired undo cleanup: disk I/O error']);
});

test('dashboard inline script parses as JavaScript', () => {
  const dashboard = readDashboard();
  const scriptStart = dashboard.indexOf('<script>');
  const scriptEnd = dashboard.indexOf('</script>', scriptStart);
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart);
  const source = dashboard.slice(scriptStart + '<script>'.length, scriptEnd);
  assert.doesNotThrow(() => new Script(source));
});

test('primary Inbox text colors keep readable contrast against their surfaces', () => {
  const dashboard = readDashboard();
  const colors = Object.fromEntries([...dashboard.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{3,8})/gi)].map(match => [match[1], match[2]]));
  const luminance = color => {
    let hex = color.slice(1);
    if (hex.length === 3) hex = [...hex].map(channel => channel + channel).join('');
    const [red, green, blue] = hex.match(/../g).map(channel => parseInt(channel, 16) / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const contrast = (foreground, background) => {
    const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (lighter + 0.05) / (darker + 0.05);
  };
  assert.ok(contrast(colors.muted, colors.paper) >= 4.5, 'Muted supporting text must meet WCAG AA normal-text contrast.');
  assert.ok(contrast(colors.green, colors.paper) >= 4.5, 'Green links and actions must meet WCAG AA normal-text contrast.');
  assert.ok(contrast('#53665b', '#f4faf6') >= 4.5, 'Reviewer feedback text must meet WCAG AA normal-text contrast.');
});

test('reader-facing Markdown keeps its local links valid', () => {
  for (const relativePath of ['README.md', 'README.es.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'docs/commands.md', 'docs/commands.es.md', 'docs/troubleshooting.md', 'docs/troubleshooting.es.md', 'skills/ai-qa-inbox/SKILL.md']) {
    const markdownPath = join(root, relativePath);
    const markdown = readFileSync(markdownPath, 'utf8');
    for (const match of markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const destination = decodeURIComponent(match[1].split(/[?#]/, 1)[0]);
      if (!destination || /^(https?:|mailto:|data:)/i.test(destination)) continue;
      assert.ok(existsSync(resolve(dirname(markdownPath), destination)), `Broken local link in ${relativePath}: ${match[1]}`);
    }
  }
});

test('English and Spanish support guides keep their CLI coverage aligned', () => {
  const englishCommands = readFileSync(join(root, 'docs/commands.md'), 'utf8');
  const spanishCommands = readFileSync(join(root, 'docs/commands.es.md'), 'utf8');
  const englishTroubleshooting = readFileSync(join(root, 'docs/troubleshooting.md'), 'utf8');
  const spanishTroubleshooting = readFileSync(join(root, 'docs/troubleshooting.es.md'), 'utf8');
  const commandHeadings = markdown => [...markdown.matchAll(/^## `([^`]+)`$/gm)].map(([, command]) => command);
  const flags = markdown => [...new Set([...markdown.matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map(([flag]) => flag))].sort();
  const troubleshootingSections = markdown => [...markdown.matchAll(/^## /gm)].length;

  assert.deepEqual(commandHeadings(spanishCommands), commandHeadings(englishCommands));
  assert.deepEqual(flags(spanishCommands), flags(englishCommands));
  assert.equal(troubleshootingSections(spanishTroubleshooting), troubleshootingSections(englishTroubleshooting));
  assert.match(englishCommands, /This is a queue-wide check, so a stopped server from an older handoff can make the command exit nonzero/);
  assert.match(spanishCommands, /Es una comprobación de toda la cola, por lo que un servidor detenido de una entrega antigua/);
  assert.match(englishCommands, /Agent-reported automated check result/);
  assert.match(englishCommands, /AI QA Inbox does not run or verify the reported checks/);
  assert.match(spanishCommands, /Resultado de pruebas automáticas informado por el agente/);
  assert.match(spanishCommands, /AI QA Inbox no ejecuta ni verifica esas pruebas/);
  assert.match(englishCommands, /`add` or `update` checks only the supplied local URL/);
  assert.match(spanishCommands, /`add` o `update` comprueba únicamente la URL local indicada/);
  assert.match(englishTroubleshooting, /If that handoff already has a preview badge, select it to check just its URL\. For a first check, choose \*\*Check previews\*\*/);
  assert.match(spanishTroubleshooting, /Si esa entrega ya tiene una insignia de preview, selecciónala para comprobar solo su URL\. Para la primera comprobación, pulsa \*\*Comprobar previews\*\*/);
  assert.match(englishTroubleshooting, /it checks the whole queue, so an older stopped server/);
  assert.match(spanishTroubleshooting, /revisa toda la cola, así que también puede señalar un servidor detenido/);
});

test('English and Spanish README quick starts show the Node requirement before the demo', () => {
  const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const english = readFileSync(join(root, 'README.md'), 'utf8');
  const spanish = readFileSync(join(root, 'README.es.md'), 'utf8');

  assert.equal(packageJson.engines.node, '>=22.13');
  assert.match(english, /One requirement:<\/strong> Node\.js 22\.13 or newer for both the demo and your local inbox/);
  assert.match(spanish, /Un requisito:<\/strong> Node\.js 22\.13 o posterior para la demo y la bandeja local/);
  assert.ok(english.indexOf('One requirement:') < english.indexOf('npx ai-qa-inbox demo'));
  assert.ok(spanish.indexOf('Un requisito:') < spanish.indexOf('npx ai-qa-inbox demo'));
});

test('English and Spanish README heroes name the coding-agent review workflow', () => {
  const english = readFileSync(join(root, 'README.md'), 'utf8');
  const spanish = readFileSync(join(root, 'README.es.md'), 'utf8');

  assert.match(english, /A local inbox for reviewing changes from coding agents/);
  assert.match(english, /Each handoff keeps its preview, test steps, screenshots, and your feedback together/);
  assert.match(spanish, /Una bandeja local para revisar los cambios de tus agentes de código/);
  assert.match(spanish, /Cada entrega conserva la vista previa, los pasos de prueba, las capturas y tus comentarios/);
});

test('English and Spanish READMEs label the workflow badge as CI', () => {
  for (const [relativePath, label] of [['README.md', 'CI%20checks'], ['README.es.md', 'CI']]) {
    const markdown = readFileSync(join(root, relativePath), 'utf8');
    assert.ok(markdown.includes(`label=${label})](https://github.com/jjlmoya/ai-qa-inbox/actions/workflows/publish.yml)`), `Missing CI status badge in ${relativePath}`);
  }
});

test('README CLI map makes clear that reported checks are not run by the Inbox', () => {
  const markdown = readFileSync(join(root, 'README.md'), 'utf8');
  assert.match(markdown, /Add a change with automated check results reported by the agent \(AI QA Inbox does not run or verify them\)/);
  assert.match(markdown, /agent-reported automated check result without replacing screenshots or review state; AI QA Inbox does not run or verify the reported commands/);
  assert.match(markdown, /<strong><code>progress<\/code><\/strong> — Share or replace a one-line live status/);
  assert.match(readFileSync(join(root, 'README.es.md'), 'utf8'), /El CLI incluye <code>init<\/code>, <code>doctor<\/code>, <code>progress<\/code>/);
  assert.match(readFileSync(join(root, 'README.es.md'), 'utf8'), /progress --agent Codex --message/);
  assert.match(readFileSync(join(root, 'docs/commands.md'), 'utf8'), /append `--help` \(or `-h`\) to `init`, `doctor`, `add`, `update`, `progress`/);
  assert.match(readFileSync(join(root, 'docs/commands.es.md'), 'utf8'), /Añade `--help` \(o `-h`\) a `init`, `doctor`, `add`, `update`, `progress`/);
});

test('visual handoff guidance explains the identical-capture warning in English and Spanish', () => {
  const englishReadme = readFileSync(join(root, 'README.md'), 'utf8');
  const spanishReadme = readFileSync(join(root, 'README.es.md'), 'utf8');
  const englishCommands = readFileSync(join(root, 'docs/commands.md'), 'utf8');
  const spanishCommands = readFileSync(join(root, 'docs/commands.es.md'), 'utf8');
  const skill = readFileSync(join(root, 'skills/ai-qa-inbox/SKILL.md'), 'utf8');
  assert.match(englishReadme, /`visual_images_identical` if both files contain the same bytes/);
  assert.match(spanishReadme, /`visual_images_identical` si ambos archivos contienen los mismos bytes/);
  assert.match(englishCommands, /`visual_images_identical` warning when the before and after files contain the same bytes/);
  assert.match(spanishCommands, /aviso `visual_images_identical` si los archivos anterior y posterior contienen los mismos bytes/);
  assert.match(skill, /If `add` reports `visual_images_identical`, confirm that \*\*Before\*\* was captured before editing/);
  assert.match(englishCommands, /capture --visuals-file \.\/qa-captures\.json --side before[\s\S]*capture --visuals-file \.\/qa-captures\.json --side after/);
  assert.match(spanishCommands, /capture --visuals-file \.\/qa-capturas\.json --side before[\s\S]*capture --visuals-file \.\/qa-capturas\.json --side after/);
  assert.match(skill, /For responsive work, prefer one `--visuals-file` manifest for both capture runs/);
  assert.match(englishReadme, /Capture \*\*Before\*\* before editing, \*\*After\*\* when the change is finished/);
  assert.match(spanishReadme, /Captura \*\*Antes\*\* antes de editar, \*\*Después\*\* al terminar/);
});

test('English and Spanish guides separate live Inbox updates from periodic auto-refresh', () => {
  const englishReadme = readFileSync(join(root, 'README.md'), 'utf8');
  const spanishReadme = readFileSync(join(root, 'README.es.md'), 'utf8');
  const englishCommands = readFileSync(join(root, 'docs/commands.md'), 'utf8');
  const spanishCommands = readFileSync(join(root, 'docs/commands.es.md'), 'utf8');
  assert.match(englishReadme, /Turning auto refresh off stops periodic polling, but live updates still arrive while the Inbox is open/);
  assert.match(spanishReadme, /Desactivar la actualización automática detiene las consultas periódicas, pero los cambios en vivo siguen llegando/);
  assert.match(englishCommands, /new handoffs appear as soon as the local queue changes, even when periodic auto-refresh is off/);
  assert.match(spanishCommands, /Las entregas en vivo siguen apareciendo mientras la bandeja está abierta y conectada/);
});

test('README navigation anchors resolve to an actual section', () => {
  for (const relativePath of ['README.md', 'README.es.md']) {
    const markdown = readFileSync(join(root, relativePath), 'utf8');
    const slugs = new Set([...markdown.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)].map(([, heading]) =>
      heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').trim().replace(/ /g, '-'),
    ));
    const destinations = [
      ...[...markdown.matchAll(/\[[^\]]*\]\(#([^\s)]+)\)/g)].map(([, destination]) => destination),
      ...[...markdown.matchAll(/\bhref="#([^"]+)"/g)].map(([, destination]) => destination),
    ];
    for (const destination of destinations) {
      assert.ok(slugs.has(destination), `Broken README section link in ${relativePath}: #${destination}`);
    }
  }
});

test('Spanish README uses the dashboard labels shown in Spanish', () => {
  const markdown = readFileSync(join(root, 'README.es.md'), 'utf8');
  const labels = [
    ['Try a handoff without an agent', 'Probar una entrega sin agente'],
    ['Refresh', 'Actualizar'],
    ['Settings', 'Ajustes'],
    ['Show more changes', 'Mostrar más cambios'],
    ['Check previews', 'Comprobar vistas previas'],
    ['Check preview', 'Comprobar vista previa'],
    ['Compare', 'Comparar'],
    ['Export bundle', 'Exportar paquete'],
    ['Change notes & test steps', 'Notas del cambio y pasos de prueba'],
    ['Before', 'Antes'],
    ['Reveal', 'Deslizar'],
    ['Diff', 'Diferencias'],
    ['Reset to defaults', 'Restaurar valores iniciales'],
  ];
  for (const [english, spanish] of labels) {
    assert.ok(markdown.includes(spanish), `Missing Spanish dashboard label: ${spanish}`);
    assert.ok(!markdown.includes(`**${english}**`), `Stale English dashboard label: ${english}`);
  }
});

test('Agent Skill documents the add and update JSON fields', () => {
  const skill = readFileSync(join(root, 'skills/ai-qa-inbox/SKILL.md'), 'utf8');
  assert.match(skill, /AI QA Inbox records the agent's report; it does not run or verify those commands/);
  assert.match(skill, /Read the stable `result`, `id`, `commit`, and `commitUrl` fields/);
  assert.match(skill, /For duplicate adds, `commitUrl` is the link already saved on that entry/);
  assert.match(skill, /Omit `--commit` for new uncommitted work when `HEAD` is still the same as an earlier handoff/);
  assert.match(skill, /the `duplicate_commit` warning explains whether to update the same handoff or omit `--commit`/);
  assert.match(skill, /expanded code details link to the committed base-to-`HEAD` comparison/);
  assert.match(skill, /that link does not include uncommitted edits/);
  assert.match(skill, /pass its exact command with `--preview-start-command/);
  assert.match(skill, /Older handoffs may still contain the equivalent `Preview start command:/);
  assert.match(skill, /The Inbox shows it in preview recovery and offers to copy it; it never runs the command/);
  assert.match(skill, /Do not run `doctor --previews` as a gate for each handoff/);
  assert.match(skill, /a stopped server from an older entry can fail an unrelated new handoff/);
});

test('preview start commands use a separate field and preserve legacy note lines', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function previewStartCommand(command, details)');
  const end = dashboard.indexOf('\n    function updatePreviewCheckAvailability', start);
  assert.ok(start >= 0 && end > start);
  const previewStartCommand = runInNewContext(`${dashboard.slice(start, end)}\npreviewStartCommand`, {});

  assert.equal(previewStartCommand('', 'Check the page.\nPreview start command: npm run dev -- --host 127.0.0.1'), 'npm run dev -- --host 127.0.0.1');
  assert.equal(previewStartCommand('', 'Preview start command:   npm run dev   \r\n'), 'npm run dev');
  assert.equal(previewStartCommand('npm run preview', 'Check the page.'), 'npm run preview');
  assert.equal(previewStartCommand('', 'Check the page. Preview start command: npm run dev'), '');
  assert.equal(previewStartCommand('', 'Preview start command:'), '');
});

test('package smoke test resolves the install from its current working directory', () => {
  const installDirectory = join(tmpdir(), 'ai-qa-inbox-publish-job');
  assert.equal(
    resolveInstalledPackageRoot(installDirectory),
    resolve(installDirectory, 'node_modules', 'ai-qa-inbox'),
  );
  assert.equal(
    resolveInstalledPackageRoot(),
    resolve(process.cwd(), 'node_modules', 'ai-qa-inbox'),
  );
});

function addEntry(summary, commit, image, beforeImage, extraArgs = []) {
  const args = [cli, 'add', '--summary', summary, '--url', 'http://127.0.0.1:4317/', '--commit', commit];
  if (image) args.push('--image', image);
  if (beforeImage) args.push('--before-image', beforeImage);
  args.push(...extraArgs);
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
  serverStdout = '';
  serverStderr = '';
  server = spawn(process.execPath, [cli, 'serve', '--port', '0'], {
    cwd: project,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolveOrigin, reject) => {
    const timer = setTimeout(() => reject(new Error(`Server did not start. ${serverStderr.slice(-4_000)}`)), 10_000);
    server.stdout.setEncoding('utf8');
    server.stderr.setEncoding('utf8');
    server.stdout.on('data', chunk => {
      serverStdout = `${serverStdout}${chunk}`.slice(-4_000);
      const match = /AI QA Inbox: (http:\/\/127\.0\.0\.1:\d+)\//.exec(serverStdout);
      if (match) {
        clearTimeout(timer);
        resolveOrigin(match[1]);
      }
    });
    server.stderr.on('data', chunk => { serverStderr = `${serverStderr}${chunk}`.slice(-4_000); });
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => {
      if (!origin) {
        clearTimeout(timer);
        reject(new Error(`Server exited before it reported a URL (code ${code}, signal ${server.signalCode}). ${serverStderr.slice(-4_000)}`));
      }
    });
  });
}

async function fetchWithContext(...args) {
  const [input, init] = args;
  const headers = new Headers(init?.headers);
  headers.set('connection', 'close');
  try {
    return await retryTransientRequest(() => fetch(input, { ...init, headers }), {
      shouldStop: () => Boolean(server && server.exitCode !== null),
    });
  } catch (error) {
    const diagnostics = sharedServerFailureDiagnostics(server, serverStdout, serverStderr);
    error.message = `${error.message} [${String(input)}]${diagnostics}`;
    throw error;
  }
}

before(async () => {
  origin = await startServer();
});

test('serve exposes the current dashboard revision for live preview refresh', async () => {
  const [dashboard, revisionResponse] = await Promise.all([
    fetch(`${origin}/`),
    fetch(`${origin}/dashboard-revision`, { cache: 'no-store' }),
  ]);
  assert.equal(dashboard.status, 200);
  assert.equal(revisionResponse.status, 200);
  const revision = (await revisionResponse.json()).revision;
  assert.match(revision, /^[a-f0-9]{64}$/);
  assert.equal(dashboard.headers.get('x-ai-qa-inbox-dashboard-revision'), revision);
  assert.match(await dashboard.text(), new RegExp(`<meta name="ai-qa-inbox-dashboard-revision" content="${revision}">`));
});

test('serve pushes inbox changes from the CLI to connected dashboards', async () => {
  const controller = new AbortController();
  const response = await fetch(`${origin}/events`, { signal: controller.signal });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/event-stream/);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  try {
    const connected = await reader.read();
    assert.match(decoder.decode(connected.value), /retry: 2000/);
    addEntry('Live inbox event', 'live-inbox-event');
    let timeout;
    const change = await Promise.race([
      reader.read(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Inbox change event was not delivered.')), 3_000); }),
    ]).finally(() => clearTimeout(timeout));
    assert.match(decoder.decode(change.value), /event: inbox-change/);
  } finally {
    controller.abort();
    await reader.cancel().catch(() => {});
  }
});

test('agent progress updates live without creating review rows and can be cleared', async () => {
  const beforeEntries = await (await fetch(`${origin}/entries`)).json();
  const controller = new AbortController();
  const eventResponse = await fetch(`${origin}/events`, { signal: controller.signal });
  const reader = eventResponse.body.getReader();
  const decoder = new TextDecoder();
  try {
    await reader.read();
    const updated = JSON.parse(execFileSync(process.execPath, [cli, 'progress', '--agent', 'Codex', '--message', 'Checking desktop and mobile layouts', '--json'], { cwd: project, encoding: 'utf8' }));
    assert.equal(updated.result, 'updated');
    assert.equal(updated.agent, 'Codex');
    assert.equal(updated.message, 'Checking desktop and mobile layouts');
    assert.ok(Number.isFinite(updated.updated_at));
    let timeout;
    const change = await Promise.race([
      reader.read(),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Progress change event was not delivered.')), 3_000); }),
    ]).finally(() => clearTimeout(timeout));
    assert.match(decoder.decode(change.value), /event: inbox-change/);
    const active = await (await fetch(`${origin}/progress`)).json();
    assert.deepEqual(active, [{ agent: updated.agent, message: updated.message, updated_at: updated.updated_at }]);
    assert.equal((await (await fetch(`${origin}/entries`)).json()).length, beforeEntries.length, 'progress must stay outside the review queue');

    const replaced = JSON.parse(execFileSync(process.execPath, [cli, 'progress', '--agent', 'Codex', '--message', 'Running the final checks', '--json'], { cwd: project, encoding: 'utf8' }));
    assert.equal(replaced.message, 'Running the final checks');
    assert.equal((await (await fetch(`${origin}/progress`)).json()).length, 1, 'each agent has one replaceable status');

    const cleared = JSON.parse(execFileSync(process.execPath, [cli, 'progress', '--agent', 'Codex', '--clear', '--json'], { cwd: project, encoding: 'utf8' }));
    assert.deepEqual(cleared, { result: 'cleared', agent: 'Codex' });
    assert.deepEqual(await (await fetch(`${origin}/progress`)).json(), []);

    const database = new DatabaseSync(join(project, '.ai-qa-inbox', 'queue.sqlite'));
    database.prepare('INSERT INTO agent_progress (agent, message, updated_at) VALUES (?, ?, ?)')
      .run('Stale agent', 'This should expire', Date.now() - 30 * 60_000 - 1);
    database.close();
    assert.deepEqual(await (await fetch(`${origin}/progress`)).json(), [], 'expired statuses should not be returned');
    const verify = new DatabaseSync(join(project, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
    assert.equal(verify.prepare('SELECT count(*) AS count FROM agent_progress').get().count, 0, 'expired statuses should be purged');
    verify.close();
  } finally {
    controller.abort();
    await reader.cancel().catch(() => {});
  }
});

test('progress validation rejects empty, oversized, or conflicting updates', () => {
  for (const args of [
    ['--message', ''],
    ['--message', 'x'.repeat(281)],
    ['--clear', '--message', 'not allowed'],
    [],
  ]) {
    assert.throws(() => execFileSync(process.execPath, [cli, 'progress', ...args], { cwd: project, stdio: 'pipe' }), error => {
      assert.equal(error.status, 1);
      assert.match(error.stderr.toString(), /progress message|exactly one/);
      return true;
    });
  }
  assert.throws(() => execFileSync(process.execPath, [cli, 'progress', '--agent', 'x'.repeat(41), '--message', 'Working'], { cwd: project, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /agent name/);
    return true;
  });
});

afterEach(() => {
  if (!origin) return;
  const database = new DatabaseSync(join(project, '.ai-qa-inbox', 'queue.sqlite'));
  database.exec('PRAGMA busy_timeout = 5000');
  database.exec('DELETE FROM entry_visuals; DELETE FROM undo_visuals; DELETE FROM entries; DELETE FROM undo_entry; DELETE FROM agent_progress;');
  database.close();
});

test('init refreshes the bundled skill only when explicitly requested', () => {
  const initProject = join(project, 'init-fixture');
  mkdirSync(initProject);
  const runInit = (...args) => execFileSync(process.execPath, [cli, 'init', ...args], { cwd: initProject, encoding: 'utf8' });
  const skillPath = join(initProject, '.agents', 'skills', 'ai-qa-inbox', 'SKILL.md');
  const bundledSkill = readFileSync(join(root, 'skills', 'ai-qa-inbox', 'SKILL.md'), 'utf8');

  assert.match(bundledSkill, /# Hand off finished changes/);
  assert.match(bundledSkill, /## Check the preview link/);
  assert.match(bundledSkill, /## Attach before and after captures/);
  assert.match(bundledSkill, /Do not wait for a checkbox/);
  assert.match(bundledSkill, /Report checks the agent actually ran with `--checks-status passed\|mixed\|failed --checks/);
  assert.match(runInit(), /Installed agent skill/);
  assert.match(readFileSync(join(initProject, '.gitignore'), 'utf8'), /\.ai-qa-inbox\//);
  assert.equal(existsSync(join(initProject, '.ai-qa-inbox')), false);
  writeFileSync(skillPath, 'custom skill');
  assert.match(runInit(), /Kept existing agent skill/);
  assert.equal(readFileSync(skillPath, 'utf8'), 'custom skill');
  assert.match(runInit('--update-skill'), /Updated agent skill/);
  assert.equal(readFileSync(skillPath, 'utf8'), bundledSkill);
  assert.equal(existsSync(join(initProject, '.ai-qa-inbox')), false);
  assert.match(runInit('--agent', 'codex'), /Kept existing agent skill for Codex/);
  assert.match(runInit('--agent', 'gemini'), /Kept existing agent skill for Gemini CLI/);
  assert.match(runInit('--agent', 'antigravity'), /Kept existing agent skill for Google Antigravity/);

  const rooSkillPath = join(initProject, '.roo', 'skills', 'ai-qa-inbox', 'SKILL.md');
  assert.match(runInit('--agent', 'roo'), /Installed agent skill for Roo Code/);
  assert.equal(readFileSync(rooSkillPath, 'utf8'), bundledSkill);
  writeFileSync(rooSkillPath, 'custom Roo Code skill');
  assert.match(runInit('--agent', 'roo'), /Kept existing agent skill for Roo Code/);
  assert.match(runInit('--agent', 'roo', '--update-skill'), /Updated agent skill for Roo Code/);
  assert.equal(readFileSync(rooSkillPath, 'utf8'), bundledSkill);

  const devinSkillPath = join(initProject, '.devin', 'skills', 'ai-qa-inbox', 'SKILL.md');
  assert.match(runInit('--agent', 'devin'), /Installed agent skill for Devin Desktop/);
  assert.equal(readFileSync(devinSkillPath, 'utf8'), bundledSkill);
  writeFileSync(devinSkillPath, 'custom Devin Desktop skill');
  assert.match(runInit('--agent', 'devin'), /Kept existing agent skill for Devin Desktop/);
  assert.match(runInit('--agent', 'devin', '--update-skill'), /Updated agent skill for Devin Desktop/);
  assert.equal(readFileSync(devinSkillPath, 'utf8'), bundledSkill);

  const opencodeSkillPath = join(initProject, '.opencode', 'skills', 'ai-qa-inbox', 'SKILL.md');
  assert.match(runInit('--agent', 'opencode'), /Installed agent skill for OpenCode/);
  assert.equal(readFileSync(opencodeSkillPath, 'utf8'), bundledSkill);
  writeFileSync(opencodeSkillPath, 'custom OpenCode skill');
  assert.match(runInit('--agent', 'opencode'), /Kept existing agent skill for OpenCode/);
  assert.match(runInit('--agent', 'opencode', '--update-skill'), /Updated agent skill for OpenCode/);
  assert.equal(readFileSync(opencodeSkillPath, 'utf8'), bundledSkill);

  const claudeSkillPath = join(initProject, '.claude', 'skills', 'ai-qa-inbox', 'SKILL.md');
  assert.match(runInit('--agent', 'claude'), /Installed agent skill for Claude Code/);
  assert.equal(readFileSync(claudeSkillPath, 'utf8'), bundledSkill);
  writeFileSync(claudeSkillPath, 'custom Claude skill');
  assert.match(runInit('--agent', 'claude'), /Kept existing agent skill for Claude Code/);
  assert.match(runInit('--agent', 'claude', '--update-skill'), /Updated agent skill for Claude Code/);
  assert.equal(readFileSync(claudeSkillPath, 'utf8'), bundledSkill);

  const copilotSkillPath = join(initProject, '.github', 'skills', 'ai-qa-inbox', 'SKILL.md');
  assert.match(runInit('--agent', 'copilot'), /Installed agent skill for GitHub Copilot/);
  assert.equal(readFileSync(copilotSkillPath, 'utf8'), bundledSkill);
  const cursorSkillPath = join(initProject, '.cursor', 'skills', 'ai-qa-inbox', 'SKILL.md');
  assert.match(runInit('--agent', 'cursor'), /Installed agent skill for Cursor/);
  assert.equal(readFileSync(cursorSkillPath, 'utf8'), bundledSkill);
  const clineSkillPath = join(initProject, '.cline', 'skills', 'ai-qa-inbox', 'SKILL.md');
  assert.match(runInit('--agent', 'cline'), /Installed agent skill for Cline/);
  assert.equal(readFileSync(clineSkillPath, 'utf8'), bundledSkill);
  assert.throws(() => runInit('--agent', 'unknown'), /Unknown skill target/);
});

test('CLI subcommand help shows relevant options without parsing them as arguments', () => {
  assert.match(execFileSync(process.execPath, [cli, '--help'], { cwd: project, encoding: 'utf8' }), /ai-qa-inbox doctor/);
  const initHelp = execFileSync(process.execPath, [cli, 'init', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(initHelp, /agents\|codex\|gemini\|antigravity\|roo\|devin\|opencode\|claude/);
  assert.match(initHelp, /--update-all-skills/);
  const output = execFileSync(process.execPath, [cli, 'add', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(output, /Usage: ai-qa-inbox add/);
  assert.match(output, /--details-file <path>/);
  assert.match(output, /--checks-status <state>/);
  assert.match(output, /Agent-reported automated check outcome/);
  assert.match(output, /commands run by the agent and their outcomes/);
  assert.match(output, /--checks-file <path>/);
  assert.match(output, /--image <path>/);
  assert.match(output, /--before-image <path>/);
  assert.match(output, /--visuals-file <path>/);
  assert.match(output, /--commit-url <url>/);
  assert.match(output, /--json\s+Print the result and structured warnings with recovery steps/);
  assert.match(output, /Local preview URLs get a brief reachability check/);
  assert.match(output, /Screenshot pairs warn when dimensions differ or the before and after files are byte-identical/);
  assert.match(output, /If you omit --details and --details-file.*no test steps but still saves the handoff/);
  assert.match(execFileSync(process.execPath, [cli, 'feedback', '--help'], { cwd: project, encoding: 'utf8' }), /read-only/);
  assert.match(execFileSync(process.execPath, [cli, 'feedback', '--help'], { cwd: project, encoding: 'utf8' }), /--commit <sha>/);
  const progressHelp = execFileSync(process.execPath, [cli, 'progress', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(progressHelp, /one replaceable status/);
  assert.match(progressHelp, /30 minutes/);
  const updateHelp = execFileSync(process.execPath, [cli, 'update', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(updateHelp, /Usage: ai-qa-inbox update --commit <sha>/);
  assert.match(updateHelp, /without replacing its screenshots or review state/);
  assert.match(updateHelp, /Agent-reported automated check outcome/);
  assert.match(updateHelp, /--json\s+Print the update result and structured warnings for agents/);
  const emptyFeedbackProject = join(project, 'empty-feedback-project');
  mkdirSync(emptyFeedbackProject);
  assert.equal(execFileSync(process.execPath, [cli, 'feedback', '--json'], { cwd: emptyFeedbackProject, encoding: 'utf8' }), '[]\n');
  assert.equal(execFileSync(process.execPath, [cli, 'feedback', '--commit', 'missing', '--json'], { cwd: emptyFeedbackProject, encoding: 'utf8' }), '[]\n');
  assert.equal(existsSync(join(emptyFeedbackProject, '.ai-qa-inbox')), false, 'Reading feedback must not create an inbox.');
  assert.throws(() => execFileSync(process.execPath, [cli, 'feedback', '--commit', ''], { cwd: emptyFeedbackProject, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /non-empty commit reference/);
    return true;
  });
  assert.throws(() => execFileSync(process.execPath, [cli, 'update', '--commit', 'missing', '--url', 'http://localhost:4321/'], {
    cwd: emptyFeedbackProject, stdio: 'pipe',
  }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /No inbox database exists/);
    return true;
  });
  assert.equal(existsSync(join(emptyFeedbackProject, '.ai-qa-inbox')), false, 'Updating a missing entry must not create an inbox.');
  assert.match(execFileSync(process.execPath, [cli, 'capture', '--help'], { cwd: project, encoding: 'utf8' }), /--scroll <x,y>[\s\S]*--storage-state <file>/);
  assert.match(execFileSync(process.execPath, [cli, 'update', '--help'], { cwd: project, encoding: 'utf8' }), /--checks-status <state>/);
  assert.match(execFileSync(process.execPath, [cli, 'doctor', '--help'], { cwd: project, encoding: 'utf8' }), /read-only/);
  assert.match(execFileSync(process.execPath, [cli, 'doctor', '--help'], { cwd: project, encoding: 'utf8' }), /local-inbox-url/);
  const doctorHelp = execFileSync(process.execPath, [cli, 'doctor', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(doctorHelp, /--previews/);
  assert.match(doctorHelp, /flag wildcard bind addresses/);
  assert.match(doctorHelp, /optional Playwright\/Chromium capture setup and queue integrity/);
  assert.match(doctorHelp, /Unreachable routes and most HTTP errors fail/);
  assert.match(doctorHelp, /HTTP 401\/403, redirects, and previews that reject both checks are warnings/);
  assert.match(doctorHelp, /retry once with a one-byte-range GET/);
  const addHelp = execFileSync(process.execPath, [cli, 'add', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(addHelp, /if HEAD is unsupported, the CLI retries with a one-byte-range GET/);
  assert.match(addHelp, /--preview-start-command <command>/);
  assert.match(updateHelp, /--preview-start-command <command>/);
  assert.match(updateHelp, /empty clears it/);
  const captureHelp = execFileSync(process.execPath, [cli, 'capture', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(captureHelp, /--mask <css>\s+Cover volatile elements with a visible magenta overlay/);
  assert.match(captureHelp, /--visuals-file <manifest\.json> --side before\|after/);
  assert.match(doctorHelp, /--json\s+Include stable check codes and optional recovery steps in the JSON output/);
  const demoHelp = execFileSync(process.execPath, [cli, 'demo', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(demoHelp, /temporary, prefilled Inbox with a working sample preview and screenshot comparison/);
  assert.match(demoHelp, /does not create or change files in the current project/);
  const serveHelp = execFileSync(process.execPath, [cli, 'serve', '--help'], { cwd: project, encoding: 'utf8' });
  assert.match(serveHelp, /Keep this process running[\s\S]*press Ctrl\+C to stop it cleanly/);
  assert.match(execFileSync(process.execPath, [cli, 'clear', '-h'], { cwd: project, encoding: 'utf8' }), /--dry-run/);
  assert.equal(execFileSync(process.execPath, [cli, '--version'], { cwd: project, encoding: 'utf8' }).trim(), JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
});

test('demo serves an isolated review flow and leaves the current project untouched', async t => {
  const demoProject = mkdtempSync(join(tmpdir(), 'ai-qa-inbox-demo-project-'));
  const existingDemoDirectories = new Set(readdirSync(tmpdir()).filter(name => name.startsWith('ai-qa-inbox-demo-')));
  const child = spawn(process.execPath, [cli, 'demo', '--port', '0'], { cwd: demoProject, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  let errors = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', chunk => { errors += chunk; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await Promise.race([once(child, 'close'), new Promise(resolve => setTimeout(resolve, 2_000))]);
    }
    for (const name of readdirSync(tmpdir()).filter(item => item.startsWith('ai-qa-inbox-demo-') && !existingDemoDirectories.has(item))) {
      rmSync(join(tmpdir(), name), { recursive: true, force: true });
    }
    rmSync(demoProject, { recursive: true, force: true });
  });
  const origin = await new Promise((resolveOrigin, reject) => {
    const timer = setTimeout(() => reject(new Error(`Demo did not print its URL. ${errors}`)), 5_000);
    child.stdout.on('data', () => {
      const match = /AI QA Inbox demo: (http:\/\/127\.0\.0\.1:\d+\/)/.exec(output);
      if (match) { clearTimeout(timer); resolveOrigin(match[1].slice(0, -1)); }
    });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => {
      if (!output.includes('AI QA Inbox demo:')) {
        clearTimeout(timer);
        reject(new Error(`Demo exited before printing its URL (code ${code}). ${errors}`));
      }
    });
  });
  assert.equal(existsSync(join(demoProject, '.ai-qa-inbox')), false, 'demo must not create a queue in the current project');
  const inboxResponse = await fetch(origin);
  assert.equal(inboxResponse.status, 200);
  assert.match(await inboxResponse.text(), /AI QA Inbox v/);
  assert.match(output, /Temporary queue · press Ctrl\+C to close; your project is untouched\./);
  const entries = await (await fetch(`${origin}/entries`)).json();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].checks_status, 'passed');
  assert.match(entries[0].url, /\/demo-preview$/);
  assert.ok(entries[0].before_image_url);
  assert.ok(entries[0].image_url);
  const [preview, headCheck, beforeImage, afterImage] = await Promise.all([
    fetch(entries[0].url),
    fetch(entries[0].url, { method: 'HEAD' }),
    fetch(`${origin}${entries[0].before_image_url}`),
    fetch(`${origin}${entries[0].image_url}`),
  ]);
  assert.equal(preview.status, 200);
  assert.match(await preview.text(), /Jordan Morgan/);
  assert.equal(headCheck.status, 200, 'the Inbox preview health check must recognize its sample route');
  assert.equal(beforeImage.headers.get('content-type'), 'image/svg+xml');
  assert.equal(afterImage.headers.get('content-type'), 'image/svg+xml');
  assert.match(await beforeImage.text(), /Profile · before/);
  assert.match(await afterImage.text(), /Profile · after/);
  child.kill('SIGINT');
  const [code, signal] = await Promise.race([
    once(child, 'close'),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Demo did not stop cleanly. ${errors}`)), 5_000)),
  ]);
  if (process.platform === 'win32') assert.equal(signal, 'SIGINT', 'Windows should deliver the requested stop signal to the child process');
  else assert.equal(code, 0, `demo should stop cleanly; output: ${output}; stderr: ${errors}`);
  if (process.platform !== 'win32') {
    const remaining = readdirSync(tmpdir()).filter(name => name.startsWith('ai-qa-inbox-demo-') && !existingDemoDirectories.has(name));
    assert.deepEqual(remaining, [], 'Ctrl+C must remove the temporary demo queue');
  }
});

test('init can refresh all recognized installed skill copies in one command', () => {
  const initProject = join(project, 'init-all-skills-fixture');
  mkdirSync(initProject);
  const runInit = () => execFileSync(process.execPath, [cli, 'init', '--update-all-skills'], { cwd: initProject, encoding: 'utf8' });
  const bundledSkill = readFileSync(join(root, 'skills', 'ai-qa-inbox', 'SKILL.md'), 'utf8');
  const skillPaths = ['.agents/skills', '.claude/skills', '.cursor/skills'].map(directory => {
    const skillPath = join(initProject, directory, 'ai-qa-inbox', 'SKILL.md');
    mkdirSync(join(initProject, directory, 'ai-qa-inbox'), { recursive: true });
    writeFileSync(skillPath, `customized at ${directory}`);
    return skillPath;
  });

  const output = runInit();
  assert.match(output, /Refreshed 3 recognized skill copies/);
  assert.match(output, /local customizations in these files were replaced/);
  for (const skillPath of skillPaths) assert.equal(readFileSync(skillPath, 'utf8'), bundledSkill);
  assert.equal(existsSync(join(initProject, '.cline', 'skills', 'ai-qa-inbox', 'SKILL.md')), false);
  assert.equal(existsSync(join(initProject, '.ai-qa-inbox')), false);
});

test('init --update-all-skills installs the default skill when no recognized copy exists', () => {
  const initProject = join(project, 'init-all-skills-empty-fixture');
  mkdirSync(initProject);
  const output = execFileSync(process.execPath, [cli, 'init', '--update-all-skills'], { cwd: initProject, encoding: 'utf8' });
  assert.match(output, /Refreshed 1 recognized skill copy/);
  assert.equal(readFileSync(join(initProject, '.agents', 'skills', 'ai-qa-inbox', 'SKILL.md'), 'utf8'), readFileSync(join(root, 'skills', 'ai-qa-inbox', 'SKILL.md'), 'utf8'));
});

test('add and update persist an explicit automated check outcome and commands', () => {
  const fixture = join(project, 'checks-result-fixture');
  mkdirSync(fixture);
  const run = (args, json = true) => execFileSync(process.execPath, [cli, ...args, ...(json ? ['--json'] : [])], { cwd: fixture, encoding: 'utf8' });
  const added = JSON.parse(run(['add', '--summary', 'Check the filter', '--url', 'https://example.test/filter/', '--commit', 'checks-status-fixture', '--checks-status', 'passed', '--checks', 'npm test — passed']));
  assert.equal(added.result, 'added');
  const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'));
  try {
    let saved = database.prepare('SELECT checks_status, checks FROM entries WHERE commit_ref = ?').get('checks-status-fixture');
    assert.equal(saved.checks_status, 'passed');
    assert.equal(saved.checks, 'npm test — passed');
    const updated = JSON.parse(run(['update', '--commit', 'checks-status-fixture', '--checks-status', 'mixed', '--checks', 'npm test — passed; npm run visual — failed']));
    assert.deepEqual(updated.updated, ['checks_status', 'checks']);
    saved = database.prepare('SELECT checks_status, checks FROM entries WHERE commit_ref = ?').get('checks-status-fixture');
    assert.equal(saved.checks_status, 'mixed');
    assert.equal(saved.checks, 'npm test — passed; npm run visual — failed');
    run(['update', '--commit', 'checks-status-fixture', '--checks-status', 'not-run']);
    saved = database.prepare('SELECT checks_status, checks FROM entries WHERE commit_ref = ?').get('checks-status-fixture');
    assert.equal(saved.checks_status, 'not-run');
    assert.equal(saved.checks, '');
  } finally { database.close(); }
  const commandError = error => `${error.stdout?.toString() || ''}${error.stderr?.toString() || ''}`;
  assert.throws(() => run(['add', '--summary', 'Bad checks', '--url', 'https://example.test/', '--checks', 'npm test passed']), error => /Provide --checks-status/.test(commandError(error)));
  assert.throws(() => run(['add', '--summary', 'Bad checks', '--url', 'https://example.test/', '--checks-status', 'passed']), error => /Provide --checks or --checks-file/.test(commandError(error)));
  assert.throws(() => run(['add', '--summary', 'Bad checks', '--url', 'https://example.test/', '--checks-status', 'invalid']), error => /Choose --checks-status/.test(commandError(error)));
});

test('doctor checks project setup without creating or changing files', () => {
  const doctorProject = join(project, 'doctor-fixture');
  mkdirSync(doctorProject);
  const runDoctor = (env = {}) => execFileSync(process.execPath, [cli, 'doctor'], {
    cwd: doctorProject, encoding: 'utf8', env: { ...process.env, ...env },
  });
  const database = join(doctorProject, '.ai-qa-inbox', 'queue.sqlite');
  const missingSetup = runDoctor();
  assert.match(missingSetup, /PASS Node\.js/);
  assert.match(missingSetup, /Built-in SQLite module is available/);
  assert.match(missingSetup, /not ignored by Git/);
  assert.match(missingSetup, /Agent Skill is not installed/);
  assert.match(missingSetup, /Optional screenshot capture is not set up/);
  assert.match(missingSetup, /database will be created/);
  assert.match(missingSetup, /`add`, `progress`, or `serve`/);
  assert.equal(existsSync(database), false);
  const missingSetupJson = JSON.parse(execFileSync(process.execPath, [cli, 'doctor', '--json'], { cwd: doctorProject, encoding: 'utf8' }));
  assert.equal(missingSetupJson.status, 'warning');
  assert.equal(missingSetupJson.version, JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
  assert.equal(missingSetupJson.summary.warn, missingSetupJson.checks.filter(check => check.status === 'warn').length);
  assert.ok(missingSetupJson.checks.every(check => /^[a-z][a-z0-9_.]+$/.test(check.code)));
  assert.ok(missingSetupJson.checks.some(check => check.status === 'warn' && check.code === 'gitignore.queue_not_ignored' && check.remediation.includes('ai-qa-inbox init')));
  assert.equal(existsSync(database), false, 'JSON diagnostics must remain read-only.');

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

  runInit('--agent', 'claude');
  const claudeSkill = join(doctorProject, '.claude', 'skills', 'ai-qa-inbox', 'SKILL.md');
  runInit('--agent', 'roo');
  runInit('--agent', 'devin');
  runInit('--agent', 'opencode');
  runInit('--agent', 'cursor');
  runInit('--agent', 'cline');
  assert.match(runDoctor(), /installed OpenCode skill matches this package/);
  assert.match(runDoctor(), /installed Roo Code skill matches this package/);
  assert.match(runDoctor(), /installed Devin Desktop skill matches this package/);
  assert.match(runDoctor(), /installed Claude Code skill matches this package/);
  assert.match(runDoctor(), /installed Cursor skill matches this package/);
  assert.match(runDoctor(), /installed Cline skill matches this package/);
  writeFileSync(claudeSkill, 'custom Claude skill');
  assert.match(runDoctor(), /installed Claude Code skill differs/);
  assert.match(runInit('--agent', 'claude', '--update-skill'), /Updated agent skill for Claude Code/);
  assert.match(runDoctor(), /installed Claude Code skill matches this package/);
  assert.equal(existsSync(database), false);

  const playwrightPath = join(doctorProject, 'node_modules', 'playwright');
  mkdirSync(playwrightPath, { recursive: true });
  writeFileSync(join(playwrightPath, 'package.json'), JSON.stringify({ name: 'playwright', main: 'index.js' }));
  writeFileSync(join(playwrightPath, 'index.js'), 'exports.chromium = { launch() { throw new Error("doctor must not launch the browser"); }, executablePath() { return process.env.QA_CHROMIUM_PATH; } };');
  const chromiumPath = join(doctorProject, 'chromium');
  writeFileSync(chromiumPath, 'browser fixture');
  assert.match(runDoctor({ QA_CHROMIUM_PATH: chromiumPath }), /Playwright and its Chromium browser executable are installed/);
  assert.match(runDoctor({ QA_CHROMIUM_PATH: join(doctorProject, 'missing-chromium') }), /Playwright is installed, but its Chromium browser is missing/);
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
  assert.throws(() => execFileSync(process.execPath, [cli, 'doctor', '--json'], { cwd: doctorProject, encoding: 'utf8' }), error => {
    assert.equal(error.status, 1);
    const diagnostics = JSON.parse(error.stdout.toString());
    assert.equal(diagnostics.status, 'fail');
    assert.equal(diagnostics.summary.fail, 1);
    assert.ok(diagnostics.checks.some(check => check.status === 'fail' && check.code === 'queue.unreadable' && check.remediation.includes('Back up')));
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
      log.history = [...(log.history || []), { key, value }];
      fs.writeFileSync(process.env.QA_CAPTURE_LOG, JSON.stringify(log));
    };
    exports.chromium = { launch: async options => {
      note('launch', options);
      return {
        newContext: async options => {
          note('context', options);
          return { close: async () => note('contextClosed', true), newPage: async () => ({
            goto: async (url, options) => {
              if (process.env.QA_CAPTURE_NAV_FAILURE) throw new Error('page.goto: net::ERR_CONNECTION_REFUSED at ' + url);
              note('goto', { url, options });
            },
            evaluate: async (_fn, position) => note('scroll', position),
            locator: selector => ({
              selector,
              count: async () => selector === process.env.QA_CAPTURE_MISSING_MASK ? 0 : Number(process.env.QA_CAPTURE_MATCHES || 1),
              waitFor: async options => {
                if (process.env.QA_CAPTURE_WAIT_FAILURE) throw Object.assign(new Error('Timeout 8000ms exceeded.'), { name: 'TimeoutError' });
                note('waitFor', { selector, options });
              },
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
    '--selector', '[data-qa="profile-card"]', '--wait-for', '#profile-ready', '--mask', '[data-volatile]',
    '--viewport', '390x844', '--storage-state', 'storage-state.json', '--timeout', '8000',
  ], { cwd: captureProject, encoding: 'utf8', env: { ...process.env, QA_CAPTURE_LOG: logPath } });
  const log = JSON.parse(readFileSync(logPath, 'utf8'));
  assert.deepEqual(log.launch, { headless: true });
  assert.deepEqual(log.context.viewport, { width: 390, height: 844 });
  assert.equal(log.context.storageState, join(realpathSync(captureProject), 'storage-state.json'));
  assert.deepEqual(log.goto, { url: 'http://localhost:3000/profile/', options: { waitUntil: 'domcontentloaded', timeout: 8000 } });
  assert.deepEqual(log.waitFor, { selector: '#profile-ready', options: { state: 'visible', timeout: 8000 } });
  assert.equal(log.elementScreenshot.selector, '[data-qa="profile-card"]');
  assert.equal(log.elementScreenshot.options.timeout, 8000);
  assert.deepEqual(log.elementScreenshot.options.mask, [{ selector: '[data-volatile]' }]);
  assert.equal(log.elementScreenshot.options.maskColor, '#ff00ff');
  assert.equal(log.closed, true);
  assert.deepEqual(readFileSync(output), screenshot);
  assert.match(result, /Captured element/);
  assert.equal(existsSync(join(captureProject, '.ai-qa-inbox')), false);

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/?token=qa-capture-secret#profile', '--output', 'unreachable.png',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath, QA_CAPTURE_NAV_FAILURE: '1' } }), error => {
    assert.equal(error.status, 1);
    const message = error.stderr.toString();
    assert.match(message, /Could not open preview http:\/\/localhost:3000\/profile\/ \(connection refused\)/);
    assert.match(message, /Check the preview URL and server, or increase --timeout/);
    assert.doesNotMatch(message, /qa-capture-secret/);
    return true;
  });
  assert.equal(existsSync(join(captureProject, 'unreachable.png')), false);
  assert.equal(JSON.parse(readFileSync(logPath, 'utf8')).closed, true);

  const viewportOutput = join(captureProject, 'artifacts', 'profile-section.png');
  const viewportResult = execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/', '--output', viewportOutput,
    '--scroll', '0,640', '--viewport', '1280x900', '--mask', '.live-timestamp, .live-cursor',
  ], { cwd: captureProject, encoding: 'utf8', env: { ...process.env, QA_CAPTURE_LOG: logPath } });
  const viewportLog = JSON.parse(readFileSync(logPath, 'utf8'));
  assert.deepEqual(viewportLog.scroll, { x: 0, y: 640 });
  assert.deepEqual(viewportLog.pageScreenshot, {
    type: 'png', animations: 'disabled', timeout: 10000,
    mask: [{ selector: '.live-timestamp, .live-cursor' }],
    maskColor: '#ff00ff',
  });
  assert.deepEqual(readFileSync(viewportOutput), screenshot);
  assert.match(viewportResult, /Captured viewport at scroll 0,640/);

  const manifestPath = join(captureProject, 'qa-captures.json');
  writeFileSync(manifestPath, JSON.stringify({ captures: [
    { label: 'Desktop', url: 'http://localhost:3000/profile/', before: 'artifacts/desktop-before.png', after: 'artifacts/desktop-after.png', selector: '[data-qa="profile-card"]', waitFor: '#profile-ready', viewport: '1280x900', mask: '.timestamp' },
    { label: 'Mobile', before: 'artifacts/mobile-before.png', after: 'artifacts/mobile-after.png', selector: '[data-qa="profile-card"]', viewport: '390x844' },
  ] }));
  const historyStart = JSON.parse(readFileSync(logPath, 'utf8')).history.length;
  const manifestResult = execFileSync(process.execPath, [
    cli, 'capture', '--visuals-file', 'qa-captures.json', '--side', 'before', '--url', 'http://localhost:3000/profile/',
  ], { cwd: captureProject, encoding: 'utf8', env: { ...process.env, QA_CAPTURE_LOG: logPath } });
  const manifestLog = JSON.parse(readFileSync(logPath, 'utf8'));
  const manifestHistory = manifestLog.history.slice(historyStart);
  assert.equal(manifestHistory.filter(item => item.key === 'launch').length, 1, 'A set of viewport captures reuses one browser process.');
  assert.deepEqual(manifestHistory.filter(item => item.key === 'goto').map(item => item.value.url), [
    'http://localhost:3000/profile/', 'http://localhost:3000/profile/',
  ]);
  assert.deepEqual(manifestHistory.filter(item => item.key === 'context').map(item => item.value.viewport), [
    { width: 1280, height: 900 }, { width: 390, height: 844 },
  ]);
  assert.deepEqual(readFileSync(join(captureProject, 'artifacts', 'desktop-before.png')), screenshot);
  assert.deepEqual(readFileSync(join(captureProject, 'artifacts', 'mobile-before.png')), screenshot);
  const savedBefore = readFileSync(join(captureProject, 'artifacts', 'desktop-before.png'));
  assert.match(manifestResult, /Desktop \(before\): element/);
  assert.match(manifestResult, /Mobile \(before\): element/);

  const afterResult = execFileSync(process.execPath, [
    cli, 'capture', '--visuals-file', 'qa-captures.json', '--side', 'after', '--url', 'http://localhost:3000/profile/',
  ], { cwd: captureProject, encoding: 'utf8', env: { ...process.env, QA_CAPTURE_LOG: logPath } });
  assert.deepEqual(readFileSync(join(captureProject, 'artifacts', 'desktop-after.png')), screenshot);
  assert.deepEqual(readFileSync(join(captureProject, 'artifacts', 'mobile-after.png')), screenshot);
  assert.deepEqual(readFileSync(join(captureProject, 'artifacts', 'desktop-before.png')), savedBefore, 'Capturing after leaves the saved baseline untouched.');
  assert.match(afterResult, /Desktop \(after\): element/);
  const addedFromManifest = JSON.parse(execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare profile layouts', '--url', 'https://example.test/profile/',
    '--details', 'Check desktop and mobile spacing.', '--visuals-file', 'qa-captures.json', '--json',
  ], { cwd: captureProject, encoding: 'utf8' }));
  assert.equal(addedFromManifest.result, 'added', 'The capture manifest can be attached directly after both sides are captured.');
  assert.equal(addedFromManifest.warnings.filter(({ code }) => code === 'visual_images_identical').length, 2);

  const duplicateManifest = join(captureProject, 'duplicate-paths.json');
  writeFileSync(duplicateManifest, JSON.stringify({ captures: [
    { label: 'Desktop', before: 'artifacts/desktop.png', after: 'artifacts/desktop-after.png' },
    { label: 'Mobile', before: 'artifacts/mobile-before.png', after: 'artifacts/desktop-after.png' },
  ] }));
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--visuals-file', 'duplicate-paths.json', '--side', 'after', '--url', 'https://example.test/profile/',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath } }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /all before and after image paths.*must be unique/i);
    return true;
  });

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--visuals-file', 'qa-captures.json', '--side', 'baseline',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath } }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /Choose --side before or after/);
    return true;
  });

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/', '--output', 'bad-scroll.png', '--scroll', '0,-640',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath } }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /non-negative pixel coordinates/);
    return true;
  });
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/', '--output', 'empty-mask.png', '--mask', '   ',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath } }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /non-empty CSS selector with --mask/);
    return true;
  });
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/', '--output', 'missing-mask.png', '--mask', '.missing-mask',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath, QA_CAPTURE_MISSING_MASK: '.missing-mask' } }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /--mask selector “\.missing-mask” matched no elements/);
    return true;
  });
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/', '--output', 'selector-scroll.png',
    '--selector', '[data-qa="profile-card"]', '--scroll', '0,640',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath } }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /only for a viewport capture/);
    return true;
  });

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'capture', '--url', 'http://localhost:3000/profile/', '--output', 'not-ready.png',
    '--wait-for', '[data-qa="profile-ready"]\u001b[31m', '--timeout', '8000',
  ], { cwd: captureProject, stdio: 'pipe', env: { ...process.env, QA_CAPTURE_LOG: logPath, QA_CAPTURE_WAIT_FAILURE: '1' } }), error => {
    assert.equal(error.status, 1);
    const message = error.stderr.toString();
    assert.match(message, /--wait-for selector “\[data-qa="profile-ready"\] \[31m” was not visible within 8000 ms/);
    assert.doesNotMatch(message, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/);
    assert.match(message, /Check the CSS selector or increase --timeout/);
    assert.equal(JSON.parse(readFileSync(logPath, 'utf8')).closed, true);
    return true;
  });
  assert.equal(existsSync(join(captureProject, 'not-ready.png')), false);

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
  const dashboard = readDashboard();
  assert.match(dashboard, /\.visual-panel\s*\{[^}]*margin:\s*0;/);
  assert.match(dashboard, /\.comparison-wipe-before-clip\s*\{[^}]*z-index:\s*1;[^}]*background:\s*#e9eeea;/);
  assert.match(dashboard, /\.comparison-wipe\s*\{[^}]*background:\s*#e9eeea;/);
  assert.match(dashboard, /\.comparison-wipe-divider, \.comparison-wipe-label\s*\{\s*z-index:\s*2;/);
  assert.match(dashboard, /<div class="comparison-wipe-before-clip"><img id="comparison-wipe-before"[^>]*><\/div>\s*<img id="comparison-wipe-after"/);
});

test('screenshot thumbnails load lazily and use asynchronous decoding', () => {
  const dashboard = readDashboard();
  assert.equal((dashboard.match(/image\.loading = 'lazy'; image\.decoding = 'async';/g) || []).length, 2);
  assert.equal((dashboard.match(/decoding="async"/g) || []).length, 3);
});

test('Loading skeleton respects reduced-motion preference', () => {
  const dashboard = readDashboard();
  assert.match(dashboard, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*, \*::before, \*::after\s*\{[^}]*animation-iteration-count:\s*1 !important;[^}]*\}\s*\.skeleton\s*\{\s*animation:\s*none;\s*background:\s*#f5f8f5;/);
});

test('Settings reports when browser storage cannot save or clear preferences', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function persistPreference(');
  const end = dashboard.indexOf('\n    function readSetting(', start);
  assert.ok(start >= 0 && end > start);
  const helpers = dashboard.slice(start, end);
  const stored = new Map([['ai-qa-inbox.order', 'oldest']]);
  const savedClasses = new Set();
  const successful = {
    localStorage: {
      setItem: (key, value) => stored.set(key, value),
      removeItem: key => stored.delete(key),
    },
    settingsSaved: {
      textContent: '',
      classList: {
        add: value => savedClasses.add(value),
        remove: value => savedClasses.delete(value),
        toggle: (value, enabled) => enabled ? savedClasses.add(value) : savedClasses.delete(value),
      },
    },
  };

  const clearResult = runInNewContext(`${helpers}; persistPreference('ai-qa-inbox.order', 'newest', 'Inbox order saved'); clearSavedPreferences(['order'])`, successful);
  assert.equal(clearResult, true);
  assert.equal(stored.has('ai-qa-inbox.order'), false);
  assert.equal(successful.settingsSaved.textContent, 'Inbox order saved');
  assert.equal(savedClasses.has('error'), false);

  const failedClasses = new Set();
  const failing = {
    localStorage: {
      setItem() { throw new Error('Storage disabled'); },
      removeItem(key) { if (key.endsWith('.filter')) throw new Error('Storage disabled'); },
    },
    settingsSaved: {
      textContent: '',
      classList: {
        add: value => failedClasses.add(value),
        remove: value => failedClasses.delete(value),
        toggle: (value, enabled) => enabled ? failedClasses.add(value) : failedClasses.delete(value),
      },
    },
  };
  const failedClearResult = runInNewContext(`${helpers}; persistPreference('ai-qa-inbox.order', 'oldest', 'Inbox order saved'); clearSavedPreferences(['order', 'filter'])`, failing);
  assert.equal(failedClearResult, false);
  assert.equal(failing.settingsSaved.textContent, 'Could not save this setting. It will not carry over to the Inbox.');
  assert.equal(failedClasses.has('error'), true);
});

test('Settings backups preserve alert preferences and still import legacy backups', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function createPreferencesBackup(');
  const end = dashboard.indexOf('\n    function persistPreference(', start);
  assert.ok(start >= 0 && end > start);
  const helpers = dashboard.slice(start, end);
  const preferences = { order: 'oldest', filter: 'reviewed', autoRefresh: '120', deleteMode: 'immediate', notifications: 'on', language: 'es' };
  const valid = runInNewContext(`${helpers}; parsePreferencesBackup(JSON.stringify(createPreferencesBackup(preferences)))`, { preferences });
  assert.deepEqual({ ...valid }, preferences);

  const legacyPreferences = { order: 'newest', filter: 'all', autoRefresh: '30', deleteMode: 'confirm' };
  const legacy = runInNewContext(`${helpers}; parsePreferencesBackup(JSON.stringify({ format: 'ai-qa-inbox-settings', version: 1, preferences: legacyPreferences }))`, { legacyPreferences });
  assert.deepEqual({ ...legacy }, { ...legacyPreferences, notifications: 'off', language: 'auto' });

  for (const backup of [
    { format: 'other', version: 1, preferences },
    { format: 'ai-qa-inbox-settings', version: 3, preferences: { ...preferences, language: 'fr' } },
    { format: 'ai-qa-inbox-settings', version: 2, preferences: { ...preferences, search: 'private query' } },
    { format: 'ai-qa-inbox-settings', version: 2, preferences: { ...preferences, notifications: 'ask' } },
    { format: 'ai-qa-inbox-settings', version: 1, preferences: { ...legacyPreferences, order: 'random' } },
  ]) {
    assert.throws(() => runInNewContext(`${helpers}; parsePreferencesBackup(serialized)`, { serialized: JSON.stringify(backup) }));
  }
  assert.throws(() => runInNewContext(`${helpers}; parsePreferencesBackup(serialized)`, { serialized: '{' }));
});

test('Settings offer English, Spanish, or browser language and localize interface labels safely', () => {
  const dashboard = readDashboard();
  assert.match(dashboard, /<select id="settings-language"[^>]*><option value="auto">Auto \(browser\)<\/option><option value="en">English<\/option><option value="es">Español<\/option><\/select>/);
  assert.match(dashboard, /readSetting\('ai-qa-inbox\.language', \['auto', 'en', 'es'\], 'auto'\)/);
  assert.match(dashboard, /node\.parentElement\?\.closest\('\[data-user-content\]'\)/);
  assert.match(dashboard, /if \(translated !== value\) element\.setAttribute\(attribute, translated\)/);
  const start = dashboard.indexOf('const spanishText = new Map(');
  const end = dashboard.indexOf('    function translateTree(', start);
  assert.ok(start >= 0 && end > start);
  const localization = dashboard.slice(start, end);
  const result = runInNewContext(`${localization}; ({ settings: translateLabel('Settings'), review: translateLabel('12 to review'), summary: translateLabel('1 pending · 1 total'), matches: translateLabel('2 pending · 5 total · 1 match'), page: translateLabel('3 pending · 120 total · 8 matching · showing 50 of 120'), exampleSummary: translateLabel('Review a page'), exampleDetails: translateLabel('Open the page and check the change.'), english: translateLabel('Settings') })`, { locale: 'es' });
  assert.equal(result.settings, 'Ajustes');
  assert.equal(result.review, '12 por revisar');
  assert.equal(result.summary, '1 pendiente · 1 cambio');
  assert.equal(result.matches, '2 pendientes · 5 cambios · 1 coincidencia');
  assert.equal(result.page, '3 pendientes · 120 cambios · 8 coincidencias · mostrando 50 de 120');
  assert.equal(result.exampleSummary, 'Revisa una página');
  assert.equal(result.exampleDetails, 'Abre la página y comprueba el cambio.');
  assert.equal(result.english, 'Ajustes');
  const english = runInNewContext(`${localization}; translateLabel('Settings')`, { locale: 'en' });
  assert.equal(english, 'Settings');
});

test('background handoff alerts notify only once for entries added after the initial load', async () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('async function load(');
  const end = dashboard.indexOf('\n    function scheduleRefresh()', start);
  assert.ok(start >= 0 && end > start);
  const loadInbox = dashboard.slice(start, end);
  const responses = [
    { ok: true, json: async () => [{ id: 'existing', summary: 'Existing change' }] },
    { ok: true, json: async () => [{ id: 'new', summary: 'Private change title' }, { id: 'existing', summary: 'Existing change' }] },
    { ok: true, json: async () => [{ id: 'new', summary: 'Private change title' }, { id: 'existing', summary: 'Existing change' }] },
  ];
  const announced = [];
  const ui = {
    loading: false, updates: 0, refresh: { disabled: false },
    status: { classList: { add() {}, remove() {} }, textContent: '' },
    mutationVersion: 0, hasLoaded: false, inboxLoadFailed: false, inboxEventsRecovered: false,
    INBOX_REQUEST_TIMEOUT_MS: 15_000, AbortController,
    window: { setTimeout: () => 1, clearTimeout() {} },
    fetch: async () => responses.shift(),
    lastUpdated: { textContent: '', title: '' },
    dateLocale: 'en-US',
    knownEntryIds: new Set(),
    newlyAddedEntries(entries, ids) {
      const added = entries.filter(entry => !ids.has(entry.id));
      for (const entry of entries) ids.add(entry.id);
      return added;
    },
    announceNewEntries(entries) { announced.push(entries.map(entry => entry.id)); },
    renderEntries() {}, list: { replaceChildren() {} }, currentEntries: [], renderedSignature: 'existing', count: { textContent: '1' },
  };

  await runInNewContext(`${loadInbox}; (async () => { await load(); await load({ silent: true }); await load({ silent: true }); })()`, ui);

  assert.deepEqual(announced, [['new']]);
  assert.equal(ui.knownEntryIds.size, 2);
});

test('desktop notifications stay generic and only appear in the background', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function announceNewEntries(');
  const end = dashboard.indexOf('\n    function deleteMode()', start);
  assert.ok(start >= 0 && end > start);
  const announce = dashboard.slice(start, end);
  const notices = [];
  let focused = 0;
  const ui = {
    notificationsEnabled: true,
    pendingAlertIds: new Set(),
    notificationPermission: () => 'granted',
    document: { visibilityState: 'hidden', hasFocus: () => false },
    window: {
      Notification: class {
        constructor(title, options) { this.title = title; this.options = options; notices.push(this); }
        close() { this.closed = true; }
      },
      focus() { focused++; },
    },
  };

  runInNewContext(`${announce}; announceNewEntries([{ id: 'private-id', summary: 'Private issue title' }])`, ui);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].title, 'New changes ready to review');
  assert.equal(notices[0].options.body, '1 new change waiting in your local Inbox.');
  assert.equal(notices[0].options.tag, 'ai-qa-inbox-new-handoffs');
  assert.doesNotMatch(JSON.stringify(notices[0].options), /Private issue title|private-id/);
  runInNewContext(`${announce}; announceNewEntries([{ id: 'private-id-2', summary: 'Another private title' }])`, ui);
  assert.equal(notices.length, 2);
  assert.equal(notices[1].options.body, '2 new changes waiting in your local Inbox.');
  notices[1].onclick();
  assert.equal(focused, 1);
  assert.equal(notices[1].closed, true);
  assert.equal(ui.pendingAlertIds.size, 0);

  ui.document.visibilityState = 'visible';
  ui.document.hasFocus = () => true;
  runInNewContext(`${announce}; announceNewEntries([{ id: 'another' }])`, ui);
  assert.equal(notices.length, 2);
});

test('background polling runs only when desktop alerts are enabled and permission is granted', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function shouldPollInBackground(');
  const end = dashboard.indexOf('\n    function announceNewEntries(', start);
  assert.ok(start >= 0 && end > start);
  const predicate = dashboard.slice(start, end);
  const result = runInNewContext(`${predicate}; [shouldPollInBackground(false, 'granted'), shouldPollInBackground(true, 'default'), shouldPollInBackground(true, 'denied'), shouldPollInBackground(true, 'granted')]`);
  assert.deepEqual([...result], [false, false, false, true]);
});

test('auto refresh polls hidden Inbox tabs only for granted desktop alerts', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function scheduleRefresh()');
  const end = dashboard.indexOf('\n    function clearUndo(', start);
  assert.ok(start >= 0 && end > start);
  const schedule = dashboard.slice(start, end);
  const run = (notificationsEnabled, permission, interval = '5') => {
    let tick;
    let loads = 0;
    const ui = {
      refreshTimer: undefined, isSettingsPage: false, notificationsEnabled,
      autoRefreshControl: { value: interval },
      document: { visibilityState: 'hidden' },
      notificationPermission: () => permission,
      shouldPollInBackground: (enabled, state) => enabled && state === 'granted',
      window: { clearInterval() {}, setInterval(callback) { tick = callback; return 1; } },
      load: () => { loads++; },
    };
    runInNewContext(`${schedule}; scheduleRefresh()`, ui);
    if (tick) tick();
    return loads;
  };
  assert.equal(run(false, 'granted'), 0);
  assert.equal(run(true, 'default'), 0);
  assert.equal(run(true, 'granted'), 1);
  assert.equal(run(true, 'granted', '0'), 0);
});

test('live handoff events refresh the visible Inbox even when periodic auto-refresh is off', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function handleInboxVisibilityChange()');
  const end = dashboard.indexOf("\n    document.addEventListener('visibilitychange'", start);
  assert.ok(start >= 0 && end > start);
  const handlers = dashboard.slice(start, end);
  const run = ({ visibility, interval = '0', isSettingsPage = false, handler }) => {
    let loads = 0;
    const ui = {
      isSettingsPage,
      document: { visibilityState: visibility },
      autoRefreshControl: { value: interval },
      load: () => { loads++; },
    };
    runInNewContext(`${handlers}; ${handler}()`, ui);
    return loads;
  };
  assert.equal(run({ visibility: 'visible', handler: 'handleInboxChange' }), 1);
  assert.equal(run({ visibility: 'hidden', handler: 'handleInboxChange' }), 0, 'disabled polling must keep hidden tabs quiet');
  assert.equal(run({ visibility: 'hidden', interval: '30', handler: 'handleInboxChange' }), 1, 'enabled background refresh may handle live events');
  assert.equal(run({ visibility: 'visible', handler: 'handleInboxVisibilityChange' }), 1, 'returning to the Inbox refreshes missed changes');
  assert.equal(run({ visibility: 'visible', isSettingsPage: true, handler: 'handleInboxVisibilityChange' }), 0, 'Settings does not load the Inbox queue');
});

test('auto refresh rechecks a local preview when its saved health result expires', async () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function schedulePreviewHealthExpiry()');
  const end = dashboard.indexOf('\n    const checkingPreviewIds = new Set();', start);
  assert.ok(start >= 0 && end > start);
  const helpers = dashboard.slice(start, end);
  const requests = [];
  let expirySchedules = 0;
  const url = 'http://127.0.0.1:4317/';
  const ui = {
    PREVIEW_HEALTH_MAX_AGE_MS: 60_000,
    previewHealthTimer: undefined,
    window: { clearTimeout() {}, setTimeout() { expirySchedules++; return 1; } },
    previewHealth: new Map([['stale', { url, severity: 'PASS', checkedAt: Date.now() - 60_000, expired: false }]]),
    currentEntries: [{ id: 'stale', url }],
    renderedSignature: 'old',
    renderEntries() {},
    checkingLocalPreviews: false,
    checkingPreviews: false,
    autoRefreshControl: { value: '300' },
    document: { visibilityState: 'visible' },
    list: { querySelectorAll: () => [{ dataset: { id: 'stale' } }] },
    checkPreviewsButton: { disabled: false, textContent: 'Check previews' },
    updatePreviewCheckAvailability() {},
    fetch: async (requestUrl, options) => {
      requests.push({ requestUrl, options });
      return { ok: true, json: async () => ({ results: [{ id: 'stale', checked: true, severity: 'PASS' }] }) };
    },
    isLocalPreviewUrl: value => value.startsWith('http://127.0.0.1:'),
  };

  await runInNewContext(`${helpers}; expirePreviewHealth()`, ui);
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(requests.length, 1);
  assert.equal(requests[0].requestUrl, '/previews/check');
  assert.deepEqual(JSON.parse(requests[0].options.body), { ids: ['stale'] });
  assert.equal(ui.previewHealth.get('stale').expired, false);
  assert.equal(expirySchedules, 1, 'the refreshed result should receive a new expiry timer');
});

test('auto refresh checks new and expired local previews in the visible list', async () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('let checkingLocalPreviews = false;');
  const end = dashboard.indexOf('\n    const checkingPreviewIds = new Set();', start);
  assert.ok(start >= 0 && end > start);
  const helper = dashboard.slice(start, end);
  const requests = [];
  let renders = 0;
  const checkedAt = Date.now() - 90_000;
  const ui = {
    checkingLocalPreviews: false,
    autoRefreshControl: { value: '30' },
    document: { visibilityState: 'visible' },
    currentEntries: [
      { id: 'expired', url: 'http://127.0.0.1:4317/' },
      { id: 'fresh', url: 'http://localhost:4318/' },
      { id: 'unverified', url: 'http://127.0.0.1:4320/' },
      { id: 'external', url: 'https://example.test/' },
      { id: 'not-visible', url: 'http://127.0.0.1:4319/' },
    ],
    previewHealth: new Map([
      ['expired', { url: 'http://127.0.0.1:4317/', severity: 'PASS', checkedAt, expired: true }],
      ['fresh', { url: 'http://localhost:4318/', severity: 'PASS', checkedAt: Date.now(), expired: false }],
      ['external', { url: 'https://example.test/', severity: 'PASS', checkedAt, expired: true }],
      ['not-visible', { url: 'http://127.0.0.1:4319/', severity: 'PASS', checkedAt, expired: true }],
    ]),
    checkingPreviews: false,
    checkPreviewsButton: { disabled: false, textContent: 'Check previews' },
    updatePreviewCheckAvailability() {},
    list: { querySelectorAll: () => [{ dataset: { id: 'expired' } }, { dataset: { id: 'fresh' } }, { dataset: { id: 'unverified' } }, { dataset: { id: 'external' } }] },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ results: [
        { id: 'expired', checked: true, severity: 'FAIL' },
        { id: 'unverified', checked: true, severity: 'PASS' },
      ] }) };
    },
    isLocalPreviewUrl(value) { return /^http:\/\/(127\.0\.0\.1|localhost)/.test(value); },
    renderedSignature: 'old',
    renderEntries() { renders++; },
  };

  await runInNewContext(`${helper}; checkVisibleLocalPreviews()`, ui);

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/previews/check');
  assert.deepEqual(JSON.parse(requests[0].options.body), { ids: ['expired', 'unverified'] });
  assert.equal(ui.previewHealth.get('expired').severity, 'FAIL');
  assert.equal(ui.previewHealth.get('expired').expired, false);
  assert.equal(ui.previewHealth.get('unverified').severity, 'PASS');
  assert.equal(ui.renderedSignature, null);
  assert.equal(renders, 1);
  assert.equal(ui.checkingPreviews, false);
  assert.equal(ui.checkPreviewsButton.disabled, false);
});

test('auto refresh does not check previews when its interval is disabled', async () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('let checkingLocalPreviews = false;');
  const end = dashboard.indexOf('\n    const checkingPreviewIds = new Set();', start);
  assert.ok(start >= 0 && end > start);
  const helper = dashboard.slice(start, end);
  let requests = 0;
  const ui = {
    checkingPreviews: false,
    autoRefreshControl: { value: '0' },
    document: { visibilityState: 'visible' },
    currentEntries: [{ id: 'expired', url: 'http://127.0.0.1:4317/' }],
    previewHealth: new Map([['expired', { url: 'http://127.0.0.1:4317/', severity: 'PASS', checkedAt: 1, expired: true }]]),
    list: { querySelectorAll: () => [{ dataset: { id: 'expired' } }] },
    fetch: async () => { requests++; return { ok: true, json: async () => ({ results: [] }) }; },
  };
  await runInNewContext(`${helper}; checkVisibleLocalPreviews()`, ui);
  assert.equal(requests, 0);
});

test('notification settings explain support, permission, and disabled refresh states', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function notificationPermission()');
  const end = dashboard.indexOf('\n    function newlyAddedEntries(', start);
  assert.ok(start >= 0 && end > start);
  const settings = dashboard.slice(start, end);
  const makeUi = (permission, enabled, interval = '30') => ({
    window: permission === 'unsupported' ? {} : { Notification: { permission } },
    notificationsEnabled: enabled,
    autoRefreshControl: { value: interval },
    notificationsStatus: { textContent: '' },
    enableNotificationsButton: { hidden: false, disabled: false },
    disableNotificationsButton: { hidden: false },
  });
  const off = makeUi('granted', false);
  runInNewContext(`${settings}; renderNotificationSettings()`, off);
  assert.match(off.notificationsStatus.textContent, /Desktop alerts are off/);
  assert.equal(off.enableNotificationsButton.hidden, false);
  assert.equal(off.disableNotificationsButton.hidden, true);

  const noRefresh = makeUi('granted', true, '0');
  runInNewContext(`${settings}; renderNotificationSettings()`, noRefresh);
  assert.match(noRefresh.notificationsStatus.textContent, /auto refresh is off/);

  const blocked = makeUi('denied', false);
  runInNewContext(`${settings}; renderNotificationSettings()`, blocked);
  assert.equal(blocked.enableNotificationsButton.disabled, true);
  assert.match(blocked.notificationsStatus.textContent, /blocked/);

  const unsupported = makeUi('unsupported', false);
  runInNewContext(`${settings}; renderNotificationSettings()`, unsupported);
  assert.equal(unsupported.enableNotificationsButton.hidden, true);
  assert.match(unsupported.notificationsStatus.textContent, /not supported/);
});

test('open Inbox tabs sync Settings changes and reset their visible page', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function syncPreferencesFromStorage(');
  const end = dashboard.indexOf('\n    window.addEventListener', start);
  assert.ok(start >= 0 && end > start);
  const syncPreferences = dashboard.slice(start, end);
  const stored = new Map([
    ['ai-qa-inbox.order', 'oldest'],
    ['ai-qa-inbox.filter', 'reviewed'],
    ['ai-qa-inbox.auto-refresh', '5'],
    ['ai-qa-inbox.search', 'profile'],
    ['ai-qa-inbox.delete-mode', 'immediate'],
    ['ai-qa-inbox.notifications', 'on'],
  ]);
  const localStorage = { getItem: key => stored.get(key) ?? null };
  let renders = 0;
  let scheduled = 0;
  const ui = {
    localStorage,
    defaults: { order: 'newest', filter: 'all', autoRefresh: '30', search: '', deleteMode: 'confirm', notifications: 'off' },
    readSetting(key, allowed, fallback) {
      const value = localStorage.getItem(key);
      return value !== null && (allowed === null || allowed.includes(value)) ? value : fallback;
    },
    orderControl: { value: 'newest' },
    filterControl: { value: 'all' },
    autoRefreshControl: { value: '30' },
    searchControl: { value: '' },
    deleteModeControls: [{ value: 'confirm', checked: true }, { value: 'immediate', checked: false }],
    notificationsEnabled: false,
    savedLanguage: 'auto',
    renderNotificationSettings() {},
    visibleLimit: 150,
    renderedSignature: 'old-view',
    isSettingsPage: false,
    currentEntries: [{ id: 'existing' }],
    scheduleRefresh() { scheduled++; },
    renderEntries(entries) { renders++; assert.equal(entries[0].id, 'existing'); },
    PAGE_SIZE: 50,
  };

  runInNewContext(`${syncPreferences}; syncPreferencesFromStorage({ key: 'ai-qa-inbox.filter', storageArea: localStorage })`, ui);

  assert.equal(ui.orderControl.value, 'oldest');
  assert.equal(ui.filterControl.value, 'reviewed');
  assert.equal(ui.autoRefreshControl.value, '5');
  assert.equal(ui.searchControl.value, 'profile');
  assert.equal(ui.deleteModeControls[0].checked, false);
  assert.equal(ui.deleteModeControls[1].checked, true);
  assert.equal(ui.notificationsEnabled, true);
  assert.equal(ui.visibleLimit, 50);
  assert.equal(ui.renderedSignature, null);
  assert.equal(renders, 1);
  assert.equal(scheduled, 0);

  runInNewContext(`${syncPreferences}; syncPreferencesFromStorage({ key: 'ai-qa-inbox.auto-refresh', storageArea: localStorage })`, ui);
  assert.equal(scheduled, 1);

  ui.visibleLimit = 120;
  ui.renderedSignature = 'current-view';
  runInNewContext(`${syncPreferences}; syncPreferencesFromStorage({ key: 'ai-qa-inbox.delete-mode', storageArea: localStorage })`, ui);
  assert.equal(ui.visibleLimit, 120);
  assert.equal(ui.renderedSignature, 'current-view');
  assert.equal(renders, 1);
  assert.equal(scheduled, 1);

  stored.clear();
  runInNewContext(`${syncPreferences}; syncPreferencesFromStorage({ key: null, storageArea: localStorage })`, ui);
  assert.equal(ui.orderControl.value, 'newest');
  assert.equal(ui.filterControl.value, 'all');
  assert.equal(ui.autoRefreshControl.value, '30');
  assert.equal(ui.searchControl.value, '');
  assert.equal(ui.deleteModeControls[0].checked, true);
  assert.equal(ui.deleteModeControls[1].checked, false);
  assert.equal(ui.notificationsEnabled, false);
  assert.equal(ui.visibleLimit, 50);
  assert.equal(renders, 2);
  assert.equal(scheduled, 2);
});

test('search shortcuts support slash and Ctrl or Command K without stealing typing', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function handleKeyboardShortcut(event) {');
  const end = dashboard.indexOf('\n    document.addEventListener', start);
  assert.ok(start >= 0 && end > start);
  const handler = dashboard.slice(start, end);
  class Element {
    constructor(tagName) { this.tagName = tagName; this.isContentEditable = false; }
  }
  const dispatch = (event, openDialog = '') => {
    let focused = 0;
    const searchControl = { focus() { focused++; }, value: '' };
    const context = {
      HTMLElement: Element,
      confirmDialog: { open: openDialog === 'confirm' },
      editDialog: { open: openDialog === 'edit' },
      comparisonDialog: { open: openDialog === 'comparison' },
      toolbarActions: { open: false },
      searchControl,
      document: { activeElement: null },
    };
    runInNewContext(`${handler}; handleKeyboardShortcut(event)`, { ...context, event });
    return focused;
  };
  const shortcut = (key, modifiers = {}, target = {}, openDialog = '') => {
    let prevented = 0;
    const focused = dispatch({ key, target, preventDefault() { prevented++; }, ...modifiers }, openDialog);
    return { focused, prevented };
  };

  assert.deepEqual(shortcut('/'), { focused: 1, prevented: 1 });
  assert.deepEqual(shortcut('k', { ctrlKey: true }), { focused: 1, prevented: 1 });
  assert.deepEqual(shortcut('K', { metaKey: true }), { focused: 1, prevented: 1 });
  assert.deepEqual(shortcut('k'), { focused: 0, prevented: 0 });
  assert.deepEqual(shortcut('k', { ctrlKey: true }, new Element('INPUT')), { focused: 0, prevented: 0 });
  assert.deepEqual(shortcut('k', { ctrlKey: true, altKey: true }), { focused: 0, prevented: 0 });
  assert.deepEqual(shortcut('/', {}, {}, 'confirm'), { focused: 0, prevented: 0 });
  assert.deepEqual(shortcut('k', { ctrlKey: true }, {}, 'edit'), { focused: 0, prevented: 0 });
  assert.deepEqual(shortcut('k', { metaKey: true }, {}, 'comparison'), { focused: 0, prevented: 0 });
});

test('Inbox announces failed search persistence and clears the notice after recovery', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf("searchControl.addEventListener('input', () => {");
  const end = dashboard.indexOf('\n    });', start);
  assert.ok(start >= 0 && end > start);
  const listenerSource = dashboard.slice(start, end + '\n    });'.length);
  const runInput = ({ storageFails, initialError = false }) => {
    const classes = new Set(initialError ? ['error'] : []);
    const errorText = 'Search could not be saved; it will reset when you reopen the Inbox.';
    const status = {
      textContent: initialError ? errorText : '',
      classList: {
        add: value => classes.add(value),
        remove: value => classes.delete(value),
      },
    };
    const searchControl = { value: 'profile', addEventListener(type, handler) { this.handler = handler; } };
    const context = {
      searchControl,
      PAGE_SIZE: 50,
      visibleLimit: 100,
      status,
      searchStorageError: errorText,
      localStorage: { setItem() { if (storageFails) throw new Error('Storage disabled'); } },
      currentEntries: [],
      renderEntries() { status.textContent = 'Inbox view updated'; },
    };
    runInNewContext(listenerSource, context);
    searchControl.handler();
    return { status, classes, visibleLimit: context.visibleLimit };
  };

  const failed = runInput({ storageFails: true });
  assert.equal(failed.status.textContent, 'Search could not be saved; it will reset when you reopen the Inbox.');
  assert.equal(failed.classes.has('error'), true);
  assert.equal(failed.visibleLimit, 50);
  const recovered = runInput({ storageFails: false, initialError: true });
  assert.equal(recovered.status.textContent, 'Inbox view updated');
  assert.equal(recovered.classes.has('error'), false);
});

test('Before and After modes load only their selected screenshot', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function showComparisonSide(');
  const end = dashboard.indexOf('\n    function showComparisonReveal()', start);
  assert.ok(start >= 0 && end > start);
  const switchMode = dashboard.slice(start, end);
  const revealStart = end + 1;
  const revealEnd = dashboard.indexOf('\n    function updateComparisonWipe()', revealStart);
  assert.ok(revealEnd > revealStart);
  const revealMode = dashboard.slice(revealStart, revealEnd);
  const button = side => ({ dataset: { side }, pressed: null, setAttribute(name, value) { if (name === 'aria-pressed') this.pressed = value; } });
  const ui = {
    activeComparisonCapture: { before_image_url: '/before.png', image_url: '/after.png', label: 'Desktop' },
    comparingEntry: { summary: 'Profile card layout' },
    comparisonImage: { hidden: true, src: '', alt: '' },
    comparisonStage: { hidden: true },
    comparisonDiffImage: { hidden: false },
    comparisonWipe: { hidden: false },
    comparisonWipeBefore: { src: '', alt: '', addEventListener() {} },
    comparisonWipeAfter: { src: '', alt: '', addEventListener() {} },
    comparisonWipeRange: { value: '50', focus() {} },
    comparisonHint: { hidden: false },
    comparisonTools: { hidden: false },
    comparisonImageInfo: { hidden: false },
    comparisonCaption: { textContent: '' },
    comparisonSwitchButtons: [button('before'), button('after')],
    comparisonRevealButton: button('reveal'),
    comparisonDiffButton: button('diff'),
    comparisonView: 'side',
    comparisonSide: 'after',
    comparisonDiffRequest: 0,
    resetComparisonViewport() {},
    updateComparisonAspect() {},
    updateComparisonDimensions() {},
    updateComparisonWipe() {},
  };

  runInNewContext(`${switchMode}; showComparisonSide('before')`, ui);
  assert.equal(ui.comparisonImage.src, '/before.png');
  assert.equal(ui.comparisonImage.alt, 'Before Desktop screenshot for Profile card layout');
  assert.equal(ui.comparisonImage.hidden, false);
  assert.equal(ui.comparisonStage.hidden, false);
  assert.equal(ui.comparisonDiffImage.hidden, true);
  assert.equal(ui.comparisonWipe.hidden, true);
  assert.equal(ui.comparisonSwitchButtons[0].pressed, 'true');
  assert.equal(ui.comparisonSwitchButtons[1].pressed, 'false');
  assert.equal(ui.comparisonDiffButton.pressed, 'false');

  runInNewContext(`${switchMode}; showComparisonSide('after')`, ui);
  assert.equal(ui.comparisonImage.src, '/after.png');
  assert.equal(ui.comparisonImage.alt, 'After Desktop screenshot for Profile card layout');
  assert.equal(ui.comparisonImage.hidden, false);
  assert.equal(ui.comparisonStage.hidden, false);
  assert.equal(ui.comparisonDiffImage.hidden, true);
  assert.equal(ui.comparisonWipe.hidden, true);
  assert.equal(ui.comparisonSwitchButtons[0].pressed, 'false');
  assert.equal(ui.comparisonSwitchButtons[1].pressed, 'true');

  runInNewContext(`${revealMode}; showComparisonReveal()`, ui);
  assert.equal(ui.comparisonView, 'reveal');
  assert.equal(ui.comparisonStage.hidden, false);
  assert.equal(ui.comparisonImage.hidden, true);
  assert.equal(ui.comparisonWipe.hidden, false);
  assert.equal(ui.comparisonWipeBefore.src, '/before.png');
  assert.equal(ui.comparisonWipeBefore.alt, 'Before Desktop screenshot for Profile card layout');
  assert.equal(ui.comparisonWipeAfter.src, '/after.png');
  assert.equal(ui.comparisonWipeAfter.alt, 'After Desktop screenshot for Profile card layout');
  assert.equal(ui.comparisonRevealButton.pressed, 'true');
});

test('agent progress expires in the browser even when the Inbox refresh cannot update it', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function renderAgentProgress(');
  const end = dashboard.indexOf('\n    function isLocalPreviewUrl(', start);
  assert.ok(start >= 0 && end > start);
  const render = dashboard.slice(start, end);
  let now = 1_000_000;
  const timers = [];
  const rows = [];
  const agentProgress = {
    hidden: true,
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    replaceChildren(...children) { rows.splice(0, rows.length, ...children); },
  };
  let refreshAttempts = 0;
  class FakeDate extends Date {
    static now() { return now; }
  }
  const document = {
    createElement() {
      return {
        children: [],
        append(...children) { this.children.push(...children); },
        className: '',
        textContent: '',
        dateTime: '',
        title: '',
      };
    },
  };
  const ui = {
    agentProgress,
    progressSignature: null,
    progressExpiryTimer: null,
    dateLocale: 'en-US',
    translateLabel: value => value,
    Date: FakeDate,
    document,
    window: {
      clearTimeout() {},
      setTimeout(callback, delay) {
        timers.push({ callback, delay });
        return timers.length;
      },
    },
    load() { refreshAttempts++; },
  };
  const updates = [
    { agent: 'Codex', message: 'Finishing checks', updated_at: now - 20 * 60_000 },
    { agent: 'Claude', message: 'Reviewing the mobile layout', updated_at: now },
  ];

  runInNewContext(`${render}; renderAgentProgress(updates)`, { ...ui, updates });
  assert.equal(agentProgress.hidden, false);
  assert.equal(rows.length, 2);
  assert.equal(timers.length, 1);

  now += 10 * 60_000 + 1;
  timers[0].callback();

  assert.equal(agentProgress.hidden, false, 'a newer agent status should stay visible');
  assert.equal(rows.length, 1, 'only the expired status should disappear');
  assert.equal(rows[0].children[0].textContent, 'Claude');
  assert.equal(refreshAttempts, 1, 'a silent refresh should still discover newer agent progress');

  now += 20 * 60_000 + 1;
  timers[1].callback();

  assert.equal(agentProgress.hidden, true, 'the remaining status must expire without waiting for /progress to succeed');
  assert.equal(rows.length, 0);
  assert.equal(refreshAttempts, 2);
});

test('late comparison image loads cannot update another viewport or side view', () => {
  const dashboard = readDashboard();
  const aspectStart = dashboard.indexOf('function updateComparisonAspect(');
  const dimensionsStart = dashboard.indexOf('function updateComparisonDimensions(', aspectStart);
  const capturesStart = dashboard.indexOf('\n    function comparisonCaptures(', dimensionsStart);
  assert.ok(aspectStart >= 0 && dimensionsStart > aspectStart && capturesStart > dimensionsStart);
  const helpers = dashboard.slice(aspectStart, capturesStart);
  assert.match(dashboard, /addEventListener\('load', \(\) => updateComparisonDimensions\(capture\), \{ once: true \}\)/);
  const oldCapture = { label: 'Old desktop' };
  const activeCapture = { label: 'Mobile' };
  const run = (view, capture) => {
    const info = { hidden: true, textContent: '', classList: { toggle() {} } };
    const context = {
      comparisonView: view,
      activeComparisonCapture: activeCapture,
      comparisonWipeBefore: { complete: true, naturalWidth: 40, naturalHeight: 24 },
      comparisonWipeAfter: { complete: true, naturalWidth: 48, naturalHeight: 24 },
      comparisonWipe: { style: { setProperty() {} } },
      comparisonImageInfo: info,
    };
    runInNewContext(`${helpers}; updateComparisonAspect(capture); updateComparisonDimensions(capture)`, { ...context, capture });
    return info;
  };

  assert.equal(run('reveal', oldCapture).hidden, true);
  assert.equal(run('side', activeCapture).hidden, true);
  const currentReveal = run('reveal', activeCapture);
  assert.equal(currentReveal.hidden, false);
  assert.match(currentReveal.textContent, /Different screenshot sizes: Mobile before 40 × 24, after 48 × 24/);
});

test('comparison viewer keeps non-empty QA notes collapsed and hides empty notes', () => {
  const dashboard = readDashboard();
  const noteStyles = dashboard.match(/\.comparison-notes p\s*\{([^}]*)\}/)?.[1];
  assert.ok(noteStyles);
  assert.doesNotMatch(noteStyles, /max-height|overflow\s*:/);
  assert.match(noteStyles, /white-space:\s*pre-wrap/);
  const start = dashboard.indexOf('function renderComparisonNotes(');
  const end = dashboard.indexOf('\n    function openComparison(', start);
  assert.ok(start >= 0 && end > start);
  const renderNotes = dashboard.slice(start, end);
  const ui = { comparisonNotes: { hidden: true, open: true }, comparisonNotesText: { textContent: 'stale notes' } };

  runInNewContext(`${renderNotes}; renderComparisonNotes('  Check the mobile menu  ')`, ui);
  assert.equal(ui.comparisonNotes.hidden, false);
  assert.equal(ui.comparisonNotes.open, false);
  assert.equal(ui.comparisonNotesText.textContent, 'Check the mobile menu');

  runInNewContext(`${renderNotes}; renderComparisonNotes('  ')`, ui);
  assert.equal(ui.comparisonNotes.hidden, true);
  assert.equal(ui.comparisonNotes.open, false);
  assert.equal(ui.comparisonNotesText.textContent, '');
});

test('failed inbox refresh preserves loaded entries and points to Refresh', async () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('async function load(');
  const end = dashboard.indexOf('\n    function scheduleRefresh()', start);
  assert.ok(start >= 0 && end > start);
  const loadInbox = dashboard.slice(start, end);
  const responses = [
    { ok: true, json: async () => [{ id: 'existing-change' }] },
    { ok: false },
    { ok: true, json: async () => [{ id: 'latest-change' }] },
  ];
  const statusClasses = new Set();
  let renderCalls = 0;
  let renderedEntries = [];
  const ui = {
    loading: false,
    updates: 0,
    refresh: { disabled: false },
    status: { classList: { add: value => statusClasses.add(value), remove: value => statusClasses.delete(value), contains: value => statusClasses.has(value) }, textContent: '' },
    mutationVersion: 0,
    hasLoaded: false,
    inboxLoadFailed: false,
    inboxEventsRecovered: false,
    INBOX_REQUEST_TIMEOUT_MS: 15_000,
    AbortController,
    window: { setTimeout: () => 1, clearTimeout() {} },
    fetch: async url => url === '/progress' ? { ok: true, json: async () => [] } : responses.shift(),
    lastUpdated: { textContent: '', title: '' },
    dateLocale: 'en-US',
    knownEntryIds: new Set(),
    newlyAddedEntries(entries, ids) {
      const added = entries.filter(entry => !ids.has(entry.id));
      for (const entry of entries) ids.add(entry.id);
      return added;
    },
    announceNewEntries() {},
    renderEntries(entries) {
      renderCalls++;
      renderedEntries = entries;
      ui.currentEntries = entries;
      ui.status.textContent = '0 pending · 1 total';
    },
    list: { replaceChildren() { throw new Error('A failed refresh must preserve the rendered list.'); } },
    currentEntries: [],
    renderedSignature: 'existing',
    count: { textContent: '1' },
  };

  await runInNewContext(`${loadInbox}; (async () => { await load(); await load({ silent: true }); })()`, ui);

  assert.equal(renderCalls, 1);
  assert.equal(renderedEntries[0].id, 'existing-change');
  assert.equal(ui.currentEntries.length, 1);
  assert.equal(ui.status.textContent, 'Could not refresh the inbox. Showing the last loaded changes; select Refresh to try again.');
  assert.equal(statusClasses.has('error'), true);
  assert.equal(ui.refresh.disabled, false);
  assert.equal(ui.loading, false);

  await runInNewContext(`${loadInbox}; load({ silent: true })`, ui);
  assert.equal(renderCalls, 2);
  assert.equal(renderedEntries[0].id, 'latest-change');
  assert.equal(statusClasses.has('error'), false);
  assert.equal(ui.inboxLoadFailed, false);
  assert.equal(ui.status.textContent, 'Inbox connection restored; the latest changes are loaded.');
});

test('live Inbox updates announce a reconnect and load the latest changes when the event stream returns', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf("if (!isSettingsPage && typeof EventSource === 'function') {");
  const end = dashboard.indexOf('\n    scheduleRefresh();', start);
  assert.ok(start >= 0 && end > start);
  const connectEvents = dashboard.slice(start, end);
  const listeners = new Map();
  let loadCalls = 0;
  const statusClasses = new Set(['error']);
  const ui = {
    isSettingsPage: false,
    EventSource: class {
      constructor(url) { this.url = url; }
      addEventListener(name, callback) { listeners.set(name, callback); }
    },
    handleInboxChange() {},
    status: {
      classList: {
        add: value => statusClasses.add(value),
        remove: value => statusClasses.delete(value),
      },
      textContent: '',
    },
    inboxLoadFailed: false,
    inboxEventsReconnecting: false,
    inboxEventsRecovered: false,
    load: () => { loadCalls++; },
  };

  runInNewContext(connectEvents, ui);
  assert.equal(listeners.has('inbox-change'), true);
  listeners.get('error')();
  assert.equal(ui.status.textContent, 'Live updates disconnected; waiting to reconnect.');
  assert.equal(statusClasses.has('error'), false, 'a dropped live connection is recoverable and should not look like a failed Inbox load');
  assert.equal(ui.inboxEventsReconnecting, true);

  listeners.get('open')();
  assert.equal(loadCalls, 1, 'reconnecting should fetch the current queue even when periodic auto refresh is off');
  assert.equal(ui.inboxEventsReconnecting, false);
  assert.equal(ui.inboxEventsRecovered, true);
  listeners.get('open')();
  assert.equal(loadCalls, 1, 'initial opens and duplicate open events should not trigger extra refreshes');
});

test('a timed-out Inbox request reports the timeout and releases Refresh', async () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('async function load(');
  const end = dashboard.indexOf('\n    function scheduleRefresh()', start);
  assert.ok(start >= 0 && end > start);
  const loadInbox = dashboard.slice(start, end);
  const statusClasses = new Set();
  let aborted = false;
  const ui = {
    loading: false,
    updates: 0,
    refresh: { disabled: false },
    status: { classList: { add: value => statusClasses.add(value), remove: value => statusClasses.delete(value) }, textContent: '' },
    mutationVersion: 0,
    hasLoaded: true,
    inboxLoadFailed: false,
    inboxEventsRecovered: false,
    INBOX_REQUEST_TIMEOUT_MS: 15_000,
    AbortController: class {
      constructor() { this.signal = {}; }
      abort() { aborted = true; }
    },
    window: { setTimeout: callback => { callback(); return 1; }, clearTimeout() {} },
    fetch: async (_url, { signal }) => {
      assert.equal(aborted, true);
      assert.equal(typeof signal, 'object');
      throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    },
    lastUpdated: { textContent: '', title: '' },
    dateLocale: 'en-US',
    renderEntries() { throw new Error('A timed-out refresh must preserve the rendered list.'); },
    list: { replaceChildren() { throw new Error('A timed-out refresh must preserve the rendered list.'); } },
    currentEntries: [{ id: 'existing-change' }],
    renderedSignature: 'existing',
    count: { textContent: '1' },
  };

  await runInNewContext(`${loadInbox}; load({ silent: true })`, ui);

  assert.equal(ui.status.textContent, 'Inbox refresh timed out after 15 seconds. Showing the last loaded changes; select Refresh to try again.');
  assert.equal(statusClasses.has('error'), true);
  assert.equal(ui.refresh.disabled, false);
  assert.equal(ui.loading, false);
  assert.equal(ui.inboxLoadFailed, true);
});

test('single-row delete modes stay separate from confirmed bulk cleanup', () => {
  const dashboard = readDashboard();
  const deleteStart = dashboard.indexOf("list.addEventListener('click', event => {");
  const deleteEnd = dashboard.indexOf("\n\n    editForm.elements.url.addEventListener('input'", deleteStart);
  const bulkStart = dashboard.indexOf("clearButton.addEventListener('click', () => {");
  const bulkEnd = dashboard.indexOf("\n    undoDeleteButton.addEventListener", bulkStart);
  assert.ok(deleteStart >= 0 && deleteEnd > deleteStart);
  assert.ok(bulkStart >= 0 && bulkEnd > bulkStart);
  const deleteHandler = dashboard.slice(deleteStart, deleteEnd);
  const bulkHandler = dashboard.slice(bulkStart, bulkEnd);
  class FakeButton {}

  const runSingleDelete = mode => {
    let click;
    const confirmations = [];
    const deletions = [];
    const moreTrigger = { id: 'more-actions' };
    const entry = { id: 'change-1', summary: 'Profile update' };
    const list = { addEventListener(type, handler) { if (type === 'click') click = handler; } };
    const context = {
      list,
      searchControl: {},
      focusAfterClose: null,
      HTMLButtonElement: FakeButton,
      currentEntries: [entry],
      deleteMode: () => mode,
      deleteEntry: id => deletions.push(id),
      askForConfirmation: options => confirmations.push(options),
    };
    runInNewContext(deleteHandler, context);
    const row = { dataset: { id: entry.id } };
    const actions = { querySelector: selector => selector === '.entry-more-trigger' ? moreTrigger : null };
    const button = new FakeButton();
    button.closest = selector => selector === '.row' ? row : selector === '.entry-actions' ? actions : null;
    const target = { closest: selector => selector === '.entry-delete' ? button : null };
    click({ target });
    return { confirmations, deletions, focusAfterClose: context.focusAfterClose };
  };

  const confirmMode = runSingleDelete('confirm');
  assert.equal(confirmMode.confirmations.length, 1);
  assert.deepEqual(confirmMode.deletions, []);
  assert.equal(confirmMode.confirmations[0].actionLabel, 'Delete change');
  assert.equal(confirmMode.focusAfterClose.id, 'more-actions');
  assert.deepEqual(runSingleDelete('immediate'), { confirmations: [], deletions: ['change-1'], focusAfterClose: null });
  assert.deepEqual(runSingleDelete('reviewed'), { confirmations: [], deletions: ['change-1'], focusAfterClose: null });

  let clear;
  const confirmations = [];
  const deletions = [];
  const clearButton = { addEventListener(type, handler) { if (type === 'click') clear = handler; } };
  const clearContext = {
    clearButton,
    currentEntries: [{ id: 'reviewed-1', reviewed: 1 }, { id: 'pending-1', reviewed: 0 }],
    deleteMode: () => 'immediate',
    clearReviewedEntries: () => deletions.push('bulk'),
    askForConfirmation: options => confirmations.push(options),
  };
  runInNewContext(bulkHandler, clearContext);
  clear();
  assert.equal(confirmations.length, 1);
  assert.equal(confirmations[0].actionLabel, 'Delete reviewed');
  assert.deepEqual(deletions, []);
  assert.equal(clearContext.currentEntries.length, 2);
});

test('Inbox search matches accentless terms across viewport labels, Git branches, changed paths, and entry fields', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function normalizeSearch(');
  const end = dashboard.indexOf('function orderedVisibleEntries(', start);
  assert.ok(start >= 0 && end > start);
  const searchFunctions = dashboard.slice(start, end);
  const entries = [
    { id: 'profile', summary: 'Perfil móvil', details: 'Cambio del encabezado', review_feedback: 'Tighten spacing on narrow screens', image_label: 'Desktop', visuals: [{ label: 'Phone' }], url: 'http://localhost:3000/profile/', git_context: { branch: 'feat/profile-card', files: [{ path: 'src/profile-card.css', status: 'M' }] }, reviewed: 0 },
    { id: 'mobile-dialog', summary: 'Dialog layout', details: '', image_label: '', visuals: [{ label: 'Mobile' }], url: 'http://localhost:3000/dialog/', reviewed: 0 },
    { id: 'reviewed-profile', summary: 'Perfil móvil', details: '', image_label: 'Desktop', visuals: [], url: 'http://localhost:3000/profile/', reviewed: 1 },
  ];
  const findIds = (query, status = 'all') => Array.from(runInNewContext(
    `${searchFunctions}; filteredEntries(entries).map(entry => entry.id)`,
    { searchControl: { value: query }, filterControl: { value: status }, entries },
  ));

  assert.deepEqual(findIds('desktop perfil', 'pending'), ['profile']);
  assert.deepEqual(findIds('feat/profile-card'), ['profile']);
  assert.deepEqual(findIds('profile-card'), ['profile']);
  assert.deepEqual(findIds('src/profile-card.css'), ['profile']);
  assert.deepEqual(findIds('narrow screen'), ['profile']);
  assert.deepEqual(findIds('mobile dialog'), ['mobile-dialog']);
  assert.deepEqual(findIds('desktop perfil'), ['profile', 'reviewed-profile']);
  assert.deepEqual(findIds('desktop missing'), []);
});

test('Inbox pages visible changes in batches without limiting search or export data', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function pageEntries(');
  const end = dashboard.indexOf('\n    function markdownText(', start);
  assert.ok(start >= 0 && end > start);
  const paging = dashboard.slice(start, end);
  assert.match(dashboard, /const PAGE_SIZE = 50/);
  assert.match(dashboard, /const page = pageEntries\(ordered, visibleLimit\)/);
  assert.match(dashboard, /list\.classList\.toggle\('has-more', remaining > 0\)/);
  assert.match(dashboard, /exportVisibleReport\(\)[\s\S]*orderedVisibleEntries\(currentEntries\)/);
  assert.match(dashboard, /visibleLimit = PAGE_SIZE;[\s\S]*searchControl\.addEventListener\('input'/);
  const entries = Array.from({ length: 123 }, (_, index) => ({ id: index }));
  const result = runInNewContext(`${paging}; [pageEntries(entries).length, pageEntries(entries, 100).length, pageEntries(entries, 200).length]`, {
    PAGE_SIZE: 50,
    entries,
  });
  assert.deepEqual(Array.from(result), [50, 100, 123]);
});

test('Inbox keeps row actions on the summary line above metadata', () => {
  const dashboard = readDashboard();
  assert.match(dashboard, /const actions = document\.createElement\('div'\); actions\.className = 'entry-actions'/);
  assert.match(dashboard, /actions\.append\(compare\)[\s\S]*secondaryActions\.append\(edit\)[\s\S]*secondaryActions\.append\(feedback\)[\s\S]*secondaryActions\.append\(remove\)[\s\S]*actions\.append\(more, secondaryActions\)/);
  assert.match(dashboard, /secondaryActions\.hidden = true/);
  assert.match(dashboard, /heading\.append\(summary, meta, actions\)[\s\S]*content\.append\(heading\)/);
  assert.match(dashboard, /\.entry-heading \{ display: grid; min-width: 0; grid-template-columns: minmax\(0, 1fr\) auto; align-items: center;/);
  assert.match(dashboard, /\.entry-heading > \.entry-actions \{ grid-column: 2; grid-row: 1; align-self: center;/);
  assert.match(dashboard, /\.meta \{ display: flex;[\s\S]*grid-column: 1; grid-row: 2;/);
  assert.match(dashboard, /\.entry-actions \{ display: flex; min-width: 0; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 5px; \}/);
  assert.match(dashboard, /\.settings-icon-link \{ width: 44px; flex: 0 0 44px; padding: 0; \}/);
  assert.match(dashboard, /\.row \.entry-actions \{ justify-content: flex-start; \}/);
});

test('Inbox order uses arrival timestamps and keeps unknown legacy dates at the oldest end', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function orderedVisibleEntries(');
  const end = dashboard.indexOf('\n    function pageEntries(', start);
  assert.ok(start >= 0 && end > start);
  const source = dashboard.slice(start, end);
  const entries = [
    { id: 'newer', created_at: 300 },
    { id: 'unknown-old-a', created_at: 0 },
    { id: 'older', created_at: 100 },
    { id: 'unknown-old-b' },
    { id: 'newest', created_at: 400 },
  ];
  const ids = order => Array.from(runInNewContext(`${source}; orderedVisibleEntries(entries).map(entry => entry.id)`, {
    entries,
    filteredEntries: value => value,
    orderControl: { value: order },
  }));
  assert.deepEqual(ids('newest'), ['newest', 'newer', 'older', 'unknown-old-a', 'unknown-old-b']);
  assert.deepEqual(ids('oldest'), ['unknown-old-b', 'unknown-old-a', 'older', 'newer', 'newest']);
});

test('Inbox announces the number of loaded and matching changes without replacing errors', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function updateSummary(');
  const end = dashboard.indexOf('\n    function showComparisonSide(', start);
  assert.ok(start >= 0 && end > start);
  const source = dashboard.slice(start, end);
  const run = (visibleLimit, visibleCount, initialError = '') => {
    const classes = new Set(initialError ? ['error'] : []);
    const ui = {
      clearButton: { hidden: false },
      count: { textContent: '', setAttribute(name, value) { this[name] = value; } },
      exportViewButton: { hidden: true },
      exportBundleButton: { hidden: true },
      toolbarActions: { hidden: true, open: false },
      updateToolbarActionsVisibility: () => {
        ui.toolbarActions.hidden = ![ui.exportViewButton, ui.exportBundleButton, ui.clearButton].some(button => !button.hidden);
      },
      hasScreenshotEvidence: entry => Boolean(entry.image_url || entry.before_image_url || entry.visuals?.length),
      pendingCount: 0,
      updateDocumentTitle() {},
      filteredEntries: entries => entries.slice(0, visibleCount),
      visibleLimit,
      status: {
        textContent: initialError,
        classList: { contains: value => classes.has(value) },
      },
    };
    const entries = Array.from({ length: 123 }, (_, index) => ({ reviewed: index >= 100 }));
    runInNewContext(`${source}; updateSummary(entries)`, { ...ui, entries });
    return ui.status.textContent;
  };
  assert.equal(run(50, 123), '100 pending · 123 total · showing 50 of 123');
  assert.equal(run(100, 123), '100 pending · 123 total · showing 100 of 123');
  assert.equal(run(50, 3), '100 pending · 123 total · 3 matching');
  assert.equal(run(100, 123, 'Refresh failed; showing saved changes.'), 'Refresh failed; showing saved changes.');
});

test('Inbox tab title shows pending count only while the Inbox is in the background', () => {
  const dashboard = readDashboard();
  const start = dashboard.indexOf('function updateDocumentTitle()');
  const end = dashboard.indexOf('\n    document.addEventListener(\'visibilitychange\'', start);
  assert.ok(start >= 0 && end > start);
  const source = dashboard.slice(start, end);
  const context = {
    isSettingsPage: false,
    pendingCount: 3,
    inboxTitle: 'QA Inbox · demo · AI QA Inbox v0.11.9',
    locale: 'en',
    document: { hidden: true, title: '' },
  };
  runInNewContext(`${source}; updateDocumentTitle()`, context);
  assert.equal(context.document.title, '(3 pending) QA Inbox · demo · AI QA Inbox v0.11.9');
  context.document.hidden = false;
  runInNewContext(`${source}; updateDocumentTitle()`, context);
  assert.equal(context.document.title, context.inboxTitle);
  context.isSettingsPage = true;
  context.document.title = 'Settings · demo · AI QA Inbox v0.11.9';
  context.document.hidden = true;
  runInNewContext(`${source}; updateDocumentTitle()`, context);
  assert.equal(context.document.title, 'Settings · demo · AI QA Inbox v0.11.9');
});

test('empty filtered Inbox offers direct ways to recover the list', async () => {
  const dashboard = readDashboard();
  const localizationStart = dashboard.indexOf('const spanishText = new Map(');
  const localizationEnd = dashboard.indexOf('    function translateTree(', localizationStart);
  assert.ok(localizationStart >= 0 && localizationEnd > localizationStart);
  const localization = dashboard.slice(localizationStart, localizationEnd);
  const start = dashboard.indexOf('function renderEmpty(');
  const end = dashboard.indexOf('\n    function updateSummary(', start);
  assert.ok(start >= 0 && end > start);
  const source = dashboard.slice(start, end);
  const createInbox = ({ search, filter, filtered = true, locale = 'en' }) => {
    const created = [];
    const nodes = [];
    const searchControl = {
      value: search,
      focusCount: 0,
      focus() { this.focusCount += 1; },
      dispatchEvent(event) { this.lastEvent = event.type; },
    };
    const filterControl = { value: filter };
    const statusClasses = new Set();
    const status = {
      textContent: '',
      classList: {
        add: value => statusClasses.add(value),
        remove: value => statusClasses.delete(value),
      },
    };
    const document = { createElement(tagName) {
      const node = {
        tagName,
        children: [],
        listeners: {},
        focusCount: 0,
        selectCount: 0,
        attributes: {},
        append(...children) { this.children.push(...children); },
        addEventListener(type, listener) { this.listeners[type] = listener; },
        focus() { this.focusCount += 1; },
        select() { this.selectCount += 1; },
        setAttribute(name, value) { this.attributes[name] = value; },
      };
      created.push(node);
      return node;
    } };
    const row = runInNewContext(`${source}; renderEmpty(${filtered})`, {
      document,
      searchControl,
      filterControl,
      status,
      locale,
      translateLabel: runInNewContext(`${localization}; translateLabel`, { locale }),
      navigator: { clipboard: { async writeText() { throw new Error('Clipboard unavailable'); } } },
      Event: class { constructor(type) { this.type = type; } },
    });
    return { row, nodes: created, searchControl, status, statusClasses };
  };

  const searchView = createInbox({ search: 'missing', filter: 'pending' });
  const clearSearch = searchView.nodes.find(node => node.textContent === 'Clear search');
  assert.equal(clearSearch.tagName, 'button');
  assert.equal(clearSearch.type, 'button');
  assert.ok(searchView.nodes.some(node => node.textContent === 'Change status in Settings' && node.href === '/settings'));
  clearSearch.listeners.click();
  assert.equal(searchView.searchControl.value, '');
  assert.equal(searchView.searchControl.lastEvent, 'input');
  assert.equal(searchView.searchControl.focusCount, 1);

  const filterView = createInbox({ search: '', filter: 'reviewed' });
  assert.ok(filterView.nodes.some(node => node.textContent === 'Change status in Settings' && node.href === '/settings'));
  assert.equal(filterView.nodes.some(node => node.textContent === 'Clear search'), false);
  assert.equal(filterView.row.children.some(node => node.className === 'empty-actions'), true);

  const emptyInbox = createInbox({ search: '', filter: 'all', filtered: false });
  const setupPrompt = emptyInbox.nodes.find(node => node.attributes['aria-label'] === 'Agent setup prompt').value;
  assert.match(setupPrompt, /Follow the project’s `ai-qa-inbox` Agent Skill/);
  assert.match(setupPrompt, /npx ai-qa-inbox init --agent <name>/);
  assert.doesNotMatch(setupPrompt, /init --agent (?:codex|gemini|claude|cursor|cline)/);
  assert.match(setupPrompt, /Report only checks you actually ran with `--checks-status` and `--checks`/);
  assert.match(setupPrompt, /capture the same affected area before and after with the same route, viewport, and UI state/);
  assert.match(setupPrompt, /Inspect Before alone; omit it if no reliable baseline exists/);
  assert.match(setupPrompt, /continue only with work the user has authorized/);

  const spanishEmptyInbox = createInbox({ search: '', filter: 'all', filtered: false, locale: 'es' });
  const spanishPrompt = spanishEmptyInbox.nodes.find(node => node.attributes['aria-label'] === 'Agent setup prompt').value;
  assert.match(spanishPrompt, /Usa AI QA Inbox para entregar cada cambio terminado/);
  assert.match(spanishPrompt, /consulta `npx ai-qa-inbox init --help`/);
  assert.match(spanishPrompt, /Informa solo las comprobaciones que hayas ejecutado/);
  assert.match(spanishPrompt, /captura la misma zona antes y después/);
  assert.match(spanishPrompt, /continúa únicamente con tareas autorizadas por la persona/);
  assert.doesNotMatch(spanishPrompt, /Set up AI QA Inbox in this project/);
  const promptCode = emptyInbox.nodes.find(node => node.attributes['aria-label'] === 'Agent setup prompt');
  const copyButton = emptyInbox.nodes.find(node => node.textContent === 'Copy agent setup prompt');
  await copyButton.listeners.click();
  assert.equal(emptyInbox.nodes.find(node => node.tagName === 'details').open, true);
  assert.equal(promptCode.readOnly, true);
  assert.equal(promptCode.attributes['aria-label'], 'Agent setup prompt');
  assert.equal(promptCode.focusCount, 1);
  assert.equal(promptCode.selectCount, 1);
  assert.equal(emptyInbox.status.textContent, 'Prompt selected. Copy it now.');
  assert.equal(emptyInbox.statusClasses.has('error'), true);

  const commandDetails = emptyInbox.nodes.find(node => node.className === 'empty-prompt empty-command');
  const commandCode = emptyInbox.nodes.find(node => node.attributes['aria-label'] === 'Example command to add a handoff');
  const copyCommand = emptyInbox.nodes.find(node => node.textContent === 'Copy example command');
  assert.match(commandCode.value, /ai-qa-inbox add --summary .*--url http:\/\/localhost:3000\/ .*--details/);
  assert.match(commandCode.value, /--summary "Review a page"/);
  assert.match(emptyInbox.nodes.find(node => node.textContent?.includes('Start your app’s preview server')).textContent, /press Refresh/);
  await copyCommand.listeners.click();
  assert.equal(commandDetails.open, true);
  assert.equal(commandCode.readOnly, true);
  assert.equal(commandCode.focusCount, 1);
  assert.equal(commandCode.selectCount, 1);
  assert.equal(emptyInbox.status.textContent, 'Command selected. Copy it now.');

  const spanishInbox = createInbox({ search: '', filter: 'all', filtered: false, locale: 'es' });
  const spanishCommand = spanishInbox.nodes.find(node => node.attributes['aria-label'] === 'Example command to add a handoff');
  assert.match(spanishCommand.value, /--summary "Revisa una página"/);
  assert.match(spanishCommand.value, /--details "Abre la página y comprueba el cambio\."/);
});

test('Markdown export matches the filtered order and safely fences test notes', () => {
  const dashboard = readDashboard();
  const searchStart = dashboard.indexOf('function normalizeSearch(');
  const markdownStart = dashboard.indexOf('function markdownText(', searchStart);
  const markdownEnd = dashboard.indexOf('\n\n    function askForConfirmation', markdownStart);
  assert.ok(searchStart >= 0 && markdownStart > searchStart && markdownEnd > markdownStart);
  const functions = dashboard.slice(searchStart, markdownStart) + dashboard.slice(markdownStart, markdownEnd);
  let report = '';
  let downloadLink;
  const timers = [];
  class CapturedBlob {
    constructor(parts, options) {
      report = parts.join('');
      this.type = options.type;
    }
  }
  const entries = [
    { summary: 'Profile | card*', details: 'Check `label` and ```sample```.', preview_start_command: 'npm run dev -- --host 127.0.0.1', checks_status: 'mixed', checks: 'npm test — passed; npm run visual — failed', review_feedback: 'Check the mobile panel and ```popover```.', url: 'http://localhost:3000/profile/new?tab=overview&access_token=preview-secret&pwd=query-password&jwt=query-jwt#state=fragment-secret&mode=compact&code_verifier=fragment-verifier&private_key=fragment-key', reviewed: 0, commit_ref: 'abc123', commit_url: 'https://github.com/example/repo/commit/abc123?api_key=commit-secret', created_at: 2_000, visuals: [] },
    { summary: 'Profile button', details: 'Confirm success.', url: 'http://localhost:3000/profile/old', reviewed: 0, commit_ref: '', commit_url: '', created_at: 1_000, visuals: [] },
    { summary: 'Profile archived', details: '', url: 'http://localhost:3000/profile/archive', reviewed: 1, commit_ref: '', commit_url: '', visuals: [] },
  ];
  const ui = {
    currentEntries: entries,
    searchControl: { value: 'profile' },
    filterControl: { value: 'pending', selectedOptions: [{ textContent: 'To review' }] },
    orderControl: { value: 'oldest', selectedOptions: [{ textContent: 'Oldest first' }] },
    document: {
      querySelector: () => ({ textContent: 'example-app' }),
      createElement: () => (downloadLink = { click() { this.clicked = true; } }),
    },
    comparisonCaptures: () => [],
    Blob: CapturedBlob,
    URL: Object.assign(class extends URL {}, { createObjectURL: blob => `blob:${blob.type}`, revokeObjectURL() {} }),
    URLSearchParams,
    window: { setTimeout: (...args) => timers.push(args) },
    status: { textContent: '', classList: { remove() {} } },
  };

  runInNewContext(`${functions}; exportVisibleReport()`, ui);

  assert.match(report, /^# QA review: example-app/m);
  assert.match(report, /Changes in this view: 2/);
  assert.match(report, /Order: Oldest first/);
  assert.match(report, /- Checks \(reported by agent; not run or verified by Inbox\): mixed results/);
  assert.match(report, /- Commands reported by agent: npm test — passed; npm run visual — failed/);
  assert.doesNotMatch(report, /- Automated checks:/);
  assert.match(report, /- Preview restart command: `npm run dev -- --host 127\.0\.0\.1`/);
  assert.match(report, /- Added: 1970-01-01T00:00:01\.000Z/);
  assert.match(report, /Filter: To review/);
  assert.match(report, /Search: "profile"/);
  assert.match(report, /tab=overview/);
  assert.match(report, /access_token=%5Bredacted%5D/);
  assert.match(report, /pwd=%5Bredacted%5D/);
  assert.match(report, /jwt=%5Bredacted%5D/);
  assert.match(report, /state=%5Bredacted%5D/);
  assert.match(report, /code_verifier=%5Bredacted%5D/);
  assert.match(report, /private_key=%5Bredacted%5D/);
  assert.match(report, /mode=compact/);
  assert.match(report, /api_key=%5Bredacted%5D/);
  assert.doesNotMatch(report, /preview-secret|query-password|query-jwt|fragment-secret|fragment-verifier|fragment-key|commit-secret/);
  assert.match(report, /Sensitive URL values in query strings or fragments are replaced with `\[redacted\]`/);
  assert.ok(report.indexOf('## Profile button') < report.indexOf('## Profile \\| card\\*'));
  assert.match(report, /````\nCheck `label` and ```sample```\.\n````/);
  assert.match(report, /### Reviewer feedback[\s\S]*````\nCheck the mobile panel and ```popover```\.\n````/);
  assert.doesNotMatch(report, /Profile archived/);
  assert.equal(downloadLink.clicked, true);
  assert.match(downloadLink.download, /^ai-qa-inbox-review-\d{4}-\d{2}-\d{2}\.md$/);
  assert.equal(ui.status.textContent, 'Downloaded a report with 2 changes');
  assert.equal(timers[0][1], 1000);
});

test('portable review bundle includes relative screenshot evidence in a valid ZIP', async () => {
  const dashboard = readDashboard();
  const markdownStart = dashboard.indexOf('function markdownText(');
  const markdownEnd = dashboard.indexOf('\n\n    function askForConfirmation', markdownStart);
  assert.ok(markdownStart >= 0 && markdownEnd > markdownStart);
  const functions = dashboard.slice(markdownStart, markdownEnd);
  const entry = {
    id: 'change-1',
    summary: 'Profile spacing',
    url: 'http://localhost:3000/profile/',
    details: 'Check the mobile card spacing.',
    reviewed: 0,
    created_at: 2_000,
    before_image_url: '/entries/change-1/before-image',
    image_url: '/entries/change-1/image',
    image_label: 'Phone',
  };
  let downloadedBlob;
  let downloadLink;
  const responses = new Map([
    [entry.before_image_url, new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
    [entry.image_url, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x01])],
  ]);
  const ui = {
    currentEntries: [entry],
    orderedVisibleEntries: entries => entries,
    orderControl: { value: 'newest', selectedOptions: [{ textContent: 'Newest first' }] },
    filterControl: { value: 'all', selectedOptions: [{ textContent: 'All changes' }] },
    searchControl: { value: '' },
    comparisonCaptures: current => current.before_image_url && current.image_url
      ? [{ label: current.image_label, before_image_url: current.before_image_url, image_url: current.image_url }]
      : [],
    hasScreenshotEvidence: current => Boolean(current.before_image_url || current.image_url),
    document: {
      querySelector: () => ({ textContent: 'profile-app' }),
      createElement: () => (downloadLink = { click() { this.clicked = true; } }),
    },
    Blob,
    TextEncoder,
    Uint8Array,
    DataView,
    URL: class TestUrl extends URL {
      static createObjectURL(blob) { downloadedBlob = blob; return 'blob:review-bundle'; }
      static revokeObjectURL() {}
    },
    URLSearchParams,
    window: { location: { href: 'http://127.0.0.1:4317/', origin: 'http://127.0.0.1:4317' }, setTimeout() {} },
    fetch: async url => ({
      ok: responses.has(new URL(url).pathname),
      status: responses.has(new URL(url).pathname) ? 200 : 404,
      headers: { get: () => 'image/png' },
      arrayBuffer: async () => responses.get(new URL(url).pathname).slice().buffer,
    }),
    exportBundleButton: { disabled: false },
    status: { textContent: '', classList: { add() {}, remove() {} } },
  };

  await runInNewContext(`${functions}; exportEvidenceBundle()`, ui);

  assert.equal(downloadLink.clicked, true);
  assert.match(downloadLink.download, /^ai-qa-inbox-review-\d{4}-\d{2}-\d{2}\.zip$/);
  assert.equal(downloadedBlob.type, 'application/zip');
  const archive = Buffer.from(await downloadedBlob.arrayBuffer());
  assert.equal(runInNewContext(`${functions}; zipCrc32(new TextEncoder().encode('123456789'))`, { ...ui }), 0xcbf43926);
  assert.equal(archive.readUInt32LE(0), 0x04034b50);
  const files = [];
  let offset = 0;
  while (archive.readUInt32LE(offset) === 0x04034b50) {
    const dataSize = archive.readUInt32LE(offset + 18);
    const nameSize = archive.readUInt16LE(offset + 26);
    const extraSize = archive.readUInt16LE(offset + 28);
    const dataStart = offset + 30 + nameSize + extraSize;
    files.push({ name: archive.toString('utf8', offset + 30, offset + 30 + nameSize), data: archive.subarray(dataStart, dataStart + dataSize) });
    offset = dataStart + dataSize;
  }
  assert.equal(archive.readUInt32LE(offset), 0x02014b50);
  const endOffset = archive.length - 22;
  assert.equal(archive.readUInt32LE(endOffset), 0x06054b50);
  const centralOffset = archive.readUInt32LE(endOffset + 16);
  const centralSize = archive.readUInt32LE(endOffset + 12);
  const centralCount = archive.readUInt16LE(endOffset + 10);
  assert.equal(centralCount, files.length);
  let centralCursor = centralOffset;
  for (const file of files) {
    assert.equal(archive.readUInt32LE(centralCursor), 0x02014b50);
    const nameSize = archive.readUInt16LE(centralCursor + 28);
    const extraSize = archive.readUInt16LE(centralCursor + 30);
    const commentSize = archive.readUInt16LE(centralCursor + 32);
    const filename = archive.toString('utf8', centralCursor + 46, centralCursor + 46 + nameSize);
    assert.equal(filename, file.name);
    const localOffset = archive.readUInt32LE(centralCursor + 42);
    assert.equal(archive.readUInt32LE(localOffset), 0x04034b50);
    assert.equal(archive.readUInt32LE(centralCursor + 16), archive.readUInt32LE(localOffset + 14));
    assert.equal(archive.readUInt32LE(centralCursor + 20), file.data.length);
    assert.equal(archive.readUInt32LE(localOffset + 18), file.data.length);
    centralCursor += 46 + nameSize + extraSize + commentSize;
  }
  assert.equal(centralCursor, centralOffset + centralSize);
  assert.deepEqual(files.map(file => file.name), [
    'review.md',
    'evidence/change-001-profile-spacing-01-before.png',
    'evidence/change-001-profile-spacing-02-after.png',
  ]);
  assert.match(files[0].data.toString('utf8'), /!\[Phone — Before\]\(<evidence\/change-001-profile-spacing-01-before\.png>\)/);
  assert.match(files[0].data.toString('utf8'), /!\[Phone — After\]\(<evidence\/change-001-profile-spacing-02-after\.png>\)/);
  assert.deepEqual(Array.from(files[1].data), [0x89, 0x50, 0x4e, 0x47]);
  assert.deepEqual(Array.from(files[2].data), [0x89, 0x50, 0x4e, 0x47, 0x01]);
  assert.equal(ui.status.textContent, 'Downloaded a report bundle with 1 change and 2 screenshots');
  assert.equal(ui.exportBundleButton.disabled, false);

  const failureClasses = new Set();
  const failureButton = { disabled: false };
  const failureStatus = { textContent: '', classList: { add(value) { failureClasses.add(value); }, remove(value) { failureClasses.delete(value); } } };
  const failureUi = {
    ...ui,
    exportBundleButton: failureButton,
    status: failureStatus,
    fetch: async () => ({ ok: false, status: 404 }),
  };
  await runInNewContext(`${functions}; exportEvidenceBundle()`, failureUi);
  assert.match(failureStatus.textContent, /Could not download screenshot evidence \(404\)/);
  assert.equal(failureClasses.has('error'), true);
  assert.equal(failureButton.disabled, false);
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
  addEntry('Individual delete fixture', 'test-delete-fixture', undefined, undefined, ['--preview-start-command', 'npm run dev']);
  const page = await fetchWithContext(origin);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-ai-qa-inbox-version'), JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
  const html = await page.text();
  assert.match(html, new RegExp(`<title>QA Inbox · ${basename(project)} · AI QA Inbox v${JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version}</title>`));
  assert.match(html, new RegExp(`<span class="project-name" id="project-name" title="Project: ${basename(project)}">${basename(project)}</span>`));
  assert.match(html, /id="confirm-dialog"/);
  assert.match(html, /id="undo-delete"/);
  assert.match(html, /id="export-view"/);
  assert.match(html, /placeholder="Search inbox"/);
  assert.match(html, /'Search inbox': 'Buscar en bandeja'/);
  assert.match(html, /'Agent: passed': 'Agente: correctas'/);
  assert.match(html, /'Reported by agent; the Inbox does not run or verify these commands\.': 'Informado por el agente; la bandeja no ejecuta ni verifica estos comandos\.'/);
  assert.match(html, /heading\.textContent = 'Checks reported by agent'/);
  assert.match(html, /'This local preview did not respond\. Start its app server and recheck; if the port or route changed, update the URL\.': 'La vista previa local no respondió\. Inicia el servidor de la app y vuelve a comprobarla; si cambió el puerto o la ruta, actualiza la URL\.'/);
  assert.match(html, /'Preview start command': 'Comando para iniciar la vista previa'/);
  assert.match(html, /'Copy start command': 'Copiar comando de inicio'/);
  assert.match(html, /'Update preview URL': 'Actualizar URL de vista previa'/);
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
  assert.match(html, /<details class="comparison-notes" id="comparison-notes" hidden>[\s\S]*Change notes &amp; test steps/);
  assert.match(html, /renderComparisonNotes\(entry\.details\)/);
  const settingsPage = await fetchWithContext(`${origin}/settings`);
  assert.equal(settingsPage.headers.get('x-ai-qa-inbox-version'), page.headers.get('x-ai-qa-inbox-version'));
  assert.equal(settingsPage.status, 200);
  for (const route of ['/', '/settings']) {
    const previewCheck = await fetchWithContext(`${origin}${route}`, { method: 'HEAD' });
    assert.equal(previewCheck.status, 200);
    assert.equal(previewCheck.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await previewCheck.text(), '');
  }
  const settingsHtml = await settingsPage.text();
  const appVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  assert.ok(html.includes(`<span class="app-version" id="app-version" title="AI QA Inbox v${appVersion}">v${appVersion}</span>`));
  assert.ok(settingsHtml.includes(`document.title = \`\${locale === 'es' ? 'Ajustes' : 'Settings'} · \${projectName} · AI QA Inbox v${appVersion}\`;`));
  assert.match(html, /id="comparison-capture-switch" role="group" aria-label="Choose viewport"/);
  assert.match(html, /id="comparison-before"/);
  assert.match(html, /id="comparison-after"/);
  assert.match(html, /id="comparison-reveal"/);
  assert.match(html, /id="comparison-diff" aria-pressed="false" aria-label="Show pixel differences">Diff/);
  assert.match(html, /id="comparison-diff-image" role="img"/);
  assert.match(html, /async function showComparisonDiff\(\)/);
  assert.match(html, /Pixel diff is unavailable because the screenshots have different sizes/);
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
  assert.match(html, /function updateComparisonAspect\(capture = activeComparisonCapture\)/);
  assert.match(html, /function updateComparisonViewport\(\)/);
  assert.match(html, /function onComparisonPointerMove\(event\)/);
  assert.match(html, /function comparisonCaptures\(entry\)/);
  assert.match(html, /Compare before and after for/);
  assert.match(html, /ArrowLeft/);
  assert.doesNotMatch(html, /id="order"|id="filter"|id="auto-refresh"/);
  assert.match(settingsHtml, /id="settings-page"/);
  assert.match(settingsHtml, /Auto-remove when marked reviewed/);
  assert.match(html, /Marked reviewed, but it could not be auto-removed\. Use Delete to retry\./);
  assert.match(settingsHtml, /id="settings-order"/);
  assert.match(settingsHtml, /id="settings-filter"/);
  assert.match(settingsHtml, /id="settings-auto-refresh"/);
  assert.match(settingsHtml, /id="export-settings"/);
  assert.match(settingsHtml, /id="import-settings"/);
  assert.match(settingsHtml, /Search, queue entries, and screenshots are not included/);

  const list = async () => fetchWithContext(`${origin}/entries`).then(response => response.json());
  let [entry] = await list();
  assert.equal(entry.summary, 'Individual delete fixture');

  const forbiddenDelete = await fetchWithContext(`${origin}/entries/${entry.id}`, { method: 'DELETE' });
  assert.equal(forbiddenDelete.status, 403);
  assert.equal((await list()).length, 1);

  const wrongOrigin = await fetchWithContext(`${origin}/entries/${entry.id}`, {
    method: 'DELETE',
    headers: { Origin: 'http://example.test', 'X-QA-Action': 'delete' },
  });
  assert.equal(wrongOrigin.status, 403);
  assert.equal((await list()).length, 1);

  const deleted = await fetchWithContext(`${origin}/entries/${entry.id}`, {
    method: 'DELETE',
    headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(deleted.status, 200, await deleted.clone().text());
  const { token } = await deleted.json();
  assert.match(token, /^[a-f0-9-]{36}$/);
  assert.deepEqual(await list(), []);
  const undoAvailability = await fetchWithContext(`${origin}/undo-delete`);
  assert.equal(undoAvailability.status, 200);
  assert.equal((await undoAvailability.json()).token, token);
  const forbiddenUndo = await fetchWithContext(`${origin}/undo-delete/${token}`, { method: 'POST' });
  assert.equal(forbiddenUndo.status, 403);
  const restored = await fetchWithContext(`${origin}/undo-delete/${token}`, {
    method: 'POST',
    headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  });
  assert.equal(restored.status, 204);
  assert.equal((await list())[0].summary, 'Individual delete fixture');
  assert.equal((await list())[0].preview_start_command, 'npm run dev');
  assert.equal((await fetchWithContext(`${origin}/undo-delete`)).status, 404);
  assert.equal((await fetchWithContext(`${origin}/undo-delete/${token}`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  })).status, 404);
  const removedAgain = await fetchWithContext(`${origin}/entries/${entry.id}`, {
    method: 'DELETE', headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(removedAgain.status, 200);
  const expiringUndo = await removedAgain.json();
  const db = new DatabaseSync(join(project, '.ai-qa-inbox', 'queue.sqlite'));
  db.exec('PRAGMA busy_timeout = 5000');
  db.prepare('UPDATE undo_entry SET deleted_at = ? WHERE slot = 1').run(Date.now() - 31_000);
  db.close();
  const expired = await fetchWithContext(`${origin}/undo-delete/${expiringUndo.token}`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'undo-delete' },
  });
  assert.equal(expired.status, 404);
  assert.equal((await fetchWithContext(`${origin}/undo-delete`)).status, 404);
  const missing = await fetchWithContext(`${origin}/entries/${entry.id}`, {
    method: 'DELETE',
    headers: { Origin: origin, 'X-QA-Action': 'delete' },
  });
  assert.equal(missing.status, 404);

  addEntry('Reviewed cleanup fixture', 'test-clear-fixture');
  [entry] = await list();
  const review = await fetchWithContext(`${origin}/entries/${entry.id}/1`, {
    method: 'POST',
    headers: { Origin: origin, 'X-QA-Action': 'review' },
  });
  assert.equal(review.status, 204);

  const forbiddenClear = await fetchWithContext(`${origin}/clear-reviewed`, { method: 'POST' });
  assert.equal(forbiddenClear.status, 403);
  assert.equal((await list()).length, 1);

  const cleared = await fetchWithContext(`${origin}/clear-reviewed`, {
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
  writeFileSync(manifestPath, JSON.stringify({ captures: [{ label: 'Mobile\u001b[31m\u009b[31m', before: 'before.png', after: 'after.png' }] }));
  const manifest = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare labelled captures', '--url', `${origin}/preview`,
    '--visuals-file', manifestPath, '--commit', 'test-dimensions-manifest',
  ], { cwd: fixture, encoding: 'utf8' });
  assert.match(manifest, /WARN Screenshot dimensions differ: Mobile \[31m \[31m: before 40 × 24, after 48 × 24/);
  assert.doesNotMatch(manifest, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/);
});

test('add warns when before and after screenshot files are byte-identical, including labelled captures and JSON remediation', () => {
  const fixture = join(project, 'identical-visual-fixture');
  mkdirSync(fixture);
  const before = join(fixture, 'before.png');
  const after = join(fixture, 'after.png');
  const identicalCapture = imageFixture('png', 40, 24);
  writeFileSync(before, identicalCapture);
  writeFileSync(after, identicalCapture);

  const output = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare identical captures', '--url', 'https://example.test/preview',
    '--before-image', before, '--image', after,
  ], { cwd: fixture, encoding: 'utf8' });
  assert.match(output, /WARN Before and after screenshot files are byte-identical for Before \/ after/);

  const structured = JSON.parse(execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare identical captures as JSON', '--url', 'https://example.test/preview',
    '--before-image', before, '--image', after, '--json',
  ], { cwd: fixture, encoding: 'utf8' }));
  assert.deepEqual(structured.warnings.filter(({ code }) => code === 'visual_images_identical').map(({ message, remediation }) => ({ message, remediation })), [{
    message: 'Before and after screenshot files are byte-identical for Before / after.',
    remediation: 'Confirm Before was captured before editing. If no reliable baseline is available, attach only the final screenshot.',
  }]);

  const manifestPath = join(fixture, 'identical-captures.json');
  writeFileSync(manifestPath, JSON.stringify({ captures: [{ label: 'Mobile', before: 'before.png', after: 'after.png' }] }));
  const manifest = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Compare identical mobile captures', '--url', 'https://example.test/preview',
    '--visuals-file', manifestPath,
  ], { cwd: fixture, encoding: 'utf8' });
  assert.match(manifest, /WARN Before and after screenshot files are byte-identical for Mobile/);
});

test('add reminds the agent to include test steps without blocking the handoff', () => {
  const fixture = join(project, 'test-steps-warning-fixture');
  mkdirSync(fixture);
  const missing = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Update the profile card', '--url', `${origin}/profile/`, '--commit', 'test-steps-missing',
  ], { cwd: fixture, encoding: 'utf8' });
  assert.match(missing, /Added to the QA inbox/);
  assert.match(missing, /WARN No test steps were provided\. Add --details or --details-file so the reviewer knows what to check/);

  const provided = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Check the profile card', '--url', `${origin}/profile/`,
    '--details', 'Open the profile and check the card spacing.', '--commit', 'test-steps-provided',
  ], { cwd: fixture, encoding: 'utf8' });
  assert.match(provided, /Added to the QA inbox/);
  assert.doesNotMatch(provided, /WARN No test steps were provided/);

  const structuredFixture = join(project, 'structured-add-fixture');
  mkdirSync(structuredFixture);
  const added = JSON.parse(execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Structured handoff', '--url', 'https://example.test/profile/',
    '--commit', 'test-structured-add', '--json',
  ], { cwd: structuredFixture, encoding: 'utf8' }));
  assert.equal(added.result, 'added');
  assert.match(added.id, /^[a-f0-9-]{36}$/);
  assert.equal(added.commit, 'test-structured-add');
  assert.deepEqual(added.warnings, [{
    code: 'missing_test_steps',
    message: 'No test steps were provided. Add --details or --details-file so the reviewer knows what to check.',
  }]);

  const duplicate = JSON.parse(execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Ignored duplicate', '--url', 'https://example.test/other/',
    '--commit', 'test-structured-add', '--json',
  ], { cwd: structuredFixture, encoding: 'utf8' }));
  assert.deepEqual(duplicate, {
    result: 'duplicate', id: added.id, commit: 'test-structured-add', commitUrl: '',
    warnings: [{
      code: 'duplicate_commit',
      message: 'A handoff for this commit is already in the QA inbox.',
      remediation: 'Use `update --commit <sha>` when retrying the same change. For separate uncommitted work at the same HEAD, run `add` without `--commit` and keep `--git-context` if useful.',
    }],
  });
  const separateHandoff = JSON.parse(execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Separate uncommitted handoff', '--url', 'https://example.test/other/', '--json',
  ], { cwd: structuredFixture, encoding: 'utf8' }));
  assert.equal(separateHandoff.result, 'added');
  assert.equal(separateHandoff.commit, null);
  assert.notEqual(separateHandoff.id, added.id);
});

test('add warns about a broken local preview without blocking the inbox entry', async () => {
  const fixture = join(project, 'preview-health-fixture');
  mkdirSync(fixture);
  const fallbackRequests = [];
  const preview = createServer((request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'GET') fallbackRequests.push({ path, range: request.headers.range, accept: request.headers.accept });
    if (path === '/redirect') response.writeHead(302, { Location: '/' }).end();
    else if (path === '/head-unsupported' && request.method === 'HEAD') response.writeHead(405).end();
    else if (path === '/methods-unsupported') response.writeHead(request.method === 'HEAD' ? 501 : 405).end();
    else response.writeHead({ '/missing': 404, '/private': 401 }[path] || 200).end();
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
    child.once('close', code => resolve({ code, output, errors }));
  });
  const runSuccessful = async (...args) => {
    const result = await runCli(...args);
    if (result.code !== 0) throw new Error(`${args[0]} exited ${result.code}: ${result.errors}`);
    return result.output;
  };
  const add = (path, commit, extraArgs = []) => runSuccessful(
    'add', '--summary', 'Check local preview', '--url', `http://127.0.0.1:${port}${path}`, '--commit', commit,
    ...extraArgs,
  );

  try {
    const reachable = await add('/', 'test-preview-reachable');
    assert.match(reachable, /Added to the QA inbox/);
    assert.doesNotMatch(reachable, /WARN Local preview/);

    const missingRoute = await add('/missing', 'test-preview-missing-route');
    assert.match(missingRoute, /WARN Local preview returned HTTP 404/);
    const structuredPreviewWarning = await runCli(
      'add', '--summary', 'Structured broken preview', '--url', `http://127.0.0.1:${port}/missing`,
      '--details', 'Open the route.', '--commit', 'test-structured-preview-warning', '--json',
    );
    assert.equal(structuredPreviewWarning.code, 0);
    assert.deepEqual(JSON.parse(structuredPreviewWarning.output).warnings, [{
      code: 'preview_unavailable', severity: 'FAIL',
      message: 'Local preview returned HTTP 404. Check the route before handing it to QA.',
      remediation: 'Start the app server, correct the preview route, and verify that it returns a successful response.',
    }]);
    assert.match(await add('/private', 'test-preview-auth'), /WARN Local preview returned HTTP 401/);
    assert.match(await add('/redirect', 'test-preview-redirect'), /WARN Local preview redirected/);
    const headFallback = await add('/head-unsupported', 'test-preview-head-unsupported', [
      '--details', 'Open the route.\nPreview start command: old command',
      '--preview-start-command', 'npm run dev -- --host 127.0.0.1',
    ]);
    assert.match(headFallback, /Added to the QA inbox/);
    assert.doesNotMatch(headFallback, /WARN Local preview/);
    assert.ok(fallbackRequests.some(request => request.path === '/head-unsupported' && request.range === 'bytes=0-0' && request.accept === 'text/html'));
    const commandOnly = await add('/', 'test-preview-command-only', ['--preview-start-command', 'npm run dev']);
    assert.match(commandOnly, /WARN No test steps were provided/);
    assert.match(await add('/methods-unsupported', 'test-preview-methods-unsupported'), /WARN Local preview returned HTTP 405/);
    await add('/?token=qa-secret-must-not-appear', 'test-preview-private-query');

    const queuedChecks = await runCli('doctor', '--previews');
    assert.equal(queuedChecks.code, 1);
    assert.match(queuedChecks.output, new RegExp(`PASS Local preview http://127\\.0\\.0\\.1:${port}/ for Check local preview: responded successfully\\.`));
    assert.match(queuedChecks.output, new RegExp(`FAIL Local preview http://127\\.0\\.0\\.1:${port}/missing for .*Local preview returned HTTP 404\\. Check the route`));
    assert.match(queuedChecks.output, /WARN Local preview http:\/\/127\.0\.0\.1:\d+\/private for .*Local preview returned HTTP 401/);
    assert.match(queuedChecks.output, /WARN Local preview http:\/\/127\.0\.0\.1:\d+\/redirect for .*redirected/);
    assert.match(queuedChecks.output, new RegExp(`PASS Local preview http://127\\.0\\.0\\.1:${port}/head-unsupported for Check local preview: responded successfully\\.`));
    assert.match(queuedChecks.output, /WARN Local preview http:\/\/127\.0\.0\.1:\d+\/methods-unsupported for .*Local preview returned HTTP 405/);
    assert.doesNotMatch(queuedChecks.output, /qa-secret-must-not-appear/);
    const queuedChecksJson = await runCli('doctor', '--previews', '--json');
    assert.equal(queuedChecksJson.code, 1);
    const failedPreviews = JSON.parse(queuedChecksJson.output);
    assert.equal(failedPreviews.status, 'fail');
    assert.ok(failedPreviews.checks.some(check => check.status === 'fail' && check.code === 'preview.http_error' && check.remediation.includes('correct the preview route')));
    assert.doesNotMatch(queuedChecksJson.output, /qa-secret-must-not-appear/);

    const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'));
    database.prepare('DELETE FROM entries WHERE commit_ref = ?').run('test-preview-missing-route');
    database.prepare('DELETE FROM entries WHERE commit_ref = ?').run('test-structured-preview-warning');
    database.close();
    const warningOnlyChecks = await runCli('doctor', '--previews');
    assert.equal(warningOnlyChecks.code, 0);
    assert.match(warningOnlyChecks.output, /\d+ warnings found; review the setup/);
    const warningOnlyJson = await runCli('doctor', '--previews', '--json');
    assert.equal(warningOnlyJson.code, 0);
    const diagnostics = JSON.parse(warningOnlyJson.output);
    assert.equal(diagnostics.status, 'warning');
    assert.equal(diagnostics.summary.warn, diagnostics.checks.filter(check => check.status === 'warn').length);
    assert.ok(diagnostics.checks.some(check => check.status === 'warn' && check.code === 'preview.authentication_required' && check.remediation.includes('reviewer')));
    assert.ok(diagnostics.checks.some(check => check.status === 'warn' && check.code === 'preview.head_unsupported' && check.remediation.includes('both lightweight health-check methods')));
    assert.doesNotMatch(warningOnlyJson.output, /qa-secret-must-not-appear/);
  } finally {
    await new Promise((resolve, reject) => preview.close(error => error ? reject(error) : resolve()));
  }

  const offline = await add('/', 'test-preview-offline');
  assert.match(offline, /WARN Local preview could not be reached/);
  assert.match(offline, /If it moved to another port, run `ai-qa-inbox update --commit <sha> --url <url>` or edit the Preview URL in the Inbox/);
  const offlineChecks = await runCli('doctor', '--previews');
  assert.equal(offlineChecks.code, 1);
  assert.match(offlineChecks.output, /FAIL Local preview http:\/\/127\.0\.0\.1:\d+\/ for .*could not be reached.*ai-qa-inbox update --commit <sha>/);
  const external = await runSuccessful('add', '--summary', 'External preview', '--url', 'https://example.test/', '--commit', 'test-preview-external');
  assert.match(external, /Added to the QA inbox/);
  assert.doesNotMatch(external, /WARN Local preview/);
  const wildcard = await runSuccessful('add', '--summary', 'Wildcard preview', '--url', 'http://0.0.0.0:4321/', '--commit', 'test-preview-wildcard');
  assert.match(wildcard, /WARN Preview URL uses a wildcard bind address/);
  const allChecks = await runCli('doctor', '--previews');
  assert.doesNotMatch(allChecks.output, /example\.test/);
  assert.match(allChecks.output, /FAIL Local preview http:\/\/0\.0\.0\.0:4321\/ for Wildcard preview: Preview URL uses a wildcard bind address/);
  const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  assert.equal(database.prepare('SELECT count(*) AS count FROM entries').get().count, 10);
  assert.equal(database.prepare('SELECT details FROM entries WHERE commit_ref = ?').get('test-preview-head-unsupported').details,
    'Open the route.');
  assert.equal(database.prepare('SELECT preview_start_command FROM entries WHERE commit_ref = ?').get('test-preview-head-unsupported').preview_start_command,
    'npm run dev -- --host 127.0.0.1');
  assert.equal(database.prepare('SELECT details FROM entries WHERE commit_ref = ?').get('test-preview-command-only').details,
    '');
  assert.equal(database.prepare('SELECT preview_start_command FROM entries WHERE commit_ref = ?').get('test-preview-command-only').preview_start_command,
    'npm run dev');
  database.close();
});

test('update repairs a preview by commit while preserving screenshots, review state, and feedback', async () => {
  const previewUrl = `${origin}/`;
  const afterPath = join(project, 'update-after.png');
  const beforePath = join(project, 'update-before.png');
  const afterImage = imageFixture('png', 2, 1);
  const beforeImage = imageFixture('png', 1, 1);
  writeFileSync(afterPath, afterImage);
  writeFileSync(beforePath, beforeImage);

  execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Updateable preview', '--url', previewUrl,
    '--details', 'Initial test notes.', '--image', afterPath, '--before-image', beforePath,
    '--commit', 'test-update-preview', '--commit-url', 'https://github.com/acme/widget/commit/old',
  ], { cwd: project, encoding: 'utf8' });
  const list = async () => fetch(`${origin}/entries`).then(response => response.json());
  const entry = (await list()).find(item => item.commit_ref === 'test-update-preview');
  assert.ok(entry);
  const headers = { Origin: origin, 'X-QA-Action': 'feedback', 'Content-Type': 'application/json' };
  assert.equal((await fetch(`${origin}/entries/${entry.id}/feedback`, {
    method: 'POST', headers, body: JSON.stringify({ feedback: 'Keep the focused capture.' }),
  })).status, 204);
  assert.equal((await fetch(`${origin}/entries/${entry.id}/1`, {
    method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'review' },
  })).status, 204);

  const previewCheck = await fetch(`${origin}/entries/${entry.id}/preview-check`, {
    method: 'POST',
    headers: { Origin: origin, 'X-QA-Action': 'check-preview', 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: previewUrl }),
  });
  assert.deepEqual(await previewCheck.json(), { checked: true, severity: 'PASS' });

  const updatedUrl = 'http://127.0.0.1:1/current/';
  const output = execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--url', updatedUrl, '--details', 'Check the current page.',
    '--preview-start-command', 'npm run dev -- --host 127.0.0.1',
    '--commit-url', 'https://github.com/acme/widget/commit/current',
  ], { cwd: project, encoding: 'utf8' });
  assert.match(output, /Updated the existing QA inbox entry/);
  assert.match(output, /WARN Local preview could not be reached/);
  assert.match(output, /ai-qa-inbox update --commit <sha>/);
  assert.doesNotMatch(output, /WARN No test steps are saved on this handoff/);

  let updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.url, updatedUrl);
  assert.equal(updated.commit_url, 'https://github.com/acme/widget/commit/current');
  assert.equal(updated.details, 'Check the current page.');
  assert.equal(updated.preview_start_command, 'npm run dev -- --host 127.0.0.1');
  assert.equal(updated.reviewed, 1, 'Updating handoff details must preserve the review mark.');
  assert.equal(updated.review_feedback, 'Keep the focused capture.');

  const clearCommitUrl = JSON.parse(execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--commit-url', '', '--json',
  ], { cwd: project, encoding: 'utf8' }));
  assert.deepEqual(clearCommitUrl.updated, ['commit_url']);
  updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.commit_url, '');
  assert.equal(updated.preview_status, '');
  assert.equal(updated.preview_checked_at, 0);
  assert.deepEqual(Buffer.from(await (await fetch(`${origin}${updated.image_url}`)).arrayBuffer()), afterImage);
  assert.deepEqual(Buffer.from(await (await fetch(`${origin}${updated.before_image_url}`)).arrayBuffer()), beforeImage);

  const jsonUpdate = JSON.parse(execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--url', updatedUrl,
    '--details', 'Check the current page.', '--preview-start-command', 'npm run dev -- --host 127.0.0.1', '--json',
  ], { cwd: project, encoding: 'utf8' }));
  assert.equal(jsonUpdate.result, 'updated');
  assert.equal(jsonUpdate.id, entry.id);
  assert.equal(jsonUpdate.commit, 'test-update-preview');
  assert.equal(jsonUpdate.commitUrl, '');
  assert.deepEqual(jsonUpdate.updated, ['url', 'details', 'preview_start_command']);
  assert.deepEqual(jsonUpdate.warnings.map(({ code, severity, remediation }) => ({ code, severity, remediation: Boolean(remediation) })), [
    { code: 'preview_unavailable', severity: 'FAIL', remediation: true },
  ]);

  const clearStartCommand = JSON.parse(execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--preview-start-command', '', '--json',
  ], { cwd: project, encoding: 'utf8' }));
  assert.deepEqual(clearStartCommand.updated, ['preview_start_command']);
  assert.deepEqual(clearStartCommand.warnings, []);
  updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.details, 'Check the current page.');
  assert.equal(updated.preview_start_command, '');

  const setStartCommandOnly = JSON.parse(execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--preview-start-command', 'npm run preview -- --host 127.0.0.1', '--json',
  ], { cwd: project, encoding: 'utf8' }));
  assert.deepEqual(setStartCommandOnly.updated, ['preview_start_command']);
  updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.details, 'Check the current page.');
  assert.equal(updated.preview_start_command, 'npm run preview -- --host 127.0.0.1');

  const clearCommandOnly = JSON.parse(execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--preview-start-command', '', '--json',
  ], { cwd: project, encoding: 'utf8' }));
  assert.deepEqual(clearCommandOnly.updated, ['preview_start_command']);
  updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.details, 'Check the current page.');
  assert.equal(updated.preview_start_command, '');

  const legacyNotes = JSON.parse(execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--details', 'Check the route.\nPreview start command: npm run legacy-preview', '--json',
  ], { cwd: project, encoding: 'utf8' }));
  assert.deepEqual(legacyNotes.updated, ['details', 'preview_start_command']);
  updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.details, 'Check the route.');
  assert.equal(updated.preview_start_command, 'npm run legacy-preview');

  const clearedNotes = execFileSync(process.execPath, [cli, 'update', '--commit', 'test-update-preview', '--details', ''], {
    cwd: project, encoding: 'utf8',
  });
  assert.match(clearedNotes, /WARN No test steps are saved on this handoff\. Add --details or --details-file so the reviewer knows what to check/);
  updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.details, '', 'An empty --details value clears the existing notes.');
  assert.equal(updated.preview_start_command, 'npm run legacy-preview', 'Clearing reviewer notes must preserve the separate preview restart command.');
  assert.equal(updated.url, updatedUrl, 'Updating notes alone must preserve the preview URL.');
  assert.equal(updated.reviewed, 1);
  assert.equal(updated.review_feedback, 'Keep the focused capture.');

  const jsonMissingSteps = JSON.parse(execFileSync(process.execPath, [
    cli, 'update', '--commit', 'test-update-preview', '--details', '', '--json',
  ], { cwd: project, encoding: 'utf8' }));
  assert.equal(jsonMissingSteps.result, 'updated');
  assert.deepEqual(jsonMissingSteps.updated, ['details']);
  assert.deepEqual(jsonMissingSteps.warnings.map(({ code, severity, remediation }) => ({ code, severity, remediation: Boolean(remediation) })), [
    { code: 'missing_test_steps', severity: 'WARN', remediation: true },
  ]);

  const duplicate = execFileSync(process.execPath, [
    cli, 'add', '--summary', 'Replacement summary should be ignored', '--url', `${origin}/`,
    '--details', 'Replacement notes should be ignored.', '--commit', 'test-update-preview',
  ], { cwd: project, encoding: 'utf8' });
  assert.match(duplicate, /already has a handoff.*ai-qa-inbox update --commit <sha>/);
  assert.match(duplicate, /separate uncommitted work at the same HEAD, run `add` without `--commit`/);
  assert.match(duplicate, /WARN A handoff for this commit is already in the QA inbox/);
  updated = (await list()).find(item => item.id === entry.id);
  assert.equal(updated.summary, 'Updateable preview');
  assert.equal(updated.url, updatedUrl);
  assert.equal(updated.details, '', 'A duplicate add must not overwrite data; the update command is explicit.');

  assert.throws(() => execFileSync(process.execPath, [
    cli, 'update', '--commit', 'missing-update-\u001b[2J-target', '--url', updatedUrl,
  ], { cwd: project, stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.match(error.stderr.toString(), /No inbox entry matches that commit reference/);
    assert.doesNotMatch(error.stderr.toString(), /\u001b/);
    return true;
  });
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'update', '--commit', 'missing-update', '--url', updatedUrl, '--json',
  ], { cwd: project, encoding: 'utf8', stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.deepEqual(JSON.parse(error.stdout), {
      result: 'error', command: 'update', code: 'entry.not_found',
      message: 'No inbox entry matches that commit reference.',
      remediation: 'Check the exact commit reference shown on the Inbox card, then retry the update.',
    });
    return true;
  });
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
  assert.throws(() => execFileSync(process.execPath, [
    cli, 'add', '--summary', 'A change', '--url', 'javascript:alert(1)', '--json',
  ], { cwd: invalidAddProject, encoding: 'utf8', stdio: 'pipe' }), error => {
    assert.equal(error.status, 1);
    assert.deepEqual(JSON.parse(error.stdout), {
      result: 'error', command: 'add', code: 'input.invalid',
      message: 'Provide an absolute HTTP or HTTPS test URL with --url.',
    });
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

test('add --git-context stores paths and line counts but never source text', () => {
  const fixture = join(project, 'git-context-fixture');
  mkdirSync(fixture, { recursive: true });
  execFileSync('git', ['init'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.name', 'AI QA Test'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'qa@example.test'], { cwd: fixture, stdio: 'pipe' });
  writeFileSync(join(fixture, 'changed.txt'), 'original\n');
  execFileSync('git', ['add', 'changed.txt'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'baseline'], { cwd: fixture, stdio: 'pipe' });
  writeFileSync(join(fixture, 'changed.txt'), 'new line one\nnew line two\n');
  writeFileSync(join(fixture, 'new-file.txt'), 'untracked secret source\n');

  const output = execFileSync(process.execPath, [cli, 'add', '--summary', 'Git context test', '--url', 'https://example.test/', '--details', 'Review the worktree metadata.', '--git-context', '--json'], { cwd: fixture, encoding: 'utf8' });
  assert.equal(JSON.parse(output).result, 'added');
  const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  const stored = database.prepare('SELECT git_context FROM entries').get().git_context;
  database.close();
  const context = JSON.parse(stored);
  assert.equal(typeof context.branch, 'string');
  assert.ok(context.branch.length > 0);
  assert.equal(context.files.some(file => file.path === 'changed.txt'), true);
  assert.equal(context.files.some(file => file.path === 'new-file.txt'), true);
  assert.equal(context.additions, 2);
  assert.equal(stored.includes('untracked secret source'), false);
});

test('add infers safe commit links for supported remotes and prefers an explicit URL', () => {
  const cases = [
    ['github-https', 'https://github.com/acme/widget.git', 'https://github.com/acme/widget/commit/'],
    ['gitlab-ssh', 'git@gitlab.com:acme/group/widget.git', 'https://gitlab.com/acme/group/widget/-/commit/'],
    ['bitbucket-ssh-url', 'ssh://git@bitbucket.org/acme/widget.git', 'https://bitbucket.org/acme/widget/commits/'],
  ];
  for (const [name, remote, expectedPrefix] of cases) {
    const fixture = join(project, `commit-link-${name}`);
    mkdirSync(fixture, { recursive: true });
    execFileSync('git', ['init'], { cwd: fixture, stdio: 'pipe' });
    execFileSync('git', ['config', 'user.name', 'AI QA Test'], { cwd: fixture, stdio: 'pipe' });
    execFileSync('git', ['config', 'user.email', 'qa@example.test'], { cwd: fixture, stdio: 'pipe' });
    execFileSync('git', ['config', 'remote.origin.url', remote], { cwd: fixture, stdio: 'pipe' });
    writeFileSync(join(fixture, 'change.txt'), 'review me\n');
    execFileSync('git', ['add', 'change.txt'], { cwd: fixture, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'change'], { cwd: fixture, stdio: 'pipe' });
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fixture, encoding: 'utf8' }).trim();
    const output = execFileSync(process.execPath, [cli, 'add', '--summary', 'Commit link', '--url', 'https://example.test/', '--commit', commit, '--json'], { cwd: fixture, encoding: 'utf8' });
    const added = JSON.parse(output);
    assert.equal(added.result, 'added');
    assert.equal(added.commitUrl, `${expectedPrefix}${commit}`);
    const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
    assert.equal(database.prepare('SELECT commit_url FROM entries').get().commit_url, `${expectedPrefix}${commit}`);
    database.close();
    const duplicate = JSON.parse(execFileSync(process.execPath, [
      cli, 'add', '--summary', 'Duplicate commit', '--url', 'https://example.test/other/', '--commit', commit,
      '--commit-url', 'https://different.example/commit', '--json',
    ], { cwd: fixture, encoding: 'utf8' }));
    assert.equal(duplicate.result, 'duplicate');
    assert.equal(duplicate.commitUrl, `${expectedPrefix}${commit}`);
    assert.equal(duplicate.warnings[0].code, 'duplicate_commit');
    assert.match(duplicate.warnings[0].remediation, /separate uncommitted work at the same HEAD/);
  }

  const explicitFixture = join(project, 'commit-link-explicit');
  mkdirSync(explicitFixture, { recursive: true });
  execFileSync('git', ['init'], { cwd: explicitFixture, stdio: 'pipe' });
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/widget.git'], { cwd: explicitFixture, stdio: 'pipe' });
  const output = execFileSync(process.execPath, [cli, 'add', '--summary', 'Explicit commit link', '--url', 'https://example.test/', '--commit', 'abcdef0123456789', '--commit-url', 'https://review.example/change/123', '--json'], { cwd: explicitFixture, encoding: 'utf8' });
  assert.equal(JSON.parse(output).result, 'added');
  const database = new DatabaseSync(join(explicitFixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  assert.equal(database.prepare('SELECT commit_url FROM entries').get().commit_url, 'https://review.example/change/123');
  database.close();
});

test('add --git-context includes committed branch changes from the default branch base', () => {
  const fixture = join(project, 'git-committed-context-fixture');
  mkdirSync(fixture, { recursive: true });
  execFileSync('git', ['init', '-b', 'main'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.name', 'AI QA Test'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'qa@example.test'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['config', 'remote.origin.url', 'git@github.com:acme/widget.git'], { cwd: fixture, stdio: 'pipe' });
  writeFileSync(join(fixture, 'changed.txt'), 'original line\n');
  mkdirSync(join(fixture, '.ai-qa-inbox'), { recursive: true });
  writeFileSync(join(fixture, '.ai-qa-inbox', 'internal.txt'), 'private original line\n');
  execFileSync('git', ['add', 'changed.txt', '.ai-qa-inbox/internal.txt'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'baseline'], { cwd: fixture, stdio: 'pipe' });
  const base = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: fixture, encoding: 'utf8' }).trim();
  execFileSync('git', ['update-ref', 'refs/remotes/origin/main', 'HEAD'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['checkout', '-b', 'feature/committed-change'], { cwd: fixture, stdio: 'pipe' });
  writeFileSync(join(fixture, 'changed.txt'), 'committed line one\ncommitted line two\n');
  writeFileSync(join(fixture, '.ai-qa-inbox', 'internal.txt'), 'private changed line one\nprivate changed line two\n');
  execFileSync('git', ['add', 'changed.txt', '.ai-qa-inbox/internal.txt'], { cwd: fixture, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'implement change'], { cwd: fixture, stdio: 'pipe' });

  const output = execFileSync(process.execPath, [cli, 'add', '--summary', 'Committed Git context test', '--url', 'https://example.test/', '--details', 'Review the committed change.', '--git-context', '--json'], { cwd: fixture, encoding: 'utf8' });
  assert.equal(JSON.parse(output).result, 'added');
  const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  const stored = database.prepare('SELECT git_context FROM entries').get().git_context;
  database.close();
  const context = JSON.parse(stored);
  assert.equal(context.branch, 'feature/committed-change');
  assert.equal(context.base, base);
  assert.notEqual(context.head, context.base);
  const headCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fixture, encoding: 'utf8' }).trim();
  assert.equal(context.compare_url, `https://github.com/acme/widget/compare/${execFileSync('git', ['rev-parse', 'HEAD^'], { cwd: fixture, encoding: 'utf8' }).trim()}...${headCommit}`);
  assert.deepEqual(context.files, [{ path: 'changed.txt', status: 'M' }]);
  assert.equal(context.additions, 2);
  assert.equal(context.deletions, 1);
  assert.equal(stored.includes('committed line one'), false);
  assert.equal(stored.includes('private changed line one'), false);

  const providerCases = [
    ['git@GitLab.com:acme/group/widget.git', 'https://gitlab.com/acme/group/widget/-/compare/'],
    ['git@bitbucket.org:acme/widget.git', 'https://bitbucket.org/acme/widget/branches/compare/'],
  ];
  for (const [remote, expectedPrefix] of providerCases) {
    execFileSync('git', ['config', 'remote.origin.url', remote], { cwd: fixture, stdio: 'pipe' });
    const summary = `Compare provider ${remote}`;
    execFileSync(process.execPath, [cli, 'add', '--summary', summary, '--url', 'https://example.test/', '--details', 'Open the committed code comparison.', '--git-context'], { cwd: fixture, stdio: 'pipe' });
    const providerDatabase = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
    const providerContext = JSON.parse(providerDatabase.prepare('SELECT git_context FROM entries WHERE summary = ?').get(summary).git_context);
    providerDatabase.close();
    const suffix = remote.includes('bitbucket.org') ? `${execFileSync('git', ['rev-parse', 'HEAD^'], { cwd: fixture, encoding: 'utf8' }).trim()}..${headCommit}#diff` : `${execFileSync('git', ['rev-parse', 'HEAD^'], { cwd: fixture, encoding: 'utf8' }).trim()}...${headCommit}`;
    assert.equal(providerContext.compare_url, `${expectedPrefix}${suffix}`);
  }
});

test('add --git-context is optional when the project has no Git repository', () => {
  const fixture = join(project, 'no-git-context-fixture');
  mkdirSync(fixture, { recursive: true });
  const output = execFileSync(process.execPath, [cli, 'add', '--summary', 'No Git repository', '--url', 'https://example.test/', '--details', 'Still hand off the change.', '--git-context', '--json'], { cwd: fixture, encoding: 'utf8' });
  const result = JSON.parse(output);
  assert.equal(result.result, 'added');
  assert.ok(result.warnings.some(warning => warning.code === 'git_context_unavailable'));
  const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
  assert.equal(database.prepare('SELECT git_context FROM entries').get().git_context, '');
  database.close();
});

test('serve shutdown handler closes the listener and database only once', () => {
  const source = readFileSync(cli, 'utf8');
  const start = source.indexOf('function registerGracefulShutdown(');
  const end = source.indexOf('\nfunction serve(', start);
  assert.ok(start >= 0 && end > start);
  const helper = source.slice(start, end);
  const signals = new Map();
  let clearCount = 0;
  let closeCount = 0;
  let idleCloseCount = 0;
  let databaseCloseCount = 0;
  const runtime = { once: (signal, callback) => signals.set(signal, callback), exitCode: 0 };
  const context = {
    process: runtime,
    clearInterval: () => { clearCount++; },
    console: { error() {} },
  };
  const server = {
    close(callback) { closeCount++; callback(); },
    closeIdleConnections() { idleCloseCount++; },
  };
  const database = { close() { databaseCloseCount++; } };
  runInNewContext(`${helper}; registerGracefulShutdown(server, database, timer, process)`, {
    ...context, server, database, timer: {},
  });
  assert.deepEqual([...signals.keys()], ['SIGINT', 'SIGTERM']);
  signals.get('SIGTERM')();
  signals.get('SIGINT')();
  assert.equal(clearCount, 1);
  assert.equal(closeCount, 1);
  assert.equal(idleCloseCount, 1);
  assert.equal(databaseCloseCount, 1);
  assert.equal(runtime.exitCode, 0);
});

test('serve closes its listener and releases the queue cleanly on SIGTERM', async t => {
  if (process.platform === 'win32') {
    t.skip('Windows child processes cannot receive SIGTERM through child.kill().');
    return;
  }
  const fixture = join(project, 'graceful-shutdown-fixture');
  mkdirSync(fixture);
  const child = spawn(process.execPath, [cli, 'serve', '--port', '0'], {
    cwd: fixture,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  let errors = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { errors += chunk; });

  try {
    const url = await new Promise((resolveUrl, reject) => {
      const timer = setTimeout(() => reject(new Error(`Server did not start. ${errors}`)), 5_000);
      child.stdout.on('data', chunk => {
        const match = /AI QA Inbox: (http:\/\/127\.0\.0\.1:\d+)\//.exec(output);
        if (match) {
          clearTimeout(timer);
          resolveUrl(match[1]);
        }
      });
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => {
        if (!/AI QA Inbox: http:\/\/127\.0\.0\.1:\d+\//.test(output)) {
          clearTimeout(timer);
          reject(new Error(`Server exited before it reported a URL (code ${code}). ${errors}`));
        }
      });
    });
    assert.equal((await fetch(url)).status, 200);
    const exited = once(child, 'exit');
    assert.equal(child.kill('SIGTERM'), true);
    const [code, signal] = await Promise.race([
      exited,
      new Promise((_, reject) => {
        const timer = setTimeout(() => reject(new Error(`Server did not shut down. ${errors}`)), 5_000);
        timer.unref();
      }),
    ]);
    assert.equal(code, 0);
    assert.equal(signal, null);
    await assert.rejects(fetch(url));
    const database = new DatabaseSync(join(fixture, '.ai-qa-inbox', 'queue.sqlite'), { readOnly: true });
    assert.equal(Object.values(database.prepare('PRAGMA quick_check').get())[0], 'ok');
    database.close();
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await Promise.race([exited, new Promise(resolveExit => setTimeout(resolveExit, 2_000))]);
    }
  }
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
  `);
  database.prepare(`INSERT INTO entries (id, summary, url, commit_ref, commit_url, reviewed, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    'legacy-entry', 'Existing queued change', 'http://127.0.0.1:4317/', 'legacy-commit', '', 0,
    'Keep this note.\nPreview start command: npm run legacy-preview -- --host 127.0.0.1',
  );
  database.prepare(`INSERT INTO undo_entry (slot, token, deleted_at, id, summary, url, commit_ref, commit_url, reviewed, details, image_mime, image_data)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    1, 'legacy-token', Date.now(), 'legacy-undo', 'Deleted queued change', 'http://127.0.0.1:4317/', null, '', 0,
    'Keep undo note.\nPreview start command: npm run undo-preview', '', null,
  );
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
    const entries = upgraded.prepare('SELECT summary, details, preview_start_command, before_image_data, image_data, image_label, review_feedback, created_at, checks_status, checks FROM entries ORDER BY rowid').all();
    const entryColumns = upgraded.prepare('PRAGMA table_info(entries)').all().map(column => column.name);
    const undoColumns = upgraded.prepare('PRAGMA table_info(undo_entry)').all().map(column => column.name);
    const visualTables = upgraded.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('entry_visuals', 'undo_visuals')").all().map(row => row.name);
    assert.equal(entries.length, 2);
    assert.equal(entries[0].summary, 'Existing queued change');
    assert.equal(entries[0].details, 'Keep this note.');
    assert.equal(entries[0].preview_start_command, 'npm run legacy-preview -- --host 127.0.0.1');
    assert.equal(entries[0].image_label, 'Before / after');
    assert.equal(entries[0].review_feedback, '');
    assert.equal(entries[0].checks_status, '');
    assert.equal(entries[0].checks, '');
    assert.equal(entries[0].created_at, 0, 'Legacy entries must keep an honest unknown date instead of receiving a false timestamp.');
    assert.ok(entries[1].created_at > 0, 'New entries must store their arrival time.');
    assert.deepEqual(Buffer.from(entries[1].before_image_data), image);
    assert.deepEqual(Buffer.from(entries[1].image_data), image);
    assert.ok(undoColumns.includes('before_image_mime'));
    assert.ok(undoColumns.includes('before_image_data'));
    assert.ok(undoColumns.includes('image_label'));
    assert.ok(entryColumns.includes('review_feedback'));
    assert.ok(undoColumns.includes('review_feedback'));
    assert.ok(entryColumns.includes('checks_status'));
    assert.ok(entryColumns.includes('checks'));
    assert.ok(undoColumns.includes('checks_status'));
    assert.ok(undoColumns.includes('checks'));
    assert.ok(entryColumns.includes('preview_status'));
    assert.ok(entryColumns.includes('preview_checked_at'));
    assert.ok(undoColumns.includes('preview_status'));
    assert.ok(undoColumns.includes('preview_checked_at'));
    const legacyUndo = upgraded.prepare('SELECT details, preview_start_command FROM undo_entry WHERE slot = 1').get();
    assert.equal(legacyUndo.details, 'Keep undo note.');
    assert.equal(legacyUndo.preview_start_command, 'npm run undo-preview');
    assert.deepEqual(visualTables.sort(), ['entry_visuals', 'undo_visuals']);
  } finally {
    upgraded.close();
  }
});

test('review feedback reopens a change for the agent and survives undo', async () => {
  addEntry('Feedback change', 'test-feedback-fixture', undefined, undefined, [
    '--details', 'Open the profile, then check mobile spacing.',
    '--checks-status', 'passed', '--checks', 'npm test — passed',
  ]);
  addEntry('Unrelated feedback change', 'test-feedback-other-fixture');
  const list = async () => fetchWithContext(`${origin}/entries`).then(response => response.json());
  let entry = (await list()).find(item => item.commit_ref === 'test-feedback-fixture');
  const otherEntry = (await list()).find(item => item.commit_ref === 'test-feedback-other-fixture');
  const editHeaders = { Origin: origin, 'X-QA-Action': 'edit', 'Content-Type': 'application/json' };
  const feedbackHeaders = { Origin: origin, 'X-QA-Action': 'feedback', 'Content-Type': 'application/json' };
  const otherFeedback = await fetchWithContext(`${origin}/entries/${otherEntry.id}/feedback`, {
    method: 'POST', headers: feedbackHeaders, body: JSON.stringify({ feedback: 'Check only this other handoff.' }),
  });
  assert.equal(otherFeedback.status, 204);
  const preview = createServer((request, response) => response.writeHead(200).end());
  preview.listen(0, '127.0.0.1');
  await once(preview, 'listening');
  const previewUrl = `http://127.0.0.1:${preview.address().port}/profile/`;
  try {
    const edited = await fetchWithContext(`${origin}/entries/${entry.id}`, {
      method: 'PATCH',
      headers: editHeaders,
      body: JSON.stringify({
        summary: entry.summary,
        url: previewUrl,
        details: entry.details,
        commit_ref: entry.commit_ref,
        commit_url: entry.commit_url || '',
      }),
    });
    assert.equal(edited.status, 204);
    const previewCheck = await fetchWithContext(`${origin}/entries/${entry.id}/preview-check`, {
      method: 'POST',
      headers: { Origin: origin, 'X-QA-Action': 'check-preview', 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: previewUrl }),
    });
    assert.deepEqual(await previewCheck.json(), { checked: true, severity: 'PASS' });
  } finally {
    await new Promise(resolve => preview.close(resolve));
  }
  entry = (await list()).find(item => item.id === entry.id);
  assert.equal(entry.checks_status, 'passed');
  assert.equal(entry.checks, 'npm test — passed');
  assert.ok(entry.created_at > 0);
  assert.equal(entry.preview_status, 'PASS');
  assert.ok(entry.preview_checked_at > 0);
  const previewCheckedAt = entry.preview_checked_at;
  const endpoint = `${origin}/entries/${entry.id}/feedback`;
  const headers = feedbackHeaders;
  const note = 'Keep the preview open and fix the mobile card spacing.\u001b[31m\u0007';

  assert.equal((await fetchWithContext(endpoint, { method: 'POST', headers: { ...headers, Origin: 'http://example.test' }, body: JSON.stringify({ feedback: note }) })).status, 403);
  assert.equal((await fetchWithContext(endpoint, { method: 'POST', headers, body: JSON.stringify({ feedback: 42 }) })).status, 400);
  assert.equal((await fetchWithContext(endpoint, { method: 'POST', headers, body: JSON.stringify({ feedback: 'x'.repeat(1001) }) })).status, 400);

  const sent = await fetchWithContext(endpoint, { method: 'POST', headers, body: JSON.stringify({ feedback: note }) });
  assert.equal(sent.status, 204);
  let saved = (await list()).find(item => item.id === entry.id);
  assert.equal(saved.review_feedback, note);
  assert.equal(saved.reviewed, 0);
  const readable = execFileSync(process.execPath, [cli, 'feedback'], { cwd: project, encoding: 'utf8' });
  assert.match(readable, /Feedback change[\s\S]*Keep the preview open/);
  assert.match(readable, /Unrelated feedback change[\s\S]*Check only this other handoff/);
  assert.doesNotMatch(readable, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/);
  const scopedText = execFileSync(process.execPath, [cli, 'feedback', '--commit', 'test-feedback-fixture'], { cwd: project, encoding: 'utf8' });
  assert.match(scopedText, /Feedback change[\s\S]*Keep the preview open/);
  assert.doesNotMatch(scopedText, /Unrelated feedback change/);
  const allFeedback = JSON.parse(execFileSync(process.execPath, [cli, 'feedback', '--json'], { cwd: project, encoding: 'utf8' }));
  assert.equal(allFeedback.length, 2);
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [cli, 'feedback', '--commit', 'missing', '--json'], { cwd: project, encoding: 'utf8' })), []);
  const json = JSON.parse(execFileSync(process.execPath, [cli, 'feedback', '--commit', 'test-feedback-fixture', '--json'], { cwd: project, encoding: 'utf8' }));
  assert.deepEqual(json.map(({ summary, commit_ref, feedback, details, checks_status, checks }) => ({ summary, commit_ref, feedback, details, checks_status, checks })), [
    { summary: 'Feedback change', commit_ref: 'test-feedback-fixture', feedback: note, details: 'Open the profile, then check mobile spacing.', checks_status: 'passed', checks: 'npm test — passed' },
  ]);

  const reviewed = await fetchWithContext(`${origin}/entries/${entry.id}/1`, { method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'review' } });
  assert.equal(reviewed.status, 204);
  assert.match(execFileSync(process.execPath, [cli, 'feedback', '--commit', 'test-feedback-fixture'], { cwd: project, encoding: 'utf8' }), /No reviewer feedback is waiting for commit test-feedback-fixture/);
  assert.match(execFileSync(process.execPath, [cli, 'feedback'], { cwd: project, encoding: 'utf8' }), /Unrelated feedback change/);
  const reopened = await fetchWithContext(endpoint, { method: 'POST', headers, body: JSON.stringify({ feedback: note }) });
  assert.equal(reopened.status, 204);
  saved = (await list()).find(item => item.id === entry.id);
  assert.equal(saved.reviewed, 0, 'New feedback must return a reviewed entry to the pending queue.');

  const deleted = await fetchWithContext(`${origin}/entries/${entry.id}`, { method: 'DELETE', headers: { Origin: origin, 'X-QA-Action': 'delete' } });
  assert.equal(deleted.status, 200);
  const { token } = await deleted.json();
  const restored = await fetchWithContext(`${origin}/undo-delete/${token}`, { method: 'POST', headers: { Origin: origin, 'X-QA-Action': 'undo-delete' } });
  assert.equal(restored.status, 204);
  saved = (await list()).find(item => item.id === entry.id);
  assert.equal(saved.review_feedback, note, 'Undo must restore reviewer feedback.');
  assert.equal(saved.created_at, entry.created_at, 'Undo must preserve the original arrival time.');
  assert.equal(saved.checks_status, 'passed', 'Undo must preserve the automated check state.');
  assert.equal(saved.checks, 'npm test — passed', 'Undo must preserve the exact check result.');
  assert.equal(saved.preview_status, 'PASS', 'Undo must preserve the last preview result.');
  assert.equal(saved.preview_checked_at, previewCheckedAt, 'Undo must preserve when the preview was checked.');
});

test('batch preview checks only local handoffs and deduplicate requests', async () => {
  addEntry('Preview check one', 'test-preview-batch-one');
  addEntry('Preview check two', 'test-preview-batch-two');
  addEntry('External preview', 'test-preview-batch-external');
  const entries = await fetch(`${origin}/entries`).then(response => response.json());
  const first = entries.find(entry => entry.commit_ref === 'test-preview-batch-one');
  const second = entries.find(entry => entry.commit_ref === 'test-preview-batch-two');
  const external = entries.find(entry => entry.commit_ref === 'test-preview-batch-external');
  let requests = 0;
  const preview = createServer((request, response) => { requests++; response.writeHead(200).end(); });
  preview.listen(0, '127.0.0.1');
  await once(preview, 'listening');
  const url = `http://127.0.0.1:${preview.address().port}/profile/`;
  try {
    const editHeaders = { Origin: origin, 'X-QA-Action': 'edit', 'Content-Type': 'application/json' };
    for (const [entry, entryUrl] of [[first, url], [second, url], [external, 'https://example.test/profile/']]) {
      const edited = await fetchWithContext(`${origin}/entries/${entry.id}`, {
        method: 'PATCH',
        headers: editHeaders,
        body: JSON.stringify({
          summary: entry.summary,
          url: entryUrl,
          details: entry.details || '',
          commit_ref: entry.commit_ref,
          commit_url: entry.commit_url || '',
        }),
      });
      assert.equal(edited.status, 204);
    }
    const headers = { Origin: origin, 'X-QA-Action': 'check-previews', 'Content-Type': 'application/json' };
    const endpoint = `${origin}/previews/check`;
    assert.equal((await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [first.id] }) })).status, 403);
    assert.equal((await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ ids: ['invalid'] }) })).status, 400);
    assert.equal((await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ ids: Array.from({ length: 51 }, () => first.id) }) })).status, 400);
    const response = await fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify({ ids: [first.id, second.id, external.id, '00000000-0000-0000-0000-000000000000'] }),
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.results.sort((a, b) => a.id.localeCompare(b.id)), [
      { id: external.id, checked: false, code: 'preview.external_skipped' },
      { id: first.id, checked: true, severity: 'PASS', code: 'preview.reachable' },
      { id: second.id, checked: true, severity: 'PASS', code: 'preview.reachable' },
    ].sort((a, b) => a.id.localeCompare(b.id)));
    assert.equal(result.checked, 2);
    assert.equal(result.skipped, 1);
    assert.equal(result.missing, 1);
    assert.equal(requests, 1, 'Rows with the same local URL must share one preview request.');
    const saved = await fetch(`${origin}/entries`).then(response => response.json());
    for (const id of [first.id, second.id]) {
      const entry = saved.find(item => item.id === id);
      assert.equal(entry.preview_status, 'PASS');
      assert.ok(entry.preview_checked_at > 0);
    }
    assert.equal(saved.find(item => item.id === external.id).preview_status, '');
  } finally {
    await new Promise(resolve => preview.close(resolve));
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
  const previewCheckHeaders = { Origin: origin, 'X-QA-Action': 'check-preview', 'Content-Type': 'application/json' };
  const payload = {
    summary: 'Updated change summary',
    url: 'https://example.test/preview',
    details: 'Check the corrected preview and instructions.',
    commit_ref: 'test-edit-updated',
    commit_url: 'https://example.test/commit/test-edit-updated',
  };

  assert.match(await (await fetch(origin)).text(), /id="edit-dialog"/);
  assert.match(await (await fetch(origin)).text(), /id="edit-check-preview"/);
  assert.equal((await fetch(`${origin}/entries/${editable.id}/preview-check`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: 'https://example.test/' }),
  })).status, 403);
  assert.equal((await fetch(`${origin}/entries/00000000-0000-0000-0000-000000000000/preview-check`, {
    method: 'POST', headers: previewCheckHeaders, body: JSON.stringify({ url: 'https://example.test/' }),
  })).status, 404);
  assert.equal((await fetch(`${origin}/entries/${editable.id}/preview-check`, {
    method: 'POST', headers: previewCheckHeaders, body: JSON.stringify({ url: 'javascript:alert(1)' }),
  })).status, 400);
  const preview = createServer((request, response) => response.writeHead(200).end());
  preview.listen(0, '127.0.0.1');
  await once(preview, 'listening');
  const livePreviewUrl = `http://127.0.0.1:${preview.address().port}/profile/`;
  const checkedLocalPreview = await fetch(`${origin}/entries/${editable.id}/preview-check`, {
    method: 'POST', headers: previewCheckHeaders, body: JSON.stringify({ url: livePreviewUrl }),
  });
  assert.deepEqual(await checkedLocalPreview.json(), { checked: true, severity: 'PASS' });
  const uncheckedExternalPreview = await fetch(`${origin}/entries/${editable.id}/preview-check`, {
    method: 'POST', headers: previewCheckHeaders, body: JSON.stringify({ url: 'https://example.test/profile/' }),
  });
  assert.deepEqual(await uncheckedExternalPreview.json(), { checked: false });
  assert.equal((await list()).find(entry => entry.id === editable.id).url, editable.url, 'Checking a preview must not save the candidate URL.');
  const savedPreviewUrl = await fetch(`${origin}/entries/${editable.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      summary: editable.summary,
      url: livePreviewUrl,
      details: editable.details || '',
      commit_ref: editable.commit_ref,
      commit_url: editable.commit_url || '',
    }),
  });
  assert.equal(savedPreviewUrl.status, 204);
  await new Promise(resolve => preview.close(resolve));
  const unavailableLocalPreview = await fetch(`${origin}/entries/${editable.id}/preview-check`, {
    method: 'POST', headers: previewCheckHeaders, body: JSON.stringify({ url: livePreviewUrl }),
  });
  assert.deepEqual(await unavailableLocalPreview.json(), { checked: true, severity: 'FAIL' });
  const persistedPreview = (await list()).find(entry => entry.id === editable.id);
  assert.equal(persistedPreview.preview_status, 'FAIL');
  assert.ok(persistedPreview.preview_checked_at > 0);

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
  assert.equal(saved.preview_status, '');
  assert.equal(saved.preview_checked_at, 0);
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
