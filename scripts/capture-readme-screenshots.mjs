import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dashboardPath = fileURLToPath(new URL('../dashboard.html', import.meta.url));
const packagePath = fileURLToPath(new URL('../package.json', import.meta.url));
const screenshotDirectory = fileURLToPath(new URL('../docs/images/', import.meta.url));
const beforeId = 'c41b1bb3-b4d9-4bf8-a77a-c6a1a1ce3e17';
let showEmptyInbox = false;
let spanishContent = false;
let liveProgress = true;
const entries = [
  {
    id: beforeId,
    summary: 'Polish the profile card layout',
    url: 'http://localhost:3000/profile/',
    details: 'Open /profile and check the updated card spacing, team label, and edit action. Confirm it fits at mobile widths.',
    checks_status: 'passed',
    checks: 'npm test',
    review_feedback: 'The card still overflows on narrow phones. Please tighten the spacing below 390 px.',
    commit_ref: 'a1b2c3d',
    commit_url: 'https://github.com/example-app/web/commit/a1b2c3d',
    reviewed: 0,
    created_at: Date.UTC(2026, 11, 18, 19, 30),
    image_label: 'Desktop',
    image_url: `/entries/${beforeId}/image`,
    before_image_url: `/entries/${beforeId}/before-image`,
    visuals: [],
  },
  {
    id: '84cbd35e-f70c-4c7f-aa12-a2c71d294193',
    summary: 'Make project filters easier to scan',
    url: 'http://localhost:3000/projects/',
    details: 'Check the filter labels at desktop and mobile widths.',
    commit_ref: 'd4e5f6a',
    commit_url: 'https://github.com/example-app/web/commit/d4e5f6a',
    reviewed: 1,
    created_at: Date.UTC(2026, 11, 17, 15, 0),
    image_label: null,
    image_url: null,
    before_image_url: null,
    visuals: [],
  },
];

function profileImage(after) {
  const avatar = after ? '#17634c' : '#bad3c4';
  const role = after ? 'Senior product designer' : 'Product designer';
  const tag = after ? 'Design systems' : 'Member';
  const button = after
    ? '<rect x="844" y="192" width="148" height="42" rx="8" fill="#17634c"/><text x="918" y="219" text-anchor="middle" fill="white" font-size="16" font-weight="700">Edit profile</text>'
    : '<rect x="844" y="192" width="148" height="42" rx="8" fill="white" stroke="#d7e2da"/><text x="918" y="219" text-anchor="middle" fill="#17634c" font-size="16" font-weight="700">Edit profile</text>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
    <rect width="1280" height="720" fill="#f2f5f2"/>
    <rect width="1280" height="76" fill="white"/>
    <circle cx="70" cy="38" r="17" fill="#17634c"/>
    <text x="101" y="45" fill="#18241e" font-family="Arial,sans-serif" font-size="22" font-weight="700">Acme Studio</text>
    <text x="1110" y="44" text-anchor="end" fill="#718078" font-family="Arial,sans-serif" font-size="15">Profile settings</text>
    <rect x="180" y="125" width="920" height="525" rx="24" fill="white" stroke="#dce4de"/>
    ${button}
    <rect x="270" y="260" width="740" height="300" rx="20" fill="#f7faf8" stroke="#dce4de"/>
    <circle cx="385" cy="350" r="52" fill="${avatar}"/>
    <text x="385" y="360" text-anchor="middle" fill="white" font-family="Arial,sans-serif" font-size="26" font-weight="700">AM</text>
    <text x="470" y="335" fill="#18241e" font-family="Arial,sans-serif" font-size="26" font-weight="700">Alex Morgan</text>
    <text x="470" y="370" fill="#718078" font-family="Arial,sans-serif" font-size="17">${role}</text>
    <rect x="470" y="390" width="132" height="30" rx="15" fill="#e7f2eb"/>
    <text x="536" y="410" text-anchor="middle" fill="#17634c" font-family="Arial,sans-serif" font-size="14" font-weight="700">${tag}</text>
    <path d="M310 458H970" stroke="#dce4de"/>
    <text x="315" y="495" fill="#718078" font-family="Arial,sans-serif" font-size="12" font-weight="700">EMAIL</text>
    <text x="315" y="525" fill="#26362d" font-family="Arial,sans-serif" font-size="16">alex.morgan@example.com</text>
    <text x="690" y="495" fill="#718078" font-family="Arial,sans-serif" font-size="12" font-weight="700">TIME ZONE</text>
    <text x="690" y="525" fill="#26362d" font-family="Arial,sans-serif" font-size="16">${after ? 'Pacific Time (UTC−8)' : 'Eastern Time (UTC−5)'}</text>
  </svg>`;
}

async function waitForVisualEvidence(page) {
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('.visual-comparison .details-image')];
    return images.length === 2 && images.every(image => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);
  }, null, { timeout: 10_000 });
}

const html = (await readFile(dashboardPath, 'utf8'))
  .replaceAll('@@PROJECT_NAME@@', 'example-app')
  .replaceAll('@@VERSION@@', JSON.parse(await readFile(packagePath, 'utf8')).version);
const browser = await chromium.launch({ headless: true });

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(timestamp => {
    const NativeDate = Date;
    class StableDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [timestamp])); }
      static now() { return timestamp; }
    }
    window.Date = StableDate;
    class ScreenshotNotification {}
    ScreenshotNotification.permission = 'default';
    ScreenshotNotification.requestPermission = async () => 'default';
    Object.defineProperty(window, 'Notification', { configurable: true, value: ScreenshotNotification });
  }, Date.UTC(2026, 11, 19, 20, 20));
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('http://qa-inbox.test/**', async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/' || pathname === '/settings') {
      return route.fulfill({ contentType: 'text/html', body: html });
    }
    if (pathname === '/entries') {
      const localizedEntries = entries.map((entry, index) => index === 0 ? {
        ...entry,
        summary: 'Ajustar el diseño de la tarjeta de perfil',
        details: 'Abre /profile y revisa el espaciado, la etiqueta del equipo y el botón de edición. Confirma que cabe en móvil.',
        review_feedback: 'La tarjeta aún se desborda en móviles estrechos. Ajusta el espaciado por debajo de 390 px.',
      } : {
        ...entry,
        summary: 'Facilitar la lectura de los filtros del proyecto',
        details: 'Revisa las etiquetas de los filtros en escritorio y móvil.',
      });
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(showEmptyInbox ? [] : spanishContent ? localizedEntries : entries) });
    }
    if (pathname === '/progress') {
      const progress = liveProgress ? [{
        agent: 'Codex',
        message: spanishContent ? 'Comprobando la vista móvil' : 'Running the mobile checks',
        updated_at: Date.UTC(2026, 11, 19, 20, 19),
      }] : [];
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(progress) });
    }
    if (pathname === '/undo-delete') return route.fulfill({ status: 404 });
    if (pathname === `/entries/${beforeId}/before-image`) {
      return route.fulfill({ contentType: 'image/svg+xml', body: profileImage(false) });
    }
    if (pathname === `/entries/${beforeId}/image`) {
      return route.fulfill({ contentType: 'image/svg+xml', body: profileImage(true) });
    }
    return route.fulfill({ status: 404, body: 'Not found' });
  });

  await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await page.locator('.row').first().waitFor();
  await page.locator('.agent-progress-item').waitFor();
  assert.equal(await page.locator('.agent-progress-message').first().textContent(), 'Running the mobile checks');
  assert.equal(await page.locator('.row').first().locator('.entry-time').textContent().then(value => value.startsWith('Added ')), true);
  assert.equal(await page.locator('.entry-time').filter({ hasText: 'Date unavailable' }).count(), 0);
  const desktopRowLayout = await page.locator('.row').first().evaluate(row => {
    const summary = row.querySelector('.summary').getBoundingClientRect();
    const actions = row.querySelector('.entry-actions').getBoundingClientRect();
    return Math.abs((summary.top + summary.bottom) / 2 - (actions.top + actions.bottom) / 2) <= 2;
  });
  assert.equal(desktopRowLayout, true, 'row actions should sit alongside the summary above the metadata');
  await page.locator('.row').first().locator('.details > summary').click();
  await page.locator('.row').first().locator('.details-image').first().waitFor();
  await waitForVisualEvidence(page);
  await page.screenshot({ path: `${screenshotDirectory}dashboard.png`, fullPage: true, animations: 'disabled' });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await page.locator('.row').first().waitFor();
  await page.locator('.agent-progress-item').waitFor();
  assert.equal(await page.locator('.brand').isVisible(), true, 'the mobile Inbox should keep its brand and home link visible');
  await page.locator('.review-feedback').first().evaluate(details => { details.open = false; });
  const mobileRowLayout = await page.locator('.row').first().evaluate(row => {
    const summary = row.querySelector('.summary').getBoundingClientRect();
    const meta = row.querySelector('.meta').getBoundingClientRect();
    const actions = row.querySelector('.entry-actions').getBoundingClientRect();
    return summary.right <= actions.left && meta.right <= actions.left
      && Math.abs((summary.top + summary.bottom) / 2 - (actions.top + actions.bottom) / 2) <= 2;
  });
  assert.equal(mobileRowLayout, true, 'mobile row actions should align with the summary above metadata without overlap');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'the mobile Inbox should not require horizontal scrolling');
  await page.screenshot({ path: `${screenshotDirectory}dashboard-mobile.png`, fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await page.locator('.row').first().waitFor();
  await page.locator('.agent-progress-item').waitFor();

  await page.locator('.entry-compare').first().click();
  await page.locator('#comparison-before').waitFor();
  await page.locator('#comparison-reveal').click();
  await page.waitForFunction(() => {
    const before = document.querySelector('#comparison-wipe-before');
    const after = document.querySelector('#comparison-wipe-after');
    return before?.complete && before.naturalWidth && after?.complete && after.naturalWidth;
  });
  await page.locator('#comparison-wipe-before, #comparison-wipe-after').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${screenshotDirectory}comparison.png`, animations: 'disabled' });

  await page.goto('http://qa-inbox.test/settings', { waitUntil: 'load' });
  await page.locator('#settings-page:not([hidden])').waitFor();
  assert.equal(await page.locator('#enable-notifications').isEnabled(), true, 'the README settings screenshot should show desktop alerts available to enable');
  assert.match(await page.locator('#notifications-status').textContent(), /Desktop alerts are off/);
  await page.screenshot({ path: `${screenshotDirectory}settings.png`, fullPage: true, animations: 'disabled' });

  showEmptyInbox = true;
  liveProgress = false;
  await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await page.locator('.empty-command').waitFor();
  await page.locator('.empty-command').evaluate(details => { details.open = true; });
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${screenshotDirectory}first-run.png`, fullPage: true, animations: 'disabled' });

  showEmptyInbox = false;
  spanishContent = true;
  liveProgress = true;
  await page.evaluate(() => localStorage.setItem('ai-qa-inbox.language', 'es'));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.trim() === 'Bandeja');
  try { await page.locator('.row').first().waitFor({ timeout: 5000 }); }
  catch (error) { console.error('Spanish Inbox diagnostics:', { url: page.url(), pageErrors, showEmptyInbox }); throw error; }
  assert.equal(await page.locator('.checks-badge').first().textContent(), 'Agente: correctas', 'the Spanish screenshot should identify check results as agent-reported');
  assert.equal(await page.locator('.checks-badge').first().getAttribute('aria-label'), 'Informadas por el agente: pruebas correctas');
  assert.equal(await page.locator('.brand').isVisible(), true, 'the Spanish mobile Inbox should keep its brand and home link visible');
  await page.locator('.agent-progress-item').waitFor();
  assert.equal(await page.locator('.agent-progress-message').first().textContent(), 'Comprobando la vista móvil');
  await page.locator('.review-feedback').first().evaluate(details => { details.open = false; });
  const spanishMobileRowLayout = await page.locator('.row').first().evaluate(row => {
    const summary = row.querySelector('.summary').getBoundingClientRect();
    const meta = row.querySelector('.meta').getBoundingClientRect();
    const actions = row.querySelector('.entry-actions').getBoundingClientRect();
    return summary.right <= actions.left && meta.right <= actions.left
      && Math.abs((summary.top + summary.bottom) / 2 - (actions.top + actions.bottom) / 2) <= 2;
  });
  assert.equal(spanishMobileRowLayout, true, 'Spanish mobile row actions should align with the summary above metadata without overlap');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'the Spanish mobile Inbox should not require horizontal scrolling');
  await page.screenshot({ path: `${screenshotDirectory}dashboard-mobile-es.png`, fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.trim() === 'Bandeja');
  await page.locator('.row').first().waitFor();
  await page.locator('.row').first().locator('.details > summary').click();
  assert.equal(await page.locator('.row').first().locator('.git-context-heading').first().textContent(), 'Pruebas informadas por el agente');
  assert.equal(await page.getByText('La bandeja no ejecuta ni verifica estos comandos.', { exact: true }).count(), 1);
  await page.locator('.row').first().locator('.details-image').first().waitFor();
  await waitForVisualEvidence(page);
  await page.screenshot({ path: `${screenshotDirectory}dashboard-es.png`, fullPage: true, animations: 'disabled' });

  await page.locator('.entry-compare').first().click();
  await page.locator('#comparison-before').waitFor();
  await page.waitForFunction(() => document.querySelector('#comparison-title')?.textContent === 'Comparativa visual');
  await page.locator('#comparison-reveal').click();
  await page.waitForFunction(() => {
    const before = document.querySelector('#comparison-wipe-before');
    const after = document.querySelector('#comparison-wipe-after');
    return before?.complete && before.naturalWidth && after?.complete && after.naturalWidth;
  });
  await page.locator('#comparison-wipe-before, #comparison-wipe-after').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${screenshotDirectory}comparison-es.png`, animations: 'disabled' });

  await page.goto('http://qa-inbox.test/settings', { waitUntil: 'load' });
  await page.locator('#settings-page:not([hidden])').waitFor();
  assert.equal(await page.locator('#enable-notifications').isEnabled(), true, 'the Spanish README settings screenshot should show desktop alerts available to enable');
  assert.match(await page.locator('#notifications-status').textContent(), /Los avisos están desactivados/);
  await page.screenshot({ path: `${screenshotDirectory}settings-es.png`, fullPage: true, animations: 'disabled' });

  showEmptyInbox = true;
  await page.goto('http://qa-inbox.test/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.trim() === 'Bandeja');
  await page.locator('.empty-command').waitFor();
  await page.locator('.empty-command').evaluate(details => { details.open = true; });
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${screenshotDirectory}first-run-es.png`, fullPage: true, animations: 'disabled' });

  assert.deepEqual(pageErrors, [], 'README screenshot pages should render without browser errors');
  await context.close();
  console.log('Updated desktop and mobile Inbox, Settings, comparison, and first-run screenshots in docs/images/.');
} finally {
  await browser.close();
}
