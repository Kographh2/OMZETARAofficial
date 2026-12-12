export const dynamic = "force-static";

const WORKER = `self.addEventListener("install", (event) => {
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", () => {
  // Network-first by default: scanner data must never be served from a stale cache.
});`;

export function GET() {
  return new Response(WORKER, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "Service-Worker-Allowed": "/",
    },
  });
}
