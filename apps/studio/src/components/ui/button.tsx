"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "danger-solid";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  iconSide?: "left" | "right";
  loading?: boolean;
  asChild?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
  secondary: "bg-surface-sunken text-content-primary hover:bg-surface-hover",
  ghost:
    "bg-transparent text-content-secondary hover:bg-surface-hover/80 hover:text-content-primary",
  danger: "bg-danger-soft/75 text-danger hover:bg-danger-soft",
  "danger-solid": "bg-danger text-danger-foreground hover:bg-danger-hover",
};

function getSizeClasses(size: ButtonSize, iconOnly: boolean, iconSide?: "left" | "right"): string {
  if (iconOnly) {
    return size === "sm" ? "size-7 p-0" : "size-[34px] p-0";
  }
  if (size === "sm") {
    if (iconSide === "left") return "h-7 py-1 pl-2 pr-2.5 text-xs";
    if (iconSide === "right") return "h-7 py-1 pl-2.5 pr-2 text-xs";
    return "h-7 px-2.5 py-1 text-xs";
  }
  if (iconSide === "left") return "h-[34px] py-1.5 pl-2.5 pr-3 text-[0.8125rem]";
  if (iconSide === "right") return "h-[34px] py-1.5 pl-3 pr-2.5 text-[0.8125rem]";
  return "h-[34px] px-3 py-1.5 text-[0.8125rem]";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "secondary",
      size = "md",
      iconOnly = false,
      iconSide,
      loading = false,
      disabled,
      asChild = false,
      type = "button",
      children,
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;

    const baseClasses = cn(
      "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap select-none",
      "transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97]",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
      "disabled:pointer-events-none disabled:opacity-50",
      variantClasses[variant],
      getSizeClasses(size, iconOnly, iconSide),
      className,
    );

    if (asChild) {
      return (
        <Slot ref={ref} className={baseClasses} {...props}>
          {children}
        </Slot>
      );
    }

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={baseClasses}
        {...props}
      >
        {iconOnly && (
          <span
            className="pointer-fine:hidden absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2"
            aria-hidden="true"
          />
        )}
        {loading && (
          <Loader2
            className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        )}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
