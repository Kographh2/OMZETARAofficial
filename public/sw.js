/* OMZETARA service worker: offline shell for POS, scanner, and customer ordering. */
importScripts("/push-notification.js");
// Serve the same current Wastra recording online and offline.
const soundPath = "/wastra.wav";
const VERSION = "omzetara-v3";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const PRECACHE = [
  "/offline",
  soundPath,
  "/brand/omzetara-mark.svg",
  "/brand/omzetara-app-icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("omzetara-") && !key.startsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "CLEAR_APP_CACHE") {
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
  if (event.data?.type === "PRECACHE_APP_SHELL") {
    event.waitUntil(
      caches.open(PAGE_CACHE).then((cache) =>
        Promise.all(
          ["/pos", "/scanner", "/dashboard"].map(async (path) => {
            try {
              const response = await fetch(path, { credentials: "same-origin" });
              if (response.ok) await cache.put(path, response.clone());
            } catch {
              /* offline shell is filled on the next online visit */
            }
          }),
        ),
      ),
    );
  }
});

async function networkFirstPage(request, cacheable) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (cacheable && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    if (cacheable) {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
    }
    const offline = await caches.match("/offline");
    if (offline) return offline;
    return new Response("Anda sedang offline.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    const cacheablePage =
      url.pathname === "/pos" ||
      url.pathname === "/scanner" ||
      url.pathname === "/dashboard" ||
      url.pathname === "/offline" ||
      url.pathname.startsWith("/scanner/") ||
      url.pathname.startsWith("/order/");
    event.respondWith(networkFirstPage(request, cacheablePage));
    return;
  }

  const cacheable =
    url.pathname === soundPath ||
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.ico" ||
    url.pathname === "/manifest.webmanifest";

  if (cacheable) {
    event.respondWith(cacheFirst(request));
  }
});
