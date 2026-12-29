const prefix = 'put-app-' + new URL(self.registration.scope).pathname + ':';
const cacheName = prefix + 'BUILD_VERSION';
const appFiles = BUILD_ASSETS;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(appFiles.map(file =>
    new Request(new URL(file, self.registration.scope), { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = new URL(request.url).pathname;
  if (path.endsWith('.php') || path.endsWith('.sql')) return;
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(new URL('./', self.registration.scope)))
      .then(saved => saved ?? fetch(request)));
  } else if (appFiles.some(file => new URL(file, self.registration.scope).href === request.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(saved => saved ?? fetch(request)));
  }
});
