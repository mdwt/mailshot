import * as React from "react";
import { cn } from "@/lib/utils";

export interface StatStripItem {
  label: string;
  value: string | number;
  detail?: string;
  tone?: "default" | "success" | "warning" | "danger";
}

export interface StatStripProps {
  items: StatStripItem[];
  className?: string;
}

const detailToneClasses: Record<NonNullable<StatStripItem["tone"]>, string> = {
  default: "text-content-tertiary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

/**
 * Horizontal divider-separated KPI strip following ui.sh dashboard & surface rules:
 * - Zero icons inside stat items
 * - Single-line truncated labels (with native title tooltip for overflow)
 * - Tabular numerals on values
 * - Container-queried column adaptation with properly reset edge padding and dividers
 */
export function StatStrip({ items, className }: StatStripProps) {
  const count = items.length;
  const gridColsClass =
    count <= 2
      ? "grid-cols-1 @sm:grid-cols-2"
      : count === 3
        ? "grid-cols-1 @sm:grid-cols-3"
        : "grid-cols-1 @sm:grid-cols-2 @2xl:grid-cols-4";

  const dividerClass =
    count <= 2
      ? [
          "[&:not(:first-child)]:border-t [&:not(:first-child)]:border-border-subtle [&:not(:first-child)]:pt-4",
          "[&:not(:last-child)]:pb-4",
          "@sm:py-0 @sm:[&:not(:first-child)]:border-t-0 @sm:[&:not(:first-child)]:pt-0 @sm:[&:not(:last-child)]:pb-0",
          "@sm:[&:nth-child(2n)]:border-l @sm:[&:nth-child(2n)]:border-border-subtle @sm:[&:nth-child(2n)]:pl-6",
          "@sm:[&:nth-child(2n+1)]:pr-6",
        ].join(" ")
      : count === 3
        ? [
            "[&:not(:first-child)]:border-t [&:not(:first-child)]:border-border-subtle [&:not(:first-child)]:pt-4",
            "[&:not(:last-child)]:pb-4",
            "@sm:py-0 @sm:[&:not(:first-child)]:border-t-0 @sm:[&:not(:first-child)]:pt-0 @sm:[&:not(:last-child)]:pb-0",
            "@sm:[&:not(:first-child)]:border-l @sm:[&:not(:first-child)]:border-border-subtle",
            "@sm:first:pr-6 @sm:[&:nth-child(2)]:px-6 @sm:last:pl-6",
          ].join(" ")
        : [
            "[&:not(:first-child)]:border-t [&:not(:first-child)]:border-border-subtle [&:not(:first-child)]:pt-4",
            "[&:not(:last-child)]:pb-4",
            "@sm:[&:nth-child(1)]:border-t-0 @sm:[&:nth-child(1)]:pt-0 @sm:[&:nth-child(2)]:border-t-0 @sm:[&:nth-child(2)]:pt-0",
            "@sm:[&:nth-child(3)]:pb-0 @sm:[&:nth-child(4)]:pb-0",
            "@sm:[&:nth-child(2n)]:border-l @sm:[&:nth-child(2n)]:border-border-subtle @sm:[&:nth-child(2n)]:pl-6",
            "@sm:[&:nth-child(2n+1)]:pr-6",
            "@2xl:border-t-0 @2xl:py-0 @2xl:[&:not(:first-child)]:border-t-0 @2xl:[&:not(:first-child)]:pt-0 @2xl:[&:not(:last-child)]:pb-0",
            "@2xl:[&:not(:nth-child(4n+1))]:border-l @2xl:[&:not(:nth-child(4n+1))]:border-border-subtle",
            "@2xl:[&:nth-child(4n+1)]:pr-6 @2xl:[&:nth-child(4n+1)]:pl-0",
            "@2xl:[&:nth-child(4n+2)]:px-6 @2xl:[&:nth-child(4n+3)]:px-6",
            "@2xl:[&:nth-child(4n)]:pr-0 @2xl:[&:nth-child(4n)]:pl-6",
          ].join(" ");

  return (
    <div className={cn("@container w-full", className)}>
      <dl className={cn("grid hairline-b pb-6", gridColsClass)}>
        {items.map((item) => (
          <div key={item.label} className={cn("min-w-0 flex flex-col gap-1", dividerClass)}>
            <dt title={item.label} className="truncate text-sm font-medium text-content-secondary">
              {item.label}
            </dt>
            <dd className="flex items-baseline gap-2">
              <p className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
                {item.value}
              </p>
              {item.detail && (
                <p
                  className={cn(
                    "truncate text-xs font-medium tabular-nums",
                    detailToneClasses[item.tone ?? "default"],
                  )}
                >
                  {item.detail}
                </p>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
