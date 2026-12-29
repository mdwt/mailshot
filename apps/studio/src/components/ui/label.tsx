import * as React from "react";
import { cn } from "@/lib/utils";

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
  hint?: string;
}

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, children, required, hint, ...props }, ref) => {
    return (
      <div className="flex items-baseline justify-between gap-2">
        <label
          ref={ref}
          className={cn("text-sm font-medium text-content-primary select-none", className)}
          {...props}
        >
          {children}
          {required && (
            <span className="ml-0.5 text-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {hint && <p className="text-xs text-content-tertiary">{hint}</p>}
      </div>
    );
  },
);
Label.displayName = "Label";
