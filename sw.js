const CACHE_NAME = "jonnyee-tools-v3";

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/pages/coffee-roasting-tool/",
  "/pages/coffee-roasting-tool/index.html",
  "/pages/pour-over-assistant/",
  "/pages/pour-over-assistant/index.html",
  "/pages/pour-over-assistant/js/utils.js",
  "/pages/pour-over-assistant/js/recipes.js",
  "/pages/pour-over-assistant/js/custom.js",
  "/pages/pour-over-assistant/js/timer.js",
  "/pages/pour-over-assistant/js/app.js",
  "/manifest.webmanifest",
  "/assets/pwa-register.js",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  event.respondWith(cacheFirstAsset(request));
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return (await cache.match("/index.html")) || Response.error();
  }
}

async function cacheFirstAsset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, response.clone());
  }
  return response;
}