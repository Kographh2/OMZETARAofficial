"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import { Button } from "./button";
import { Loader2 } from "lucide-react";

interface SubmitButtonProps {
  children: ReactNode;
  variant?: "primary" | "accent" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
  pendingLabel?: string;
  disabled?: boolean;
  confirmMessage?: string;
  formNoValidate?: boolean;
  name?: string;
  value?: string;
}

export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className,
  pendingLabel,
  disabled,
  confirmMessage,
  formNoValidate,
  name,
  value,
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      className={className}
      disabled={pending || disabled}
      formNoValidate={formNoValidate}
      name={name}
      value={value}
      onClick={
        confirmMessage
          ? (event) => {
              if (!window.confirm(confirmMessage)) event.preventDefault();
            }
          : undefined
      }
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {pendingLabel ?? "Memproses…"}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
