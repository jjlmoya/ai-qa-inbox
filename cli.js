#!/usr/bin/env node
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const help = `AI QA Inbox
  ai-qa-inbox init [--update-skill]
  ai-qa-inbox add --summary "What changed" --url http://localhost:4321/ [--details "What to test" | --details-file checks.md] [--before-image before.png] [--image after.png] [--commit abc123] [--commit-url https://github.com/...]
  ai-qa-inbox serve [--port <port>]
  ai-qa-inbox clear [--dry-run]

Run "ai-qa-inbox <command> --help" for command options.`;
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

const commandHelp = {
  init: `Usage: ai-qa-inbox init [--update-skill]

Ignore the local queue and install the bundled Agent Skill.
--update-skill  Replace an existing project copy of the skill.`,
  add: `Usage: ai-qa-inbox add --summary <text> --url <http(s)://…> [options]

Required:
--summary <text>       Short change summary (up to 500 characters)
--url <url>            Reachable HTTP or HTTPS preview URL

Options:
--details <text>       Test notes (up to 1,000 characters)
--details-file <path>  Read test notes from a file instead
--image <path>         Final PNG, JPEG, or WebP screenshot (up to 3 MB)
--before-image <path>  Baseline of the same changed area (pair with --image; up to 3 MB)
--commit <sha>         Commit identifier
--commit-url <url>     HTTP or HTTPS link for that commit`,
  serve: `Usage: ai-qa-inbox serve [--port <port>]

Serve this project's local inbox on 127.0.0.1. The default port is 4317;
if occupied, the CLI tries the next available port.
--port <port>  Use an exact port; 0 asks the operating system for one.`,
  clear: `Usage: ai-qa-inbox clear [--dry-run]

Remove reviewed entries; pending entries stay.
--dry-run  Count reviewed entries without removing them.`,
};

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === '--version' || command === '-v') return console.log(version);
  if (!command || command === '--help') return console.log(help);

  const commands = {
    init: { 'update-skill': { type: 'boolean' } },
    add: { summary: { type: 'string' }, url: { type: 'string' }, details: { type: 'string' }, 'details-file': { type: 'string' }, image: { type: 'string' }, 'before-image': { type: 'string' }, commit: { type: 'string' }, 'commit-url': { type: 'string' } },
    serve: { port: { type: 'string', default: '4317' } },
    clear: { 'dry-run': { type: 'boolean' } },
  };
  if (!Object.hasOwn(commands, command)) throw new Error(help);
  if (args.includes('--help') || args.includes('-h')) return console.log(commandHelp[command]);
  const { values, tokens } = parseArgs({ args, options: commands[command], tokens: true });
  const entry = command === 'add' ? parseAdd(values) : null;
  const port = command === 'serve' ? parsePort(values.port) : null;
  if (command === 'init') return initializeProject({ updateSkill: values['update-skill'] });

  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync('.ai-qa-inbox', { recursive: true });
  const db = new DatabaseSync('.ai-qa-inbox/queue.sqlite');
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY, summary TEXT NOT NULL, url TEXT NOT NULL,
      commit_ref TEXT UNIQUE, commit_url TEXT NOT NULL DEFAULT '', reviewed INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL DEFAULT '', image_mime TEXT NOT NULL DEFAULT '', image_data BLOB,
      before_image_mime TEXT NOT NULL DEFAULT '', before_image_data BLOB
    );
    CREATE TABLE IF NOT EXISTS undo_entry (
      slot INTEGER PRIMARY KEY CHECK(slot = 1), token TEXT NOT NULL, deleted_at INTEGER NOT NULL,
      id TEXT NOT NULL, summary TEXT NOT NULL, url TEXT NOT NULL, commit_ref TEXT,
      commit_url TEXT NOT NULL, reviewed INTEGER NOT NULL, details TEXT NOT NULL,
      image_mime TEXT NOT NULL, image_data BLOB,
      before_image_mime TEXT NOT NULL DEFAULT '', before_image_data BLOB
    );
  `);
  let columns = db.prepare('PRAGMA table_info(entries)').all().map(column => column.name);
  if (!columns.includes('details')) {
    db.exec("ALTER TABLE entries ADD COLUMN details TEXT NOT NULL DEFAULT ''");
  }
  if (!columns.includes('commit_url')) db.exec("ALTER TABLE entries ADD COLUMN commit_url TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('image_mime')) db.exec("ALTER TABLE entries ADD COLUMN image_mime TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('image_data')) db.exec('ALTER TABLE entries ADD COLUMN image_data BLOB');
  if (!columns.includes('before_image_mime')) db.exec("ALTER TABLE entries ADD COLUMN before_image_mime TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('before_image_data')) db.exec('ALTER TABLE entries ADD COLUMN before_image_data BLOB');
  columns = db.prepare('PRAGMA table_info(undo_entry)').all().map(column => column.name);
  if (!columns.includes('before_image_mime')) db.exec("ALTER TABLE undo_entry ADD COLUMN before_image_mime TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('before_image_data')) db.exec('ALTER TABLE undo_entry ADD COLUMN before_image_data BLOB');

  if (command === 'add') {
    const result = db.prepare(`
      INSERT INTO entries (id, summary, url, commit_ref, commit_url, details, image_mime, image_data, before_image_mime, before_image_data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(commit_ref) DO NOTHING
    `).run(randomUUID(), entry.summary, entry.url, entry.commit, entry.commitUrl, entry.details, entry.imageMime, entry.imageData, entry.beforeImageMime, entry.beforeImageData);
    console.log(result.changes ? 'Added to the QA inbox.' : 'This commit is already in the QA inbox.');
  }

  if (command === 'clear') {
    const count = clearReviewed(db, values['dry-run']);
    const entry = count === 1 ? 'entry' : 'entries';
    console.log(`${values['dry-run'] ? 'Would remove' : 'Removed'} ${count} reviewed ${entry}.`);
  }

  if (command === 'serve') {
    const portWasProvided = tokens.some(token => token.kind === 'option' && token.name === 'port');
    serve(db, port, { fallback: !portWasProvided });
  } else {
    db.close();
  }
}

function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port.');
  return port;
}

function parseAdd(values) {
  const summary = values.summary?.trim();
  if (!summary) throw new Error('Provide a summary with --summary.');
  if (summary.length > 500) throw new Error('Keep the summary under 500 characters.');
  if (values.details !== undefined && values['details-file'] !== undefined) throw new Error('Use either --details or --details-file, not both.');
  const details = values['details-file'] ? readFileSync(values['details-file'], 'utf8').trim() : values.details?.trim() || '';
  if (values['details-file'] && !details) throw new Error('The details file is empty.');
  if (details.length > 1000) throw new Error('Keep details under 1,000 characters.');
  const url = URL.parse(values.url ?? '');
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Provide an absolute HTTP or HTTPS test URL with --url.');
  }
  if (url.username || url.password) throw new Error('Remove embedded username or password from the test URL.');
  const commit = values.commit?.trim() || null;
  const commitUrl = values['commit-url']?.trim() || '';
  if (commitUrl && !commit) throw new Error('Provide --commit when using --commit-url.');
  const parsedCommitUrl = URL.parse(commitUrl);
  if (commitUrl && (!parsedCommitUrl || !['http:', 'https:'].includes(parsedCommitUrl.protocol))) {
    throw new Error('Provide an absolute HTTP or HTTPS commit URL with --commit-url.');
  }
  if (parsedCommitUrl?.username || parsedCommitUrl?.password) throw new Error('Remove embedded username or password from the commit URL.');
  if (values['before-image'] && !values.image) throw new Error('Provide --image with --before-image to complete the visual comparison.');
  const { mime: imageMime, data: imageData } = readImage(values.image);
  const { mime: beforeImageMime, data: beforeImageData } = readImage(values['before-image']);
  return { summary, url: url.href, details, commit, commitUrl: parsedCommitUrl?.href || '', imageMime, imageData, beforeImageMime, beforeImageData };
}

function readImage(path) {
  if (!path) return { mime: '', data: null };
  if (statSync(path).size > 3 * 1024 * 1024) throw new Error('Keep each screenshot under 3 MB.');
  const data = readFileSync(path);
  const mime = getImageMime(data);
  if (!mime) throw new Error('Use PNG, JPEG, or WebP screenshots.');
  return { mime, data };
}

function getImageMime(data) {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255) return 'image/jpeg';
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}

function initializeProject({ updateSkill = false } = {}) {
  const ignorePath = '.gitignore';
  let ignoreContent = '';
  try {
    ignoreContent = readFileSync(ignorePath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const ignoreLines = ignoreContent.split(/\r?\n/).map(line => line.trim());
  const alreadyIgnored = ignoreLines.some(line => ['.ai-qa-inbox', '.ai-qa-inbox/', '/.ai-qa-inbox/'].includes(line));
  if (!alreadyIgnored) {
    const newline = ignoreContent.includes('\r\n') ? '\r\n' : '\n';
    const separator = ignoreContent && !ignoreContent.endsWith('\n') ? newline : '';
    writeFileSync(ignorePath, `${ignoreContent}${separator}.ai-qa-inbox/${newline}`);
  }

  const skillPath = '.agents/skills/ai-qa-inbox/SKILL.md';
  const skillAlreadyPresent = existsSync(skillPath);
  if (!skillAlreadyPresent || updateSkill) {
    mkdirSync(dirname(skillPath), { recursive: true });
    copyFileSync(new URL('./skills/ai-qa-inbox/SKILL.md', import.meta.url), skillPath);
  }

  console.log('Initialized AI QA Inbox.');
  console.log(`- ${alreadyIgnored ? 'Already ignored' : 'Added'} .ai-qa-inbox/ in .gitignore.`);
  console.log(`- ${skillAlreadyPresent ? updateSkill ? 'Updated' : 'Kept existing' : 'Installed'} agent skill at ${skillPath}.`);
  console.log('- Queue database: .ai-qa-inbox/queue.sqlite');
}

function clearReviewed(db, dryRun = false) {
  return dryRun
    ? db.prepare('SELECT count(*) AS count FROM entries WHERE reviewed = 1').get().count
    : db.prepare('DELETE FROM entries WHERE reviewed = 1').run().changes;
}

function readJsonBody(request, limit = 8192) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on('data', chunk => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
    });
    request.on('end', () => {
      if (size > limit) return reject(Object.assign(new Error('Request body is too large.'), { status: 413 }));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 })); }
    });
    request.on('error', reject);
  });
}

function parseHttpUrl(value, label) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {}
  if (parsed && ['http:', 'https:'].includes(parsed.protocol)) {
    if (parsed.username || parsed.password) throw Object.assign(new Error(`${label} must not contain an embedded username or password.`), { status: 400 });
    return parsed.href;
  }
  throw Object.assign(new Error(`${label} must be an absolute HTTP or HTTPS URL.`), { status: 400 });
}

function transaction(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function serve(db, port, { fallback = false } = {}) {
  let host = '';
  let origin = '';
  let activePort = port;
  const projectName = basename(process.cwd()) || 'Project';
  const escapeHtml = value => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const html = readFileSync(new URL('./dashboard.html', import.meta.url), 'utf8')
    .replaceAll('@@PROJECT_NAME@@', escapeHtml(projectName));
  const purgeExpiredUndo = () => db.prepare('DELETE FROM undo_entry WHERE deleted_at < ?').run(Date.now() - 30_000);
  purgeExpiredUndo();
  const undoCleanupTimer = setInterval(purgeExpiredUndo, 5_000);
  undoCleanupTimer.unref();
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    if (request.headers.host !== host) return response.writeHead(403).end();

    try {
      if (request.method === 'GET' && (request.url === '/' || request.url === '/settings')) {
        return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      }
      if (request.method === 'GET' && request.url === '/entries') {
        purgeExpiredUndo();
        const entries = db.prepare(`
          SELECT id, summary, url, commit_ref, commit_url, reviewed, details,
            CASE WHEN length(image_data) > 0 THEN '/entries/' || id || '/image' ELSE NULL END AS image_url,
            CASE WHEN length(before_image_data) > 0 THEN '/entries/' || id || '/before-image' ELSE NULL END AS before_image_url
          FROM entries ORDER BY rowid DESC
        `).all();
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(entries));
      }
      const image = /^\/entries\/([a-f0-9-]{36})\/(image|before-image)$/.exec(request.url);
      if (request.method === 'GET' && image) {
        const before = image[2] === 'before-image';
        const entry = db.prepare(`SELECT ${before ? 'before_image_mime AS image_mime, before_image_data AS image_data' : 'image_mime, image_data'} FROM entries WHERE id = ?`).get(image[1]);
        if (!entry?.image_data?.length || !['image/png', 'image/jpeg', 'image/webp'].includes(entry.image_mime)) return response.writeHead(404).end();
        return response.writeHead(200, {
          'Content-Type': entry.image_mime,
          'Content-Length': entry.image_data.length,
          'Content-Disposition': 'inline; filename="screenshot"',
        }).end(entry.image_data);
      }
      const remove = /^\/entries\/([a-f0-9-]{36})$/.exec(request.url);
      if (request.method === 'PATCH' && remove) {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'edit') {
          return response.writeHead(403).end();
        }
        const body = await readJsonBody(request);
        if (!body || Array.isArray(body) || typeof body !== 'object') {
          return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Request body must be an object.' }));
        }
        const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
        const details = typeof body.details === 'string' ? body.details.trim() : null;
        const commitRef = typeof body.commit_ref === 'string' ? body.commit_ref.trim() : '';
        const commitUrlRaw = typeof body.commit_url === 'string' ? body.commit_url.trim() : '';
        if (!summary) return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Summary is required.' }));
        if (summary.length > 500) return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Keep the summary under 500 characters.' }));
        if (details === null) return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Test notes must be text.' }));
        if (details.length > 1000) return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Keep test notes under 1,000 characters.' }));
        if (commitUrlRaw && !commitRef) return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Add a commit reference before its URL.' }));
        let url;
        let commitUrl = '';
        try {
          url = parseHttpUrl(body.url, 'Preview URL');
          if (commitUrlRaw) commitUrl = parseHttpUrl(commitUrlRaw, 'Commit URL');
        } catch (error) {
          return response.writeHead(error.status || 400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: error.message }));
        }
        if (!db.prepare('SELECT 1 FROM entries WHERE id = ?').get(remove[1])) return response.writeHead(404).end();
        if (commitRef && db.prepare('SELECT 1 FROM entries WHERE commit_ref = ? AND id != ?').get(commitRef, remove[1])) {
          return response.writeHead(409, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'That commit already belongs to another inbox change.' }));
        }
        db.prepare('UPDATE entries SET summary = ?, url = ?, details = ?, commit_ref = ?, commit_url = ? WHERE id = ?')
          .run(summary, url, details, commitRef || null, commitUrl, remove[1]);
        return response.writeHead(204).end();
      }
      if (request.method === 'DELETE' && remove) {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'delete') {
          return response.writeHead(403).end();
        }
        purgeExpiredUndo();
        const entry = db.prepare('SELECT * FROM entries WHERE id = ?').get(remove[1]);
        if (!entry) return response.writeHead(404).end();
        const token = randomUUID();
        const deletedAt = Date.now();
        transaction(db, () => {
          db.prepare('DELETE FROM undo_entry WHERE slot = 1').run();
          db.prepare(`INSERT INTO undo_entry
            (slot, token, deleted_at, id, summary, url, commit_ref, commit_url, reviewed, details, image_mime, image_data, before_image_mime, before_image_data)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(token, deletedAt, entry.id, entry.summary, entry.url, entry.commit_ref, entry.commit_url, entry.reviewed, entry.details, entry.image_mime, entry.image_data, entry.before_image_mime, entry.before_image_data);
          db.prepare('DELETE FROM entries WHERE id = ?').run(remove[1]);
        });
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ token, id: entry.id, summary: entry.summary, expires_at: deletedAt + 30_000 }));
      }
      if (request.method === 'GET' && request.url === '/undo-delete') {
        purgeExpiredUndo();
        const entry = db.prepare('SELECT token, deleted_at, id, summary FROM undo_entry WHERE slot = 1').get();
        if (!entry) return response.writeHead(404).end();
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          token: entry.token,
          id: entry.id,
          summary: entry.summary,
          expires_at: entry.deleted_at + 30_000,
        }));
      }
      const undo = /^\/undo-delete\/([a-f0-9-]{36})$/.exec(request.url);
      if (request.method === 'POST' && undo) {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'undo-delete') {
          return response.writeHead(403).end();
        }
        purgeExpiredUndo();
        const entry = db.prepare('SELECT * FROM undo_entry WHERE slot = 1 AND token = ?').get(undo[1]);
        if (!entry) return response.writeHead(404).end();
        if (entry.commit_ref && db.prepare('SELECT 1 FROM entries WHERE commit_ref = ?').get(entry.commit_ref)) {
          return response.writeHead(409, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'This commit is already in the inbox, so the change could not be restored.' }));
        }
        transaction(db, () => {
          db.prepare(`INSERT INTO entries
            (id, summary, url, commit_ref, commit_url, reviewed, details, image_mime, image_data, before_image_mime, before_image_data)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(entry.id, entry.summary, entry.url, entry.commit_ref, entry.commit_url, entry.reviewed, entry.details, entry.image_mime, entry.image_data, entry.before_image_mime, entry.before_image_data);
          db.prepare('DELETE FROM undo_entry WHERE slot = 1 AND token = ?').run(undo[1]);
        });
        return response.writeHead(204).end();
      }
      const review = /^\/entries\/([a-f0-9-]{36})\/([01])$/.exec(request.url);
      if (request.method === 'POST' && review) {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'review') {
          return response.writeHead(403).end();
        }
        const result = db.prepare('UPDATE entries SET reviewed = ? WHERE id = ?').run(Number(review[2]), review[1]);
        return response.writeHead(result.changes ? 204 : 404).end();
      }
      if (request.method === 'POST' && request.url === '/clear-reviewed') {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'clear-reviewed') {
          return response.writeHead(403).end();
        }
        const count = clearReviewed(db);
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ removed: count }));
      }
      response.writeHead(404).end();
    } catch (error) {
      console.error(error.message);
      response.writeHead(error.status || 500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: error.status ? error.message : 'The request could not be completed.' }));
    }
  });
  server.on('error', error => {
    if (fallback && error.code === 'EADDRINUSE' && activePort < 65535) {
      console.warn(`Port ${activePort} is already in use; trying ${activePort + 1}.`);
      activePort++;
      server.listen(activePort, '127.0.0.1');
      return;
    }
    console.error(error.message);
    db.close();
    process.exitCode = 1;
  });
  server.listen(activePort, '127.0.0.1', () => {
    const address = server.address();
    activePort = typeof address === 'object' && address ? address.port : activePort;
    host = `127.0.0.1:${activePort}`;
    origin = `http://${host}`;
    console.log(`AI QA Inbox: ${origin}/`);
  });
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
