"use client";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

let layers = 0;
function lockPage() {
  if (layers++ > 0) return;
  const body = document.body,
    root = document.documentElement;
  const y = window.scrollY;
  const original = [
    body.style.position,
    body.style.top,
    body.style.width,
    root.style.overflow,
  ];
  body.style.position = "fixed";
  body.style.top = -y + "px";
  body.style.width = "100%";
  root.style.overflow = "hidden";
  restore = () => {
    [
      body.style.position,
      body.style.top,
      body.style.width,
      root.style.overflow,
    ] = original;
    window.scrollTo({ top: y, behavior: "instant" });
  };
}
let restore = () => {};

export function OrderLayer({
  children,
  label,
  onClose,
  sheet = false,
  mobile = false,
}: {
  children: ReactNode;
  label: string;
  onClose: () => void;
  sheet?: boolean;
  mobile?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [mounted, setMounted] = useState(false);
  useLayoutEffect(() => setMounted(true), []);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!mounted || !dialog) return;
    const desktop = matchMedia("(min-width: 1024px)");
    const vv = window.visualViewport;
    function resize() {
      if (mobile && desktop.matches) {
        close.current();
        return;
      }
      if (!dialog) return;
      dialog.style.height = (vv?.height ?? window.innerHeight) + "px";
      dialog.style.top = (vv?.offsetTop ?? 0) + "px";
    }
    lockPage();
    resize();
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
    window.addEventListener("resize", resize);
    vv?.addEventListener("resize", resize);
    vv?.addEventListener("scroll", resize);
    return () => {
      vv?.removeEventListener("scroll", resize);
      vv?.removeEventListener("resize", resize);
      window.removeEventListener("resize", resize);
      dialog.close?.();
      if (--layers === 0) restore();
    };
  }, [mounted, mobile]);
  if (!mounted) return null;
  return createPortal(
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        close.current();
      }}
      className="storefront fixed inset-x-0 z-[100] m-0 max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-ink backdrop:bg-transparent"
      style={{ bottom: "auto", border: "none" }}
    >
      <div
        className={
          "relative flex h-full justify-center overflow-hidden overscroll-none " +
          (sheet ? "items-end sm:items-center" : "items-center px-4")
        }
      >
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
