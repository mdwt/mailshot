"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  leadingIcon?: React.ReactNode;
  trailingAction?: React.ReactNode;
  variant?: "default" | "search";
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type = "text",
      error,
      leadingIcon,
      trailingAction,
      variant = "default",
      id,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const errorId = error && id ? `${id}-error` : undefined;
    const describedBy = [ariaDescribedBy, errorId].filter(Boolean).join(" ") || undefined;

    return (
      <div className="flex flex-col gap-1.5">
        <div className="relative flex items-center">
          {leadingIcon && (
            <div
              className="pointer-events-none absolute left-2.5 flex items-center text-content-tertiary"
              aria-hidden="true"
            >
              {leadingIcon}
            </div>
          )}
          <input
            ref={ref}
            id={id}
            type={type}
            aria-invalid={error ? true : props["aria-invalid"]}
            aria-describedby={describedBy}
            className={cn(
              "h-8 w-full rounded-lg border px-2.5 text-base text-content-primary placeholder:text-content-tertiary pointer-fine:text-[0.8125rem] transition-[background-color,border-color] duration-150",
              variant === "search"
                ? "border-transparent bg-surface-sunken hover:bg-surface-hover/75 focus-visible:border-border-strong focus-visible:bg-surface-raised"
                : "border-border-subtle bg-surface-raised hover:border-border-strong focus-visible:border-accent",
              "focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent",
              "disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-sunken disabled:text-content-disabled",
              error &&
                "border-danger hover:border-danger focus-visible:border-danger focus-visible:outline-danger",
              leadingIcon && "pl-8",
              trailingAction && "pr-8",
              className,
            )}
            {...props}
          />
          {trailingAction && (
            <div className="absolute right-1.5 flex items-center">{trailingAction}</div>
          )}
        </div>
        {error && (
          <p id={errorId} role="alert" className="flex items-center gap-1.5 text-xs text-danger">
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";
