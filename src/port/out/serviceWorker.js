// The build supplies BUILD_REVISION and PRECACHE_FILES alongside this code.
const scope = self.registration.scope;
const cachePrefix = `strobe-tuner:${scope}:`;
const cacheName = cachePrefix + BUILD_REVISION;
const homeUrl = new URL('./', scope).href;
const indexUrl = new URL('index.html', scope).href;
const appAssetUrls = new Set(PRECACHE_FILES.map((file) => new URL(file, scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil(precacheBuild());
});

async function precacheBuild() {
  const cache = await caches.open(cacheName);
  const requests = Array.from(appAssetUrls, (url) => new Request(url, { cache: 'reload' }));
  await cache.addAll(requests);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(activateBuild());
});

async function activateBuild() {
  // Updates wait for the previous build's tabs to close before removing its files.
  const cacheNames = await caches.keys();
  const outdatedCaches = cacheNames.filter((name) => name.startsWith(cachePrefix) && name !== cacheName);
  await Promise.all(outdatedCaches.map((name) => caches.delete(name)));
  await self.clients.claim();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.search = '';
  const assetUrl = url.href === homeUrl ? indexUrl : url.href;
  if (appAssetUrls.has(assetUrl)) event.respondWith(serveAsset(assetUrl, request));
});

async function serveAsset(assetUrl, request) {
  const cache = await caches.open(cacheName);
  return (await cache.match(assetUrl)) ?? fetch(request);
}
