import type { ReactNode } from "react";
import { formatRupiah } from "../lib/format";

export function Rupiah({ value }: { value: number }) {
  return <>{formatRupiah(value)}</>;
}

export function Button({
  children,
  onClick,
  variant = "primary",
  type = "button",
  disabled,
  busy,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  type?: "button" | "submit";
  disabled?: boolean;
  busy?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${busy ? "btn-busy" : ""} ${className}`}
      onClick={onClick}
      disabled={disabled || busy}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function Card({
  children,
  className = "",
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`card ${className}`}>
      {children}
    </section>
  );
}

export function Alert({
  tone = "error",
  children,
  onDismiss,
}: {
  tone?: "error" | "warning" | "info";
  children: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div className={`alert alert-${tone}`} role="status">
      <span>{children}</span>
      {onDismiss ? (
        <button type="button" className="alert-close" onClick={onDismiss} aria-label="Tutup">
          ×
        </button>
      ) : null}
    </div>
  );
}

export function Spinner({ label = "Memproses" }: { label?: string }) {
  return (
    <span className="spinner-wrap">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}