"use client";

import * as React from "react";
import type { DeliveryStatsSummary } from "@mailshot/sdk/admin";
import type { AnalyticsRangeDays } from "./types";
import { Badge, InfoTooltip, type BadgeTone } from "@/components/ui";
import { cn, formatNumber, formatPercent } from "@/lib/utils";

interface ReputationPanelProps {
  stats: DeliveryStatsSummary | null;
  days: AnalyticsRangeDays;
  isFiltered: boolean;
}

interface ThresholdMetricConfig {
  label: string;
  rate: number;
  count: number;
  countLabel: string;
  warningRatio: number;
  pauseRatio: number;
  scaleMaxRatio: number;
  warningLabel: string;
  pauseLabel: string;
}

function getReputationStatus(
  rate: number,
  warningRatio: number,
  pauseRatio: number,
): { label: string; tone: BadgeTone; barClass: string } {
  if (rate >= pauseRatio) {
    return { label: "At risk", tone: "danger", barClass: "bg-danger" };
  }
  if (rate >= warningRatio) {
    return { label: "Elevated", tone: "warning", barClass: "bg-warning" };
  }
  return { label: "Healthy", tone: "success", barClass: "bg-success" };
}

function ThresholdRow({ metric }: { metric: ThresholdMetricConfig }) {
  const status = getReputationStatus(metric.rate, metric.warningRatio, metric.pauseRatio);
  const fillPct = Math.min(100, (metric.rate / metric.scaleMaxRatio) * 100);
  const warnMarkerPct = (metric.warningRatio / metric.scaleMaxRatio) * 100;
  const pauseMarkerPct = (metric.pauseRatio / metric.scaleMaxRatio) * 100;

  return (
    <div className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-content-primary">{metric.label}</p>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="text-base font-semibold text-content-primary tabular-nums">
          {formatPercent(metric.rate, { isRatio: true, decimals: 2 })}
        </p>
      </div>

      <div className="relative h-2 w-full rounded-full bg-surface-page/80">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-200 ease-out",
            status.barClass,
          )}
          style={{ width: `${fillPct}%` }}
        />
        <span
          className="absolute top-0 bottom-0 w-px bg-warning"
          style={{ left: `${warnMarkerPct}%` }}
          title={`Warning threshold: ${metric.warningLabel}`}
          aria-hidden="true"
        />
        <span
          className="absolute top-0 bottom-0 w-0.5 bg-danger"
          style={{ left: `${pauseMarkerPct}%` }}
          title={`AWS SES pause threshold: ${metric.pauseLabel}`}
          aria-hidden="true"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-tertiary tabular-nums">
        <span>
          {formatNumber(metric.count)} {metric.countLabel}
        </span>
        <span>
          Warn {metric.warningLabel}, pause {metric.pauseLabel}
        </span>
      </div>
    </div>
  );
}

export function ReputationPanel({ stats, days, isFiltered }: ReputationPanelProps) {
  const bounceRate = stats?.bounceRate ?? 0;
  const complaintRate = stats?.complaintRate ?? 0;
  const unsubscribeRate = stats?.unsubscribeRate ?? 0;
  const unsubscribeCount = stats?.unsubscribes ?? stats?.counts.unsubscribe ?? 0;

  const overallTone: BadgeTone =
    bounceRate >= 0.05 || complaintRate >= 0.001
      ? "danger"
      : bounceRate >= 0.025 || complaintRate >= 0.0005
        ? "warning"
        : "success";

  const overallLabel =
    overallTone === "danger"
      ? "Action required"
      : overallTone === "warning"
        ? "Monitor closely"
        : "Within limits";

  const metrics: ThresholdMetricConfig[] = [
    {
      label: "Bounce rate",
      rate: bounceRate,
      count: stats?.counts.bounce ?? 0,
      countLabel: "bounces",
      warningRatio: 0.025,
      pauseRatio: 0.05,
      scaleMaxRatio: 0.06,
      warningLabel: "2.5%",
      pauseLabel: "5.0%",
    },
    {
      label: "Complaint rate",
      rate: complaintRate,
      count: stats?.counts.complaint ?? 0,
      countLabel: "complaints",
      warningRatio: 0.0005,
      pauseRatio: 0.001,
      scaleMaxRatio: 0.00125,
      warningLabel: "0.05%",
      pauseLabel: "0.10%",
    },
  ];

  const infoText = isFiltered
    ? `Account-wide bounce and complaint rates over the last ${days} days against AWS SES pause limits (5.0% bounce, 0.10% complaint). Always reflects account-wide traffic even while a workflow filter is active.`
    : `Account-wide bounce and complaint rates over the last ${days} days against AWS SES pause limits (5.0% bounce, 0.10% complaint).`;

  return (
    <section aria-label="SES reputation thresholds" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
            SES reputation thresholds
          </h2>
          <InfoTooltip content={infoText} label="About SES reputation thresholds" />
        </div>
        <Badge tone={stats ? overallTone : "neutral"}>{stats ? overallLabel : "No data"}</Badge>
      </div>

      <div className="rounded-xl bg-surface-sunken/75 p-5">
        <div className="divide-y divide-border-subtle">
          {metrics.map((metric) => (
            <ThresholdRow key={metric.label} metric={metric} />
          ))}
          <div className="flex items-center justify-between gap-2 pt-4">
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium text-content-primary">Unsubscribe rate</p>
              <p className="text-xs text-content-tertiary tabular-nums">
                {formatNumber(unsubscribeCount)}{" "}
                {unsubscribeCount === 1 ? "unsubscribe" : "unsubscribes"} in {days}d
              </p>
            </div>
            <p className="text-base font-semibold text-content-primary tabular-nums">
              {stats ? formatPercent(unsubscribeRate, { isRatio: true, decimals: 2 }) : "—"}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
