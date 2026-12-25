// Rent My Home service worker: lets the installed app open and work without a connection.
// Pages and app files are fetched network-first, so updates arrive as soon as you are online;
// the saved copies are used only without a connection.
const CACHE = "rent-my-home-v6";
const SHELL = [
  "./", "index.html", "styles.css", "config.js", "manifest.webmanifest",
  "src/main.js", "src/ui.js", "src/i18n.js", "src/guide.js", "src/templates.js", "src/places.js", "src/api.js", "src/media.js", "src/util.js",
  "vendor/neon.js", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "icons/house.svg"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  // Never cache sign-in, database, server functions or photo/video links (they expire).
  if (url.hostname.endsWith(".neon.tech") || (url.origin === location.origin && url.pathname.includes("/api/"))) return;
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put("index.html", copy)); return res; })
        .catch(() => caches.match("index.html"))
    );
    return;
  }
  // The app's own files: always the newest version when online, the saved copy when offline.
  if (url.origin === location.origin) {
    e.respondWith(caches.open(CACHE).then(c =>
      fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; })
        .catch(() => c.match(req, { ignoreSearch: true }))
    ));
    return;
  }
  // Fonts and other outside files: saved copy first, refreshed in the background.
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req);
    const fresh = fetch(req).then(res => { if (res.ok || res.type === "opaque") c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || fresh;
  }));
});
