import * as React from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-4 rounded-xl border border-dashed border-border-strong bg-surface-sunken/50 px-6 py-8",
        className,
      )}
    >
      <div className="flex flex-col gap-1.5">
        <h2 className="text-base font-semibold text-balance text-content-primary">{title}</h2>
        <p className="max-w-prose text-base text-pretty text-content-secondary sm:text-sm">
          {description}
        </p>
      </div>
      {(action || secondaryAction) && (
        <div className="flex flex-wrap items-center gap-2">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
