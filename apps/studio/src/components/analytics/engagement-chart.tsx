"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TimeSeriesPoint } from "@mailshot/shared";
import type { AnalyticsRangeDays } from "./types";
import { InfoTooltip, Tabs, TabsList, TabsTrigger } from "@/components/ui";
import { formatNumber } from "@/lib/utils";

interface EngagementChartProps {
  data: TimeSeriesPoint[];
  days: AnalyticsRangeDays;
}

type ChartMode = "bar" | "area";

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

const SERIES = [
  {
    key: "delivery",
    label: "Delivered",
    color: "var(--accent)",
  },
  {
    key: "open",
    label: "Opens",
    color: "var(--success)",
  },
  {
    key: "click",
    label: "Clicks",
    color: "oklch(0.56 0.08 285)",
  },
  {
    key: "bounce",
    label: "Bounces",
    color: "var(--danger)",
  },
  {
    key: "unsubscribe",
    label: "Unsubscribes",
    color: "var(--warning)",
  },
] as const;

function EngagementTooltip({ active, label, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !label) {
    return null;
  }

  return (
    <div className="rounded-lg bg-surface-raised px-3 py-2.5 text-xs shadow-overlay">
      <p className="mb-1.5 font-medium text-content-primary">{formatShortDate(label)}</p>
      <div className="flex flex-col gap-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-5">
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

export function EngagementChart({ data, days }: EngagementChartProps) {
  const [chartMode, setChartMode] = React.useState<ChartMode>("bar");

  const hasActivity = React.useMemo(
    () =>
      data.some(
        (point) =>
          point.delivery > 0 ||
          point.open > 0 ||
          point.click > 0 ||
          point.bounce > 0 ||
          (point.unsubscribe ?? 0) > 0,
      ),
    [data],
  );

  const chartId = React.useId();

  return (
    <section aria-label="Engagement over time" className="flex flex-col gap-4 pb-6 hairline-b">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
            Engagement over time
          </h2>
          <InfoTooltip
            content={`Daily deliveries, opens, clicks, bounces, and unsubscribes across the last ${days} days.`}
            label="About engagement over time"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-secondary">
            {SERIES.map((series) => (
              <span key={series.key} className="inline-flex items-center gap-1.5">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: series.color }}
                  aria-hidden="true"
                />
                {series.label}
              </span>
            ))}
          </div>

          <Tabs value={chartMode} onValueChange={(value) => setChartMode(value as ChartMode)}>
            <TabsList aria-label="Chart style">
              <TabsTrigger value="bar">Stacked</TabsTrigger>
              <TabsTrigger value="area">Area</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {!hasActivity ? (
        <div className="flex h-64 items-center justify-center rounded-xl bg-surface-sunken/75 px-5 text-center text-sm text-content-tertiary">
          No engagement events recorded for this period and filter.
        </div>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === "bar" ? (
              <BarChart
                data={data}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                barCategoryGap={days === 90 ? "18%" : "26%"}
              >
                <CartesianGrid vertical={false} stroke="var(--color-border-subtle)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  minTickGap={days === 7 ? 12 : 28}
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
                  width={48}
                  tick={{
                    fill: "var(--color-content-tertiary)",
                    fontSize: 11,
                  }}
                />
                <Tooltip
                  content={<EngagementTooltip />}
                  cursor={{ fill: "var(--color-surface-hover)", opacity: 0.6 }}
                />
                <Bar
                  dataKey="delivery"
                  name="Delivered"
                  stackId="engagement"
                  fill="var(--accent)"
                  fillOpacity={0.82}
                  animationDuration={220}
                />
                <Bar
                  dataKey="open"
                  name="Opens"
                  stackId="engagement"
                  fill="var(--success)"
                  animationDuration={220}
                />
                <Bar
                  dataKey="click"
                  name="Clicks"
                  stackId="engagement"
                  fill="oklch(0.56 0.08 285)"
                  animationDuration={220}
                />
                <Bar
                  dataKey="bounce"
                  name="Bounces"
                  stackId="engagement"
                  fill="var(--danger)"
                  animationDuration={220}
                />
                <Bar
                  dataKey="unsubscribe"
                  name="Unsubscribes"
                  stackId="engagement"
                  fill="var(--warning)"
                  radius={[3, 3, 0, 0]}
                  animationDuration={220}
                />
              </BarChart>
            ) : (
              <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  {SERIES.map((series) => (
                    <linearGradient
                      key={series.key}
                      id={`${chartId}-${series.key}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={series.color} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={series.color} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid vertical={false} stroke="var(--color-border-subtle)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDate}
                  minTickGap={days === 7 ? 12 : 28}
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
                  width={48}
                  tick={{
                    fill: "var(--color-content-tertiary)",
                    fontSize: 11,
                  }}
                />
                <Tooltip
                  content={<EngagementTooltip />}
                  cursor={{
                    stroke: "var(--color-border-strong)",
                    strokeWidth: 1,
                  }}
                />
                {SERIES.map((series) => (
                  <Area
                    key={series.key}
                    type="monotone"
                    dataKey={series.key}
                    name={series.label}
                    stroke={series.color}
                    strokeWidth={series.key === "open" ? 2 : 1.75}
                    fill={`url(#${chartId}-${series.key})`}
                    animationDuration={220}
                  />
                ))}
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
