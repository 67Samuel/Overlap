const VERSION = 'v2';
const CACHE_PREFIX = 'overlap-';
const SHELL_CACHE = `${CACHE_PREFIX}shell-${VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${VERSION}`;
const RUNTIME_LIMIT = 40;

const SHELL = [
  './',
  './app.js',
  './config.js',
  './smartfill.js',
  './updates.js',
  './styles.css',
  './manifest.webmanifest',
  './favicon.svg',
  './favicon-32x32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];

const ROOT_URL = new URL('./', self.location).href;
const CORE_PATHS = new Set(SHELL.map((path) => new URL(path, self.location).pathname));

function isSameOriginCacheable(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  const cacheControl = response.headers.get('cache-control') || '';
  return !/\b(?:no-store|private)\b/i.test(cacheControl);
}

// Cross-origin caching is limited to immutable Firebase SDK builds and Google Fonts.
function isRuntimeCacheable(response) {
  if (!response) return false;
  if (response.type === 'opaque') return true;
  if (response.type === 'cors') return response.status === 200;
  return isSameOriginCacheable(response);
}

async function trimRuntimeCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= RUNTIME_LIMIT) return;
  await Promise.all(keys.slice(0, keys.length - RUNTIME_LIMIT).map((key) => cache.delete(key)));
}

async function putRuntime(request, response) {
  if (!isRuntimeCacheable(response)) return;
  const cache = await caches.open(RUNTIME_CACHE);
  await cache.put(request, response);
  await trimRuntimeCache(cache);
}

async function networkFirst(request, cacheKey = request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (isSameOriginCacheable(response)) await cache.put(cacheKey, response.clone()).catch(() => {});
    return response;
  } catch (err) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (isRuntimeCacheable(response)) {
      event.waitUntil(putRuntime(request, response.clone()).catch(() => {}));
    }
    return response;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  return network;
}

async function cacheFirst(event, request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (isRuntimeCacheable(response)) {
    event.waitUntil(putRuntime(request, response.clone()).catch(() => {}));
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && !keep.has(key))
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'SKIP_WAITING' || !event.source) return;
  let origin = '';
  try { origin = new URL(event.source.url).origin; } catch { /* ignore */ }
  if (origin === self.location.origin) self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Let non-GET requests (including updates.js HEAD checks) go straight to the network.
  if (request.method !== 'GET' || request.headers.has('range')) return;

  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate') {
      event.respondWith(networkFirst(request, ROOT_URL));
    } else if (CORE_PATHS.has(url.pathname)) {
      event.respondWith(networkFirst(request));
    } else {
      event.respondWith(staleWhileRevalidate(event, request));
    }
    return;
  }

  if (url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    event.respondWith(cacheFirst(event, request));
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(event, request));
  }
});
