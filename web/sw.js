'use strict';

const CACHE_VERSION = '10'; // Stamped for deployment.
const scope = self.registration.scope;
const root = new URL('./', scope);
const cachePrefix = 'vital-app:' + root.pathname + ':v';
const CACHE = cachePrefix + CACHE_VERSION;
const shell = new URL('index.html', scope);
const assets = [
  './', 'index.html', 'style.css', 'app.js', 'engine.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
].map(path => new URL(path, scope).href);
const assetSet = new Set(assets);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(
    assets.map(url => new Request(url, { cache: 'reload' })),
  )));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => {
      if (!key.startsWith(cachePrefix)) return false;
      const version = key.slice(cachePrefix.length);
      return key !== CACHE && /^(?:\d+|[a-f0-9]{64})$/.test(version);
    })
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== root.origin) return;

  // Launch parameters must not make the installed shell require a network.
  if (request.mode === 'navigate' &&
      (url.pathname === root.pathname || url.pathname === shell.pathname)) {
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(shell.href)) || fetch(request)));
    return;
  }

  // APIs and unrelated same-origin requests never use the app-shell cache.
  if (assetSet.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(request)) || fetch(request)));
  }
});
