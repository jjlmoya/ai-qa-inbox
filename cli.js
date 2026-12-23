#!/usr/bin/env node
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';

const help = `AI QA Inbox
  ai-qa-inbox init [--agent agents|codex|gemini|antigravity|roo|devin|opencode|claude|copilot|cursor|cline] [--update-skill | --update-all-skills]
  ai-qa-inbox doctor [--url <local-inbox-url>] [--previews] [--json]
  ai-qa-inbox add --summary "What changed" --url http://localhost:4321/ [--details "What to test" | --details-file steps.md] [--preview-start-command <command>] [--checks-status passed|mixed|failed|not-run --checks "Command and result"] [--before-image before.png --image after.png | --visuals-file captures.json] [--commit abc123] [--commit-url https://github.com/...] [--git-context] [--json]
  ai-qa-inbox update --commit <sha> [--url <http(s)://…>] [--commit-url <http(s)://…>] [--details <text> | --details-file <path>] [--preview-start-command <command>] [--checks-status passed|mixed|failed|not-run --checks <text>] [--json]
  ai-qa-inbox progress [--agent <name>] (--message <text> | --clear) [--json]
  ai-qa-inbox feedback [--commit <sha>] [--json]
  ai-qa-inbox capture --url http://localhost:4321/ --output ./artifacts/after.png [--selector <css> | --scroll <x,y>] [--mask <css>] [--viewport 1280x800]
  ai-qa-inbox demo [--port <port>]
  ai-qa-inbox serve [--port <port>]
  ai-qa-inbox clear [--dry-run]

Run "ai-qa-inbox <command> --help" for command options.`;
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

function terminalText(value, { preserveLineBreaks = false } = {}) {
  const controls = preserveLineBreaks
    ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g
    : /[\u0000-\u001f\u007f-\u009f]/g;
  return String(value).replace(controls, ' ');
}

class CliError extends Error {
  constructor(message, code, remediation) {
    super(message);
    this.code = code;
    this.remediation = remediation;
  }
}

const commandHelp = {
  init: `Usage: ai-qa-inbox init [--agent agents|codex|gemini|antigravity|roo|devin|opencode|claude|copilot|cursor|cline] [--update-skill | --update-all-skills]

Ignore the local queue and install the bundled Agent Skill.
--agent <name>  Install to the selected project's skill folder (agents, codex, gemini, antigravity, roo, devin, opencode, claude, copilot, cursor, or cline; default: agents).
--update-skill  Replace an existing copy in the selected folder.
--update-all-skills  Replace every recognized installed copy in this project; if none exist, install the default skill.`,
  doctor: `Usage: ai-qa-inbox doctor [--url <local-inbox-url>] [--previews] [--json]

Check the Node.js runtime and AI QA Inbox setup in this project.
Also check optional Playwright/Chromium capture setup and queue integrity.
--url <url>  Also check the version reported by a local inbox server.
             Must be the root URL on 127.0.0.1, localhost, or [::1].
--previews   Check pending local preview links; flag wildcard bind addresses.
             External hosts are skipped. Unreachable routes and most HTTP errors fail.
             If HEAD is unsupported, retry once with a one-byte-range GET.
             HTTP 401/403, redirects, and previews that reject both checks are warnings.
--json       Include stable check codes and optional recovery steps in the JSON output.
This command is read-only; it never creates or changes project files.`,
  add: `Usage: ai-qa-inbox add --summary <text> --url <http(s)://…> [options]

Required:
--summary <text>       Short change summary (up to 500 characters)
--url <url>            Reachable HTTP or HTTPS preview URL

Options:
--details <text>       Test notes (up to 1,000 characters)
--details-file <path>  Read test notes from a file instead
--preview-start-command <command>  Exact one-line command to copy if the preview server stops
--checks-status <state> Agent-reported automated check outcome: passed, mixed, failed, or not-run
--checks <text>         Exact commands run by the agent and their outcomes (up to 1,000 characters)
--checks-file <path>    Read agent-reported check results from a file instead
--image <path>         Final PNG, JPEG, or WebP screenshot (up to 3 MB)
--before-image <path>  Baseline of the same changed area (pair with --image; up to 3 MB)
--visuals-file <path>  JSON manifest with labelled before/after captures, such as desktop and mobile
--commit <sha>         Commit identifier
--commit-url <url>     HTTP or HTTPS link for that commit; inferred from supported origin remotes when omitted
--git-context          Snapshot the branch, base-to-HEAD paths, and line counts (never source code)
--json                 Print the result and structured warnings with recovery steps

Local preview URLs get a brief reachability check; if HEAD is unsupported, the CLI retries with a one-byte-range GET. Screenshot pairs warn when dimensions differ or the before and after files are byte-identical. Warnings do not block saving. If you omit --details and --details-file, the CLI warns that the reviewer has no test steps but still saves the handoff.`,
  update: `Usage: ai-qa-inbox update --commit <sha> [options]

Update an existing inbox change without replacing its screenshots or review state.
Required:
--commit <sha>         Exact commit reference of the inbox change to update

Options:
--url <url>            Replace its HTTP or HTTPS preview URL
--commit-url <url>     Replace its HTTP or HTTPS commit link (empty clears it)
--details <text>       Replace its test notes (an empty string clears them)
--details-file <path>  Read replacement test notes from a file instead
--preview-start-command <command>  Set or replace its one-line preview restart command (empty clears it)
--checks-status <state> Agent-reported automated check outcome: passed, mixed, failed, or not-run
--checks <text>         Exact commands run by the agent and their outcomes (up to 1,000 characters)
--checks-file <path>    Read agent-reported check results from a file instead
--json                 Print the update result and structured warnings for agents

Provide at least one of --url or --details. Local preview URLs get a brief reachability check;
if HEAD is unsupported, the CLI retries with a one-byte-range GET. Warnings do not block the update.
If the handoff has no test steps, the CLI warns but still saves it.`,
  feedback: `Usage: ai-qa-inbox feedback [--commit <sha>] [--json]

Read reviewer feedback on pending inbox changes in this project.
--commit <sha>  Show notes for one exact commit reference instead of every change.
--json  Print the feedback as JSON for scripts and coding agents.
This command is read-only. Mark a change reviewed in the Inbox when its feedback has been addressed.`,
  progress: `Usage: ai-qa-inbox progress [--agent <name>] (--message <text> | --clear) [--json]

Share a temporary status in the Inbox without adding a review row. Each agent name has one replaceable status.
--agent <name>      Name shown beside the status (default: Agent, up to 40 characters)
--message <text>    Set or replace a concise one-line update (up to 280 characters)
--clear             Remove this agent's status after the work is handed off or stopped
--json              Print a stable result object for scripts
Statuses disappear after 30 minutes without an update.`,
  capture: `Usage: ai-qa-inbox capture --url <http(s)://…> --output <file.png> [options]
       ai-qa-inbox capture --visuals-file <manifest.json> --side before|after [--url <fallback-url>]

Capture a preview using Playwright installed in the current project.
--selector <css>       Capture only the matching element
--wait-for <css>       Wait for a visible element before capturing
--mask <css>           Cover volatile elements with a visible magenta overlay
--viewport <WxH>       Browser viewport (default 1280x800)
--scroll <x,y>         Set page scroll for a viewport capture, in CSS pixels
--storage-state <file> Playwright storage state for an authenticated preview
--browser <name>       chromium (default) or chrome (installed Google Chrome)
--timeout <ms>         Navigation and selector timeout (default 10000)

For repeatable responsive comparisons, keep capture settings in one visuals manifest.
Capture its before and after sides separately; the same manifest can later be passed to
add --visuals-file. Set a URL per capture or provide --url as a fallback.

Playwright is optional. Install it in this project with npm install --save-dev playwright;
install its browser with npx playwright install chromium, or use --browser chrome.`,
  demo: `Usage: ai-qa-inbox demo [--port <port>]

Open a temporary, prefilled Inbox with a working sample preview and screenshot comparison.
It does not create or change files in the current project. Press Ctrl+C to close it and
remove the temporary queue.
--port <port>  Use an exact port; 0 asks the operating system for one (default).`,
  serve: `Usage: ai-qa-inbox serve [--port <port>]

Serve this project's local inbox on 127.0.0.1. The default port is 4317;
if occupied, the CLI tries the next available port. Keep this process running
while reviewing; press Ctrl+C to stop it cleanly.
--port <port>  Use an exact port; 0 asks the operating system for one.`,
  clear: `Usage: ai-qa-inbox clear [--dry-run]

Remove reviewed entries; pending entries stay.
--dry-run  Count reviewed entries without removing them.`,
};

async function printReviewerFeedback(asJson, commitRef) {
  const queuePath = resolve('.ai-qa-inbox/queue.sqlite');
  if (!existsSync(queuePath)) {
    console.log(asJson ? '[]' : commitRef
      ? `No reviewer feedback is waiting for commit ${terminalText(commitRef)}.`
      : 'No reviewer feedback is waiting for the agent.');
    return;
  }
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(queuePath, { readOnly: true });
  try {
    const columns = db.prepare('PRAGMA table_info(entries)').all().map(column => column.name);
    const selectColumn = (column, alias = column) => columns.includes(column) ? `${column} AS ${alias}` : `'' AS ${alias}`;
    const feedback = columns.includes('review_feedback') && (!commitRef || columns.includes('commit_ref'))
      ? db.prepare(`SELECT ${[
        'id', 'summary', selectColumn('commit_ref'), selectColumn('review_feedback', 'feedback'),
        selectColumn('details'), selectColumn('checks_status'), selectColumn('checks'),
      ].join(', ')} FROM entries
        WHERE reviewed = 0 AND trim(review_feedback) <> ''${commitRef ? ' AND commit_ref = ?' : ''} ORDER BY rowid DESC`).all(...(commitRef ? [commitRef] : []))
      : [];
    if (asJson) console.log(JSON.stringify(feedback, null, 2));
    else if (!feedback.length) console.log(commitRef
      ? `No reviewer feedback is waiting for commit ${terminalText(commitRef)}.`
      : 'No reviewer feedback is waiting for the agent.');
    else {
      console.log(commitRef
        ? `Reviewer feedback waiting for commit ${terminalText(commitRef)}:`
        : `Reviewer feedback waiting for the agent (${feedback.length}):`);
      for (const item of feedback) {
        console.log(`\n${terminalText(item.summary, { preserveLineBreaks: true })}${item.commit_ref ? ` · commit ${terminalText(item.commit_ref, { preserveLineBreaks: true })}` : ''}`);
        console.log(`ID: ${item.id}`);
        console.log(terminalText(item.feedback, { preserveLineBreaks: true }));
      }
    }
  } finally {
    db.close();
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === '--version' || command === '-v') return console.log(version);
  if (!command || command === '--help') return console.log(help);

  const commands = {
    init: { agent: { type: 'string', default: 'agents' }, 'update-skill': { type: 'boolean' }, 'update-all-skills': { type: 'boolean' } },
    doctor: { url: { type: 'string' }, previews: { type: 'boolean' }, json: { type: 'boolean' } },
    add: { summary: { type: 'string' }, url: { type: 'string' }, details: { type: 'string' }, 'details-file': { type: 'string' }, 'preview-start-command': { type: 'string' }, 'checks-status': { type: 'string' }, checks: { type: 'string' }, 'checks-file': { type: 'string' }, image: { type: 'string' }, 'before-image': { type: 'string' }, 'visuals-file': { type: 'string' }, commit: { type: 'string' }, 'commit-url': { type: 'string' }, 'git-context': { type: 'boolean' }, json: { type: 'boolean' } },
    update: { commit: { type: 'string' }, url: { type: 'string' }, 'commit-url': { type: 'string' }, details: { type: 'string' }, 'details-file': { type: 'string' }, 'preview-start-command': { type: 'string' }, 'checks-status': { type: 'string' }, checks: { type: 'string' }, 'checks-file': { type: 'string' }, json: { type: 'boolean' } },
    progress: { agent: { type: 'string', default: 'Agent' }, message: { type: 'string' }, clear: { type: 'boolean' }, json: { type: 'boolean' } },
    feedback: { commit: { type: 'string' }, json: { type: 'boolean' } },
    capture: { url: { type: 'string' }, output: { type: 'string' }, 'visuals-file': { type: 'string' }, side: { type: 'string' }, selector: { type: 'string' }, 'wait-for': { type: 'string' }, mask: { type: 'string' }, viewport: { type: 'string', default: '1280x800' }, scroll: { type: 'string' }, 'storage-state': { type: 'string' }, browser: { type: 'string', default: 'chromium' }, timeout: { type: 'string', default: '10000' } },
    demo: { port: { type: 'string', default: '0' } },
    serve: { port: { type: 'string', default: '4317' } },
    clear: { 'dry-run': { type: 'boolean' } },
  };
  if (!Object.hasOwn(commands, command)) throw new Error(help);
  if (args.includes('--help') || args.includes('-h')) return console.log(commandHelp[command]);
  let parsed;
  try { parsed = parseArgs({ args, options: commands[command], tokens: true }); }
  catch (error) { throw new CliError(error.message, 'input.invalid'); }
  const { values, tokens } = parsed;
  let entry;
  let update;
  let port;
  let screenshotOptions;
  let doctorUrl;
  let progressUpdate;
  try {
    entry = command === 'add' ? parseAdd(values) : null;
    update = command === 'update' ? parseUpdate(values) : null;
    port = command === 'serve' || command === 'demo' ? parsePort(values.port) : null;
    screenshotOptions = command === 'capture' ? parseCapture(values) : null;
    doctorUrl = command === 'doctor' && values.url ? parseDoctorUrl(values.url) : null;
    if (command === 'progress') {
      const agent = values.agent.trim();
      if (!agent || agent.length > 40 || /[\u0000-\u001f\u007f-\u009f]/.test(agent)) throw new Error('Use an agent name from 1 to 40 printable characters.');
      const hasClear = values.clear === true;
      const hasMessage = values.message !== undefined;
      if (hasClear === hasMessage) throw new Error('Pass exactly one of --message or --clear.');
      if (values.message !== undefined) {
        const message = values.message.trim();
        if (!message || message.length > 280 || /[\u0000-\u001f\u007f-\u009f]/.test(message)) throw new Error('Use a progress message from 1 to 280 printable characters on one line.');
        progressUpdate = { agent, message, clear: false };
      } else progressUpdate = { agent, message: '', clear: true };
    }
  } catch (error) { throw new CliError(error.message, 'input.invalid'); }
  if (command === 'init') return initializeProject({ updateSkill: values['update-skill'], updateAllSkills: values['update-all-skills'], agent: values.agent });
  if (command === 'doctor') return diagnoseProject(doctorUrl, values.previews, values.json);
  if (command === 'capture') return captureScreenshot(screenshotOptions);
  if (command === 'feedback') {
    if (values.commit !== undefined && !values.commit.trim()) throw new CliError('Provide a non-empty commit reference.', 'input.invalid');
    return printReviewerFeedback(values.json, values.commit);
  }
  if (command === 'update' && !existsSync(resolve('.ai-qa-inbox/queue.sqlite'))) {
    throw new Error('No inbox database exists in this project. Run `ai-qa-inbox add` before updating an entry.');
  }

  const { DatabaseSync } = await import('node:sqlite');
  const demoDirectory = command === 'demo' ? mkdtempSync(join(tmpdir(), 'ai-qa-inbox-demo-')) : null;
  if (demoDirectory) process.once('exit', () => rmSync(demoDirectory, { recursive: true, force: true }));
  const queuePath = demoDirectory ? join(demoDirectory, '.ai-qa-inbox', 'queue.sqlite') : resolve('.ai-qa-inbox/queue.sqlite');
  mkdirSync(dirname(queuePath), { recursive: true });
  const db = new DatabaseSync(queuePath);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY, summary TEXT NOT NULL, url TEXT NOT NULL,
      commit_ref TEXT UNIQUE, commit_url TEXT NOT NULL DEFAULT '', reviewed INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL DEFAULT '', image_mime TEXT NOT NULL DEFAULT '', image_data BLOB,
      preview_start_command TEXT NOT NULL DEFAULT '',
      before_image_mime TEXT NOT NULL DEFAULT '', before_image_data BLOB,
      image_label TEXT NOT NULL DEFAULT 'Before / after', review_feedback TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL DEFAULT 0,
      git_context TEXT NOT NULL DEFAULT '', checks_status TEXT NOT NULL DEFAULT '', checks TEXT NOT NULL DEFAULT '',
      preview_status TEXT NOT NULL DEFAULT '', preview_checked_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS undo_entry (
      slot INTEGER PRIMARY KEY CHECK(slot = 1), token TEXT NOT NULL, deleted_at INTEGER NOT NULL,
      id TEXT NOT NULL, summary TEXT NOT NULL, url TEXT NOT NULL, commit_ref TEXT,
      commit_url TEXT NOT NULL, reviewed INTEGER NOT NULL, details TEXT NOT NULL, preview_start_command TEXT NOT NULL DEFAULT '',
      image_mime TEXT NOT NULL, image_data BLOB,
      before_image_mime TEXT NOT NULL DEFAULT '', before_image_data BLOB, created_at INTEGER NOT NULL DEFAULT 0,
      image_label TEXT NOT NULL DEFAULT 'Before / after', review_feedback TEXT NOT NULL DEFAULT '', git_context TEXT NOT NULL DEFAULT '', checks_status TEXT NOT NULL DEFAULT '', checks TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS entry_visuals (
      entry_id TEXT NOT NULL, visual_id TEXT NOT NULL, label TEXT NOT NULL, position INTEGER NOT NULL,
      before_image_mime TEXT NOT NULL, before_image_data BLOB NOT NULL,
      image_mime TEXT NOT NULL, image_data BLOB NOT NULL,
      PRIMARY KEY(entry_id, visual_id)
    );
    CREATE TABLE IF NOT EXISTS undo_visuals (
      slot INTEGER NOT NULL, visual_id TEXT NOT NULL, label TEXT NOT NULL, position INTEGER NOT NULL,
      before_image_mime TEXT NOT NULL, before_image_data BLOB NOT NULL,
      image_mime TEXT NOT NULL, image_data BLOB NOT NULL,
      PRIMARY KEY(slot, visual_id)
    );
    CREATE TABLE IF NOT EXISTS agent_progress (
      agent TEXT PRIMARY KEY, message TEXT NOT NULL, updated_at INTEGER NOT NULL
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
  if (!columns.includes('image_label')) db.exec("ALTER TABLE entries ADD COLUMN image_label TEXT NOT NULL DEFAULT 'Before / after'");
  if (!columns.includes('review_feedback')) db.exec("ALTER TABLE entries ADD COLUMN review_feedback TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('created_at')) db.exec('ALTER TABLE entries ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0');
  if (!columns.includes('git_context')) db.exec("ALTER TABLE entries ADD COLUMN git_context TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('checks_status')) db.exec("ALTER TABLE entries ADD COLUMN checks_status TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('checks')) db.exec("ALTER TABLE entries ADD COLUMN checks TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('preview_start_command')) db.exec("ALTER TABLE entries ADD COLUMN preview_start_command TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('preview_status')) db.exec("ALTER TABLE entries ADD COLUMN preview_status TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('preview_checked_at')) db.exec('ALTER TABLE entries ADD COLUMN preview_checked_at INTEGER NOT NULL DEFAULT 0');
  columns = db.prepare('PRAGMA table_info(undo_entry)').all().map(column => column.name);
  if (!columns.includes('before_image_mime')) db.exec("ALTER TABLE undo_entry ADD COLUMN before_image_mime TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('before_image_data')) db.exec('ALTER TABLE undo_entry ADD COLUMN before_image_data BLOB');
  if (!columns.includes('image_label')) db.exec("ALTER TABLE undo_entry ADD COLUMN image_label TEXT NOT NULL DEFAULT 'Before / after'");
  if (!columns.includes('review_feedback')) db.exec("ALTER TABLE undo_entry ADD COLUMN review_feedback TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('created_at')) db.exec('ALTER TABLE undo_entry ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0');
  if (!columns.includes('git_context')) db.exec("ALTER TABLE undo_entry ADD COLUMN git_context TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('checks_status')) db.exec("ALTER TABLE undo_entry ADD COLUMN checks_status TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('checks')) db.exec("ALTER TABLE undo_entry ADD COLUMN checks TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('preview_start_command')) db.exec("ALTER TABLE undo_entry ADD COLUMN preview_start_command TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('preview_status')) db.exec("ALTER TABLE undo_entry ADD COLUMN preview_status TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('preview_checked_at')) db.exec('ALTER TABLE undo_entry ADD COLUMN preview_checked_at INTEGER NOT NULL DEFAULT 0');
  migrateLegacyPreviewStartCommands(db);

  if (command === 'progress') {
    const updatedAt = Date.now();
    if (progressUpdate.clear) db.prepare('DELETE FROM agent_progress WHERE agent = ?').run(progressUpdate.agent);
    else db.prepare(`INSERT INTO agent_progress (agent, message, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(agent) DO UPDATE SET message = excluded.message, updated_at = excluded.updated_at`)
      .run(progressUpdate.agent, progressUpdate.message, updatedAt);
    const result = progressUpdate.clear
      ? { result: 'cleared', agent: progressUpdate.agent }
      : { result: 'updated', agent: progressUpdate.agent, message: progressUpdate.message, updated_at: updatedAt };
    if (values.json) console.log(JSON.stringify(result));
    else console.log(progressUpdate.clear
      ? `Cleared progress for ${terminalText(progressUpdate.agent)}.`
      : `Progress updated for ${terminalText(progressUpdate.agent)}: ${terminalText(progressUpdate.message)}`);
    db.close();
    return;
  }

  if (command === 'update') {
    try {
      const entry = db.prepare('SELECT id, url, commit_url, details, checks_status, checks FROM entries WHERE commit_ref = ?').get(update.commit);
      if (!entry) throw new CliError(
        'No inbox entry matches that commit reference.',
        'entry.not_found',
        'Check the exact commit reference shown on the Inbox card, then retry the update.',
      );
      const details = update.details;
      if (details !== undefined && details.length > 1000) throw new CliError('Keep details under 1,000 characters.', 'input.invalid');
      const fields = [];
      const params = [];
      const updatedFields = [];
      if (update.url !== undefined) {
        fields.push('url = ?');
        params.push(update.url);
        updatedFields.push('url');
        if (update.url !== entry.url) {
          fields.push("preview_status = ''", 'preview_checked_at = 0');
        }
      }
      if (update.commitUrl !== undefined) { fields.push('commit_url = ?'); params.push(update.commitUrl); updatedFields.push('commit_url'); }
      if (details !== undefined) {
        fields.push('details = ?');
        params.push(details);
        updatedFields.push('details');
      }
      if (update.previewStartCommand !== undefined) {
        fields.push('preview_start_command = ?');
        params.push(update.previewStartCommand);
        updatedFields.push('preview_start_command');
      }
      if (update.checksStatus !== undefined) { fields.push('checks_status = ?'); params.push(update.checksStatus); updatedFields.push('checks_status'); }
      if (update.checks !== undefined) { fields.push('checks = ?'); params.push(update.checks); updatedFields.push('checks'); }
      params.push(update.commit);
      db.prepare(`UPDATE entries SET ${fields.join(', ')} WHERE commit_ref = ?`).run(...params);
      const warnings = [];
      if (!hasReviewerSteps(details ?? entry.details)) warnings.push({
        code: 'missing_test_steps',
        severity: 'WARN',
        message: 'No test steps are saved on this handoff. Add --details or --details-file so the reviewer knows what to check.',
        remediation: 'Run ai-qa-inbox update --commit <sha> --details "Steps the reviewer can follow".',
      });
      if (update.checksStatus !== undefined && update.checksStatus === 'not-run') warnings.push({ code: 'checks_not_run', severity: 'INFO', message: 'Automated checks were marked as not run.' });
      if (update.url !== undefined) {
        const previewWarning = await checkLocalPreview(update.url);
        if (previewWarning.severity !== 'PASS') warnings.push({
          code: previewWarning.severity === 'FAIL' ? 'preview_unavailable' : 'preview_needs_review',
          severity: previewWarning.severity,
          message: previewWarning.message,
          remediation: previewWarning.remediation,
        });
      }
      if (values.json) {
        console.log(JSON.stringify({ result: 'updated', id: entry.id, commit: update.commit, commitUrl: update.commitUrl ?? entry.commit_url, updated: updatedFields, warnings }, null, 2));
      } else {
        console.log('Updated the existing QA inbox entry.');
        warnings.forEach(warning => console.log(`${warning.severity === 'INFO' ? 'INFO' : 'WARN'} ${warning.message}`));
      }
    } finally {
      db.close();
    }
    return;
  }

  if (command === 'add') {
    if (values['git-context']) {
      entry.gitContext = collectGitContext();
      if (!entry.gitContext) entry.gitContextWarning = 'Git context was requested, but this folder is not a readable Git worktree.';
    }
    const result = transaction(db, () => {
      const inserted = db.prepare(`
        INSERT INTO entries (id, summary, url, commit_ref, commit_url, details, preview_start_command, image_mime, image_data, before_image_mime, before_image_data, image_label, created_at, git_context, checks_status, checks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(commit_ref) DO NOTHING
      `).run(entry.id, entry.summary, entry.url, entry.commit, entry.commitUrl, entry.details, entry.previewStartCommand, entry.imageMime, entry.imageData, entry.beforeImageMime, entry.beforeImageData, entry.imageLabel, Date.now(), entry.gitContext ? JSON.stringify(entry.gitContext) : '', entry.checksStatus, entry.checks);
      if (!inserted.changes) return inserted;
      const addVisual = db.prepare(`INSERT INTO entry_visuals
        (entry_id, visual_id, label, position, before_image_mime, before_image_data, image_mime, image_data)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      entry.additionalVisuals.forEach((visual, index) => {
        addVisual.run(entry.id, randomUUID(), visual.label, index + 1, visual.beforeImageMime, visual.beforeImageData, visual.imageMime, visual.imageData);
      });
      return inserted;
    });
    const warnings = [];
    if (result.changes) {
      if (entry.gitContextWarning) warnings.push({ code: 'git_context_unavailable', message: entry.gitContextWarning });
      if (!hasReviewerSteps(entry.details)) warnings.push({ code: 'missing_test_steps', message: 'No test steps were provided. Add --details or --details-file so the reviewer knows what to check.' });
      if (entry.checksStatus === 'not-run') warnings.push({ code: 'checks_not_run', severity: 'INFO', message: 'Automated checks were marked as not run.' });
      entry.visualWarnings.forEach(warning => warnings.push({
        code: warning.code,
        message: terminalText(warning.message),
        ...(warning.remediation ? { remediation: warning.remediation } : {}),
      }));
      const previewWarning = await checkLocalPreview(entry.url);
      if (previewWarning.severity !== 'PASS') warnings.push({
        code: previewWarning.severity === 'FAIL' ? 'preview_unavailable' : 'preview_needs_review',
        severity: previewWarning.severity,
        message: previewWarning.message,
        remediation: previewWarning.remediation,
      });
    } else {
      warnings.push({
        code: 'duplicate_commit',
        message: 'A handoff for this commit is already in the QA inbox.',
        remediation: 'Use `update --commit <sha>` when retrying the same change. For separate uncommitted work at the same HEAD, run `add` without `--commit` and keep `--git-context` if useful.',
      });
    }
    if (values.json) {
      const existing = result.changes ? null : db.prepare('SELECT id, commit_url FROM entries WHERE commit_ref = ?').get(entry.commit);
      console.log(JSON.stringify({
        result: result.changes ? 'added' : 'duplicate',
        id: result.changes ? entry.id : existing?.id ?? null,
        commit: entry.commit ?? null,
        commitUrl: result.changes ? entry.commitUrl : existing?.commit_url ?? '',
        warnings,
      }, null, 2));
    } else {
      console.log(result.changes
        ? 'Added to the QA inbox.'
        : 'This commit already has a handoff. Use `ai-qa-inbox update --commit <sha>` to retry the same change; for separate uncommitted work at the same HEAD, run `add` without `--commit` and keep `--git-context` if useful.');
      warnings.forEach(warning => console.log(`${warning.severity === 'INFO' ? 'INFO' : 'WARN'} ${warning.message}`));
    }
  }

  if (command === 'clear') {
    const count = clearReviewed(db, values['dry-run']);
    const entry = count === 1 ? 'entry' : 'entries';
    console.log(`${values['dry-run'] ? 'Would remove' : 'Removed'} ${count} reviewed ${entry}.`);
  }

  if (command === 'demo') {
    serve(db, port, { DatabaseSync, queuePath, demoDirectory, projectName: 'AI QA Inbox demo', demo: true });
  } else if (command === 'serve') {
    const portWasProvided = tokens.some(token => token.kind === 'option' && token.name === 'port');
    serve(db, port, { fallback: !portWasProvided, DatabaseSync, queuePath });
  } else {
    db.close();
  }
}

function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid port.');
  return port;
}

function parsePreviewStartCommand(value, { allowEmpty = false } = {}) {
  if (value === undefined) return undefined;
  const command = value.trim();
  if (!command && !allowEmpty) throw new Error('Provide a non-empty --preview-start-command on one line.');
  if (/[\r\n]/.test(command)) throw new Error('Keep --preview-start-command on one line.');
  if (command.length > 500) throw new Error('Keep --preview-start-command under 500 characters.');
  return command;
}

function extractPreviewStartCommand(details) {
  const match = String(details || '').match(/^[ \t]*Preview start command:[ \t]*(\S.*\S|\S)[ \t\r]*$/im);
  return match?.[1]?.trim();
}

function removePreviewStartCommand(details) {
  return String(details || '')
    .replace(/^[ \t]*Preview start command:[ \t]*.*(?:\r?\n|$)/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function migrateLegacyPreviewStartCommands(db) {
  for (const [table, key] of [['entries', 'id'], ['undo_entry', 'slot']]) {
    const rows = db.prepare(`SELECT ${key}, details, preview_start_command FROM ${table} WHERE details LIKE '%Preview start command:%'`).all();
    const update = db.prepare(`UPDATE ${table} SET details = ?, preview_start_command = ? WHERE ${key} = ?`);
    for (const row of rows) {
      const legacyCommand = extractPreviewStartCommand(row.details);
      update.run(removePreviewStartCommand(row.details), row.preview_start_command || legacyCommand || '', row[key]);
    }
  }
}

function hasReviewerSteps(details) {
  return Boolean(removePreviewStartCommand(details));
}

function parseUpdate(values) {
  const commit = values.commit?.trim();
  if (!commit) throw new Error('Provide the existing commit reference with --commit.');
  if (values.details !== undefined && values['details-file'] !== undefined) throw new Error('Use either --details or --details-file, not both.');
  let previewStartCommand = parsePreviewStartCommand(values['preview-start-command'], { allowEmpty: true });
  const checkResult = parseCheckResult(values);
  if (values.url === undefined && values['commit-url'] === undefined && values.details === undefined && values['details-file'] === undefined && previewStartCommand === undefined && checkResult.status === undefined) throw new Error('Provide --url, --commit-url, --details, --preview-start-command, or --checks-status to update.');
  const url = values.url === undefined ? undefined : parseHttpUrl(values.url.trim(), 'Preview URL');
  const commitUrl = values['commit-url'] === undefined ? undefined : values['commit-url'].trim();
  if (commitUrl) {
    const parsedCommitUrl = URL.parse(commitUrl);
    if (!parsedCommitUrl || !['http:', 'https:'].includes(parsedCommitUrl.protocol)) throw new Error('Provide an absolute HTTP or HTTPS commit URL with --commit-url, or pass an empty value to clear it.');
    if (parsedCommitUrl.username || parsedCommitUrl.password) throw new Error('Remove embedded username or password from the commit URL.');
  }
  const suppliedDetails = values['details-file'] !== undefined
    ? readFileSync(values['details-file'], 'utf8').trim()
    : values.details?.trim();
  if (values['details-file'] !== undefined && !suppliedDetails) throw new Error('The details file is empty.');
  const legacyCommand = suppliedDetails === undefined ? undefined : extractPreviewStartCommand(suppliedDetails);
  if (previewStartCommand === undefined) previewStartCommand = legacyCommand;
  const details = suppliedDetails === undefined ? undefined : removePreviewStartCommand(suppliedDetails);
  if (details !== undefined && details.length > 1000) throw new Error('Keep details under 1,000 characters.');
  return { commit, url, commitUrl, details, previewStartCommand, checksStatus: checkResult.status, checks: checkResult.status === undefined ? undefined : checkResult.checks };
}

function parseCheckResult(values) {
  if (values.checks !== undefined && values['checks-file'] !== undefined) throw new Error('Use either --checks or --checks-file, not both.');
  const checks = values['checks-file'] !== undefined ? readFileSync(values['checks-file'], 'utf8').trim() : values.checks?.trim() || '';
  if (values['checks-file'] !== undefined && !checks) throw new Error('The checks file is empty.');
  if (checks.length > 1000) throw new Error('Keep automated check results under 1,000 characters.');
  const status = values['checks-status']?.trim().toLowerCase();
  if (status !== undefined && !['passed', 'mixed', 'failed', 'not-run'].includes(status)) throw new Error('Choose --checks-status passed, mixed, failed, or not-run.');
  const checksProvided = values.checks !== undefined || values['checks-file'] !== undefined;
  if (checksProvided && status === undefined) throw new Error('Provide --checks-status when recording automated check results.');
  if (status && status !== 'not-run' && !checks) throw new Error('Provide --checks or --checks-file with this automated check status.');
  if (status === 'not-run' && checksProvided) throw new Error('Use --checks-status not-run without --checks.');
  return { status, checks };
}

function parseCapture(values) {
  if (values['visuals-file'] !== undefined) {
    if (values.output !== undefined) throw new Error('Use --visuals-file with --side instead of --output.');
    const side = values.side?.trim().toLowerCase();
    if (!['before', 'after'].includes(side)) throw new Error('Choose --side before or after with --visuals-file.');
    const manifestPath = resolve(values['visuals-file']);
    let manifest;
    try {
      if (statSync(manifestPath).size > 64 * 1024) throw new Error('large');
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch (error) {
      if (error.message === 'large') throw new Error('Keep the visuals manifest under 64 KB.');
      throw new Error('The visuals manifest must contain valid JSON.');
    }
    const captures = manifest?.captures;
    if (!Array.isArray(captures) || captures.length < 1 || captures.length > 4) throw new Error('The visuals manifest must contain 1 to 4 captures.');
    const labels = new Set();
    const imagePaths = new Set();
    return captures.map(capture => {
      if (!capture || typeof capture !== 'object' || Array.isArray(capture)) throw new Error('Every capture in the visuals manifest must be an object.');
      const label = typeof capture?.label === 'string' ? capture.label.trim() : '';
      if (!label || label.length > 80) throw new Error('Give every capture a label of 1 to 80 characters.');
      const key = label.toLocaleLowerCase();
      if (labels.has(key)) throw new Error('Capture labels must be unique.');
      labels.add(key);
      let output = '';
      for (const imageSide of ['before', 'after']) {
        if (typeof capture?.[imageSide] !== 'string' || !capture[imageSide].trim()) throw new Error(`Capture “${label}” must provide before and after image paths.`);
        const imagePath = resolve(dirname(manifestPath), capture[imageSide]);
        if (extname(imagePath).toLowerCase() !== '.png') throw new Error(`Capture “${label}” must use PNG before and after image paths.`);
        const imageKey = imagePath.toLowerCase();
        if (imagePaths.has(imageKey)) throw new Error('All before and after image paths in the visuals manifest must be unique.');
        imagePaths.add(imageKey);
        if (imageSide === side) output = imagePath;
      }
      for (const field of ['url', 'selector', 'waitFor', 'mask', 'viewport', 'scroll', 'storageState', 'browser']) {
        if (capture[field] !== undefined && typeof capture[field] !== 'string') throw new Error(`Capture “${label}” must set ${field} as text.`);
      }
      if (capture.timeout !== undefined && !['string', 'number'].includes(typeof capture.timeout)) throw new Error(`Capture “${label}” must set timeout as milliseconds.`);
      const config = {
        url: capture.url ?? values.url,
        output,
        selector: capture.selector ?? values.selector,
        'wait-for': capture.waitFor ?? values['wait-for'],
        mask: capture.mask ?? values.mask,
        viewport: capture.viewport ?? values.viewport,
        scroll: capture.scroll ?? values.scroll,
        'storage-state': capture.storageState ?? values['storage-state'],
        browser: capture.browser ?? values.browser,
        timeout: capture.timeout === undefined ? values.timeout : String(capture.timeout),
      };
      return parseCaptureOptions(config, dirname(manifestPath), `${label} (${side})`);
    });
  }
  if (values.side !== undefined) throw new Error('Use --side only with --visuals-file.');
  return parseCaptureOptions(values, process.cwd(), '');
}

function parseCaptureOptions(values, pathBase, label) {
  let url;
  try { url = new URL(values.url ?? ''); }
  catch { throw new Error('Provide an absolute HTTP or HTTPS preview URL with --url.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Provide an absolute HTTP or HTTPS preview URL with --url.');
  if (url.username || url.password) throw new Error('Remove embedded username or password from the preview URL.');
  const output = values.output?.trim();
  if (!output) throw new Error('Provide a PNG output path with --output.');
  if (extname(output).toLowerCase() !== '.png') throw new Error('Save Playwright captures as PNG files with a .png extension.');
  const viewport = /^(\d{2,5})x(\d{2,5})$/i.exec(values.viewport);
  if (!viewport) throw new Error('Set --viewport as WIDTHxHEIGHT, for example 1280x800.');
  const width = Number(viewport[1]);
  const height = Number(viewport[2]);
  if (width < 200 || width > 8192 || height < 200 || height > 8192) throw new Error('Keep each viewport dimension between 200 and 8192 pixels.');
  const timeout = Number(values.timeout);
  if (!Number.isInteger(timeout) || timeout < 500 || timeout > 120_000) throw new Error('Set --timeout between 500 and 120000 milliseconds.');
  const browser = values.browser.toLowerCase();
  if (!['chromium', 'chrome'].includes(browser)) throw new Error('Choose --browser chromium or --browser chrome.');
  const selector = values.selector?.trim() || '';
  const waitFor = values['wait-for']?.trim() || '';
  const mask = values.mask?.trim() || '';
  if (values.selector !== undefined && !selector) throw new Error('Provide a non-empty CSS selector with --selector.');
  if (values['wait-for'] !== undefined && !waitFor) throw new Error('Provide a non-empty CSS selector with --wait-for.');
  if (values.mask !== undefined && !mask) throw new Error('Provide a non-empty CSS selector with --mask.');
  let scroll = null;
  if (values.scroll !== undefined) {
    const position = /^(\d{1,7}),(\d{1,7})$/.exec(values.scroll);
    if (!position || Number(position[1]) > 1_000_000 || Number(position[2]) > 1_000_000) throw new Error('Set --scroll as X,Y with non-negative pixel coordinates up to 1000000, for example 0,640.');
    if (selector) throw new Error('Use --scroll only for a viewport capture; --selector scrolls the target into view automatically.');
    scroll = { x: Number(position[1]), y: Number(position[2]) };
  }
  const storageState = values['storage-state'] ? resolve(pathBase, values['storage-state']) : null;
  if (storageState && !existsSync(storageState)) throw new Error(`Storage state file not found: ${values['storage-state']}`);
  return { url: url.href, output: resolve(output), width, height, selector, waitFor, mask, scroll, storageState, browser, timeout, label };
}

function loadProjectPlaywright() {
  const requireFromProject = createRequire(resolve(process.cwd(), 'package.json'));
  for (const packageName of ['playwright', 'playwright-core']) {
    try {
      const playwright = requireFromProject(packageName);
      if (playwright?.chromium?.launch) return playwright;
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
    }
  }
  throw new Error('Install Playwright in this project first: npm install --save-dev playwright');
}

async function captureScreenshot(options) {
  const captures = Array.isArray(options) ? options : [options];
  const playwright = loadProjectPlaywright();
  const browsers = new Map();
  try {
    for (const options of captures) {
      let browser = browsers.get(options.browser);
      if (!browser) {
        try {
          browser = await playwright.chromium.launch({
            headless: true,
            ...(options.browser === 'chrome' ? { channel: 'chrome' } : {}),
          });
        } catch (error) {
          const installHint = options.browser === 'chrome'
            ? 'Install Google Chrome or run with --browser chromium.'
            : 'Install the Playwright browser with `npx playwright install chromium`, or run with --browser chrome if Google Chrome is installed.';
          throw new Error(`Could not launch ${options.browser}. ${installHint}\n${error.message}`);
        }
        browsers.set(options.browser, browser);
      }
      const context = await browser.newContext({
        viewport: { width: options.width, height: options.height },
        ...(options.storageState ? { storageState: options.storageState } : {}),
      });
      try {
        await captureOne(context, options);
      } finally {
        await context.close();
      }
    }
  } finally {
    await Promise.all([...browsers.values()].map(browser => browser.close()));
  }
}

async function captureOne(context, options) {
  const page = await context.newPage();
  try {
    await page.goto(options.url, { waitUntil: 'domcontentloaded', timeout: options.timeout });
  } catch (error) {
    const networkError = /net::(?:ERR_)?([A-Z_]+)/.exec(error.message)?.[1]?.toLowerCase().replaceAll('_', ' ');
    const reason = error.name === 'TimeoutError' ? `timed out after ${options.timeout} ms`
      : error.cause?.code || networkError || 'navigation failed';
    throw new Error(`Could not open preview ${displayPreviewAddress(options.url)} (${reason}). Check the preview URL and server, or increase --timeout.`);
  }
  if (options.waitFor) {
    try {
      await page.locator(options.waitFor).waitFor({ state: 'visible', timeout: options.timeout });
    } catch (error) {
      const reason = error.name === 'TimeoutError' ? `was not visible within ${options.timeout} ms` : 'could not be used';
      throw new Error(`The --wait-for selector “${options.waitFor}” ${reason}. Check the CSS selector or increase --timeout.`);
    }
  }
  if (options.scroll) {
    await page.evaluate(({ x, y }) => new Promise(resolve => {
      window.scrollTo({ left: x, top: y, behavior: 'instant' });
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }), options.scroll);
  }
  const screenshotOptions = { type: 'png', animations: 'disabled', timeout: options.timeout };
  if (options.mask) {
    const mask = page.locator(options.mask);
    if (await mask.count() === 0) {
      throw new Error(`The --mask selector “${terminalText(options.mask)}” matched no elements. Check the CSS selector or use --mask only when the target is present.`);
    }
    screenshotOptions.mask = [mask];
    screenshotOptions.maskColor = '#ff00ff';
  }
  let screenshot;
  if (options.selector) {
    const target = page.locator(options.selector);
    const matches = await target.count();
    if (matches !== 1) throw new Error(`The --selector must match exactly one element; it matched ${matches}. Use a more specific CSS selector.`);
    screenshot = await target.screenshot(screenshotOptions);
  } else {
    screenshot = await page.screenshot(screenshotOptions);
  }
  if (screenshot.length > 3 * 1024 * 1024) throw new Error('The screenshot exceeds 3 MB. Capture a smaller area with --selector or reduce --viewport.');
  mkdirSync(dirname(options.output), { recursive: true });
  writeFileSync(options.output, screenshot);
  const captureTarget = options.selector ? `element “${terminalText(options.selector)}”`
    : options.scroll ? `viewport at scroll ${options.scroll.x},${options.scroll.y}` : 'viewport';
  console.log(`Captured ${options.label ? `${terminalText(options.label)}: ` : ''}${captureTarget} to ${terminalText(options.output)} (${options.width}×${options.height}).`);
}

function parseAdd(values) {
  const checkResult = parseCheckResult(values);
  const summary = values.summary?.trim();
  if (!summary) throw new Error('Provide a summary with --summary.');
  if (summary.length > 500) throw new Error('Keep the summary under 500 characters.');
  if (values.details !== undefined && values['details-file'] !== undefined) throw new Error('Use either --details or --details-file, not both.');
  const providedDetails = values['details-file'] ? readFileSync(values['details-file'], 'utf8').trim() : values.details?.trim() || '';
  const explicitPreviewStartCommand = parsePreviewStartCommand(values['preview-start-command']);
  const previewStartCommand = explicitPreviewStartCommand ?? extractPreviewStartCommand(providedDetails) ?? '';
  const details = removePreviewStartCommand(providedDetails);
  if (values['details-file'] && !providedDetails) throw new Error('The details file is empty.');
  if (details.length > 1000) throw new Error('Keep details under 1,000 characters.');
  const url = URL.parse(values.url ?? '');
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Provide an absolute HTTP or HTTPS test URL with --url.');
  }
  if (url.username || url.password) throw new Error('Remove embedded username or password from the test URL.');
  const commit = values.commit?.trim() || null;
  const providedCommitUrl = values['commit-url']?.trim() || '';
  if (providedCommitUrl && !commit) throw new Error('Provide --commit when using --commit-url.');
  const parsedProvidedCommitUrl = URL.parse(providedCommitUrl);
  if (providedCommitUrl && (!parsedProvidedCommitUrl || !['http:', 'https:'].includes(parsedProvidedCommitUrl.protocol))) {
    throw new Error('Provide an absolute HTTP or HTTPS commit URL with --commit-url.');
  }
  if (parsedProvidedCommitUrl?.username || parsedProvidedCommitUrl?.password) throw new Error('Remove embedded username or password from the commit URL.');
  const commitUrl = parsedProvidedCommitUrl?.href || inferCommitUrl(commit);
  if (values['visuals-file'] && (values.image || values['before-image'])) throw new Error('Use either --visuals-file or --image/--before-image, not both.');
  if (values['visuals-file']) {
    const manifestPath = resolve(values['visuals-file']);
    if (statSync(manifestPath).size > 64 * 1024) throw new Error('Keep the visuals manifest under 64 KB.');
    let manifest;
    try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); }
    catch { throw new Error('The visuals manifest must contain valid JSON.'); }
    const captures = manifest?.captures;
    if (!Array.isArray(captures) || captures.length < 1 || captures.length > 4) throw new Error('The visuals manifest must contain 1 to 4 captures.');
    const labels = new Set();
    const visualWarnings = [];
    const visuals = captures.map((capture, index) => {
      const label = typeof capture?.label === 'string' ? capture.label.trim() : '';
      if (!label || label.length > 80) throw new Error('Give every capture a label of 1 to 80 characters.');
      const key = label.toLocaleLowerCase();
      if (labels.has(key)) throw new Error('Capture labels must be unique.');
      labels.add(key);
      if (typeof capture.before !== 'string' || typeof capture.after !== 'string' || !capture.before.trim() || !capture.after.trim()) {
        throw new Error(`Capture “${label}” must provide before and after image paths.`);
      }
      const beforeImage = readImage(resolve(dirname(manifestPath), capture.before));
      const afterImage = readImage(resolve(dirname(manifestPath), capture.after));
      visualWarnings.push(...screenshotPairWarnings(label, beforeImage, afterImage));
      return { label, beforeImageMime: beforeImage.mime, beforeImageData: beforeImage.data, imageMime: afterImage.mime, imageData: afterImage.data };
    });
    return {
      id: randomUUID(), summary, url: url.href, details, previewStartCommand, commit, commitUrl,
      imageLabel: visuals[0].label, imageMime: visuals[0].imageMime, imageData: visuals[0].imageData,
      beforeImageMime: visuals[0].beforeImageMime, beforeImageData: visuals[0].beforeImageData,
      additionalVisuals: visuals.slice(1), visualWarnings, gitContext: null, checksStatus: checkResult.status || '', checks: checkResult.checks,
    };
  }
  if (values['before-image'] && !values.image) throw new Error('Provide --image with --before-image to complete the visual comparison.');
  const image = readImage(values.image);
  const beforeImage = readImage(values['before-image']);
  const visualWarnings = screenshotPairWarnings('Before / after', beforeImage, image);
  return {
    id: randomUUID(), summary, url: url.href, details, previewStartCommand, commit, commitUrl, imageLabel: 'Before / after',
    imageMime: image.mime, imageData: image.data, beforeImageMime: beforeImage.mime, beforeImageData: beforeImage.data,
    additionalVisuals: [], visualWarnings, gitContext: null, checksStatus: checkResult.status || '', checks: checkResult.checks,
  };
}

function inferCommitUrl(commit) {
  if (!commit || !/^[\da-f]{7,40}$/i.test(commit)) return '';
  const result = spawnSync('git', ['config', '--get', 'remote.origin.url'], {
    cwd: process.cwd(), encoding: 'utf8', windowsHide: true, timeout: 3000,
  });
  if (result.error || result.status !== 0) return '';
  const remote = result.stdout.trim();
  let remoteUrl;
  if (/^[^/@:\s]+@[^/:\s]+:.+/.test(remote)) {
    const [, host, path] = remote.match(/^[^/@:\s]+@([^/:\s]+):(.+)$/) || [];
    if (!host || !path) return '';
    remoteUrl = URL.parse(`https://${host}/${path}`);
  } else {
    remoteUrl = URL.parse(remote);
  }
  if (!remoteUrl || !['https:', 'http:', 'ssh:'].includes(remoteUrl.protocol)) return '';
  const host = remoteUrl.hostname.toLowerCase();
  const provider = host === 'github.com' ? 'github' : host === 'gitlab.com' ? 'gitlab' : host === 'bitbucket.org' ? 'bitbucket' : '';
  if (!provider) return '';
  const repositoryPath = remoteUrl.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  if (repositoryPath.split('/').filter(Boolean).length < 2) return '';
  const base = `https://${host}/${repositoryPath}`;
  const route = provider === 'github' ? 'commit' : provider === 'gitlab' ? '-/commit' : 'commits';
  return `${base}/${route}/${encodeURIComponent(commit)}`;
}

function collectGitContext() {
  const run = (args, cwd = process.cwd()) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, timeout: 3000, maxBuffer: 1024 * 1024 });
    return result.error || result.status !== 0 ? null : result.stdout.replace(/[\r\n]+$/, '');
  };
  const root = run(['rev-parse', '--show-toplevel']);
  const head = root ? run(['rev-parse', '--short=12', 'HEAD'], root) : null;
  if (!root || !head) return null;
  const branch = run(['branch', '--show-current'], root)?.trim() || '(detached HEAD)';
  const defaultRemoteHead = run(['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'], root);
  const upstream = run(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}'], root);
  const baseCandidates = [
    defaultRemoteHead,
    'refs/remotes/origin/main', 'refs/remotes/origin/master', 'refs/remotes/origin/trunk', 'refs/remotes/origin/develop',
    'main', 'master', 'trunk', 'develop',
    upstream,
  ].filter(Boolean);
  const seenBases = new Set();
  let baseCommit = null;
  for (const candidate of baseCandidates) {
    if (seenBases.has(candidate)) continue;
    seenBases.add(candidate);
    baseCommit = run(['merge-base', 'HEAD', candidate], root);
    if (baseCommit) break;
  }
  // Without a known branch base, retain the previous worktree-only behavior and say so in the details.
  const comparisonBase = baseCommit || run(['rev-parse', 'HEAD'], root);
  if (!comparisonBase) return null;
  const headCommit = run(['rev-parse', 'HEAD'], root);
  if (!headCommit) return null;
  const rawStatus = run(['status', '--porcelain=v1', '--untracked-files=all'], root) || '';
  const rawStats = run(['diff', '--numstat', comparisonBase, '--'], root) || '';
  const statusByPath = new Map();
  const isInboxPath = path => path === '.ai-qa-inbox' || path.startsWith('.ai-qa-inbox/');
  const committedChanges = run(['diff', '--name-status', '-z', '--find-renames', comparisonBase, '--'], root) || '';
  const changeTokens = committedChanges.split('\0');
  for (let index = 0; index < changeTokens.length;) {
    const status = changeTokens[index++];
    if (!status) continue;
    const path = changeTokens[index++];
    if (!path) continue;
    if (/^[RC]/.test(status)) index++;
    const changedPath = /^[RC]/.test(status) ? changeTokens[index - 1] : path;
    if (!isInboxPath(changedPath)) statusByPath.set(changedPath, status[0]);
  }
  for (const line of rawStatus.split('\n').map(value => value.trimEnd()).filter(Boolean)) {
    const code = line.slice(0, 2).trim() || '??';
    let path = line.slice(3);
    if (path.includes(' -> ')) path = path.slice(path.lastIndexOf(' -> ') + 4);
    if (!isInboxPath(path)) statusByPath.set(path, code);
  }
  let additions = 0;
  let deletions = 0;
  for (const line of rawStats.split('\n').map(value => value.trimEnd()).filter(Boolean)) {
    const [added, removed, path] = line.split('\t');
    if (isInboxPath(path || '')) continue;
    if (/^\d+$/.test(added)) additions += Number(added);
    if (/^\d+$/.test(removed)) deletions += Number(removed);
  }
  const files = [...statusByPath].slice(0, 50).map(([path, status]) => ({ path: path.slice(0, 240), status }));
  return {
    branch: branch.slice(0, 240),
    base: baseCommit ? run(['rev-parse', '--short=12', baseCommit], root) : '',
    head,
    compare_url: baseCommit && baseCommit !== headCommit ? inferCompareUrl(baseCommit, headCommit, root) : '',
    files,
    additions,
    deletions,
    truncated: statusByPath.size > files.length,
  };
}

function inferCompareUrl(baseCommit, headCommit, cwd = process.cwd()) {
  if (!/^[\da-f]{7,40}$/i.test(baseCommit) || !/^[\da-f]{7,40}$/i.test(headCommit)) return '';
  const result = spawnSync('git', ['config', '--get', 'remote.origin.url'], {
    cwd, encoding: 'utf8', windowsHide: true, timeout: 3000,
  });
  if (result.error || result.status !== 0) return '';
  const remote = result.stdout.trim();
  let remoteUrl;
  if (/^[^/@:\s]+@[^/:\s]+:.+/.test(remote)) {
    const [, host, path] = remote.match(/^[^/@:\s]+@([^/:\s]+):(.+)$/) || [];
    if (!host || !path) return '';
    remoteUrl = URL.parse(`https://${host}/${path}`);
  } else {
    remoteUrl = URL.parse(remote);
  }
  if (!remoteUrl || remoteUrl.port) return '';
  if (!['https:', 'http:', 'ssh:'].includes(remoteUrl.protocol)) return '';
  if (remoteUrl.protocol !== 'ssh:' && (remoteUrl.username || remoteUrl.password)) return '';
  const repositoryPath = remoteUrl.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  const segments = repositoryPath.split('/').filter(Boolean);
  if (segments.length < 2) return '';
  const safePath = segments.map(segment => encodeURIComponent(segment)).join('/');
  const host = remoteUrl.hostname.toLowerCase();
  const base = `https://${host}/${safePath}`;
  const from = encodeURIComponent(baseCommit);
  const to = encodeURIComponent(headCommit);
  if (host === 'github.com') return `${base}/compare/${from}...${to}`;
  if (host === 'gitlab.com') return `${base}/-/compare/${from}...${to}`;
  if (host === 'bitbucket.org') return `${base}/branches/compare/${from}..${to}#diff`;
  return '';
}

function parseGitContext(value) {
  if (!value) return null;
  try {
    const context = JSON.parse(value);
    if (!context || typeof context !== 'object' || !Array.isArray(context.files)) return null;
    const compareUrl = typeof context.compare_url === 'string' ? URL.parse(context.compare_url) : null;
    const host = compareUrl?.hostname;
    const validHost = ['github.com', 'gitlab.com', 'bitbucket.org'].includes(host);
    const validPath = host === 'github.com'
      ? /^\/[A-Za-z0-9_.%-]+\/[A-Za-z0-9_.%-]+\/compare\/[\da-f%]+\.\.\.[\da-f%]+$/i.test(compareUrl.pathname)
      : host === 'gitlab.com'
        ? /^\/(?:[A-Za-z0-9_.%-]+\/){2,}-\/compare\/[\da-f%]+\.\.\.[\da-f%]+$/i.test(compareUrl.pathname)
        : host === 'bitbucket.org'
          ? /^\/[A-Za-z0-9_.%-]+\/[A-Za-z0-9_.%-]+\/branches\/compare\/[\da-f%]+\.\.[\da-f%]+$/i.test(compareUrl.pathname)
          : false;
    const validTail = !compareUrl?.search && (host === 'bitbucket.org' ? compareUrl?.hash === '#diff' : !compareUrl?.hash);
    const safeCompareUrl = compareUrl?.protocol === 'https:' && validHost
      && !compareUrl.username && !compareUrl.password && !compareUrl.port && validPath && validTail
      ? compareUrl.href : '';
    return { ...context, compare_url: safeCompareUrl };
  } catch { return null; }
}

function readImage(path) {
  if (!path) return { mime: '', data: null, dimensions: null };
  if (statSync(path).size > 3 * 1024 * 1024) throw new Error('Keep each screenshot under 3 MB.');
  const data = readFileSync(path);
  const mime = getImageMime(data);
  if (!mime) throw new Error('Use PNG, JPEG, or WebP screenshots.');
  return { mime, data, dimensions: getImageDimensions(data, mime) };
}

function getImageMime(data) {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255) return 'image/jpeg';
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}

function getImageDimensions(data, mime) {
  if (mime === 'image/png' && data.length >= 24) {
    const width = data.readUInt32BE(16);
    const height = data.readUInt32BE(20);
    return width && height ? { width, height } : null;
  }
  if (mime === 'image/webp' && data.length >= 25) {
    const chunk = data.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && data.length >= 30) {
      const width = 1 + data.readUIntLE(24, 3);
      const height = 1 + data.readUIntLE(27, 3);
      return { width, height };
    }
    if (chunk === 'VP8L' && data[20] === 0x2f && data.length >= 25) {
      const width = 1 + data[21] + ((data[22] & 0x3f) << 8);
      const height = 1 + ((data[22] >> 6) | (data[23] << 2) | ((data[24] & 0x0f) << 10));
      return { width, height };
    }
    if (chunk === 'VP8 ' && data.length >= 30 && data[23] === 0x9d && data[24] === 0x01 && data[25] === 0x2a) {
      const width = data.readUInt16LE(26) & 0x3fff;
      const height = data.readUInt16LE(28) & 0x3fff;
      return width && height ? { width, height } : null;
    }
    return null;
  }
  if (mime === 'image/jpeg' && data.length >= 4) {
    const frameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let offset = 2;
    while (offset + 3 < data.length) {
      if (data[offset] !== 0xff) { offset++; continue; }
      while (data[offset] === 0xff) offset++;
      const marker = data[offset++];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) continue;
      if (offset + 2 > data.length) return null;
      const segmentLength = data.readUInt16BE(offset);
      if (segmentLength < 2 || offset + segmentLength > data.length) return null;
      if (frameMarkers.has(marker) && segmentLength >= 7) {
        const height = data.readUInt16BE(offset + 3);
        const width = data.readUInt16BE(offset + 5);
        return width && height ? { width, height } : null;
      }
      offset += segmentLength;
    }
  }
  return null;
}

function screenshotPairWarnings(label, beforeImage, afterImage) {
  const warnings = [];
  const before = beforeImage.dimensions;
  const after = afterImage.dimensions;
  if (before && after && (before.width !== after.width || before.height !== after.height)) {
    warnings.push({
      code: 'visual_dimensions_differ',
      message: `Screenshot dimensions differ: ${label}: before ${before.width} × ${before.height}, after ${after.width} × ${after.height}. Capture the same route, viewport, and scroll position for a clearer comparison.`,
    });
  }
  if (beforeImage.data && afterImage.data && beforeImage.data.equals(afterImage.data)) {
    warnings.push({
      code: 'visual_images_identical',
      message: `Before and after screenshot files are byte-identical for ${terminalText(label)}.`,
      remediation: 'Confirm Before was captured before editing. If no reliable baseline is available, attach only the final screenshot.',
    });
  }
  return warnings;
}

const skillAgentDirectories = {
  agents: '.agents/skills',
  codex: '.agents/skills',
  gemini: '.agents/skills',
  antigravity: '.agents/skills',
  roo: '.roo/skills',
  devin: '.devin/skills',
  opencode: '.opencode/skills',
  claude: '.claude/skills',
  copilot: '.github/skills',
  cursor: '.cursor/skills',
  cline: '.cline/skills',
};

const installedSkillDirectories = [
  ['Agent Skill', '.agents/skills', 'agents'],
  ['Roo Code skill', '.roo/skills', 'roo'],
  ['Devin Desktop skill', '.devin/skills', 'devin'],
  ['OpenCode skill', '.opencode/skills', 'opencode'],
  ['Claude Code skill', '.claude/skills', 'claude'],
  ['GitHub Copilot skill', '.github/skills', 'copilot'],
  ['Cursor skill', '.cursor/skills', 'cursor'],
  ['Cline skill', '.cline/skills', 'cline'],
];

function initializeProject({ updateSkill = false, updateAllSkills = false, agent = 'agents' } = {}) {
  const skillDirectory = skillAgentDirectories[agent];
  if (!skillDirectory) throw new Error(`Unknown skill target “${agent}”. Choose agents, codex, gemini, antigravity, roo, devin, opencode, claude, copilot, cursor, or cline.`);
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

  const allSkillPaths = updateAllSkills
    ? [...new Set(installedSkillDirectories.map(([, directory]) => `${directory}/ai-qa-inbox/SKILL.md`).filter(path => existsSync(path)))]
    : [];
  const skillPaths = updateAllSkills
    ? allSkillPaths.length ? allSkillPaths : [`${skillAgentDirectories.agents}/ai-qa-inbox/SKILL.md`]
    : [`${skillDirectory}/ai-qa-inbox/SKILL.md`];
  const bundledSkillPath = new URL('./skills/ai-qa-inbox/SKILL.md', import.meta.url);
  for (const skillPath of skillPaths) {
    const skillAlreadyPresent = existsSync(skillPath);
    if (!skillAlreadyPresent || updateSkill || updateAllSkills) {
      mkdirSync(dirname(skillPath), { recursive: true });
      copyFileSync(bundledSkillPath, skillPath);
    }
    const agentLabel = { codex: 'Codex', gemini: 'Gemini CLI', antigravity: 'Google Antigravity', roo: 'Roo Code', devin: 'Devin Desktop', opencode: 'OpenCode', claude: 'Claude Code', copilot: 'GitHub Copilot', cursor: 'Cursor', cline: 'Cline' }[agent];
    const action = skillAlreadyPresent ? updateSkill || updateAllSkills ? 'Updated' : 'Kept existing' : 'Installed';
    console.log(`- ${action} agent skill${updateAllSkills ? '' : agentLabel ? ` for ${agentLabel}` : ''} at ${skillPath}.`);
  }

  console.log('Initialized AI QA Inbox.');
  console.log(`- ${alreadyIgnored ? 'Already ignored' : 'Added'} .ai-qa-inbox/ in .gitignore.`);
  if (updateAllSkills) console.log(`- Refreshed ${skillPaths.length} recognized skill ${skillPaths.length === 1 ? 'copy' : 'copies'}; local customizations in these files were replaced.`);
  console.log('- Queue database: .ai-qa-inbox/queue.sqlite');
}

async function diagnoseProject(serverUrl = null, checkPreviews = false, asJson = false) {
  const failures = [];
  const warnings = [];
  const checks = [];
  if (!asJson) console.log(`AI QA Inbox doctor · ${version}`);
  const report = (state, message, code, remediation) => {
    message = terminalText(message);
    if (!code) throw new Error('Doctor check is missing a stable code.');
    const check = { status: state.toLowerCase(), code, message };
    if (remediation) check.remediation = remediation;
    checks.push(check);
    if (!asJson) console.log(`  ${state} ${message}`);
    if (state === 'FAIL') failures.push(message);
    if (state === 'WARN') warnings.push(message);
  };
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major > 22 || (major === 22 && minor >= 13)) report('PASS', `Node.js ${process.versions.node}`, 'runtime.node_supported');
  else report('FAIL', `Node.js ${process.versions.node}; install 22.13 or newer.`, 'runtime.node_unsupported', 'Install Node.js 22.13 or newer.');

  try {
    await import('node:sqlite');
    report('PASS', 'Built-in SQLite module is available.', 'runtime.sqlite_available');
  } catch {
    report('FAIL', 'Built-in SQLite is unavailable; use Node.js 22.13 or newer.', 'runtime.sqlite_unavailable', 'Install Node.js 22.13 or newer.');
  }

  let ignoreContent = '';
  try {
    ignoreContent = readFileSync('.gitignore', 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') report('FAIL', `Could not read .gitignore: ${error.message}`, 'gitignore.unreadable', 'Check that .gitignore can be read from the project root.');
  }
  const ignoreLines = ignoreContent.split(/\r?\n/).map(line => line.trim());
  if (ignoreLines.some(line => ['.ai-qa-inbox', '.ai-qa-inbox/', '/.ai-qa-inbox/'].includes(line))) {
    report('PASS', '.ai-qa-inbox/ is ignored by Git.', 'gitignore.queue_ignored');
  } else {
    report('WARN', 'The local queue is not ignored by Git; run `npx ai-qa-inbox init`.', 'gitignore.queue_not_ignored', 'Run `npx ai-qa-inbox init`.');
  }

  const installedSkills = installedSkillDirectories
    .map(([label, directory, agent]) => [label, directory, agent, `${directory}/ai-qa-inbox/SKILL.md`])
    .filter(([, , , path]) => existsSync(path));
  if (!installedSkills.length) {
    report('WARN', 'The Agent Skill is not installed; run `npx ai-qa-inbox init`.', 'agent.skill_missing', 'Run `npx ai-qa-inbox init`, then start a new agent session so it can discover the skill.');
  } else {
    const bundledSkill = readFileSync(new URL('./skills/ai-qa-inbox/SKILL.md', import.meta.url), 'utf8');
    for (const [agentName, , agent, skillPath] of installedSkills) {
      try {
        const installedSkill = readFileSync(skillPath, 'utf8');
        if (installedSkill === bundledSkill) report('PASS', `The installed ${agentName} matches this package (${skillPath}).`, 'agent.skill_current');
        else report('WARN', `The installed ${agentName} differs (${skillPath}); review it, update this copy, or refresh every recognized copy with npx ai-qa-inbox init --update-all-skills.`, 'agent.skill_outdated', `Review local customizations first, then run npx ai-qa-inbox init --update-all-skills to refresh all recognized copies, or npx ai-qa-inbox init --agent ${agent} --update-skill for this copy.`);
      } catch (error) {
        report('FAIL', `Could not read the ${agentName} skill at ${skillPath}: ${error.message}`, 'agent.skill_unreadable', `Check that ${skillPath} can be read from the project root.`);
      }
    }
  }

  try {
    const playwright = loadProjectPlaywright();
    const chromiumPath = playwright.chromium.executablePath();
    if (existsSync(chromiumPath)) report('PASS', 'Playwright and its Chromium browser executable are installed for screenshot capture.', 'capture.ready');
    else report('INFO', 'Playwright is installed, but its Chromium browser is missing; run `npx playwright install chromium` or use `--browser chrome` if Google Chrome is installed.', 'capture.chromium_missing', 'Run `npx playwright install chromium`, or use `capture --browser chrome` if Google Chrome is installed.');
  } catch (error) {
    if (error.message.startsWith('Install Playwright in this project first:')) {
      report('INFO', 'Optional screenshot capture is not set up; install with `npm install --save-dev playwright`.', 'capture.playwright_not_installed', 'If you want screenshot capture, run `npm install --save-dev playwright` and `npx playwright install chromium`.');
    } else {
      report('WARN', `Playwright could not be loaded for screenshot capture: ${error.message}`, 'capture.playwright_load_failed', 'Check the Playwright installation in this project, or use `capture --browser chrome` with installed Google Chrome.');
    }
  }

  const databasePath = '.ai-qa-inbox/queue.sqlite';
  if (!existsSync(databasePath)) {
    report('INFO', 'The queue database will be created when you run `add`, `progress`, or `serve`.', 'queue.not_created');
  } else {
    let db;
    try {
      const { DatabaseSync } = await import('node:sqlite');
      db = new DatabaseSync(resolve(databasePath), { readOnly: true });
      const result = db.prepare('PRAGMA quick_check').get();
      const integrity = result && Object.values(result)[0];
      if (integrity !== 'ok') report('FAIL', `Queue database check failed: ${integrity || 'no result'}.`, 'queue.integrity_failed', 'Back up `.ai-qa-inbox/queue.sqlite` before attempting database recovery.');
      else {
        const { count } = db.prepare('SELECT count(*) AS count FROM entries').get();
        report('PASS', `Queue database is healthy (${count} ${count === 1 ? 'entry' : 'entries'}).`, 'queue.healthy');
      }
    } catch (error) {
      report('FAIL', `Could not read the queue database: ${error.message}`, 'queue.unreadable', 'Back up `.ai-qa-inbox/queue.sqlite` before attempting database recovery.');
    } finally {
      db?.close();
    }
  }

  if (serverUrl) await diagnoseLocalServer(serverUrl, report);
  if (checkPreviews) await diagnoseQueuedPreviews(report);

  if (failures.length) process.exitCode = 1;
  if (asJson) {
    const summary = Object.fromEntries(['pass', 'info', 'warn', 'fail'].map(status => [
      status,
      checks.filter(check => check.status === status).length,
    ]));
    const status = failures.length ? 'fail' : warnings.length ? 'warning' : 'pass';
    console.log(JSON.stringify({ version, status, summary, checks }));
  } else if (failures.length) {
    console.log(`${failures.length} check${failures.length === 1 ? '' : 's'} failed.`);
  } else if (warnings.length) {
    console.log(`${warnings.length} warning${warnings.length === 1 ? '' : 's'} found; review the setup before relying on it.`);
  } else {
    console.log('All checks passed.');
  }
}

async function diagnoseQueuedPreviews(report) {
  const databasePath = '.ai-qa-inbox/queue.sqlite';
  if (!existsSync(databasePath)) {
    report('INFO', 'No queue database exists, so there are no pending local previews to check.', 'previews.queue_missing');
    return;
  }
  let entries;
  let db;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    db = new DatabaseSync(resolve(databasePath), { readOnly: true });
    entries = db.prepare('SELECT summary, url FROM entries WHERE reviewed = 0 ORDER BY rowid DESC').all();
  } catch (error) {
    report('FAIL', `Could not read pending previews: ${error.message}`, 'previews.queue_unreadable', 'Check that `.ai-qa-inbox/queue.sqlite` can be read from the project root.');
    return;
  } finally {
    db?.close();
  }

  const previews = new Map();
  for (const entry of entries) {
    if (!isLocalPreview(entry.url)) continue;
    const matching = previews.get(entry.url) || [];
    matching.push(entry.summary);
    previews.set(entry.url, matching);
  }
  if (!previews.size) {
    report('INFO', 'No pending local preview URLs to check. External links were skipped.', 'previews.none_local');
    return;
  }

  const checks = [...previews.entries()];
  for (let index = 0; index < checks.length; index += 4) {
    const results = await Promise.all(checks.slice(index, index + 4).map(async ([url, summaries]) => ({
      url,
      summaries,
      check: await checkLocalPreview(url),
    })));
    for (const { url, summaries, check } of results) {
      const sample = summaries.slice(0, 3).map(summary => terminalText(summary).slice(0, 80)).join('; ');
      const remainder = summaries.length > 3 ? `; and ${summaries.length - 3} more` : '';
      report(check.severity, `Local preview ${displayPreviewAddress(url)} for ${sample}${remainder}: ${check.message}`, check.code, check.remediation);
    }
  }
}

function displayPreviewAddress(value) {
  const url = new URL(value);
  return `${url.origin}${url.pathname}`;
}

async function diagnoseLocalServer(url, report) {
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8_000) });
    const runningVersion = response.headers.get('x-ai-qa-inbox-version');
    const isDashboard = response.headers.get('content-type')?.includes('text/html');
    await response.body?.cancel();
    if (response.status !== 200 || !isDashboard) {
      report('FAIL', `The local server returned HTTP ${response.status} instead of the Inbox dashboard.`, 'inbox.invalid_response', 'Open the Inbox root URL and restart the intended local Inbox server if this is another app.');
    } else if (!runningVersion) {
      report('FAIL', 'This server does not report its AI QA Inbox version; it may be an older build. Restart it with `npx ai-qa-inbox serve` to load the installed package.', 'inbox.version_missing', 'Restart it with `npx ai-qa-inbox serve` to load the installed package.');
    } else if (runningVersion !== version) {
      report('FAIL', 'This server runs AI QA Inbox ' + runningVersion + ', while this CLI is ' + version + '. Restart it with `npx ai-qa-inbox serve` to load the installed package.', 'inbox.version_mismatch', 'Restart it with `npx ai-qa-inbox serve` to load the installed package.');
    } else {
      report('PASS', `Local inbox server is running version ${runningVersion}.`, 'inbox.version_current');
    }
  } catch (error) {
    report('FAIL', `Could not reach the local inbox server (${error.message}); check that serve is running and the URL is correct.`, 'inbox.unreachable', 'Start the Inbox with `npx ai-qa-inbox serve` and check that `--url` is its printed root address.');
  }
}

async function checkLocalPreview(value) {
  const url = new URL(value);
  if (['0.0.0.0', '[::]'].includes(url.hostname.toLowerCase())) {
    return { severity: 'FAIL', code: 'preview.wildcard_bind', message: 'Preview URL uses a wildcard bind address. Use localhost or a reachable hostname instead.', remediation: 'Change the preview URL to localhost, 127.0.0.1, [::1], or a hostname the reviewer can open.' };
  }
  if (!isLocalPreview(url)) return { severity: 'PASS', code: 'preview.external_skipped', message: 'external preview was not checked.' };
  try {
    let response = await fetch(url, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(1_500),
    });
    if ([405, 501].includes(response.status)) {
      await response.body?.cancel();
      response = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-0', Accept: 'text/html' },
        redirect: 'manual',
        signal: AbortSignal.timeout(1_500),
      });
    }
    const status = response.status;
    await response.body?.cancel();
    if ([401, 403, 405, 501].includes(status)) {
      const authenticationRequired = status === 401 || status === 403;
      return {
        severity: 'WARN',
        code: authenticationRequired ? 'preview.authentication_required' : 'preview.head_unsupported',
        message: `Local preview returned HTTP ${status}; confirm it opens for the reviewer.`,
        remediation: authenticationRequired
          ? 'Open the preview in the browser with the reviewer’s expected sign-in state and confirm the page loads.'
          : 'Open the preview in the reviewer’s browser and confirm the page loads; this server rejected both lightweight health-check methods.',
      };
    }
    if (status >= 400) return { severity: 'FAIL', code: 'preview.http_error', message: `Local preview returned HTTP ${status}. Check the route before handing it to QA.`, remediation: 'Start the app server, correct the preview route, and verify that it returns a successful response.' };
    if (status >= 300) return { severity: 'WARN', code: 'preview.redirect', message: 'Local preview redirected. Confirm the final page opens for the reviewer.', remediation: 'Open the final redirected URL in the reviewer’s browser and update the handoff URL if needed.' };
    return { severity: 'PASS', code: 'preview.reachable', message: 'responded successfully.' };
  } catch (error) {
    const reason = error.name === 'TimeoutError' ? 'request timed out' : error.cause?.code || 'connection failed';
    return { severity: 'FAIL', code: 'preview.unreachable', message: `Local preview could not be reached (${reason}). Start its server and verify the URL. If it moved to another port, run \`ai-qa-inbox update --commit <sha> --url <url>\` or edit the Preview URL in the Inbox.`, remediation: 'Start the app server and verify the URL. If it moved to another port, run `ai-qa-inbox update --commit <sha> --url <url>` or edit the Preview URL in the Inbox.' };
  }
}

async function mapConcurrent(items, limit, handler) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await handler(items[index], index);
    }
  }));
  return results;
}

function isLocalPreview(value) {
  try {
    const url = value instanceof URL ? value : new URL(value);
    return ['http:', 'https:'].includes(url.protocol)
      && ['127.0.0.1', 'localhost', '[::1]', '0.0.0.0', '[::]'].includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function clearReviewed(db, dryRun = false) {
  if (dryRun) return db.prepare('SELECT count(*) AS count FROM entries WHERE reviewed = 1').get().count;
  return transaction(db, () => {
    db.prepare('DELETE FROM entry_visuals WHERE entry_id IN (SELECT id FROM entries WHERE reviewed = 1)').run();
    return db.prepare('DELETE FROM entries WHERE reviewed = 1').run().changes;
  });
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

function parseDoctorUrl(value) {
  let url;
  try { url = new URL(value); }
  catch { throw new Error('Provide a local inbox URL such as http://127.0.0.1:4317/.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname.toLowerCase())
    || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('The doctor URL must be the root of a local inbox on 127.0.0.1, localhost, or [::1].');
  }
  return url.href;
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

const demoPreviewHtml = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Northstar · sample profile</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f6f5;color:#14251e;font:16px/1.5 system-ui,sans-serif}main{max-width:760px;margin:9vh auto;padding:24px}
header{color:#587064;font-size:14px;letter-spacing:.08em;text-transform:uppercase}article{display:flex;align-items:center;gap:24px;margin-top:18px;padding:32px;background:white;border:1px solid #dfe7e2;border-radius:20px;box-shadow:0 12px 40px #17382710}
.avatar{display:grid;place-items:center;flex:0 0 84px;height:84px;border-radius:50%;background:#c9e8d8;color:#175439;font-size:27px;font-weight:700}h1{margin:0 0 4px;font-size:28px;line-height:1.15}p{margin:0;color:#586b61}.tag{display:inline-block;margin-top:14px;padding:5px 10px;border-radius:99px;background:#e8f4ec;color:#286043;font-size:13px}
button{margin-left:auto;align-self:center;border:0;border-radius:11px;background:#17644a;color:white;padding:13px 18px;font:inherit;font-weight:650}@media(max-width:520px){main{margin:5vh auto;padding:18px}article{align-items:flex-start;flex-wrap:wrap;padding:22px}.avatar{flex-basis:64px;height:64px}h1{font-size:23px}button{margin:0;width:100%}}
</style><main><header>Northstar · people</header><article><div class="avatar" aria-hidden="true">JM</div><div><h1>Jordan Morgan</h1><p>Product designer · Amsterdam</p><span class="tag">Available for projects</span></div><button type="button">View profile</button></article></main></html>`;
const demoBeforeImage = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#f1f3f2"/><rect x="90" y="86" width="460" height="226" rx="8" fill="#fff" stroke="#d7dfdb"/><circle cx="154" cy="150" r="32" fill="#c9e8d8"/><rect x="205" y="125" width="170" height="16" rx="4" fill="#283b32"/><rect x="205" y="153" width="125" height="10" rx="4" fill="#92a39a"/><rect x="125" y="207" width="110" height="34" rx="5" fill="#e6ece8"/><rect x="246" y="207" width="110" height="34" rx="5" fill="#e6ece8"/><rect x="407" y="126" width="105" height="36" rx="5" fill="#17644a"/><text x="128" y="285" fill="#73837a" font-family="Arial" font-size="14">Profile · before</text></svg>`);
const demoAfterImage = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#f1f3f2"/><rect x="72" y="70" width="496" height="260" rx="20" fill="#fff" stroke="#d7dfdb"/><circle cx="144" cy="144" r="42" fill="#c9e8d8"/><text x="144" y="153" text-anchor="middle" fill="#175439" font-family="Arial" font-size="24" font-weight="700">JM</text><text x="205" y="132" fill="#283b32" font-family="Arial" font-size="24" font-weight="700">Jordan Morgan</text><text x="205" y="160" fill="#73837a" font-family="Arial" font-size="15">Product designer · Amsterdam</text><rect x="205" y="180" width="150" height="27" rx="13" fill="#e8f4ec"/><text x="218" y="198" fill="#286043" font-family="Arial" font-size="12">Available for projects</text><rect x="205" y="237" width="150" height="42" rx="10" fill="#17644a"/><text x="280" y="263" text-anchor="middle" fill="#fff" font-family="Arial" font-size="15" font-weight="700">View profile</text><text x="110" y="306" fill="#73837a" font-family="Arial" font-size="14">Profile · after</text></svg>`);

function seedDemoEntry(db, origin) {
  db.prepare(`INSERT INTO entries
    (id, summary, url, details, image_mime, image_data, before_image_mime, before_image_data, image_label, created_at, checks_status, checks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(randomUUID(), 'Make the profile card clearer on mobile', `${origin}/demo-preview`,
      'Open the sample preview. Check that the name, availability, and main action are easy to scan at desktop and mobile widths.',
      'image/svg+xml', demoAfterImage, 'image/svg+xml', demoBeforeImage, 'Profile card · desktop', Date.now(), 'passed', 'Visual review sample · ready to inspect');
}

function runDatabaseMaintenance(action, label) {
  try {
    return action();
  } catch (error) {
    const sqliteCode = Number(error?.errcode) & 0xff;
    if (error?.code === 'ERR_SQLITE_ERROR' && (sqliteCode === 5 || sqliteCode === 6)) return undefined;
    console.error(terminalText(`Could not complete ${label}: ${error?.message || String(error)}`));
    return undefined;
  }
}

function registerGracefulShutdown(server, db, timers, runtime = process, closeResources = () => {}, afterClose = () => {}) {
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const timer of Array.isArray(timers) ? timers : [timers]) clearInterval(timer);
    closeResources();
    server.close(error => {
      db.close();
      afterClose();
      if (error) {
        console.error(terminalText(`Could not close the AI QA Inbox server cleanly: ${error.message}`));
        runtime.exitCode = 1;
      }
    });
    server.closeIdleConnections?.();
  };
  runtime.once('SIGINT', shutdown);
  runtime.once('SIGTERM', shutdown);
}

function serve(db, port, { fallback = false, DatabaseSync, queuePath = resolve('.ai-qa-inbox/queue.sqlite'), demoDirectory = null, projectName = basename(process.cwd()) || 'Project', demo = false } = {}) {
  let host = '';
  let origin = '';
  let activePort = port;
  const dashboardPath = new URL('./dashboard.html', import.meta.url);
  const escapeHtml = value => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  let dashboardMtime = -1;
  let dashboardState;
  const inboxEventClients = new Set();
  const eventDb = new DatabaseSync(queuePath, { readOnly: true });
  eventDb.exec('PRAGMA busy_timeout = 5000');
  let observedDataVersion = eventDb.prepare('PRAGMA data_version').get().data_version;
  const broadcastInboxChange = () => {
    for (const client of inboxEventClients) {
      if (client.destroyed) inboxEventClients.delete(client);
      else client.write('event: inbox-change\ndata: {}\n\n');
    }
  };
  const getDashboardState = () => {
    const mtime = statSync(dashboardPath).mtimeMs;
    if (dashboardState && mtime === dashboardMtime) return dashboardState;
    const source = readFileSync(dashboardPath, 'utf8');
    const revision = createHash('sha256').update(source).digest('hex');
    dashboardMtime = mtime;
    dashboardState = {
      revision,
      html: source.replaceAll('@@PROJECT_NAME@@', escapeHtml(projectName))
        .replaceAll('@@VERSION@@', version)
        .replaceAll('@@DASHBOARD_REVISION@@', revision),
    };
    return dashboardState;
  };
  const purgeExpiredUndo = () => {
    runDatabaseMaintenance(() => {
      const cutoff = Date.now() - 30_000;
      if (!db.prepare('SELECT 1 FROM undo_entry WHERE deleted_at < ?').get(cutoff)) return;
      return transaction(db, () => {
        db.prepare('DELETE FROM undo_visuals WHERE slot IN (SELECT slot FROM undo_entry WHERE deleted_at < ?)').run(cutoff);
        return db.prepare('DELETE FROM undo_entry WHERE deleted_at < ?').run(cutoff);
      });
    }, 'expired undo cleanup');
  };
  purgeExpiredUndo();
  const undoCleanupTimer = setInterval(purgeExpiredUndo, 5_000);
  undoCleanupTimer.unref();
  const inboxChangeTimer = setInterval(() => {
    if (!inboxEventClients.size) return;
    try {
      const currentDataVersion = eventDb.prepare('PRAGMA data_version').get().data_version;
      if (currentDataVersion !== observedDataVersion) {
        observedDataVersion = currentDataVersion;
        broadcastInboxChange();
      }
    } catch (error) {
      console.error(terminalText(`Could not check for inbox changes: ${error.message}`));
    }
  }, 250);
  inboxChangeTimer.unref();
  const inboxEventHeartbeat = setInterval(() => {
    for (const client of inboxEventClients) {
      if (client.destroyed) inboxEventClients.delete(client);
      else client.write(': keep-alive\n\n');
    }
  }, 15_000);
  inboxEventHeartbeat.unref();
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-AI-QA-Inbox-Version', version);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    if (request.headers.host !== host) return response.writeHead(403).end();

    try {
      if (request.method === 'GET' && request.url === '/events') {
        response.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        response.write('retry: 2000\n\n');
        inboxEventClients.add(response);
        response.on('close', () => inboxEventClients.delete(response));
        return;
      }
      if (request.method === 'GET' && request.url === '/dashboard-revision') {
        const { revision } = getDashboardState();
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ revision }));
      }
      if (demo && ['GET', 'HEAD'].includes(request.method) && request.url === '/demo-preview') {
        response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
        return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(request.method === 'HEAD' ? undefined : demoPreviewHtml);
      }
      const requestPath = new URL(request.url, origin).pathname;
      if (['GET', 'HEAD'].includes(request.method) && (requestPath === '/' || requestPath === '/settings')) {
        const { html, revision } = getDashboardState();
        response.setHeader('X-AI-QA-Inbox-Dashboard-Revision', revision);
        return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(request.method === 'HEAD' ? undefined : html);
      }
      if (request.method === 'GET' && request.url === '/entries') {
        purgeExpiredUndo();
        const visualsByEntry = new Map();
        for (const visual of db.prepare(`SELECT entry_id, visual_id AS id, label,
          '/entries/' || entry_id || '/visuals/' || visual_id || '/image' AS image_url,
          '/entries/' || entry_id || '/visuals/' || visual_id || '/before-image' AS before_image_url
          FROM entry_visuals ORDER BY entry_id, position`).all()) {
          if (!visualsByEntry.has(visual.entry_id)) visualsByEntry.set(visual.entry_id, []);
          const { entry_id, ...capture } = visual;
          visualsByEntry.get(entry_id).push(capture);
        }
        const entries = db.prepare(`
          SELECT id, summary, url, commit_ref, commit_url, reviewed, details, preview_start_command, image_label, review_feedback, created_at, git_context, checks_status, checks, preview_status, preview_checked_at,
            CASE WHEN length(image_data) > 0 THEN '/entries/' || id || '/image' ELSE NULL END AS image_url,
            CASE WHEN length(before_image_data) > 0 THEN '/entries/' || id || '/before-image' ELSE NULL END AS before_image_url
          FROM entries ORDER BY rowid DESC
        `).all().map(entry => ({
          ...entry,
          git_context: parseGitContext(entry.git_context),
          visuals: visualsByEntry.get(entry.id) || [],
        }));
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(entries));
      }
      if (request.method === 'GET' && request.url === '/progress') {
        const activeAfter = Date.now() - 30 * 60_000;
        db.prepare('DELETE FROM agent_progress WHERE updated_at < ?').run(activeAfter);
        const updates = db.prepare('SELECT agent, message, updated_at FROM agent_progress ORDER BY updated_at DESC, agent COLLATE NOCASE').all();
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(updates));
      }
      const visualImage = /^\/entries\/([a-f0-9-]{36})\/visuals\/([a-f0-9-]{36})\/(image|before-image)$/.exec(request.url);
      if (request.method === 'GET' && visualImage) {
        const before = visualImage[3] === 'before-image';
        const capture = db.prepare(`SELECT ${before ? 'before_image_mime AS image_mime, before_image_data AS image_data' : 'image_mime, image_data'}
          FROM entry_visuals WHERE entry_id = ? AND visual_id = ?`).get(visualImage[1], visualImage[2]);
        if (!capture?.image_data?.length || !['image/png', 'image/jpeg', 'image/webp'].includes(capture.image_mime)) return response.writeHead(404).end();
        return response.writeHead(200, {
          'Content-Type': capture.image_mime,
          'Content-Length': capture.image_data.length,
          'Content-Disposition': 'inline; filename="screenshot"',
        }).end(capture.image_data);
      }
      const image = /^\/entries\/([a-f0-9-]{36})\/(image|before-image)$/.exec(request.url);
      if (request.method === 'GET' && image) {
        const before = image[2] === 'before-image';
        const entry = db.prepare(`SELECT ${before ? 'before_image_mime AS image_mime, before_image_data AS image_data' : 'image_mime, image_data'} FROM entries WHERE id = ?`).get(image[1]);
        if (!entry?.image_data?.length || !['image/png', 'image/jpeg', 'image/webp', ...(demo ? ['image/svg+xml'] : [])].includes(entry.image_mime)) return response.writeHead(404).end();
        return response.writeHead(200, {
          'Content-Type': entry.image_mime,
          'Content-Length': entry.image_data.length,
          'Content-Disposition': 'inline; filename="screenshot"',
        }).end(entry.image_data);
      }
      if (request.method === 'POST' && request.url === '/previews/check') {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'check-previews') {
          return response.writeHead(403).end();
        }
        const body = await readJsonBody(request, 4096);
        if (!body || Array.isArray(body) || typeof body !== 'object' || !Array.isArray(body.ids)
          || body.ids.length > 50 || body.ids.some(id => typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id))) {
          return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Preview checks need up to 50 valid entry IDs.' }));
        }
        const ids = [...new Set(body.ids)];
        if (!ids.length) return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ results: [], checked: 0, skipped: 0, missing: 0 }));
        const placeholders = ids.map(() => '?').join(', ');
        const entries = db.prepare(`SELECT id, url FROM entries WHERE id IN (${placeholders})`).all(...ids);
        const localEntries = entries.filter(entry => isLocalPreview(entry.url));
        const uniqueUrls = [...new Set(localEntries.map(entry => entry.url))];
        const checks = await mapConcurrent(uniqueUrls, 6, async url => [url, await checkLocalPreview(url)]);
        const resultByUrl = new Map(checks);
        const checkedAt = Date.now();
        const saveCheck = db.prepare('UPDATE entries SET preview_status = ?, preview_checked_at = ? WHERE url = ?');
        for (const [url, check] of checks) saveCheck.run(check.severity, checkedAt, url);
        const results = entries.map(entry => {
          const check = resultByUrl.get(entry.url);
          return check
            ? { id: entry.id, checked: true, severity: check.severity, code: check.code }
            : { id: entry.id, checked: false, code: 'preview.external_skipped' };
        });
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
          results,
          checked: localEntries.length,
          skipped: entries.length - localEntries.length,
          missing: ids.length - entries.length,
        }));
      }
      const previewCheck = /^\/entries\/([a-f0-9-]{36})\/preview-check$/.exec(request.url);
      if (request.method === 'POST' && previewCheck) {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'check-preview') {
          return response.writeHead(403).end();
        }
        const body = await readJsonBody(request, 4096);
        if (!body || Array.isArray(body) || typeof body !== 'object' || typeof body.url !== 'string') {
          return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Preview URL must be text.' }));
        }
        let url;
        try { url = parseHttpUrl(body.url, 'Preview URL'); }
        catch (error) { return response.writeHead(error.status || 400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: error.message })); }
        if (!db.prepare('SELECT 1 FROM entries WHERE id = ?').get(previewCheck[1])) return response.writeHead(404).end();
        if (!isLocalPreview(url)) {
          return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ checked: false }));
        }
        const result = await checkLocalPreview(url);
        db.prepare('UPDATE entries SET preview_status = ?, preview_checked_at = ? WHERE id = ? AND url = ?')
          .run(result.severity, Date.now(), previewCheck[1], url);
        return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ checked: true, severity: result.severity }));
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
        const existingEntry = db.prepare('SELECT url, preview_status, preview_checked_at FROM entries WHERE id = ?').get(remove[1]);
        if (!existingEntry) return response.writeHead(404).end();
        if (commitRef && db.prepare('SELECT 1 FROM entries WHERE commit_ref = ? AND id != ?').get(commitRef, remove[1])) {
          return response.writeHead(409, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'That commit already belongs to another inbox change.' }));
        }
        db.prepare(`UPDATE entries SET summary = ?, url = ?, details = ?, commit_ref = ?, commit_url = ?,
          preview_status = ?, preview_checked_at = ? WHERE id = ?`)
          .run(summary, url, details, commitRef || null, commitUrl,
            url === existingEntry.url ? existingEntry.preview_status : '',
            url === existingEntry.url ? existingEntry.preview_checked_at : 0,
            remove[1]);
        return response.writeHead(204).end();
      }
      const feedback = /^\/entries\/([a-f0-9-]{36})\/feedback$/.exec(request.url);
      if (request.method === 'POST' && feedback) {
        if (request.headers.origin !== origin || request.headers['x-qa-action'] !== 'feedback') {
          return response.writeHead(403).end();
        }
        const body = await readJsonBody(request);
        if (!body || Array.isArray(body) || typeof body !== 'object') {
          return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Request body must be an object.' }));
        }
        const note = typeof body.feedback === 'string' ? body.feedback.trim() : null;
        if (note === null) return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Reviewer feedback must be text.' }));
        if (note.length > 1000) return response.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Keep reviewer feedback under 1,000 characters.' }));
        const entry = db.prepare('SELECT reviewed FROM entries WHERE id = ?').get(feedback[1]);
        if (!entry) return response.writeHead(404).end();
        db.prepare('UPDATE entries SET review_feedback = ?, reviewed = ? WHERE id = ?').run(note, note ? 0 : entry.reviewed, feedback[1]);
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
          db.prepare('DELETE FROM undo_visuals').run();
          db.prepare('DELETE FROM undo_entry WHERE slot = 1').run();
          db.prepare(`INSERT INTO undo_entry
            (slot, token, deleted_at, id, summary, url, commit_ref, commit_url, reviewed, details, preview_start_command, image_mime, image_data, before_image_mime, before_image_data, image_label, review_feedback, created_at, git_context, checks_status, checks, preview_status, preview_checked_at)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(token, deletedAt, entry.id, entry.summary, entry.url, entry.commit_ref, entry.commit_url, entry.reviewed, entry.details, entry.preview_start_command || '', entry.image_mime, entry.image_data, entry.before_image_mime, entry.before_image_data, entry.image_label, entry.review_feedback, entry.created_at, entry.git_context || '', entry.checks_status || '', entry.checks || '', entry.preview_status || '', entry.preview_checked_at || 0);
          db.prepare(`INSERT INTO undo_visuals
            (slot, visual_id, label, position, before_image_mime, before_image_data, image_mime, image_data)
            SELECT 1, visual_id, label, position, before_image_mime, before_image_data, image_mime, image_data
            FROM entry_visuals WHERE entry_id = ?`).run(entry.id);
          db.prepare('DELETE FROM entry_visuals WHERE entry_id = ?').run(entry.id);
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
            (id, summary, url, commit_ref, commit_url, reviewed, details, preview_start_command, image_mime, image_data, before_image_mime, before_image_data, image_label, review_feedback, created_at, git_context, checks_status, checks, preview_status, preview_checked_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(entry.id, entry.summary, entry.url, entry.commit_ref, entry.commit_url, entry.reviewed, entry.details, entry.preview_start_command || '', entry.image_mime, entry.image_data, entry.before_image_mime, entry.before_image_data, entry.image_label, entry.review_feedback, entry.created_at, entry.git_context || '', entry.checks_status || '', entry.checks || '', entry.preview_status || '', entry.preview_checked_at || 0);
          db.prepare(`INSERT INTO entry_visuals
            (entry_id, visual_id, label, position, before_image_mime, before_image_data, image_mime, image_data)
            SELECT ?, visual_id, label, position, before_image_mime, before_image_data, image_mime, image_data
            FROM undo_visuals WHERE slot = 1`).run(entry.id);
          db.prepare('DELETE FROM undo_visuals WHERE slot = 1').run();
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
      console.error(terminalText(error.message));
      response.writeHead(error.status || 500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: error.status ? error.message : 'The request could not be completed.' }));
    }
  });
  registerGracefulShutdown(server, db, [undoCleanupTimer, inboxChangeTimer, inboxEventHeartbeat], process, () => {
    for (const client of inboxEventClients) client.end();
    inboxEventClients.clear();
    eventDb.close();
  }, () => { if (demoDirectory) rmSync(demoDirectory, { recursive: true, force: true }); });
  server.on('error', error => {
    if (fallback && error.code === 'EADDRINUSE' && activePort < 65535) {
      console.warn(`Port ${activePort} is already in use; trying ${activePort + 1}.`);
      activePort++;
      server.listen(activePort, '127.0.0.1');
      return;
    }
    console.error(terminalText(error.message));
    clearInterval(undoCleanupTimer);
    clearInterval(inboxChangeTimer);
    clearInterval(inboxEventHeartbeat);
    eventDb.close();
    db.close();
    if (demoDirectory) rmSync(demoDirectory, { recursive: true, force: true });
    process.exitCode = 1;
  });
  server.listen(activePort, '127.0.0.1', () => {
    const address = server.address();
    activePort = typeof address === 'object' && address ? address.port : activePort;
    host = `127.0.0.1:${activePort}`;
    origin = `http://${host}`;
    if (demo) seedDemoEntry(db, origin);
    console.log(`AI QA Inbox${demo ? ' demo' : ''}: ${origin}/`);
    if (demo) console.log('Temporary queue · press Ctrl+C to close; your project is untouched.');
  });
}

main().catch(error => {
  const command = process.argv[2];
  const jsonOutput = process.argv.includes('--json') && ['doctor', 'add', 'update', 'feedback'].includes(command);
  if (jsonOutput) {
    const result = {
      result: 'error',
      command,
      code: error instanceof CliError ? error.code : 'command.failed',
      message: terminalText(error.message || 'The command failed.'),
      ...(error instanceof CliError && error.remediation ? { remediation: error.remediation } : {}),
    };
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.error(terminalText(error.message));
  }
  process.exitCode = 1;
});
