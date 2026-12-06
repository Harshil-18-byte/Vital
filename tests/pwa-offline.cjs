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

async function run() {
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (!url.pathname.startsWith('/vital/')) {
      response.writeHead(404).end();
      return;
    }
    const file = url.pathname.slice('/vital/'.length) || 'index.html';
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
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const app = 'http://127.0.0.1:' + server.address().port + '/vital/';
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(app + '?source=install');
    await page.getByRole('button', { name: 'GET STARTED' }).click();
    for (const [name, value] of Object.entries({
      name: 'Browser test profile', age: '30', height: '170', start: '70',
      goal: '70', activity: '1.2',
    })) await page.locator('[name="' + name + '"]').fill(value);
    await page.getByRole('button', { name: 'SAVE', exact: true }).click();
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
    assert.deepEqual(errors, []);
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
