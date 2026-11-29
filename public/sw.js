/* Service worker for the installable site (PWA).
 *
 * It never downloads or swaps content by itself. The reader saves a copy from the App page panel
 * (src/components/ui/OfflinePanel.astro → src/lib/offline.ts), which writes the files into a cache named after
 * the build version and records it as "active" in the meta cache. This worker only serves that active copy:
 *   - no saved copy      → plain network (the site works as a normal website);
 *   - saved copy         → the saved file (cache first), falling back to the network for anything not saved;
 *   - offline navigation → the saved 404 page.
 * Requests with ?__offline-fetch are the panel's own downloads and always go to the network.
 * Keep the names below in sync with src/lib/offline.ts.
 */
const SCOPE = new URL(self.registration.scope).pathname; // "/physics/"
const PREFIX = `${SCOPE}:`; // caches are per origin; other sites on the same host have other prefixes
const META = `${PREFIX}meta`;
const STATE_KEY = `${SCOPE}__offline/state`;
const BYPASS = '__offline-fetch';

let statePromise = null;
const readState = () =>
  (statePromise ??= caches
    .open(META)
    .then((c) => c.match(STATE_KEY))
    .then((r) => (r ? r.json() : null))
    .catch(() => null));

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'offline-state-changed') statePromise = null;
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (url.searchParams.has(BYPASS)) return;
  e.respondWith(respond(req, url));
});

async function respond(req, url) {
  // A navigation re-reads the state, so a copy applied in another tab is picked up on the next page.
  if (req.mode === 'navigate') statePromise = null;
  const state = await readState();
  const version = state && state.active && state.active.version;
  if (!version) return fetch(req);
  const cache = await caches.open(`${PREFIX}v:${version}`);
  const key = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
  const hit = await cache.match(key);
  if (hit) return hit;
  try {
    return await fetch(req);
  } catch (err) {
    if (req.mode === 'navigate') {
      const notFound = await cache.match(`${SCOPE}404.html`);
      if (notFound) return notFound;
    }
    throw err;
  }
}
