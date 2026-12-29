"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "./paid-motion.css";

export function PaidMotion() {
  const [visible, show] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => show(false), 2100);
    return () => clearTimeout(timer);
  }, []);
  if (!visible || typeof document === "undefined") return null;
  return createPortal(
    <div className="oz-paid-motion" role="status">
      <svg
        viewBox="0 0 120 120"
        width="124"
        height="124"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="60" cy="60" r="52" pathLength="1" strokeWidth="4" />
        <path d="M34 61l18 18 35-39" pathLength="1" strokeWidth="8" />
      </svg>
      <strong>Pembayaran berhasil</strong>
      <span>OMZETARA</span>
    </div>,
    document.body,
  );
}
