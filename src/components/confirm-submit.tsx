"use client";

import type { ReactNode } from "react";
import { SubmitButton } from "@/components/ui/submit-button";

export function ConfirmSubmit({
  children,
  message,
  variant = "danger",
  size = "sm",
  className,
  disabled,
}: {
  children: ReactNode;
  message: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  className?: string;
  disabled?: boolean;
}) {
  return (
    <SubmitButton
      variant={variant}
      size={size}
      className={className}
      confirmMessage={message}
      disabled={disabled}
    >
      {children}
    </SubmitButton>
  );
}
