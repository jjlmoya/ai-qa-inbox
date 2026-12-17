#!/usr/bin/env node
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const help = `AI QA Inbox
  ai-qa-inbox init
  ai-qa-inbox add --summary "What changed" --url http://localhost:4321/ [--details "What to test"] [--commit abc123]
  ai-qa-inbox serve [--port <port>]
  ai-qa-inbox clear [--dry-run]`;

function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === '--help') return console.log(help);

  const commands = {
    init: {},
    add: { summary: { type: 'string' }, url: { type: 'string' }, details: { type: 'string' }, commit: { type: 'string' } },
    serve: { port: { type: 'string', default: '4317' } },
    clear: { 'dry-run': { type: 'boolean' } },
  };
  if (!Object.hasOwn(commands, command)) throw new Error(help);
  const { values, tokens } = parseArgs({ args, options: commands[command], tokens: true });

  mkdirSync('.ai-qa-inbox', { recursive: true });
  const db = new DatabaseSync('.ai-qa-inbox/queue.sqlite');
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY, summary TEXT NOT NULL, url TEXT NOT NULL,
      commit_ref TEXT UNIQUE, reviewed INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL DEFAULT ''
    );
  `);
  if (!db.prepare('PRAGMA table_info(entries)').all().some(column => column.name === 'details')) {
    db.exec("ALTER TABLE entries ADD COLUMN details TEXT NOT NULL DEFAULT ''");
  }

  if (command === 'add') {
    const summary = values.summary?.trim();
    if (!summary) throw new Error('Provide a summary with --summary.');
    const details = values.details?.trim() || '';
    if (details.length > 1000) throw new Error('Keep details under 1,000 characters.');
    const url = URL.parse(values.url ?? '');
    if (!url || !['http:', 'https:'].includes(url.protocol)) {
      throw new Error('Provide an absolute HTTP or HTTPS test URL with --url.');
    }
    const result = db.prepare(`
      INSERT INTO entries (id, summary, url, commit_ref, details) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(commit_ref) DO NOTHING
    `).run(randomUUID(), summary, url.href, values.commit?.trim() || null, details);
    console.log(result.changes ? 'Added to the QA inbox.' : 'This commit is already in the QA inbox.');
  }

  if (command === 'init') initializeProject();

  if (command === 'clear') {
    const count = clearReviewed(db, values['dry-run']);
    const entry = count === 1 ? 'entry' : 'entries';
    console.log(`${values['dry-run'] ? 'Would remove' : 'Removed'} ${count} reviewed ${entry}.`);
  }

  if (command === 'serve') {
    const port = Number(values.port);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port.');
    const portWasProvided = tokens.some(token => token.kind === 'option' && token.name === 'port');
    serve(db, port, { fallback: !portWasProvided });
  } else {
    db.close();
  }
}

function initializeProject() {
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
  if (!skillAlreadyPresent) {
    mkdirSync(dirname(skillPath), { recursive: true });
    copyFileSync(new URL('./skills/ai-qa-inbox/SKILL.md', import.meta.url), skillPath);
  }

  console.log('Initialized AI QA Inbox.');
  console.log(`- ${alreadyIgnored ? 'Already ignored' : 'Added'} .ai-qa-inbox/ in .gitignore.`);
  console.log(`- ${skillAlreadyPresent ? 'Kept existing' : 'Installed'} agent skill at ${skillPath}.`);
  console.log('- Queue database: .ai-qa-inbox/queue.sqlite');
}

function clearReviewed(db, dryRun = false) {
  return dryRun
    ? db.prepare('SELECT count(*) AS count FROM entries WHERE reviewed = 1').get().count
    : db.prepare('DELETE FROM entries WHERE reviewed = 1').run().changes;
}

function serve(db, port, { fallback = false } = {}) {
  let host = '';
  let origin = '';
  let activePort = port;
  const html = readFileSync(new URL('./dashboard.html', import.meta.url));
  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    if (request.headers.host !== host) return response.writeHead(403).end();

    try {
      if (request.method === 'GET' && request.url === '/') {
        return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      }
      if (request.method === 'GET' && request.url === '/entries') {
        const entries = db.prepare('SELECT * FROM entries ORDER BY rowid DESC').all();
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(entries));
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
      response.writeHead(500).end();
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

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
