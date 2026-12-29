// Minimal service worker: network-first, falling back to cache so the feed opens offline.
// v2: drops the /api/ responses v1 cached
const CACHE = "learnagram-v2";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // API answers aren't kept here: the app keeps its own bounded post cache (src/lib/content.ts).
  if (url.pathname.startsWith("/api/")) return;
  // the Studio is always live: never served from cache
  if (url.pathname.startsWith("/studio")) return;
  // public post pages (and their pictures) are for readers from outside: not kept on the phone
  if (url.pathname.startsWith("/p/")) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/"))),
  );
});
