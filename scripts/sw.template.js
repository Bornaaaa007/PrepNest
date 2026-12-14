/* PrepNest offline shell (Day 4, Member 1). Generated into dist/sw.js by the plugin in vite.config.js:
 * the version string and the file list below are filled in at build time, so this file changes on every build
 * and the browser installs the new worker.
 *
 * Goal: after ONE online visit, the app (including the lazy interview pages) and the demo interview open with the
 * network off. It never touches the API: calls to the backend, Supabase and Gemini are cross-origin and are left alone.
 *
 *   precache  every built file + /demo/session.json + the cached interviewer audio listed in /demo/audio/manifest.json
 *   pages     network first (4 s), then the cached shell, so a slow Wi-Fi still opens the app (it is a single page app)
 *   /assets   cache first (file names carry a content hash)
 *   fonts     Google Fonts files are kept after the first visit
 *   rest      same-origin GET: cached copy first, refreshed in the background
 */
const VERSION = '__VERSION__';
const CACHE = `prepnest-${VERSION}`;
const FILES = __FILES__;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One missing file must not stop the worker from installing: add them one by one.
    await Promise.allSettled(FILES.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    try {
      const res = await fetch('/demo/audio/manifest.json', { cache: 'reload' });
      if (res.ok) {
        const text = await res.text();
        const manifest = JSON.parse(text);
        const clips = Object.values(manifest).flatMap((byText) => Object.values(byText)).map((name) => `/demo/audio/${name}`);
        await Promise.allSettled(clips.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
        await cache.put('/demo/audio/manifest.json', new Response(text, { headers: { 'content-type': 'application/json' } }));
      }
    } catch { /* no cached audio yet: the browser voice is used */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('prepnest-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout')), ms);
  promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

async function networkFirstPage(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(request), 4000);
    if (res.ok) cache.put('/index.html', res.clone());
    return res;
  } catch {
    return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  const refresh = fetch(request).then((res) => { if (res.ok) cache.put(request, res.clone()); return res; });
  if (hit) { refresh.catch(() => {}); return hit; }
  return refresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    if (FONT_HOSTS.includes(url.hostname)) event.respondWith(cacheFirst(request).catch(() => Response.error()));
    return; // the API, Supabase and everything else go straight to the network
  }
  if (request.headers.has('range')) return; // audio seeking: let the browser handle partial requests
  if (request.mode === 'navigate') { event.respondWith(networkFirstPage(request)); return; }
  if (url.pathname.startsWith('/assets/')) { event.respondWith(cacheFirst(request).catch(() => Response.error())); return; }
  event.respondWith(staleWhileRevalidate(request).catch(() => Response.error()));
});
