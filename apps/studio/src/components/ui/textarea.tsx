"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
  submitOnModEnter?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      error,
      submitOnModEnter = true,
      onKeyDown,
      id,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const errorId = error && id ? `${id}-error` : undefined;
    const describedBy = [ariaDescribedBy, errorId].filter(Boolean).join(" ") || undefined;

    const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      onKeyDown?.(event);
      if (
        !event.defaultPrevented &&
        submitOnModEnter &&
        (event.metaKey || event.ctrlKey) &&
        event.key === "Enter"
      ) {
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
      }
    };

    return (
      <div className="flex flex-col gap-1.5">
        <textarea
          ref={ref}
          id={id}
          aria-invalid={error ? true : props["aria-invalid"]}
          aria-describedby={describedBy}
          onKeyDown={handleKeyDown}
          className={cn(
            "min-h-24 w-full rounded-lg border bg-surface-raised px-3 py-2 text-base text-content-primary placeholder:text-content-tertiary pointer-fine:text-sm",
            "border-border-strong hover:border-content-tertiary",
            "focus-visible:border-accent focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent",
            "disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-sunken disabled:text-content-disabled",
            error &&
              "border-danger hover:border-danger focus-visible:border-danger focus-visible:outline-danger",
            className,
          )}
          {...props}
        />
        {error && (
          <p id={errorId} role="alert" className="flex items-center gap-1.5 text-sm text-danger">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  },
);
Textarea.displayName = "Textarea";
