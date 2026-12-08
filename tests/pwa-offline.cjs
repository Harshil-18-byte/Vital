'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { cp, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { stagePwa } = require('../scripts/stage-pwa.cjs');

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
  const temp = await mkdtemp(path.join(tmpdir(), 'vital-upgrade-'));
  const source = path.join(__dirname, '../web');
  let releaseDir = path.join(temp, 'initial');
  let partialPrecacheBlocked = true;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const prefix = ['/blocked/', '/partial/', '/preview/', '/upgrade/', '/vital/'].find(prefix => url.pathname.startsWith(prefix));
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
      const body = await readFile(path.join(prefix === '/upgrade/' ? releaseDir : source, file));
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
    const firstRelease = await stagePwa(source, releaseDir);
    assert.equal(await stagePwa(source, path.join(temp, 'identical')), firstRelease);
    const changed = path.join(temp, 'changed');
    await cp(source, changed, { recursive: true });
    const changedIndex = path.join(changed, 'index.html');
    const html = await readFile(changedIndex, 'utf8');
    assert(html.includes('<title>VITAL.</title>'));
    await writeFile(changedIndex, html.replace('<title>VITAL.</title>', '<title>VITAL. Update verification</title>'));
    const secondDir = path.join(temp, 'updated');
    const secondRelease = await stagePwa(changed, secondDir);
    assert.notEqual(firstRelease, secondRelease);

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
    let partialPage = await partial.newPage();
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
    await partialPage.close();
    partialPage = await partial.newPage();
    await partial.setOffline(true);
    await partialPage.goto(partialRoot);
    await partialPage.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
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

    const upgrade = await browser.newContext();
    let installed = await upgrade.newPage();
    const updateUrl = origin + '/upgrade/';
    await installed.goto(updateUrl);
    await createProfile(installed);
    await installed.getByRole('button', { name: 'Add Water' }).click();
    await installed.locator('[name="ml"]').fill('265');
    await installed.getByRole('button', { name: 'SAVE', exact: true }).click();
    await installed.getByText('ml: 265', { exact: false }).waitFor();
    await installed.waitForFunction(async () =>
      (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
    await installed.reload();
    assert.equal(await installed.title(), 'VITAL.');
    releaseDir = secondDir;
    await installed.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update().then(() => {}));
    await installed.waitForFunction(async () =>
      (await navigator.serviceWorker.getRegistration())?.waiting?.state === 'installed', null, { timeout: 8000 });
    await installed.reload();
    assert.equal(await installed.title(), 'VITAL.');
    await installed.close();
    installed = await upgrade.newPage();
    await installed.goto(origin + '/not-vital');
    await installed.waitForFunction(async ([first, second]) => {
      const keys = await caches.keys();
      return !keys.includes('vital-app:/upgrade/:v' + first) &&
        keys.includes('vital-app:/upgrade/:v' + second);
    }, [firstRelease, secondRelease], { timeout: 8000 });
    await upgrade.setOffline(true);
    await installed.goto(updateUrl);
    assert.equal(await installed.title(), 'VITAL. Update verification');
    await installed.getByText('ml: 265', { exact: false }).waitFor();
    await upgrade.close();
    console.log('PWA update smoke passed: changed assets created a new release, active client stayed on its old shell, and the new shell reopened offline with existing records.');

    const installContext = await browser.newContext();
    const installPage = await installContext.newPage();
    await installPage.goto(origin + '/vital/');
    const installButton = installPage.getByRole('button', { name: 'Install VITAL', exact: true });
    assert(!await installButton.isVisible());
    async function offerInstall(shouldFail = false) {
      return installPage.evaluate(fail => {
        const event = new Event('beforeinstallprompt', { cancelable: true });
        event.prompt = async () => {
          window.testPromptCalls = (window.testPromptCalls || 0) + 1;
          if (fail) throw new Error('Prompt unavailable for this test');
          return { outcome: 'dismissed' };
        };
        window.dispatchEvent(event);
        return event.defaultPrevented;
      }, shouldFail);
    }
    assert(await offerInstall());
    await installButton.click();
    await installButton.waitFor({ state: 'hidden' });
    assert.equal(await installPage.evaluate(() => window.testPromptCalls), 1);
    assert(await offerInstall(true));
    await installButton.click();
    await installPage.getByRole('status').getByText('Could not open the install prompt.', { exact: false }).waitFor();
    await installPage.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    assert(!await installButton.isVisible());
    assert(!await offerInstall());
    assert(!await installButton.isVisible());
    await installContext.close();
    console.log('Install UI smoke passed: unsupported shows no button, browser eligibility enables one prompt, errors are announced, and installation hides the control.');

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
    const rollback = await page.evaluate(async () => {
      const initial = await tx('readonly', store => req(store.getAll()));
      const first = initial[0];
      const errors = [];
      try {
        await tx('readwrite', async store => {
          await req(store.clear());
          throw new Error('Interrupted after clearing records');
        });
      } catch (error) {
        errors.push(error.message);
      }
      const afterException = await tx('readonly', store => req(store.getAll()));
      try {
        await tx('readwrite', async store => {
          await req(store.clear());
          await req(store.add(first));
          await req(store.add(first));
        });
      } catch (error) {
        errors.push(error.name);
      }
      const afterConstraint = await tx('readonly', store => req(store.getAll()));
      return { errors, initial, afterException, afterConstraint };
    });
    assert.deepEqual(rollback.errors, ['Interrupted after clearing records', 'ConstraintError']);
    assert.deepEqual(rollback.afterException, rollback.initial);
    assert.deepEqual(rollback.afterConstraint, rollback.initial);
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
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Export encrypted backup' }).click();
    const passphrase = 'Offline test - long passphrase';
    await page.getByLabel('Backup passphrase', { exact: true }).fill(passphrase);
    await page.getByLabel('Confirm backup passphrase', { exact: true }).fill('different passphrase');
    await page.getByRole('button', { name: 'Encrypt and download' }).click();
    assert.equal(await page.getByLabel('Confirm backup passphrase', { exact: true })
      .evaluate(input => input.validationMessage), 'The passphrases do not match.');
    await page.getByLabel('Confirm backup passphrase', { exact: true }).fill(passphrase);
    const encryptedDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Encrypt and download' }).click();
    const encrypted = JSON.parse(await readFile(await (await encryptedDownload).path(), 'utf8'));
    assert.equal(encrypted.format, 'VITAL encrypted backup');
    assert.equal(encrypted.version, 1);
    assert.deepEqual(Object.keys(encrypted).sort(), ['ciphertext', 'format', 'iv', 'salt', 'version']);
    assert.equal(Buffer.from(encrypted.iv, 'base64').length, 12);
    assert.equal(Buffer.from(encrypted.salt, 'base64').length, 16);
    const imported = page.getByLabel('Restore backup', { exact: true });
    const importEncrypted = async (envelope, secret) => {
      await imported.setInputFiles({
        name: 'encrypted.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(envelope)),
      });
      await page.getByLabel('Backup passphrase', { exact: true }).fill(secret);
      await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    };
    const unlockError = ['alert',
      'Could not unlock the backup. Check the passphrase or use an undamaged file.'];
    await importEncrypted(encrypted, 'incorrect passphrase');
    await waitForDialog(dialogs, 4);
    assert.deepEqual(dialogs[3], unlockError);
    const corrupted = { ...encrypted, ciphertext:
      (encrypted.ciphertext.startsWith('A') ? 'B' : 'A') + encrypted.ciphertext.slice(1) };
    await importEncrypted(corrupted, passphrase);
    await waitForDialog(dialogs, 5);
    assert.deepEqual(dialogs[4], unlockError);
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByText('ml: 425', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('[name="ml"]').fill('510');
    await page.getByRole('button', { name: 'SAVE', exact: true }).click();
    await page.getByText('ml: 510', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await importEncrypted(encrypted, passphrase);
    await waitForDialog(dialogs, 6);
    assert.deepEqual(dialogs[5], ['confirm', 'Replace all local records?']);
    // Refresh replaces the Settings file picker after the write has committed.
    await imported.waitFor();
    await page.waitForFunction(async () =>
      (await tx('readonly', store => req(store.getAll())))
        .some(record => record.kind === 'Water' && record.data.ml === 425));
    await page.reload();
    await page.getByText('ml: 425', { exact: false }).waitFor();
    console.log('Encrypted backup smoke passed: incorrect passphrases and modified ciphertext were rejected; offline restore persisted.');
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    const selectedDate = page.locator('#main input[type=date]');
    await selectedDate.fill('2024-05-10');
    await page.getByRole('button', { name: 'Add Weight' }).click();
    await page.locator('[name=kg]').fill('71');
    await page.getByRole('button', { name: 'SAVE', exact: true }).click();
    await page.getByText('2024-05-10 · kg: 71', { exact: true }).waitFor();
    await selectedDate.fill('2024-05-20');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.locator('[name=kg]').fill('72');
    await page.getByRole('button', { name: 'SAVE', exact: true }).click();
    await page.getByText('2024-05-10 · kg: 72', { exact: true }).waitFor();
    await selectedDate.fill('');
    assert.equal(await selectedDate.inputValue(), '2024-05-20');
    await page.reload();
    await page.getByRole('button', { name: 'Progress', exact: true }).click();
    await page.getByText('2024-05-10 · kg: 72', { exact: true }).waitFor();
    console.log('Historical edit smoke passed: a weight entry kept its original date during an offline edit and after reload.');
    await page.getByRole('button', { name: 'Food', exact: true }).click();
    const energyTile = page.locator('.tile').filter({ hasText: 'Logged energy' });
    await energyTile.getByText('No food logged', { exact: true }).waitFor();
    async function addFood(name, kcal) {
      await page.getByRole('button', { name: 'Add Food', exact: true }).click();
      await page.locator('[name=name]').fill(name);
      await page.locator('[name=grams]').fill('50');
      if (kcal !== null) await page.locator('[name=kcal]').fill(String(kcal));
      await page.getByRole('button', { name: 'SAVE', exact: true }).click();
      await page.getByText('name: ' + name, { exact: false }).waitFor();
    }
    await addFood('Food without recorded nutrients', null);
    await energyTile.getByText('Unknown', { exact: true }).waitFor();
    await addFood('Food with explicitly zero energy', 0);
    await energyTile.getByText('0 kcal (partial)', { exact: true }).waitFor();
    await addFood('Food with measured energy', 80);
    await energyTile.getByText('40 kcal (partial)', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByText('Incomplete food energy data', { exact: true }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Food', exact: true }).click();
    await energyTile.getByText('40 kcal (partial)', { exact: true }).waitFor();
    console.log('Nutrition smoke passed: missing energy remained unknown; measured zero and serving totals stayed distinct offline and after reload.');
    await page.getByRole('button', { name: 'Add Catalog', exact: true }).click();
    await page.locator('[name=name]').fill('Saved catalog test label');
    await page.locator('[name=barcode]').fill('012345678905');
    await page.locator('[name=kcal]').fill('100');
    await page.getByRole('button', { name: 'SAVE', exact: true }).click();
    await page.getByText('name: Saved catalog test label', { exact: false }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Food', exact: true }).click();
    let foodRequests = 0;
    page.on('request', request => {
      if (new URL(request.url()).hostname.endsWith('openfoodfacts.org')) foodRequests++;
    });
    page.removeAllListeners('dialog');
    page.once('dialog', dialog => dialog.accept(' 012345678905 '));
    await page.getByRole('button', { name: 'Look up packaged food barcode' }).click();
    const foodForm = page.getByRole('dialog');
    await foodForm.getByRole('heading', { name: 'Food', exact: true }).waitFor();
    assert.equal(await foodForm.locator('[name=name]').inputValue(), 'Saved catalog test label');
    await foodForm.locator('[name=grams]').fill('10');
    await foodForm.getByRole('button', { name: 'SAVE', exact: true }).click();
    await energyTile.getByText('50 kcal (partial)', { exact: true }).waitFor();
    assert.equal(foodRequests, 0);
    console.log('Saved barcode smoke passed: a locally saved label opened offline without a network request.');
    assert.deepEqual(errors, []);
    console.log('Backup smoke passed: duplicate and malformed imports rejected without replacement; exported records restored offline and survived reload.');
    console.log('PWA browser smoke passed: first visit, worker activation, offline query navigation, IndexedDB read and edit after reload, and unknown path 404.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
    await rm(temp, { recursive: true, force: true });
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
