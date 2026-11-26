'use strict';

const cacheName = 'ensemble-install-v2';
const scope = new URL(self.registration.scope);
const local = path => new URL(path, scope).href;
const offlinePage = local('./offline.html');
const assets = [
  './', './offline.html', './style.css', './launcher.js', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './icon-maskable.png'
].map(local);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(assets.map(url => new Request(url, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('ensemble-install-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  if (request.mode === 'navigate' && url.pathname === scope.pathname) {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match(offlinePage))));
  } else if (assets.includes(url.href)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(response => response || fetch(request)));
  }
});
