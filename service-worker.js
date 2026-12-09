const CACHE = "daily-stack-v13";
const CORE = ["./", "./index.html", "./styles.css", "./privacy.html", "./manifest.webmanifest", "./icon.svg", "./icon-180.png", "./icon-192.png", "./icon-512.png",
  "./fonts/fredoka.woff2", "./fonts/nunito.woff2",
  "./js/app.js", "./js/games.js", "./js/journey.js", "./js/journey-index.js", "./js/footy.js", "./js/footy-index.js", "./js/world.js", "./js/data.js", "./js/art.js", "./js/util.js", "./js/leagues.js", "./js/ads.js", "./js/config.js", "./js/wordbank.js", "./js/charts-index.js"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Network first for our own files (so updates arrive straight away), cache as the
// offline fallback. Pictures and ads from other sites go straight to the network.
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(c => c.put(event.request, copy)); }
      return response;
    }).catch(async () => (await caches.match(event.request, { ignoreSearch: true })) || (event.request.mode === "navigate" ? caches.match("./index.html") : Response.error()))
  );
});
