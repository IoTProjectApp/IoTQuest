// Offline support: the build stamps in VERSION and the full file list. Each deploy is stored as
// one complete, versioned copy, and a page only ever uses one copy, so files from two deploys are
// never mixed (a new game.js with an old module would break the game):
// - installing downloads every file straight from the server, never from the browser's HTTP cache
//   (GitHub Pages lets browsers keep files for 10 minutes, which would mix in the previous deploy);
// - files are served from this version's copy and never refreshed one by one;
// - a new version waits until the student reloads (the page shows "A new version is ready"), so
//   an open page never runs half old, half new code.
// Weather and other online requests still go to the network; offline, the game falls back to
// practice weather.
const VERSION = 'dev';
const PRECACHE = [];
// The test copy at /dev/ shares the main site's address, so its offline copies get their own name
// ("iotquest.dev-…"); each site only ever replaces its own and never deletes the other's.
importScripts('./channel.js');
const CHANNEL = self.IOTQUEST_CHANNEL || '';
const PREFIX = CHANNEL ? 'iotquest.' + CHANNEL + '-' : 'iotquest-';
const CACHE = PREFIX + VERSION;
// Stored in every copy made by this update scheme. Copies without it come from the earlier offline
// code, which mixed deploys and cannot offer a clean reload, so a new version replaces those at
// once and reloads their pages (progress is saved in the browser, so nothing is lost).
const MARKER = './__iotquest-update-scheme-2';
const legacyCopies = async () => {
  const names = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
  const marked = await Promise.all(
    names.map(async (k) => !!(await (await caches.open(k)).match(MARKER))),
  );
  return marked.some((m) => !m);
};
// Web fonts are optional, so a cached copy is fine and saves a round trip.
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const FONT_WAIT_MS = 8000;
const STORED = new Set(PRECACHE.map((path) => new URL(path, self.location).href));

// Unbuilt (development) copy: stay out of the way so code changes always show.
const DEV = VERSION === 'dev';

self.addEventListener('install', (event) => {
  if (DEV) return self.skipWaiting();
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
      // Cloudflare answers teacher.html with a redirect to /teacher, and browsers refuse to open a
      // page from a stored redirect: keep what it led to as a plain answer.
      for (const request of await cache.keys()) {
        const { redirected, body, status, statusText, headers } = await cache.match(request);
        if (redirected)
          await cache.put(request, new Response(body, { status, statusText, headers }));
      }
      await cache.put(MARKER, new Response('2'));
      if (await legacyCopies()) self.skipWaiting();
    })(),
  );
});

// The page asks for this when the student chooses to reload into the new version.
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
  // Settings shows which version the page runs.
  if (event.data === 'version') event.ports[0]?.postMessage(VERSION);
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const takeover = !DEV && (await legacyCopies());
      const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
      await Promise.all(old.map((k) => caches.delete(k)));
      await self.clients.claim();
      // Pages still running the earlier offline code reload into this version in one step.
      if (takeover)
        for (const client of await self.clients.matchAll({ type: 'window' }))
          client.navigate(client.url).catch(() => {});
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (DEV || request.method !== 'GET') return;
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !FONT_HOSTS.includes(url.hostname)) return;
  // Weather is live data: never serve it from the cache.
  if (sameOrigin && url.pathname.includes('/api/')) return;
  // Files that are not stored (the people's models) go straight to the server. Passing through here
  // they would keep this version busy, and the browser holds a new one back until it is done: on a
  // slow connection "Update" seemed to do nothing until the people had arrived.
  if (sameOrigin && request.mode !== 'navigate' && !STORED.has(url.href)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // Navigations to the game ("/", "/?x") use the stored game page; other pages (teacher.html)
      // keep their own entry, so one page never replaces another in the cache.
      const root = new URL('./', self.location).href,
        key = request.mode === 'navigate' && url.origin + url.pathname === root ? root : request;
      const cached = await cache.match(key, { ignoreSearch: request.mode === 'navigate' });
      if (cached) return cached;
      try {
        // A network that never answers for the fonts must not hold a new version back either.
        const response = await fetch(
          request,
          sameOrigin ? {} : { signal: AbortSignal.timeout(FONT_WAIT_MS) },
        );
        // Only fonts are added as they are used; game files come from the versioned install.
        if (!sameOrigin && (response.ok || response.type === 'opaque'))
          cache.put(request, response.clone());
        return response;
      } catch {
        return Response.error();
      }
    }),
  );
});
