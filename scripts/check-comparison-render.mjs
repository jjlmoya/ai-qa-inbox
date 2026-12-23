import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dashboardPath = fileURLToPath(new URL('../dashboard.html', import.meta.url));
const cliPath = fileURLToPath(new URL('../cli.js', import.meta.url));
const execFileAsync = promisify(execFile);
const entryId = 'c41b1bb3-b4d9-4bf8-a77a-c6a1a1ce3e17';
const nextEntryId = '381d504b-4d92-4ad7-85d8-25d38104c972';
let emptyFixture = false;
let progressFixture = [];
const fixture = [{
  id: entryId,
  summary: 'Check profile colors <img src="x" onerror="window.__qaInboxXss = true">',
  url: 'http://localhost:3000/profile/',
  details: 'Inspect the card after changing its background.\nPreview start command: npm run dev -- --host 127.0.0.1',
  checks_status: 'passed',
  checks: 'npm test — passed',
  preview_status: 'FAIL',
  preview_checked_at: Date.now(),
  git_context: {
    branch: 'feat/profile-colors',
    base: 'a1b2c3d4e5f6',
    head: 'f6e5d4c3b2a1',
    compare_url: 'https://github.com/acme/widget/compare/a1b2c3d4e5f6...f6e5d4c3b2a1',
    files: [{ path: 'src/profile-card.css', status: 'M' }],
    additions: 12,
    deletions: 4,
    truncated: false,
  },
  reviewed: 0,
  created_at: Date.UTC(2026, 11, 18, 19, 30),
  image_label: 'Before / after',
  image_url: `/entries/${entryId}/image`,
  before_image_url: `/entries/${entryId}/before-image`,
  visuals: [],
}];

const image = (color, width = 320, height = 200) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${color}"/></svg>`;

async function sample(locator, xPercent, yPercent) {
  const screenshot = await locator.screenshot();
  return sampleScreenshot(locator.page(), screenshot, xPercent, yPercent);
}

async function sampleScreenshot(page, screenshot, xPercent, yPercent) {
  return page.evaluate(async ({ base64, xPercent: x, yPercent: y }) => {
    const blob = await fetch(`data:image/png;base64,${base64}`).then(response => response.blob());
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const pixel = context.getImageData(
      Math.min(bitmap.width - 1, Math.max(0, Math.floor(bitmap.width * x))),
      Math.min(bitmap.height - 1, Math.max(0, Math.floor(bitmap.height * y))),
      1,
      1,
    ).data;
    bitmap.close();
    return [...pixel];
  }, { base64: screenshot.toString('base64'), xPercent, yPercent });
}

function colorIs(pixel, expected) {
  const [red, green, blue] = pixel;
  if (expected === 'red') return red > 220 && green < 40 && blue < 40;
  return green > 100 && red < 40 && blue < 40;
}

function isMagenta(pixel) {
  const [red, green, blue] = pixel;
  return red > 220 && green < 100 && blue > 140;
}

async function waitForImage(page, selector) {
  await page.waitForFunction(imageSelector => {
    const element = document.querySelector(imageSelector);
    return element?.complete && element.naturalWidth > 0 && element.naturalHeight > 0;
  }, selector);
}

async function verifyCaptureMasks(browser) {
  const server = createServer((_request, response) => response.end(`<!doctype html>
    <style>html,body{margin:0;width:100%;height:100%;background:#ff0000}.volatile{position:absolute;left:40px;top:20px;width:50px;height:40px;background:#00ff00}</style>
    <div class="volatile">clock</div>`));
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'ai-qa-inbox-mask-'));
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const url = `http://127.0.0.1:${server.address().port}/`;
    const output = join(temporaryDirectory, 'masked.png');
    await execFileAsync(process.execPath, [
      cliPath, 'capture', '--url', url, '--output', output, '--viewport', '200x200', '--mask', '.volatile',
    ], { cwd: process.cwd(), encoding: 'utf8' });
    const page = await browser.newPage();
    try {
      const screenshot = readFileSync(output);
      assert.equal(isMagenta(await sampleScreenshot(page, screenshot, 0.325, 0.2)), true, 'capture --mask should cover the selected volatile content in magenta');
      assert.equal(colorIs(await sampleScreenshot(page, screenshot, 0.8, 0.8), 'red'), true, 'capture --mask should preserve the rest of the screenshot');
    } finally {
      await page.close();
    }
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function readStoredZipFile(bytes, expectedName) {
  for (let offset = 0; offset + 30 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50;) {
    const method = bytes.readUInt16LE(offset + 8);
    const size = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = bytes.toString('utf8', nameStart, nameStart + nameLength);
    const dataStart = nameStart + nameLength + extraLength;
    if (name === expectedName) {
      assert.equal(method, 0, `${expectedName}: report bundle should store the Markdown entry without compression`);
      return bytes.subarray(dataStart, dataStart + size).toString('utf8');
    }
    offset = dataStart + size;
  }
  throw new Error(`Could not find ${expectedName} in the review bundle`);
}

const html = await readFile(dashboardPath, 'utf8');
const browser = await chromium.launch({ headless: true });

try {
  await verifyCaptureMasks(browser);
  console.log('CLI capture masks only the requested volatile screenshot area.');

  for (const viewport of [
    { name: 'desktop', width: 1280, height: 900, isMobile: false, hasTouch: false },
    { name: 'short desktop', width: 1280, height: 720, isMobile: false, hasTouch: false },
    { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
    { name: 'narrow mobile', width: 320, height: 740, isMobile: true, hasTouch: true },
  ]) {
    fixture[0].review_feedback = '';
    fixture[0].reviewed = 0;
    fixture[0].preview_status = 'FAIL';
    fixture[0].preview_checked_at = Date.now();
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      isMobile: viewport.isMobile,
      hasTouch: viewport.hasTouch,
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__copiedPreviewCommands = [];
      window.__failPreviewCopy = true;
      window.__inboxEventListeners = new Map();
      window.EventSource = class {
        constructor(url) { this.url = url; }
        addEventListener(name, callback) { window.__inboxEventListeners.set(name, callback); }
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async value => {
          if (window.__failPreviewCopy) throw new Error('Clipboard unavailable');
          window.__copiedPreviewCommands.push(value);
        } },
      });
    });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.route('http://qa-inbox.test/**', async route => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (pathname === '/' || pathname === '/settings') {
        return route.fulfill({ contentType: 'text/html', body: html });
      }
      if (pathname === '/entries') {
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(emptyFixture ? [] : fixture) });
      }
      if (pathname === '/progress') {
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(progressFixture) });
      }
      const reviewMatch = /^\/entries\/([a-f0-9-]{36})\/([01])$/.exec(pathname);
      if (request.method() === 'POST' && reviewMatch) {
        const entry = fixture.find(item => item.id === reviewMatch[1]);
        if (!entry) return route.fulfill({ status: 404 });
        entry.reviewed = Number(reviewMatch[2]);
        return route.fulfill({ status: 204 });
      }
      const editMatch = /^\/entries\/([a-f0-9-]{36})$/.exec(pathname);
      if (request.method() === 'PATCH' && editMatch) {
        const entry = fixture.find(item => item.id === editMatch[1]);
        if (!entry) return route.fulfill({ status: 404 });
        Object.assign(entry, request.postDataJSON());
        return route.fulfill({ status: 204 });
      }
      if (request.method() === 'POST' && pathname === '/previews/check') {
        const { ids } = request.postDataJSON();
        await new Promise(resolve => setTimeout(resolve, 40));
        for (const id of ids) {
          const entry = fixture.find(item => item.id === id);
          if (entry) {
            entry.preview_status = 'PASS';
            entry.preview_checked_at = Date.now();
          }
        }
        return route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            results: ids.map(id => ({ id, checked: true, severity: 'PASS', code: 'preview.reachable' })),
            checked: ids.length,
            skipped: 0,
            missing: 0,
          }),
        });
      }
      const feedbackMatch = /^\/entries\/([a-f0-9-]{36})\/feedback$/.exec(pathname);
      if (request.method() === 'POST' && feedbackMatch) {
        const entry = fixture.find(item => item.id === feedbackMatch[1]);
        if (!entry) return route.fulfill({ status: 404 });
        const { feedback } = request.postDataJSON();
        entry.review_feedback = feedback;
        if (feedback) entry.reviewed = 0;
        return route.fulfill({ status: 204 });
      }
      const previewCheckMatch = /^\/entries\/([a-f0-9-]{36})\/preview-check$/.exec(pathname);
      if (request.method() === 'POST' && previewCheckMatch) {
        const url = new URL(request.postDataJSON().url);
        const checked = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
        return route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify(checked ? { checked: true, severity: 'PASS' } : { checked: false }),
        });
      }
      if (pathname === '/undo-delete') return route.fulfill({ status: 404 });
      if (pathname === `/entries/${entryId}/before-image`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#ff0000') });
      }
      if (pathname === `/entries/${entryId}/image`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#00cc00') });
      }
      if (pathname === `/entries/${nextEntryId}/before-image`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#ff9900') });
      }
      if (pathname === `/entries/${nextEntryId}/image`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#0066ff') });
      }
      if (pathname === `/entries/${entryId}/before-mismatch`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#ff0000', 320, 200) });
      }
      if (pathname === `/entries/${entryId}/after-mismatch`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#00cc00', 321, 200) });
      }
      if (pathname === `/entries/${entryId}/before-small`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#ff0000', 40, 24) });
      }
      if (pathname === `/entries/${entryId}/after-small`) {
        return route.fulfill({ contentType: 'image/svg+xml', body: image('#00cc00', 48, 24) });
      }
      return route.fulfill({ status: 404, body: 'Not found' });
    });
    await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
    await page.locator('.row').first().waitFor();
    const checksBadge = page.locator('.checks-badge').first();
    assert.equal(await checksBadge.textContent(), 'Agent: passed', `${viewport.name}: make the agent-reported source visible in the check badge`);
    assert.equal(await checksBadge.getAttribute('aria-label'), 'Reported by agent: Checks passed', `${viewport.name}: announce who reported the check result`);
    assert.match(await checksBadge.getAttribute('title'), /does not run or verify these commands/);
    const checksDetails = page.locator('.details').first();
    const rowActionLayout = await page.locator('.row').first().evaluate(row => {
      const bounds = selector => {
        const element = row.querySelector(selector);
        const rect = element.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width };
      };
      return {
        summary: bounds('.summary'),
        actions: bounds('.entry-actions'),
        meta: bounds('.meta'),
        details: bounds('.details summary'),
      };
    });
    const progress = page.locator('#agent-progress');
    assert.equal(await progress.isVisible(), false, `${viewport.name}: do not reserve space when no agent has reported progress`);
    progressFixture = [{
      agent: 'AgentNameWithoutSpaces123456789012345678',
      message: 'Running a long responsive review step '.repeat(7).trim(),
      updated_at: Date.now(),
    }];
    await page.reload();
    await progress.waitFor({ state: 'visible' });
    assert.equal(await progress.locator('.agent-progress-agent').textContent(), progressFixture[0].agent, `${viewport.name}: show the complete agent name`);
    assert.equal(await progress.locator('.agent-progress-message').textContent(), progressFixture[0].message, `${viewport.name}: show the complete progress message`);
    assert.equal(await page.locator('.row').count(), fixture.length, `${viewport.name}: progress must not add review rows`);
    const progressLayout = await progress.evaluate(element => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
    }));
    assert.ok(progressLayout.scrollWidth <= progressLayout.clientWidth, `${viewport.name}: progress content must fit its section (${JSON.stringify(progressLayout)})`);
    assert.ok(progressLayout.documentWidth <= progressLayout.viewportWidth, `${viewport.name}: progress must not create horizontal page scrolling (${JSON.stringify(progressLayout)})`);
    progressFixture = [];
    await page.reload();
    await progress.waitFor({ state: 'hidden' });
    const search = page.locator('#search');
    assert.equal(await search.getAttribute('placeholder'), 'Search inbox', `${viewport.name}: use a search hint that fits narrow screens`);
    if (viewport.width <= 360) {
      const searchFits = await search.evaluate(input => {
        const style = getComputedStyle(input);
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.font = style.font;
        const horizontalPadding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
        return context.measureText(input.placeholder).width + horizontalPadding <= input.clientWidth;
      });
      assert.equal(searchFits, true, `${viewport.name}: show the full search hint without clipping`);
    }
    const summaryCenter = (rowActionLayout.summary.top + rowActionLayout.summary.bottom) / 2;
    const inboxActionsCenter = (rowActionLayout.actions.top + rowActionLayout.actions.bottom) / 2;
    if (viewport.width <= 360) {
      assert.ok(rowActionLayout.summary.width > 180, `${viewport.name}: give the change summary the full row width (${JSON.stringify(rowActionLayout)})`);
      assert.ok(rowActionLayout.actions.top >= rowActionLayout.summary.bottom + 5, `${viewport.name}: place Compare below the readable summary on narrow screens (${JSON.stringify(rowActionLayout)})`);
    } else {
      assert.ok(Math.abs(summaryCenter - inboxActionsCenter) <= 2, `${viewport.name}: primary row actions should align with the summary, not sit between the summary and metadata (${JSON.stringify(rowActionLayout)})`);
    }
    assert.ok(rowActionLayout.details.top - Math.max(rowActionLayout.actions.bottom, rowActionLayout.meta.bottom) <= 24, `${viewport.name}: details should follow the primary actions without a detached blank row (${JSON.stringify(rowActionLayout)})`);
    const toolbarActions = page.locator('#toolbar-actions');
    const toolbarActionsTrigger = toolbarActions.locator(':scope > summary');
    await page.evaluate(id => {
      const check = previewHealth.get(id);
      previewHealth.set(id, { ...check, expired: true });
      renderedSignature = null;
      renderEntries(currentEntries);
    }, entryId);
    assert.equal(await page.locator('.checks-badge').getAttribute('data-state'), 'passed', `${viewport.name}: the agent-reported check result must be visible in the Inbox`);
    assert.equal(await page.locator('.checks-badge').textContent(), 'Agent: passed');
    assert.match(await page.locator('.preview-health').textContent(), /Recheck/, `${viewport.name}: a stale failed preview must still be marked for recheck`);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'skip-link', `${viewport.name}: the skip link must be the first keyboard stop`);
    assert.equal(await page.locator('#skip-link').textContent(), 'Skip to inbox');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'inbox-page', `${viewport.name}: the Inbox skip link must focus its destination`);
    assert.match(await checksDetails.locator('summary').textContent(), /Checks & visual comparison/);
    await checksDetails.locator('summary').click();
    assert.equal(await checksDetails.locator('.git-context-heading').first().textContent(), 'Checks reported by agent');
    assert.equal(await checksDetails.getByText('The Inbox does not run or verify these commands.', { exact: true }).count(), 1);
    assert.ok((await checksDetails.innerText()).includes('npm test — passed'), `${viewport.name}: the exact automated command must be available in the expanded details`);
    assert.ok((await checksDetails.innerText()).includes('a1b2c3d4e5f6 → f6e5d4c3b2a1'), `${viewport.name}: committed Git changes must show their base-to-HEAD range`);
    assert.ok((await checksDetails.innerText()).includes('src/profile-card.css'), `${viewport.name}: committed changed paths must be available with the handoff`);
    const codeCompare = checksDetails.getByRole('link', { name: 'Open committed code comparison for Check profile colors <img src="x" onerror="window.__qaInboxXss = true">' });
    assert.equal(await codeCompare.getAttribute('href'), fixture[0].git_context.compare_url, `${viewport.name}: Git context must link to the committed GitHub comparison`);
    assert.equal(await codeCompare.getAttribute('rel'), 'noopener noreferrer', `${viewport.name}: the external comparison must not receive the Inbox window handle`);
    const recovery = checksDetails.locator('.preview-recovery');
    assert.ok(await recovery.isVisible(), `${viewport.name}: a failed preview should show recovery guidance inside expanded details`);
    assert.match(await recovery.innerText(), /Start the app server with this command/);
    const startCommand = recovery.locator('.preview-start-command');
    assert.equal(await startCommand.textContent(), 'npm run dev -- --host 127.0.0.1', `${viewport.name}: show the exact agent-provided preview start command`);
    assert.ok(!(await checksDetails.locator(':scope > p[data-user-content]').allTextContents()).some(text => text.includes('Preview start command:')), `${viewport.name}: avoid repeating the recovery command in the manual notes`);
    const copyStartCommand = recovery.locator('.preview-start-copy');
    await page.evaluate(() => { window.__failPreviewCopy = false; });
    await copyStartCommand.click();
    assert.equal(await page.evaluate(() => window.__copiedPreviewCommands.at(-1)), 'npm run dev -- --host 127.0.0.1', `${viewport.name}: copy the exact start command without changing it`);
    assert.equal(await copyStartCommand.textContent(), 'Start command copied');
    await page.evaluate(() => { window.__failPreviewCopy = true; });
    await copyStartCommand.click();
    assert.equal(await page.evaluate(() => window.getSelection().toString()), 'npm run dev -- --host 127.0.0.1', `${viewport.name}: select the command for manual copying when clipboard access fails`);
    assert.match(await page.locator('#status').textContent(), /Command selected\. Copy it now\./);
    const recoveryLayout = await recovery.evaluate(element => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      copyHeight: element.querySelector('.preview-start-copy').getBoundingClientRect().height,
      updateHeight: element.querySelector('.preview-recovery-edit').getBoundingClientRect().height,
    }));
    assert.ok(recoveryLayout.scrollWidth <= recoveryLayout.clientWidth, `${viewport.name}: recovery command must not create horizontal overflow`);
    if (viewport.isMobile) assert.ok(recoveryLayout.copyHeight >= 44 && recoveryLayout.updateHeight >= 44, `${viewport.name}: recovery controls must keep touch targets at least 44px tall`);
    await recovery.locator('.preview-recovery-edit').click();
    assert.equal(await page.locator('#edit-dialog').evaluate(dialog => dialog.open), true, `${viewport.name}: the recovery action should open the existing edit dialog`);
    assert.equal(await page.locator('#edit-form [name="url"]').inputValue(), 'http://localhost:3000/profile/');
    await page.locator('#edit-cancel').click();
    await checksDetails.locator('summary').click();
    emptyFixture = true;
    await page.reload();
    await page.locator('.empty-command').waitFor();
    assert.equal(await toolbarActions.isHidden(), true, `${viewport.name}: hide secondary actions when the Inbox has no available actions`);
    assert.equal(await page.locator('#refresh').isVisible(), true, `${viewport.name}: keep Refresh available in an empty Inbox`);
    await page.locator('.empty-command > summary').click();
    assert.match(await page.locator('.empty-command p').textContent(), /press Refresh/);
    assert.match(await page.locator('.empty-command textarea').inputValue(), /ai-qa-inbox add --summary .*--url http:\/\/localhost:3000\//);
    await page.locator('.empty-command button').click();
    assert.equal(await page.locator('.empty-command').evaluate(element => element.open), true, `${viewport.name}: denied clipboard access must reveal the manual copy fallback`);
    assert.match(await page.locator('#status').textContent(), /Command selected\. Copy it now\./);
    const emptyLayout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      details: (() => { const bounds = document.querySelector('.empty-command').getBoundingClientRect(); return { left: bounds.left, right: bounds.right }; })(),
      copy: (() => { const bounds = document.querySelector('.empty-command button').getBoundingClientRect(); return { left: bounds.left, right: bounds.right, height: bounds.height }; })(),
    }));
    assert.ok(emptyLayout.document <= emptyLayout.viewport, `${viewport.name}: the empty Inbox guide overflows horizontally`);
    assert.ok(emptyLayout.details.left >= 0 && emptyLayout.details.right <= emptyLayout.viewport, `${viewport.name}: the no-agent guide must stay inside the viewport`);
    assert.ok(emptyLayout.copy.left >= 0 && emptyLayout.copy.right <= emptyLayout.viewport, `${viewport.name}: the copy command button must stay inside the viewport`);
    if (viewport.isMobile) assert.ok(emptyLayout.copy.height >= 44, `${viewport.name}: the copy command touch target must be at least 44px tall`);
    emptyFixture = false;
    await page.reload();
    await page.locator('.row').first().waitFor();
    assert.ok((await page.locator('.entry-time').first().textContent()).startsWith('Added '), `${viewport.name}: the handoff arrival time must be visible`);
    assert.equal(await page.locator('.entry-time').first().getAttribute('datetime'), '2026-12-18T19:30:00.000Z');
    const projectName = await page.locator('#project-name').textContent();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await page.title(), `(1 pending) QA Inbox · ${projectName} · AI QA Inbox v@@VERSION@@`, `${viewport.name}: the background Inbox tab must show its pending count`);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await page.title(), `QA Inbox · ${projectName} · AI QA Inbox v@@VERSION@@`, `${viewport.name}: the active Inbox tab must keep its normal title`);
    const untrustedRow = page.locator('.row').first();
    assert.ok((await untrustedRow.textContent()).includes(fixture[0].summary), `${viewport.name}: agent text must render literally`);
    assert.equal(await untrustedRow.locator('img[onerror], svg[onload]').count(), 0, `${viewport.name}: agent text must not create active HTML`);
    assert.equal(await page.evaluate(() => window.__qaInboxXss), undefined, `${viewport.name}: untrusted agent text must not execute`);
    assert.equal(await toolbarActions.isVisible(), true, `${viewport.name}: show compact actions when the Inbox has available actions`);
    assert.equal(await toolbarActionsTrigger.getAttribute('aria-label'), 'Inbox actions', `${viewport.name}: name the compact actions control for assistive technology`);
    assert.equal(await page.locator('.actions > button:visible').count(), 1, `${viewport.name}: keep Refresh as the only always-visible toolbar action`);
    assert.equal(await page.locator('#refresh').isVisible(), true, `${viewport.name}: keep manual Refresh easy to reach`);
    await toolbarActionsTrigger.click();
    assert.equal(await toolbarActions.evaluate(element => element.open), true, `${viewport.name}: open the secondary Inbox actions`);
    await page.keyboard.press('Escape');
    assert.equal(await toolbarActions.evaluate(element => element.open), false, `${viewport.name}: close secondary actions with Escape`);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Inbox actions', `${viewport.name}: return keyboard focus to the actions control`);
    await toolbarActionsTrigger.click();
    await page.locator('#inbox-page h1').click();
    assert.equal(await toolbarActions.evaluate(element => element.open), false, `${viewport.name}: close the actions menu after clicking outside it`);
    await toolbarActionsTrigger.click();
    const actionMenuBounds = await page.locator('#toolbar-actions-menu').boundingBox();
    assert.ok(actionMenuBounds && actionMenuBounds.x >= 0 && actionMenuBounds.x + actionMenuBounds.width <= viewport.width, `${viewport.name}: keep the compact actions menu inside the viewport (${JSON.stringify(actionMenuBounds)})`);
    if (viewport.isMobile) {
      assert.ok(await toolbarActionsTrigger.evaluate(element => element.getBoundingClientRect().height >= 44), `${viewport.name}: keep the Actions touch target at least 44px tall`);
      assert.ok((await page.locator('#toolbar-actions-menu .button:visible').evaluateAll(elements => elements.every(element => element.getBoundingClientRect().height >= 44))), `${viewport.name}: keep action menu touch targets at least 44px tall`);
    }
    const exportBundle = page.locator('#export-bundle');
    assert.equal(await exportBundle.isVisible(), true, `${viewport.name}: show the portable export when screenshots are present`);
    const bundleDownloadPromise = page.waitForEvent('download');
    await exportBundle.click();
    const bundleDownload = await bundleDownloadPromise;
    assert.equal(await toolbarActions.evaluate(element => element.open), false, `${viewport.name}: close the actions menu after running an action`);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Inbox actions', `${viewport.name}: return focus after a non-dialog action`);
    assert.match(bundleDownload.suggestedFilename(), /^ai-qa-inbox-review-\d{4}-\d{2}-\d{2}\.zip$/, `${viewport.name}: use a dated ZIP filename for the report bundle`);
    const bundlePath = await bundleDownload.path();
    assert.ok(bundlePath, `${viewport.name}: the report bundle should be downloaded`);
    const bundleBytes = await readFile(bundlePath);
    assert.equal(bundleBytes.readUInt32LE(0), 0x04034b50, `${viewport.name}: the portable report must have a ZIP local-file header`);
    assert.ok(bundleBytes.includes(Buffer.from('review.md')), `${viewport.name}: include the Markdown report in the bundle`);
    assert.ok(bundleBytes.includes(Buffer.from('evidence/change-001-check-profile-colors-')), `${viewport.name}: include the before capture in the bundle`);
    const reviewMarkdown = readStoredZipFile(bundleBytes, 'review.md');
    assert.ok(reviewMarkdown.includes('a1b2c3d4e5f6') && reviewMarkdown.includes('f6e5d4c3b2a1') && reviewMarkdown.includes('src/profile-card\\.css'), `${viewport.name}: include Git base, HEAD, and changed paths in exported reports`);
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Downloaded a report bundle with 1 change and 2 screenshots'));
    const settingsLink = page.locator('#settings-link');
    assert.equal(await settingsLink.getAttribute('aria-label'), 'Settings', `${viewport.name}: icon-only Settings link must stay named`);
    assert.equal(await settingsLink.evaluate(element => element.getBoundingClientRect().width), 44, `${viewport.name}: keep a compact Settings icon target`);
    const rowActions = page.locator(`[data-id="${entryId}"] .entry-actions`);
    const moreActions = rowActions.locator('.entry-more-trigger');
    assert.equal(await rowActions.locator(':scope > button').count(), 2, `${viewport.name}: show only Compare and More actions by default`);
    assert.equal(await rowActions.locator('.entry-secondary-actions').isHidden(), true, `${viewport.name}: keep secondary actions collapsed by default`);
    await moreActions.click();
    assert.equal(await moreActions.getAttribute('aria-expanded'), 'true', `${viewport.name}: expose secondary actions accessibly`);
    assert.equal(await rowActions.locator('.entry-secondary-actions button').count(), 3, `${viewport.name}: keep Edit, Request changes, and Delete available in More actions`);
    await moreActions.click();
    const actionLayout = await rowActions.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      const summary = element.parentElement.querySelector('.summary').getBoundingClientRect();
      const metadata = element.parentElement.parentElement.querySelector('.meta').getBoundingClientRect();
      return {
        left: bounds.left,
        right: bounds.right,
        top: bounds.top,
        bottom: bounds.bottom,
        summaryTop: summary.top,
        summaryBottom: summary.bottom,
        summaryRight: summary.right,
        metadataTop: metadata.top,
        metadataBottom: metadata.bottom,
        metadataRight: metadata.right,
        overflow: element.scrollWidth > element.clientWidth,
        buttonHeights: Array.from(element.querySelectorAll(':scope > button'), button => button.getBoundingClientRect().height),
      };
    });
    assert.ok(!actionLayout.overflow, `${viewport.name}: row actions must not overflow their group`);
    assert.ok(actionLayout.left >= 0 && actionLayout.right <= viewport.width, `${viewport.name}: row actions must stay inside the viewport`);
    if (viewport.width <= 360) {
      assert.ok(actionLayout.summaryBottom < actionLayout.top && actionLayout.metadataTop >= actionLayout.bottom, `${viewport.name}: stack row actions between the summary and its metadata`);
    } else {
      assert.ok(actionLayout.summaryRight < actionLayout.left && actionLayout.metadataRight < actionLayout.left, `${viewport.name}: keep row text clear of the actions column`);
    }
    assert.ok(actionLayout.metadataTop >= actionLayout.summaryBottom, `${viewport.name}: place metadata below the summary`);
    const textCenter = (actionLayout.summaryTop + actionLayout.summaryBottom) / 2;
    const actionsCenter = (actionLayout.top + actionLayout.bottom) / 2;
    if (viewport.width > 360) assert.ok(Math.abs(actionsCenter - textCenter) <= 2, `${viewport.name}: center Compare and More on the summary line`);
    if (viewport.isMobile) {
      assert.ok(actionLayout.buttonHeights.every(height => height >= 44), `${viewport.name}: row actions must keep touch targets at least 44px tall`);
    }
    const checkPreviews = page.locator('#check-previews');
    await toolbarActionsTrigger.click();
    assert.equal(await checkPreviews.isVisible(), true, `${viewport.name}: show the batch action when a visible handoff has a local preview`);
    await checkPreviews.click();
    assert.equal(await toolbarActions.evaluate(element => element.open), false, `${viewport.name}: close the menu after starting a preview check`);
    assert.equal(await checkPreviews.isDisabled(), true, `${viewport.name}: prevent duplicate preview checks while they are running`);
    await page.locator('.preview-health[data-state="pass"]').waitFor();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1 ready, 0 need attention, 0 need a manual check'));
    assert.match(await page.locator('.preview-health').textContent(), /^Preview ready · .+$/);
    assert.match(await page.locator('#status').textContent(), /1 ready, 0 need attention, 0 need a manual check/);
    await page.evaluate(() => {
      const currentTime = Date.now;
      Date.now = () => currentTime() + 60_001;
      document.dispatchEvent(new Event('visibilitychange'));
      Date.now = currentTime;
    });
    assert.match(await page.locator('.preview-health').textContent(), /^Recheck · .+$/);
    assert.equal(await page.locator('.preview-health').getAttribute('data-state'), 'stale', `${viewport.name}: old preview checks must not still look current`);
    await toolbarActionsTrigger.click();
    await checkPreviews.click();
    await page.locator('.preview-health[data-state="pass"]').waitFor();
    fixture.push({
      id: nextEntryId,
      summary: 'Check account menu spacing',
      url: 'http://localhost:3000/account/',
      details: 'Inspect the account menu at desktop and mobile widths.',
      reviewed: 0,
      created_at: Date.UTC(2026, 11, 18, 19, 29),
      image_label: 'Before / after',
      image_url: `/entries/${nextEntryId}/image`,
      before_image_url: `/entries/${nextEntryId}/before-image`,
      visuals: [],
    });
    await page.reload();
    await page.locator(`[data-id="${entryId}"] .entry-compare`).waitFor();
    await page.locator(`[data-id="${entryId}"] .entry-compare`).click();
    assert.equal(await page.locator('#comparison-position').textContent(), 'Visual 1 of 2', `${viewport.name}: comparison position follows the visible inbox order`);
    assert.equal(await page.locator('#comparison-previous').isDisabled(), true, `${viewport.name}: disable Previous at the first visual change`);
    assert.equal(await page.locator('#comparison-next').isDisabled(), false, `${viewport.name}: enable Next when another visual change is available`);
    await page.locator('#comparison-reveal').click();
    await waitForImage(page, '#comparison-wipe-before');
    await page.locator('#comparison-next').click();
    await page.waitForFunction(() => document.querySelector('#comparison-summary').textContent === 'Check account menu spacing');
    assert.equal(await page.locator('#comparison-reveal').getAttribute('aria-pressed'), 'true', `${viewport.name}: keep Reveal active while navigating`);
    assert.equal(await page.locator('#comparison-position').textContent(), 'Visual 2 of 2');
    assert.equal(await page.locator('#comparison-next').isDisabled(), true, `${viewport.name}: disable Next at the last visual change`);
    await page.locator('#comparison-previous').click();
    await page.waitForFunction(() => document.querySelector('#comparison-summary').textContent.includes('Check profile colors'));
    assert.equal(await page.locator('#comparison-reveal').getAttribute('aria-pressed'), 'true');
    await page.locator('#comparison-before').click();
    await waitForImage(page, '#comparison-image');
    assert.equal(await page.locator('#comparison-review').textContent(), 'Mark reviewed', `${viewport.name}: pending handoffs can be marked reviewed in the comparison viewer`);
    await page.locator('#comparison-review').click();
    await page.locator('#comparison-dialog').waitFor({ state: 'hidden' });
    await page.locator(`[data-id="${entryId}"] .check`).waitFor();
    assert.equal(await page.locator(`[data-id="${entryId}"] .check`).isChecked(), true, `${viewport.name}: mark reviewed from comparison updates the row`);
    await page.locator(`[data-id="${entryId}"] .entry-compare`).click();
    assert.equal(await page.locator('#comparison-review').textContent(), 'Reopen for review', `${viewport.name}: reviewed handoffs can be reopened in the comparison viewer`);
    await page.locator('#comparison-review').click();
    await page.locator('#comparison-dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.locator(`[data-id="${entryId}"] .check`).isChecked(), false, `${viewport.name}: reopen for review clears the row review mark`);
    await page.locator('#search').fill('profile');
    await page.locator(`[data-id="${entryId}"] .entry-compare`).click();
    assert.equal(await page.locator('#comparison-navigation').isHidden(), true, `${viewport.name}: do not navigate to visual changes hidden by search`);
    await page.locator('#comparison-close').click();
    await page.locator('#search').fill('');
    fixture.pop();
    await page.reload();
    await page.locator('.row').first().waitFor();
    let inboxWidth = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
    assert.ok(inboxWidth.document <= inboxWidth.viewport, `${viewport.name}: Inbox overflows horizontally (${inboxWidth.document}px > ${inboxWidth.viewport}px)`);
    await page.locator('.entry-compare').click();
    await waitForImage(page, '#comparison-image');

    let pixel = await sample(page.locator('#comparison-image'), 0.5, 0.5);
    assert.ok(colorIs(pixel, 'red'), `${viewport.name}: Before must render only the before image; got ${pixel}`);

    await page.locator('#comparison-after').click();
    await waitForImage(page, '#comparison-image');
    pixel = await sample(page.locator('#comparison-image'), 0.5, 0.5);
    assert.ok(colorIs(pixel, 'green'), `${viewport.name}: After must render only the after image; got ${pixel}`);

    fixture[0].before_image_url = `/entries/${entryId}/before-small`;
    fixture[0].image_url = `/entries/${entryId}/after-small`;
    await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
    await page.locator('.entry-compare').click();
    for (const [view, width, height] of [['Before', 40, 24], ['After', 48, 24]]) {
      if (view === 'After') await page.locator('#comparison-after').click();
      await waitForImage(page, '#comparison-image');
      const displayedImage = await page.locator('#comparison-image').evaluate(element => {
        const bounds = element.getBoundingClientRect();
        return { width: bounds.width, height: bounds.height, naturalWidth: element.naturalWidth, naturalHeight: element.naturalHeight, objectFit: getComputedStyle(element).objectFit };
      });
      assert.equal(displayedImage.naturalWidth, width, `${viewport.name}: ${view} keeps the saved screenshot width`);
      assert.equal(displayedImage.naturalHeight, height, `${viewport.name}: ${view} keeps the saved screenshot height`);
      assert.ok(displayedImage.width > displayedImage.naturalWidth * 2, `${viewport.name}: ${view} should enlarge small screenshots to the comparison area`);
      assert.equal(displayedImage.objectFit, 'contain', `${viewport.name}: ${view} preserves the saved aspect ratio inside the comparison area`);
    }
    await page.locator('#comparison-close').click();

    fixture[0].before_image_url = `/entries/${entryId}/before-image`;
    fixture[0].image_url = `/entries/${entryId}/image`;
    await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
    await page.locator('.entry-compare').click();
    await page.locator('#comparison-diff').click();
    await page.waitForFunction(() => /% of pixels differ/.test(document.querySelector('#comparison-image-info').textContent));
    assert.equal(await page.locator('#comparison-diff').getAttribute('aria-pressed'), 'true');
    pixel = await sample(page.locator('#comparison-diff-image'), 0.5, 0.5);
    assert.ok(isMagenta(pixel), `${viewport.name}: Diff must highlight changed pixels in magenta; got ${pixel}`);

    await page.locator('#comparison-reveal').click();
    await waitForImage(page, '#comparison-wipe-before');
    await waitForImage(page, '#comparison-wipe-after');
    if (viewport.name === 'short desktop') {
      const dialogOverflow = await page.locator('#comparison-dialog').evaluate(dialog => dialog.scrollHeight - dialog.clientHeight);
      assert.ok(dialogOverflow <= 1, `short desktop: comparison controls and Reveal must fit without dialog scrolling (${dialogOverflow}px overflow)`);
    }
    pixel = await sample(page.locator('#comparison-wipe'), 0.25, 0.75);
    assert.ok(colorIs(pixel, 'red'), `${viewport.name}: the left side of Reveal must show Before; got ${pixel}`);
    pixel = await sample(page.locator('#comparison-wipe'), 0.75, 0.75);
    assert.ok(colorIs(pixel, 'green'), `${viewport.name}: the right side of Reveal must show After; got ${pixel}`);

    const bounds = await page.locator('#comparison-wipe').boundingBox();
    await page.mouse.move(bounds.x + bounds.width * 0.5, bounds.y + bounds.height * 0.75);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.75, { steps: 4 });
    await page.mouse.up();
    pixel = await sample(page.locator('#comparison-wipe'), 0.6, 0.75);
    assert.ok(colorIs(pixel, 'red'), `${viewport.name}: dragging the divider must move the before edge; got ${pixel}`);
    pixel = await sample(page.locator('#comparison-wipe'), 0.85, 0.75);
    assert.ok(colorIs(pixel, 'green'), `${viewport.name}: dragging the divider must keep After visible beyond it; got ${pixel}`);

    if (viewport.hasTouch) {
      const touch = await context.newCDPSession(page);
      const touchY = bounds.y + bounds.height * 0.75;
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ id: 1, x: bounds.x + bounds.width * 0.75, y: touchY }],
      });
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ id: 1, x: bounds.x + bounds.width * 0.3, y: touchY }],
      });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
      pixel = await sample(page.locator('#comparison-wipe'), 0.2, 0.75);
      assert.ok(colorIs(pixel, 'red'), `${viewport.name}: touch dragging must move the before edge; got ${pixel}`);
      pixel = await sample(page.locator('#comparison-wipe'), 0.4, 0.75);
      assert.ok(colorIs(pixel, 'green'), `${viewport.name}: touch dragging must keep After visible beyond it; got ${pixel}`);
    }

    await page.locator('#comparison-wipe-range').press('ArrowRight');
    assert.equal(
      await page.locator('#comparison-wipe-range').getAttribute('aria-valuetext'),
      viewport.hasTouch ? '35% before, 65% after' : '80% before, 20% after',
      `${viewport.name}: keyboard input must update the accessible divider value`,
    );

    fixture[0].before_image_url = `/entries/${entryId}/before-mismatch`;
    fixture[0].image_url = `/entries/${entryId}/after-mismatch`;
    await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
    await page.locator('.entry-compare').click();
    await page.locator('#comparison-diff').click();
    await page.locator('#comparison-image-info.mismatch').waitFor();
    assert.match(await page.locator('#comparison-image-info').textContent(), /different sizes \(320 × 200 and 321 × 200\)/);
    assert.equal(await page.locator('.comparison-stage').isVisible(), false, `${viewport.name}: a mismatch must not leave an empty comparison canvas`);
    await page.locator('#comparison-before').click();
    assert.equal(await page.locator('.comparison-stage').isVisible(), true, `${viewport.name}: switching back to Before must restore the screenshot stage`);
    fixture[0].before_image_url = `/entries/${entryId}/before-image`;
    fixture[0].image_url = `/entries/${entryId}/image`;

    await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
    await page.locator('.row').first().waitFor();
    await page.locator('.preview-health[data-state="pass"]').waitFor();
    await page.locator('.entry-more-trigger').first().click();
    await page.locator('.entry-delete').click();
    await page.locator('#confirm-dialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#confirm-dialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId);
    assert.equal(await page.evaluate(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId), true, `${viewport.name}: cancelling a row action must restore focus to the visible More actions control`);

    await page.locator('.entry-more-trigger').first().click();
    await page.locator('.entry-edit').click();
    await page.locator('#edit-dialog[open]').waitFor();
    await page.locator('#edit-form [name="url"]').fill('http://localhost:3000/profile/');
    await page.locator('#edit-check-preview').click();
    await page.waitForFunction(() => document.querySelector('#edit-preview-status').textContent === 'Preview responded successfully.');
    assert.equal(await page.locator('#edit-preview-status').getAttribute('data-state'), 'success', `${viewport.name}: reachable local previews need a clear success state`);
    await page.locator('#edit-form [name="url"]').fill('https://example.test/profile/');
    await page.locator('#edit-check-preview').click();
    await page.waitForFunction(() => /External links are not checked automatically/.test(document.querySelector('#edit-preview-status').textContent));
    assert.equal(await page.locator('#edit-preview-status').getAttribute('data-state'), 'info', `${viewport.name}: remote links must be clearly marked as unchecked`);
    const editDialogWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(editDialogWidth <= viewport.width, `${viewport.name}: the preview check controls must not overflow`);
    await page.locator('#edit-cancel').click();
    await page.locator('#edit-dialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId);
    assert.equal(await page.evaluate(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId), true, `${viewport.name}: closing Edit must restore focus to the visible More actions control`);

    await page.locator('.entry-more-trigger').first().click();
    await page.locator('.entry-edit').click();
    await page.locator('#edit-save').click();
    await page.locator('#edit-dialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId);
    assert.equal(await page.evaluate(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId), true, `${viewport.name}: saving Edit must restore focus to the visible More actions control`);

    await page.locator('.entry-more-trigger').first().click();
    await page.locator('.entry-feedback').click();
    await page.locator('#feedback-dialog[open]').waitFor();
    assert.equal(await page.locator('#feedback-title').textContent(), 'Request a change');
    await page.locator('#feedback-form textarea').fill('Keep the card inside the mobile viewport.');
    await page.locator('#feedback-save').click();
    await page.locator('.review-feedback').waitFor();
    assert.equal(await page.locator('.review-feedback p').textContent(), 'Keep the card inside the mobile viewport.');
    assert.equal(await page.locator('.check').isChecked(), false, `${viewport.name}: requesting changes must leave the entry pending.`);
    await page.waitForFunction(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId);
    assert.equal(await page.evaluate(id => document.activeElement.matches(`[data-id="${id}"] .entry-more-trigger`), entryId), true, `${viewport.name}: sending feedback must return focus to the visible More actions control`);
    await page.locator('.entry-more-trigger').first().click();
    await page.locator('.entry-feedback').click();
    assert.equal(await page.locator('#feedback-title').textContent(), 'Edit reviewer feedback');
    await page.locator('#feedback-form textarea').fill('');
    await page.locator('#feedback-save').click();
    await page.locator('.review-feedback').waitFor({ state: 'detached' });

    fixture.push({
      id: 'a12bc34d-ef56-4789-9012-3456789abcde',
      summary: 'Plain handoff without screenshots',
      url: 'http://localhost:3000/plain/',
      details: 'Check the text and layout.',
      reviewed: 0,
      created_at: Date.UTC(2026, 11, 18, 19, 28),
      visuals: [],
    });
    await page.reload();
    await page.locator('#search').fill('plain handoff');
    await page.locator('#toolbar-actions > summary').click();
    assert.equal(await page.locator('#export-view').isVisible(), true, `${viewport.name}: keep Markdown export available for text-only entries`);
    assert.equal(await exportBundle.isVisible(), false, `${viewport.name}: hide the evidence bundle when filtered entries have no screenshots`);
    fixture.pop();

    await page.goto('http://qa-inbox.test/settings', { waitUntil: 'load' });
    await page.locator('#settings-page:not([hidden])').waitFor();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'skip-link', `${viewport.name}: Settings must expose the skip link first`);
    assert.equal(await page.locator('#skip-link').textContent(), 'Skip to settings');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'settings-page', `${viewport.name}: the Settings skip link must focus its destination`);
    const settings = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      cards: [...document.querySelectorAll('.settings-card')].map(card => {
        const bounds = card.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right };
      }),
    }));
    assert.ok(settings.document <= settings.viewport, `${viewport.name}: Settings overflows horizontally (${settings.document}px > ${settings.viewport}px)`);
    for (const card of settings.cards) {
      assert.ok(card.left >= 0 && card.right <= settings.viewport, `${viewport.name}: a Settings card exceeds the viewport`);
    }
    assert.match(await page.locator('#notifications-status').textContent(), /Desktop alerts are (off|not supported)|Alerts are blocked/);
    assert.equal(await page.locator('#notifications-status').getAttribute('aria-live'), 'polite');
    await page.locator('#settings-order').selectOption('oldest');
    assert.equal(await page.locator('#settings-saved').textContent(), 'Inbox order saved');
    await page.locator('#reset-settings').click();
    assert.equal(await page.locator('#settings-order').inputValue(), 'newest');
    assert.equal(await page.locator('#settings-saved').textContent(), 'All preferences reset to defaults');

    const backup = {
      format: 'ai-qa-inbox-settings',
      version: 3,
      preferences: { order: 'oldest', filter: 'reviewed', autoRefresh: '120', deleteMode: 'immediate', notifications: 'on', language: 'en' },
    };
    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      let failed = false;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'ai-qa-inbox.auto-refresh' && !failed) {
          failed = true;
          throw new Error('Storage quota reached');
        }
        return originalSetItem.call(this, key, value);
      };
      window.restoreStorage = () => { Storage.prototype.setItem = originalSetItem; };
    });
    await page.locator('#settings-file').setInputFiles({
      name: 'review-settings.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await page.waitForFunction(() => document.querySelector('#settings-backup-status').textContent === 'Could not save imported settings. Your previous preferences were restored where possible.');
    assert.equal(await page.locator('#settings-backup-status').textContent(), 'Could not save imported settings. Your previous preferences were restored where possible.');
    assert.equal(await page.evaluate(() => localStorage.getItem('ai-qa-inbox.order')), null, 'A partial import must roll back earlier writes.');
    await page.evaluate(() => window.restoreStorage());

    await page.locator('#settings-file').setInputFiles({
      name: 'review-settings.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await page.waitForFunction(() => document.querySelector('#settings-backup-status').textContent === 'Settings imported. Your Inbox view has been updated.');
    assert.equal(await page.locator('#settings-order').inputValue(), 'oldest');
    assert.equal(await page.locator('#settings-filter').inputValue(), 'reviewed');
    assert.equal(await page.locator('#settings-auto-refresh').inputValue(), '120');
    assert.equal(await page.locator('input[name="delete-mode"]:checked').inputValue(), 'immediate');
    assert.equal(await page.locator('#settings-backup-status').textContent(), 'Settings imported. Your Inbox view has been updated.');
    assert.equal(await page.evaluate(() => localStorage.getItem('ai-qa-inbox.search')), null, 'Import must not alter the saved search.');

    await page.locator('#settings-file').setInputFiles({
      name: 'invalid-settings.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...backup, preferences: { ...backup.preferences, order: 'invalid' } })),
    });
    await page.waitForFunction(() => document.querySelector('#settings-backup-status').textContent === 'This file is not a valid AI QA Inbox settings backup.');
    assert.equal(await page.locator('#settings-order').inputValue(), 'oldest', 'An invalid backup must leave current preferences unchanged.');
    assert.equal(await page.locator('#settings-backup-status').textContent(), 'This file is not a valid AI QA Inbox settings backup.');

    await page.locator('#settings-file').setInputFiles({
      name: 'oversized-settings.json',
      mimeType: 'application/json',
      buffer: Buffer.alloc(17 * 1024, ' '),
    });
    await page.waitForFunction(() => document.querySelector('#settings-backup-status').textContent === 'Settings backup is too large (maximum 16 KB).');
    assert.equal(await page.locator('#settings-order').inputValue(), 'oldest', 'An oversized backup must not change preferences.');

    await page.evaluate(() => {
      Object.defineProperty(localStorage, 'getItem', {
        configurable: true,
        value: () => { throw new Error('Storage disabled'); },
      });
    });
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#export-settings').click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'ai-qa-inbox-settings.json');
    const downloadPath = await download.path();
    const exported = JSON.parse(await readFile(downloadPath, 'utf8'));
    assert.deepEqual(exported.preferences, backup.preferences);
    assert.equal('search' in exported.preferences, false, 'Export must exclude the saved search.');
    await page.evaluate(() => localStorage.setItem('ai-qa-inbox.language', 'es'));
    await page.goto('http://qa-inbox.test/settings', { waitUntil: 'load' });
    assert.equal(await page.locator('#settings-page h1').textContent(), 'Ajustes', `${viewport.name}: Spanish Settings heading`);
    assert.equal(await page.locator('#settings-language').inputValue(), 'es');
    assert.equal(await page.locator('#settings-order option[value="oldest"]').textContent(), 'Más antiguos primero');
    assert.match(await page.locator('#notifications-status').textContent(), /^Los avisos están (desactivados|bloqueados)/);
    assert.equal(await page.locator('html').getAttribute('lang'), 'es');
    await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
    await page.evaluate(() => {
      localStorage.removeItem('ai-qa-inbox.search');
      localStorage.removeItem('ai-qa-inbox.filter');
    });
    await page.reload();
    try { await page.locator('.row').first().waitFor({ timeout: 5000 }); }
    catch (error) { console.error('Spanish Inbox diagnostics:', { pageErrors, status: await page.locator('#status').textContent(), search: await page.locator('#search').inputValue(), storedSearch: await page.evaluate(() => localStorage.getItem('ai-qa-inbox.search')) }); throw error; }
    assert.equal(await page.locator('#inbox-page h1').textContent(), 'Bandeja', `${viewport.name}: Spanish Inbox heading`);
    assert.equal(await page.locator('.row').first().locator('.summary').textContent(), fixture[0].summary, `${viewport.name}: keep agent-authored summaries unchanged`);
    assert.equal(await page.locator('#status').textContent(), '1 pendiente · 1 cambio', `${viewport.name}: localize the dynamic Inbox summary`);
    assert.equal(await toolbarActionsTrigger.textContent(), 'Acciones', `${viewport.name}: localize the compact toolbar action label`);
    assert.equal(await toolbarActionsTrigger.getAttribute('aria-label'), 'Acciones de la bandeja', `${viewport.name}: localize the toolbar action name for assistive technology`);
    assert.equal(await page.locator('.git-context-compare').textContent(), 'Abrir cambios confirmados ↗', `${viewport.name}: localize the GitHub comparison link`);
    assert.equal(await page.locator('.entry-compare').first().textContent(), 'Comparar');
    await page.locator('.entry-compare').first().click();
    assert.equal(await page.locator('#comparison-before').textContent(), 'Antes');
    assert.equal(await page.locator('#comparison-after').textContent(), 'Después');
    assert.equal(await page.locator('.comparison-wipe-label.before').textContent(), 'ANTES');
    assert.equal(await page.locator('.comparison-wipe-label.after').textContent(), 'DESPUÉS');

    const previousSummary = fixture[0].summary;
    fixture[0].summary = 'Latest handoff after reconnect';
    await page.evaluate(() => window.__inboxEventListeners.get('error')());
    assert.equal(await page.locator('#status').isVisible(), true, `${viewport.name}: show the live connection issue without adding permanent Inbox chrome`);
    assert.equal(await page.locator('#status').textContent(), 'Se han interrumpido las actualizaciones en vivo; esperando a que se restablezca la conexión.', `${viewport.name}: localize the reconnect notice`);
    await page.evaluate(() => window.__inboxEventListeners.get('open')());
    await page.getByText('Latest handoff after reconnect', { exact: true }).waitFor({ timeout: 3_000 });
    assert.equal(await page.locator('#status').textContent(), 'Conexión restablecida; se han cargado los últimos cambios.', `${viewport.name}: load and announce the latest queue after reconnecting`);
    fixture[0].summary = previousSummary;

    assert.deepEqual(pageErrors, [], `${viewport.name}: browser reported page errors`);

    console.log(`Inbox, Settings, comparison, onboarding, and live reconnect passed at ${viewport.name} (${viewport.width}×${viewport.height}).`);
    await context.close();
  }

  const liveReloadPage = await browser.newPage();
  let liveRevision = 'revision-one';
  let liveHtml = html.replace('@@DASHBOARD_REVISION@@', liveRevision);
  await liveReloadPage.route('http://qa-inbox.test/dashboard-revision', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ revision: liveRevision }),
  }));
  await liveReloadPage.route('http://qa-inbox.test/', route => route.fulfill({ status: 200, contentType: 'text/html', body: liveHtml }));
  await liveReloadPage.route('http://qa-inbox.test/entries', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await liveReloadPage.route('http://qa-inbox.test/undo-delete', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await liveReloadPage.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  liveRevision = 'revision-two';
  liveHtml = html.replace('@@DASHBOARD_REVISION@@', liveRevision);
  await liveReloadPage.waitForFunction(() => document.querySelector('meta[name="ai-qa-inbox-dashboard-revision"]')?.content === 'revision-two');
  console.log('Live dashboard edit triggered an automatic browser reload.');
  await liveReloadPage.close();

  const liveInboxPage = await browser.newPage();
  await liveInboxPage.addInitScript(() => localStorage.setItem('ai-qa-inbox.auto-refresh', '0'));
  let liveEntries = [];
  let liveProgress = [];
  await liveInboxPage.route('http://qa-inbox.test/dashboard-revision', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ revision: 'revision-one' }),
  }));
  await liveInboxPage.route('http://qa-inbox.test/', route => route.fulfill({ status: 200, contentType: 'text/html', body: html.replace('@@DASHBOARD_REVISION@@', 'revision-one') }));
  await liveInboxPage.route('http://qa-inbox.test/entries', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(liveEntries) }));
  await liveInboxPage.route('http://qa-inbox.test/progress', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(liveProgress) }));
  await liveInboxPage.route('http://qa-inbox.test/undo-delete', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await liveInboxPage.route('http://qa-inbox.test/events', async route => {
    await new Promise(resolve => setTimeout(resolve, 300));
    await route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'retry: 2000\n\nevent: inbox-change\ndata: {}\n\n' });
  });
  await liveInboxPage.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await liveInboxPage.getByText('You’re all caught up.', { exact: true }).waitFor();
  assert.equal(await liveInboxPage.locator('#agent-progress').isVisible(), false, 'the live Inbox should start without reserving space for agent progress');
  liveEntries = [{ ...fixture[0], summary: 'Arrived live from the agent', url: 'https://example.com/profile/' }];
  liveProgress = [{ agent: 'Codex', message: 'Running the final responsive checks', updated_at: Date.now() }];
  await liveInboxPage.getByText('Arrived live from the agent', { exact: true }).waitFor({ timeout: 3_000 });
  await liveInboxPage.getByText('Running the final responsive checks', { exact: true }).waitFor({ timeout: 3_000 });
  assert.equal(await liveInboxPage.locator('.row').count(), 1, 'live progress must stay outside the review queue');
  assert.equal(await liveInboxPage.locator('#agent-progress').isVisible(), true, 'a connected Inbox should show progress without a reload');
  console.log('A connected Inbox rendered a handoff and agent progress immediately with periodic auto-refresh disabled.');
  await liveInboxPage.close();
} finally {
  await browser.close();
}
