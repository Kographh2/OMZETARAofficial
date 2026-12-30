"use client";

import { useEffect } from "react";

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    if (window.location.hostname === "store.omzetara.biz.id") return;

    let cancelled = false;
    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        if (!cancelled) {
          const target = navigator.serviceWorker.controller ?? registration.active;
          const cacheKey = "omzetara:app-shell-precache";
          const last = Number(window.localStorage.getItem(cacheKey) ?? 0);
          if (target && Date.now() - last > 60 * 60 * 1000) {
            target.postMessage({ type: "PRECACHE_APP_SHELL" });
            window.localStorage.setItem(cacheKey, String(Date.now()));
          }
        }
      } catch (error) {
        console.error("[pwa] service worker gagal didaftarkan:", error);
      }
    };

    if (document.readyState === "complete") {
      void register();
    } else {
      window.addEventListener("load", register, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
    };
  }, []);

  return null;
}
