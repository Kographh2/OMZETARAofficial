"use client";
import { useEffect, useState } from "react";
import {
  createContext,
  useContext,
  type CSSProperties,
  type ReactNode,
} from "react";
import { arts, type Theme } from "@/lib/event-themes";
import "./event.css";
const Season = createContext<{ theme: Theme; motion: boolean } | null>(null);
type Props = {
  children: ReactNode;
  className: string;
  area: "site" | "admin" | "desk" | "store";
};
type Live = { theme: Theme | null; motion: boolean; until: number };
export function EventSkin(props: Props) {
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
  return (
    <Surface
      {...props}
      theme={live?.theme ?? null}
      motion={!!live?.motion && !reduce}
    />
  );
}

const palette: Record<Theme["art"], [string, string, string]> = {
  clock: ["#101f38", "#efc987", "#f6f4ee"],
  moon: ["#073834", "#ebc88c", "#f4f6ef"],
  eid: ["#0b4736", "#e5d982", "#f6f5e7"],
  santa: ["#15383d", "#ffcec3", "#f4f7f6"],
  flag: ["#88152a", "#fff4ee", "#faf6f3"],
  lantern: ["#781728", "#ffda91", "#fcf6ec"],
  bali: ["#3b2b43", "#ffc592", "#faf3ed"],
  candle: ["#29344b", "#f3d7a6", "#faf7ef"],
  lotus: ["#423052", "#f5c7df", "#faf6f9"],
  city: ["#173c53", "#a4deec", "#f1f6f9"],
};
function Surface({
  area,
  children,
  className,
  theme,
  motion,
}: Props & { theme: Theme | null; motion: boolean }) {
  const [ink, metal, paper] = palette[theme?.art ?? "clock"];
  const style = {
    "--night": ink,
    "--metal": metal,
    "--leaf": paper,
    "--art": theme && arts[theme.art][1],
  } as CSSProperties;
  return (
    <Season.Provider value={theme ? { theme, motion } : null}>
      <div
        className={className}
        data-season={theme?.art}
        data-area={area}
        data-moving={motion || undefined}
        style={theme ? style : undefined}
      >
        {children}
      </div>
    </Season.Provider>
  );
}

function Dial() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      className="season-dial"
      fill="none"
      stroke="currentColor"
    >
      <circle cx="50" cy="50" r="48" strokeWidth=".5" />
      <circle cx="50" cy="50" r="37" strokeWidth=".4" />
      {Array.from({ length: 60 }, (_, i) => (
        <path
          key={i}
          d={i % 5 ? "M50 5v2" : "M50 5v6"}
          strokeWidth={i % 5 ? ".6" : "1.8"}
          transform={"rotate(" + i * 6 + " 50 50)"}
        />
      ))}
      <path d="M33 31L50 50V17" strokeWidth="2.6" />
      <path className="second" d="M50 58V14" />
      <circle cx="50" cy="50" r="3" fill="currentColor" />
    </svg>
  );
}
export function EventSignature() {
  const event = useContext(Season);
  if (!event) return null;
  const { theme, motion } = event;
  const src = "/events/" + theme.art;
  return (
    <div className="season-sign">
      {theme.art === "clock" ? (
        <Dial />
      ) : (
        <picture>
          <source
            media="(prefers-reduced-motion: reduce)"
            srcSet={src + ".png"}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src + (motion ? ".gif" : ".png")}
            width={160}
            height={60}
            alt=""
          />
        </picture>
      )}
      <div>
        <strong>{theme.title}</strong>
        <small>{theme.message}</small>
      </div>
    </div>
  );
}

export function EventPreview({
  theme,
  motion,
}: {
  theme: Theme;
  motion: boolean;
}) {
  return (
    <Surface
      area="site"
      theme={theme}
      motion={motion}
      className="season-sample"
    >
      <header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/omzetara-wordmark.svg"
          alt="OMZETARA"
          width="100"
          height="24"
        />
        <span style={{ wordSpacing: 12 }}>Fitur Harga Panduan</span>
        <b className="bg-ink">Masuk</b>
      </header>
      <main>
        <section data-event-hero>
          <div>
            <div>
              <EventSignature />
              <h1>Urusan jualan, beres.</h1>
              <p>Kasir, pesanan dan laporan dalam satu tempat.</p>
              <b className="bg-ink">Daftar toko</b>
            </div>
            <div className="bg-white border-line border">
              <small>Penjualan hari ini</small>
              <strong>Rp1.250.000</strong>
              <div className="sample-chart">
                {[24, 36, 26, 55, 48, 70, 60, 86, 74, 100].map((v, i) => (
                  <i key={i} style={{ height: v + "%" }} />
                ))}
              </div>
            </div>
          </div>
        </section>
        <div className="sample-body">
          <h2>Ringkasan toko</h2>
          <div className="bg-white border border-line">
            Pesanan hari ini <strong>42</strong>
          </div>
        </div>
      </main>
    </Surface>
  );
}
