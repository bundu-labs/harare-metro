// Opens the app with no signal. The newest version wins whenever there is one.
const CACHE = "harare-metro-8";
const SHELL = [
  "/",
  "/app.js",
  "/still-map.js",
  "/live-map.js",
  "/where.js",
  "/share.js",
  "/card-deck.js",
  "/vendor/mzizi-2240a88/card-deck.css",
  "/style.css",
  "/icon.svg",
  "/story",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const ours = url.origin === location.origin;
  // Places looked up are not kept: that would leave a trail of where someone has been.
  if (!ours || event.request.method !== "GET" || url.pathname === "/api/nearby")
    return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok && !res.redirected) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(
        async () => (await caches.match(event.request)) ?? Response.error(),
      ),
  );
});
