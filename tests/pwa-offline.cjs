'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const mime = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

async function waitForDialog(dialogs, count) {
  for (let attempt = 0; attempt < 60 && dialogs.length < count; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.equal(dialogs.length, count);
}

async function createProfile(page) {
  await page.getByRole('button', { name: 'GET STARTED' }).click();
  for (const [name, value] of Object.entries({
    name: 'Browser test profile', age: '30', height: '170', start: '70',
    goal: '70', activity: '1.2',
  })) await page.locator('[name="' + name + '"]').fill(value);
  await page.getByRole('button', { name: 'SAVE', exact: true }).click();
}

async function run() {
  let partialPrecacheBlocked = true;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const prefix = ['/blocked/', '/partial/', '/preview/', '/vital/'].find(prefix => url.pathname.startsWith(prefix));
    if (!prefix) {
      response.writeHead(404).end();
      return;
    }
    const file = url.pathname.slice(prefix.length) || 'index.html';
    if ((prefix === '/blocked/' && file === 'sw.js') ||
        (prefix === '/partial/' && file === 'icon-512.png' && partialPrecacheBlocked)) {
      response.writeHead(503).end();
      return;
    }
    if (!/^[a-z0-9][a-z0-9.-]*$/i.test(file)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const body = await readFile(path.join(__dirname, '../web', file));
      response.writeHead(200, {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      }).end(body);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
    }
  });
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).on('error', reject));
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--no-sandbox'],
    });
    const blocked = await browser.newContext();
    const blockedPage = await blocked.newPage();
    blockedPage.setDefaultTimeout(6000);
    await blockedPage.goto('http://127.0.0.1:' + server.address().port + '/blocked/');
    await blockedPage.getByRole('status').getByText('Offline setup failed.', { exact: false }).waitFor();
    await createProfile(blockedPage);
    await blockedPage.getByRole('button', { name: 'Add Water' }).click();
    await blockedPage.locator('[name="ml"]').fill('180');
    await blockedPage.getByRole('button', { name: 'SAVE', exact: true }).click();
    await blockedPage.getByText('ml: 180', { exact: false }).waitFor();
    await blockedPage.reload();
    await blockedPage.getByText('ml: 180', { exact: false }).waitFor();
    await blocked.close();
    console.log('Registration failure smoke passed: an unavailable worker did not block onboarding or saved records.');

    const partial = await browser.newContext();
    const partialPage = await partial.newPage();
    const partialRoot = 'http://127.0.0.1:' + server.address().port + '/partial/';
    await partialPage.goto(partialRoot);
    await partialPage.getByRole('status').getByText('Offline setup failed.', { exact: false }).waitFor({ timeout: 8000 });
    await createProfile(partialPage);
    await partialPage.getByRole('button', { name: 'Add Water' }).click();
    await partialPage.locator('[name="ml"]').fill('120');
    await partialPage.getByRole('button', { name: 'SAVE', exact: true }).click();
    await partialPage.getByText('ml: 120', { exact: false }).waitFor({ timeout: 8000 });
    partialPrecacheBlocked = false;
    await partialPage.reload();
    await partialPage.waitForFunction(async () =>
      (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', null, { timeout: 8000 });
    await partialPage.reload();
    await partialPage.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await partial.setOffline(true);
    await partialPage.reload();
    await partialPage.getByText('ml: 120', { exact: false }).waitFor({ timeout: 8000 });
    assert(!await partialPage.getByRole('status').isVisible());
    await partial.close();
    console.log('Precache failure smoke passed: local records remain usable and offline launch recovers after the asset is restored.');

    const sharedOrigin = await browser.newContext();
    const primary = await sharedOrigin.newPage();
    const preview = await sharedOrigin.newPage();
    const origin = 'http://127.0.0.1:' + server.address().port;
    // Use an unchanged page outside both registrations to seed other caches.
    await preview.goto(origin + '/not-vital');
    await preview.evaluate(async () => {
      await caches.open('vital-v1');
      await caches.open('vital-app:/vital/:v1');
      await caches.open('vital-app:/preview/:v1');
    });
    await primary.goto(origin + '/vital/');
    await primary.waitForFunction(async () =>
      (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', null, { timeout: 8000 });
    await primary.waitForFunction(async () => {
      const keys = await caches.keys();
      return !keys.includes('vital-app:/vital/:v1') &&
        keys.includes('vital-app:/preview/:v1') && keys.includes('vital-v1');
    }, null, { timeout: 8000 });
    await preview.goto(origin + '/preview/');
    await preview.waitForFunction(async () =>
      (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', null, { timeout: 8000 });
    for (const [p, scope] of [[primary, '/vital/'], [preview, '/preview/']]) {
      await p.waitForFunction(async scope => {
        const names = (await caches.keys()).filter(k => k.startsWith('vital-app:' + scope + ':v'));
        if (names.length !== 1 || names[0].endsWith(':v1')) return false;
        const paths = (await (await caches.open(names[0])).keys()).map(r => new URL(r.url).pathname);
        return paths.includes(scope + 'index.html') && paths.every(p => p.startsWith(scope));
      }, scope, { timeout: 8000 });
    }
    for (const p of [primary, preview]) await p.reload();
    await sharedOrigin.setOffline(true);
    for (const p of [primary, preview]) {
      await p.reload();
      await p.getByRole('button', { name: 'GET STARTED' }).waitFor({ timeout: 8000 });
    }
    await sharedOrigin.close();
    console.log('Cache scope smoke passed: both installations reopen offline without sharing or deleting each other’s cache.');

    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const app = 'http://127.0.0.1:' + server.address().port + '/vital/';
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(app + '?source=install');
    await createProfile(page);
    await page.getByRole('button', { name: 'Add Water' }).click();
    await page.locator('[name="ml"]').fill('275');
    await page.getByRole('button', { name: 'SAVE', exact: true }).click();
    await page.getByText('ml: 275', { exact: false }).waitFor();
    await page.waitForFunction(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return Boolean(registration?.active);
    });
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    assert.equal((await page.goto(app + 'unknown')).status(), 404);

    await context.setOffline(true);
    for (const start of ['?source=install', 'index.html?source=shortcut']) {
      await page.goto(app + start);
      await page.getByText('ml: 275', { exact: false }).waitFor();
    }
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('[name="ml"]').fill('350');
    await page.getByRole('button', { name: 'SAVE', exact: true }).click();
    await page.getByText('ml: 350', { exact: false }).waitFor();
    await page.reload();
    await page.getByText('ml: 350', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const picker = page.locator('input[type=file]');
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export backup' }).click();
    const backup = JSON.parse(await readFile(await (await downloadEvent).path(), 'utf8'));
    const water = backup.records.find(record => record.kind === 'Water');
    assert.equal(water.data.ml, 350);
    const dialogs = [];
    page.on('dialog', async dialog => {
      dialogs.push([dialog.type(), dialog.message()]);
      await dialog.accept();
    });
    const upload = (fileName, records) => picker.setInputFiles({
      name: fileName, mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ version: 1, records })),
    });
    await upload('duplicate.json', [...backup.records, { ...water, data: { ml: 999 } }]);
    await waitForDialog(dialogs, 1);
    assert.deepEqual(dialogs[0], ['alert', 'Invalid backup: duplicate record ID.']);
    await upload('malformed.json', [{ ...water, data: [] }]);
    await waitForDialog(dialogs, 2);
    assert.equal(dialogs[1][0], 'alert');
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByText('ml: 350', { exact: false }).waitFor();

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await upload('valid.json', backup.records.map(record =>
      record.id === water.id ? { ...record, data: { ml: 425 } } : record));
    await waitForDialog(dialogs, 3);
    assert.deepEqual(dialogs[2], ['confirm', 'Replace all local records?']);
    await page.waitForFunction(async () => {
      const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open('vital', 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const value = await new Promise((resolve, reject) => {
        const request = database.transaction('records').objectStore('records').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      database.close();
      return value.some(record => record.kind === 'Water' && record.data.ml === 425);
    });
    await page.reload();
    await page.getByText('ml: 425', { exact: false }).waitFor();
    assert.deepEqual(errors, []);
    console.log('Backup smoke passed: duplicate and malformed imports rejected without replacement; exported records restored offline and survived reload.');
    console.log('PWA browser smoke passed: first visit, worker activation, offline query navigation, IndexedDB read and edit after reload, and unknown path 404.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
