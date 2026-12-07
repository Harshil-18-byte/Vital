'use strict';

const { createHash } = require('node:crypto');
const { mkdir, readFile, readdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

async function stagePwa(source, destination) {
  const entries = await readdir(source, { withFileTypes: true });
  const names = entries.map(entry => entry.name).sort();
  if (entries.some(entry => !entry.isFile()) || !names.includes('sw.js')) {
    throw new Error('Expected a flat VITAL web directory containing sw.js');
  }
  const files = new Map(await Promise.all(names.map(async name =>
    [name, await readFile(path.join(source, name))])));
  const hash = createHash('sha256');
  for (const [name, bytes] of files) {
    hash.update(JSON.stringify([name, bytes.length]));
    hash.update(bytes);
  }
  const release = hash.digest('hex');
  const marker = /const CACHE_VERSION = '\d+'; \/\/ Stamped for deployment\./g;
  const worker = files.get('sw.js').toString('utf8');
  if ([...worker.matchAll(marker)].length !== 1) {
    throw new Error('Expected exactly one PWA cache-version marker');
  }
  files.set('sw.js', worker.replace(marker, `const CACHE_VERSION = '${release}';`));
  // Require a new directory so stale deployment files cannot leak into the upload.
  await mkdir(destination);
  await Promise.all([...files].map(([name, bytes]) =>
    writeFile(path.join(destination, name), bytes)));
  return release;
}

module.exports = { stagePwa };

if (require.main === module) {
  const [source, destination] = process.argv.slice(2);
  if (!source || !destination) {
    console.error('Usage: node scripts/stage-pwa.cjs <web directory> <new output directory>');
    process.exitCode = 1;
  } else {
    stagePwa(source, destination).then(release => console.log('PWA release:', release)).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}
