"use client";
import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { arts, type Theme } from "@/lib/event-themes";
import styles from "./event.module.css";

export function Ribbon({ theme, motion }: { theme: Theme; motion: boolean }) {
  const [paused, set] = useState(false);
  const src = "/events/" + theme.art;
  return (
    <section
      aria-label="Tema event"
      className={styles.wrap}
      style={{ backgroundColor: arts[theme.art][1] }}
    >
      <div className={styles.inner}>
        <div className={styles.copy}>
          <strong>{theme.title}</strong>
          <p>{theme.message}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt=""
          src={src + (motion && !paused ? ".gif" : ".png")}
          width="320"
          height="120"
        />
        {motion && (
          <button
            type="button"
            aria-label={paused ? "Putar animasi" : "Jeda animasi"}
            onClick={() => set(!paused)}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        )}
      </div>
    </section>
  );
}
type Live = { theme: Theme | null; motion: boolean; until: number };
export function EventRibbon() {
  const [live, set] = useState<Live | null>(null);
  const [reduce, reduceSet] = useState(true);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => reduceSet(media.matches);
    check();
    media.addEventListener("change", check);
    let timer: number, request: AbortController | undefined;
    async function refresh() {
      clearTimeout(timer);
      request?.abort();
      if (document.hidden) return;
      const current = new AbortController();
      request = current;
      let wait = 60000;
      try {
        const r = await fetch("/api/event-theme", {
          signal: current.signal,
          cache: "no-store",
        });
        const data: Live | null = r.ok ? await r.json() : null;
        if (current.signal.aborted) return;
        const left = data ? data.until - Date.now() : 0;
        set(left > 0 ? data : null);
        if (data) wait = Math.min(wait, Math.max(2000, left + 100));
      } catch {
        if (!current.signal.aborted) set(null);
      }
      if (!current.signal.aborted)
        timer = window.setTimeout(() => {
          set((prev) => (prev && prev.until > Date.now() ? prev : null));
          void refresh();
        }, wait);
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      request?.abort();
      media.removeEventListener("change", check);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const art = live?.theme?.art;
  useEffect(() => {
    if (!art) return;
    const root = document.documentElement;
    root.style.setProperty("--event-color", arts[art][1]);
    return () => { root.style.removeProperty("--event-color"); };
  }, [art]);
  return live?.theme ? (
    <div
      className={styles.live}
      style={{ borderColor: arts[live.theme.art][1] }}
    >
      <Ribbon theme={live.theme} motion={live.motion && !reduce} />
    </div>
  ) : null;
}
