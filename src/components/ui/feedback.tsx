import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "info" | "success" | "warning" | "danger" | "neutral";

const toneClasses: Record<Tone, string> = {
  info: "border-info/25 bg-infoSoft text-info",
  success: "border-positive/25 bg-positiveSoft text-positive",
  warning: "border-warning/25 bg-warningSoft text-warning",
  danger: "border-danger/25 bg-dangerSoft text-danger",
  neutral: "border-line bg-paper text-muted",
};

const icons: Record<Tone, ReactNode> = {
  info: <Info className="h-4 w-4" aria-hidden />,
  success: <CheckCircle2 className="h-4 w-4" aria-hidden />,
  warning: <AlertTriangle className="h-4 w-4" aria-hidden />,
  danger: <XCircle className="h-4 w-4" aria-hidden />,
  neutral: <Info className="h-4 w-4" aria-hidden />,
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
  action,
}: {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <div className={cn("flex items-start gap-2.5 rounded border px-3.5 py-3", toneClasses[tone], className)}>
      <div className="mt-0.5 shrink-0">{icons[tone]}</div>
      <div className="min-w-0 flex-1 text-[13px] leading-relaxed">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

type BadgeTone = "neutral" | "positive" | "warning" | "danger" | "info" | "accent" | "ink";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "border-line bg-paper text-muted",
  positive: "border-positive/20 bg-positiveSoft text-positive",
  warning: "border-warning/20 bg-warningSoft text-warning",
  danger: "border-danger/20 bg-dangerSoft text-danger",
  info: "border-info/20 bg-infoSoft text-info",
  accent: "border-accent/20 bg-accent-soft text-accent",
  ink: "border-ink/10 bg-ink text-white",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-2xs font-medium leading-4",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "accent" | "positive" | "danger";
}) {
  return (
    <div className="card-base px-4 py-3.5">
      <p className="text-2xs font-medium uppercase tracking-wider text-muted">{label}</p>
      <p
        className={cn(
          "mt-1.5 text-xl font-semibold tabular-nums tracking-tight",
          tone === "accent" ? "text-accent" : tone === "positive" ? "text-positive" : tone === "danger" ? "text-danger" : "text-ink",
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p> : null}
    </div>
  );
}
