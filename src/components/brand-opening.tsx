"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { drawMotion, motionAssets } from "./diagonal";

let assets: ReturnType<typeof motionAssets> | undefined;
const load = () => (assets ??= motionAssets());
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * x * (10 + x * (-15 + 6 * x));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

// Final lockup occupies 435 x 104 design units before the 2.28 scale.
export function Opening({ desktop = false }: { desktop?: boolean }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const reveal = () => {
      if (desktop) root.classList.remove("omz-boot");
    };
    if (desktop) root.classList.add("omz-boot");
    const app = desktop ? document.getElementById("root") : null;
    const query = reduce();
    const key = desktop ? "intro-seen" : "omz-diagonal-seen";
    const target = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>("[data-omz-dock]"),
      ).find((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.top >= 0 &&
          r.top < innerHeight * 0.4 &&
          r.left < innerWidth * 0.5
        );
      });
    if (query.matches || !target()) return reveal();
    try {
      if (sessionStorage.getItem(key)) return reveal();
    } catch {
      return reveal();
    }
    let closed = false,
      id = 0,
      start = 0;
    const layer = document.createElement("div"),
      canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d");
    if (!ctx) return reveal();
    layer.style.cssText =
      "position:fixed;inset:0;z-index:2147483646;background:#0B1F44;overflow:hidden;touch-action:none";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-label", "Pembuka OMZETARA");
    canvas.style.cssText = "width:100%;height:100%;display:block";
    const skip = document.createElement("button");
    skip.textContent = "Lewati";
    skip.style.cssText =
      "position:absolute;bottom:calc(20px + env(safe-area-inset-bottom));right:20px;border:1px solid #aabbd5;border-radius:24px;background:#fff;color:#0B1F44;padding:8px 18px;font:600 13px system-ui;cursor:pointer";
    const style = document.createElement("style");
    style.textContent =
      "html.omz-opening [data-omz-dock]{visibility:hidden}@media print{#omz-opening{display:none}}";
    layer.id = "omz-opening";
    layer.append(style, canvas);
    if (!desktop) layer.append(skip);
    const watchdog = desktop ? window.setTimeout(close, 6500) : undefined;
    if (app) app.inert = true;
    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(watchdog);
      if (app) app.inert = false;
      cancelAnimationFrame(id);
      layer.remove();
      reveal();
      document.documentElement.classList.remove("omz-opening");
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("pagehide", close);
      query.removeEventListener?.("change", close);
      if (desktop) window.dispatchEvent(new Event("omz-intro-complete"));
    }
    function keyDown(e: KeyboardEvent) {
      if (["Escape", "Tab", "Enter", " "].includes(e.key)) close();
    }
    skip.onclick = close;
    const resources = load();
    function frame(now: number) {
      if (closed || !ctx) return;
      const dock = target();
      if (!dock) {
        close();
        return;
      }
      const t = (now - start) / 1000;
      if (t >= 3.75) {
        close();
        return;
      }
      const box = dock.getBoundingClientRect(),
        w = layer.clientWidth,
        h = layer.clientHeight;
      const dpr = Math.min(devicePixelRatio || 1, 2, 2400 / Math.max(w, h));
      if (
        canvas.width !== Math.round(w * dpr) ||
        canvas.height !== Math.round(h * dpr)
      ) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const fly = ease(clamp((t - 2.73) / 1.02));
      const scale = mix(
        Math.min(w / 1320, h / 790, 1.15),
        box.width / (435 * 2.28),
        fly,
      );
      const x = mix(w / 2, box.left + box.width / 2, fly);
      const y =
        mix(h / 2, box.top + box.height / 2 + 10 * scale, fly) -
        h * 0.048 * Math.sin(Math.PI * fly);
      const fade = ease(clamp((t - 2.76) / 0.8));
      layer.style.background =
        t < 2.65 ? "#0B1F44" : "rgba(248,250,252," + (1 - fade) + ")";
      skip.style.opacity = String(1 - fade);
      drawMotion(
        ctx,
        resources,
        Math.min(4.5, t * 1.77),
        scale * dpr,
        x * dpr,
        y * dpr,
        t < 2.65,
        1 - ease(clamp((t - 2.65) / 0.46)),
      );
      id = requestAnimationFrame(frame);
    }
    void resources.svg
      .decode()
      .then(() => {
        if (closed) return;
        if (!target() || query.matches) return close();
        try {
          if (sessionStorage.getItem(key)) return close();
          sessionStorage.setItem(key, "1");
        } catch {
          return close();
        }
        document.body.appendChild(layer);
        document.documentElement.classList.add("omz-opening");
        if (!desktop) window.addEventListener("keydown", keyDown);
        window.addEventListener("pagehide", close);
        query.addEventListener?.("change", close);
        start = performance.now();
        frame(start);
        reveal();
      })
      .catch(close);
    return close;
  }, [desktop]);
  return null;
}

export function MotionLogo({
  className = "",
  queue = false,
}: {
  className?: string;
  queue?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const motion = load(),
      query = reduce();
    let id = 0,
      visible = true,
      sleep = 0,
      disposed = false,
      last = -100,
      ready = false;
    function paint(now: number) {
      if (!ctx || !canvas || disposed || !ready) return;
      const still = query.matches;
      const t = now / 1000;
      if (now - last >= 1000 / (queue ? 60 : 30) || still) {
        last = now;
        const w = canvas.width,
          h = canvas.height;
        if (queue)
          drawMotion(ctx, motion, still ? 4.45 : t, w / 1920, w / 2, h / 2);
        else {
          // Keep the word legible while the symbol traces its own diagonal.
          const k = w / 435;
          drawMotion(
            ctx,
            motion,
            4.45,
            k / 2.28,
            w / 2,
            h / 2 + (10 * k) / 2.28,
            false,
            0,
          );
          const phase = t % 8;
          if (!still && phase < 2.4) {
            ctx.save();
            ctx.scale(k, k);
            ctx.translate(-8, 0);
            ctx.beginPath();
            ctx.arc(60, 60, 52, 0, Math.PI * 2);
            ctx.clip();
            ctx.strokeStyle = "#85D7FF";
            ctx.lineWidth = 4;
            ctx.lineCap = "round";
            ctx.setLineDash([42, 350]);
            ctx.lineDashOffset = 48 - phase * 105;
            ctx.stroke(new Path2D("M-4 118C40 112 25 84 60 60S80 8 124 2"));
            ctx.restore();
          }
        }
      }
      if (!still && visible && !document.hidden) {
        if (!queue && t % 8 > 2.5)
          sleep = window.setTimeout(
            () => {
              id = requestAnimationFrame(paint);
            },
            (8 - (t % 8)) * 1000,
          );
        else id = requestAnimationFrame(paint);
      }
    }
    function restart() {
      clearTimeout(sleep);
      cancelAnimationFrame(id);
      last = -100;
      paint(performance.now());
    }
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            visible = entries[0].isIntersecting;
            restart();
          });
    observer?.observe(canvas);
    document.addEventListener("visibilitychange", restart);
    query.addEventListener?.("change", restart);
    void motion.svg
      .decode()
      .then(() => {
        ready = true;
        restart();
      })
      .catch(() => {});
    return () => {
      clearTimeout(sleep);
      disposed = true;
      cancelAnimationFrame(id);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", restart);
      query.removeEventListener?.("change", restart);
    };
  }, [queue]);
  return (
    <canvas
      ref={ref}
      className={className}
      width={queue ? 960 : 870}
      height={queue ? 540 : 240}
      data-omz-dock={queue ? undefined : ""}
      role="img"
      aria-label="OMZETARA"
      style={
        queue
          ? {
              display: "block",
              width: "100%",
              height: "auto",
              borderRadius: 12,
            }
          : { display: "block", height: "auto" }
      }
    >
      OMZETARA
    </canvas>
  );
}
