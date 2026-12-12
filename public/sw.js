/* Iron service worker: caches the app shell so the app opens with no signal.
 *
 * - Navigations: network first (fresh HTML when online), falling back to the
 *   cached copy of that page, then to the cached home shell.
 * - Hashed build assets, icons and the manifest: cache first.
 * - Server functions (/_serverFn, /api) are never cached: sync always goes
 *   to the network, and the app's own offline queue handles retries.
 *
 * Bump CACHE_VERSION whenever this file's caching rules change.
 */
const CACHE_VERSION = "iron-shell-v2";
const CACHE = CACHE_VERSION;

// Pages cached on install (best effort) so every main screen opens offline.
const SHELL_ROUTES = [
  "/",
  "/planner",
  "/library",
  "/history",
  "/progress",
  "/nutrition",
  "/creatine",
  "/supplements",
  "/measurements",
  "/goals",
  "/settings",
  "/workout",
  "/rep-counter",
  "/quick-log",
  "/auth",
];
const STATIC_FILES = [
  "/manifest.webmanifest",
  "/favicon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon-180.png",
];

const OFFLINE_HTML = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — Iron</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1216;color:#e6e9ee;font-family:system-ui,sans-serif;text-align:center;padding:24px"><div><h1 style="font-size:20px;margin:0 0 8px">You're offline</h1><p style="opacity:.7;margin:0">Open a screen you've visited before. Anything you log is saved on this phone and will sync when you're back online.</p></div></body></html>`;

const ASSET_RE = /(?:src|href)="(\/assets\/[^"]+)"/g;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(STATIC_FILES.map((url) => cache.add(url).catch(() => undefined)));
      // Fetch each page, store it, and pull in the hashed JS/CSS it references.
      const assets = new Set();
      await Promise.all(
        SHELL_ROUTES.map(async (route) => {
          try {
            const res = await fetch(route, { cache: "reload", credentials: "same-origin" });
            if (!res.ok) return;
            const html = await res.clone().text();
            await cache.put(route, res);
            for (const m of html.matchAll(ASSET_RE)) assets.add(m[1]);
          } catch {
            /* offline during install: runtime caching will fill it in */
          }
        }),
      );
      await Promise.all([...assets].map((url) => cache.add(url).catch(() => undefined)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

function isNeverCached(url) {
  return url.pathname.startsWith("/_serverFn") || url.pathname.startsWith("/api");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isNeverCached(url)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request, url));
    return;
  }
  if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(png|svg|ico|webmanifest|woff2?)$/.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirstPage(request, url) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(url.pathname, res.clone());
    return res;
  } catch {
    const cached = (await cache.match(url.pathname)) || (await cache.match("/")) || null;
    if (cached) return cached;
    return new Response(OFFLINE_HTML, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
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
