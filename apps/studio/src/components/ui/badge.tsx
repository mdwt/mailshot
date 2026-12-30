import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: "bg-surface-sunken text-content-secondary ring-1 ring-inset ring-border-subtle",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export function Badge({
  className,
  tone = "neutral",
  leadingIcon,
  trailingIcon,
  children,
  ...props
}: BadgeProps) {
  const paddingClass = leadingIcon
    ? "py-0.5 pl-1 pr-2"
    : trailingIcon
      ? "py-0.5 pl-2 pr-1"
      : "px-2 py-0.5";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md text-xs font-medium whitespace-nowrap tabular-nums",
        toneClasses[tone],
        paddingClass,
        className,
      )}
      {...props}
    >
      {leadingIcon && (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      {children}
      {trailingIcon && (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {trailingIcon}
        </span>
      )}
    </span>
  );
}
