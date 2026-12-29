"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TimeSeriesPoint } from "@mailshot/shared";
import { formatNumber } from "@/lib/utils";

interface DeliverySparklineProps {
  data: TimeSeriesPoint[];
}

interface TooltipPayloadEntry {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadEntry[];
}

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function formatShortDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return shortDateFormatter.format(parsed);
}

function SparklineTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !label) {
    return null;
  }

  return (
    <div className="rounded-lg bg-surface-raised px-3 py-2 text-xs shadow-overlay">
      <p className="mb-1.5 font-medium text-content-primary">{formatShortDate(label)}</p>
      <div className="flex flex-col gap-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-content-secondary">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              {entry.name}
            </span>
            <span className="font-medium text-content-primary tabular-nums">
              {formatNumber(entry.value ?? 0)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DeliverySparkline({ data }: DeliverySparklineProps) {
  const hasActivity = React.useMemo(
    () =>
      data.some(
        (point) => point.delivery > 0 || point.open > 0 || point.click > 0 || point.bounce > 0,
      ),
    [data],
  );

  const gradientDeliveryId = React.useId();
  const gradientOpenId = React.useId();

  return (
    <section aria-label="30-day delivery and open activity" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
            Delivery and open trend
          </h2>
          <p className="text-sm text-content-secondary">
            Daily email deliveries and opens over the last 30 days.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-content-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-content-tertiary" aria-hidden="true" />
            Delivered
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
            Opens
          </span>
        </div>
      </div>

      {!hasActivity ? (
        <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border-subtle bg-surface-sunken/50 px-4 text-center text-sm text-content-tertiary">
          No delivery or open events recorded in the last 30 days.
        </div>
      ) : (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientDeliveryId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-content-tertiary)" stopOpacity={0.22} />
                  <stop
                    offset="100%"
                    stopColor="var(--color-content-tertiary)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
                <linearGradient id={gradientOpenId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--color-border-subtle)" />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDate}
                minTickGap={32}
                tickLine={false}
                axisLine={false}
                tick={{
                  fill: "var(--color-content-tertiary)",
                  fontSize: 11,
                }}
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={44}
                tick={{
                  fill: "var(--color-content-tertiary)",
                  fontSize: 11,
                }}
              />
              <Tooltip
                content={<SparklineTooltip />}
                cursor={{
                  stroke: "var(--color-border-strong)",
                  strokeWidth: 1,
                }}
              />
              <Area
                type="monotone"
                dataKey="delivery"
                name="Delivered"
                stroke="var(--color-content-tertiary)"
                strokeWidth={1.75}
                fill={`url(#${gradientDeliveryId})`}
                animationDuration={220}
              />
              <Area
                type="monotone"
                dataKey="open"
                name="Opens"
                stroke="var(--color-accent)"
                strokeWidth={2}
                fill={`url(#${gradientOpenId})`}
                animationDuration={220}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
