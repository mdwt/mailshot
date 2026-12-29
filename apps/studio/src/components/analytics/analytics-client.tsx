"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Download, ExternalLink, Settings } from "lucide-react";
import { toast } from "sonner";
import { EngagementChart } from "./engagement-chart";
import { ReputationPanel } from "./reputation-panel";
import type { AnalyticsFunnelRow, AnalyticsRangeDays, AnalyticsResponse } from "./types";
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  Skeleton,
  StatStrip,
  type StatStripItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { cn, formatNumber, formatPercent } from "@/lib/utils";

const RANGE_OPTIONS: Array<{ value: AnalyticsRangeDays; label: string }> = [
  { value: 7, label: "7d" },
  { value: 30, label: "30d" },
  { value: 90, label: "90d" },
];

interface VariantAnnotation {
  groupKey: string;
  variantLabel: string;
  isLeading: boolean;
}

/**
 * Identify A/B sibling templates sharing a normalized prefix
 * (e.g. `onboarding/welcome-a` and `onboarding/welcome-b`, or `step-v1` / `step-v2`)
 * and highlight the leading variant by click rate (tie-breaking on open rate).
 */
function annotateAbVariants(rows: AnalyticsFunnelRow[]): Map<string, VariantAnnotation> {
  const variantPattern = /^(.+?)(?:[-_](?:variant[-_]?)?)(v?[1-9]|[a-d])$/i;
  const groups = new Map<string, Array<{ row: AnalyticsFunnelRow; variantLabel: string }>>();

  for (const row of rows) {
    const match = row.templateKey.match(variantPattern);
    if (!match) continue;
    const prefix = match[1].toLowerCase();
    const variantLabel = match[2].toUpperCase();
    const bucket = groups.get(prefix) ?? [];
    bucket.push({ row, variantLabel });
    groups.set(prefix, bucket);
  }

  const annotations = new Map<string, VariantAnnotation>();

  for (const [groupKey, members] of groups.entries()) {
    if (members.length < 2) continue;

    const scored = members
      .filter((m) => m.row.deliveries > 0)
      .sort((a, b) => {
        if (b.row.clickRate !== a.row.clickRate) {
          return b.row.clickRate - a.row.clickRate;
        }
        return b.row.openRate - a.row.openRate;
      });

    let leaderKey: string | null = null;
    if (scored.length >= 2) {
      const first = scored[0].row;
      const second = scored[1].row;
      if (first.clickRate > second.clickRate || first.openRate > second.openRate) {
        leaderKey = first.templateKey;
      }
    } else if (scored.length === 1) {
      leaderKey = scored[0].row.templateKey;
    }

    for (const member of members) {
      annotations.set(member.row.templateKey, {
        groupKey,
        variantLabel: member.variantLabel,
        isLeading: member.row.templateKey === leaderKey,
      });
    }
  }

  return annotations;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildAnalyticsCsv(data: AnalyticsResponse): string {
  const lines: string[] = [];

  lines.push("# Template funnel");
  lines.push(
    [
      "template_key",
      "subject",
      "delivered",
      "opens",
      "open_rate_pct",
      "clicks",
      "click_rate_pct",
      "bounces",
      "complaints",
    ].join(","),
  );

  for (const row of data.funnel) {
    lines.push(
      [
        row.templateKey,
        row.subject ?? "",
        row.deliveries,
        row.opens,
        (row.openRate * 100).toFixed(2),
        row.clicks,
        (row.clickRate * 100).toFixed(2),
        row.bounces,
        row.complaints,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  lines.push("");
  lines.push("# Daily engagement time series");
  lines.push(
    ["date", "delivered", "opens", "clicks", "bounces", "complaints", "replies"].join(","),
  );

  for (const point of data.timeSeries) {
    lines.push(
      [
        point.date,
        point.delivery,
        point.open,
        point.click,
        point.bounce,
        point.complaint,
        point.reply,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  return `${lines.join("\n")}\n`;
}

function AnalyticsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading analytics">
      <div className="flex flex-col gap-4 pb-6 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-48 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 pb-6 hairline-b sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-20" />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 pb-6 hairline-b">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>

      <div className="flex flex-col gap-3">
        <Skeleton className="h-5 w-52" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}

export function AnalyticsClient() {
  const [days, setDays] = React.useState<AnalyticsRangeDays>(30);
  const [selectedSource, setSelectedSource] = React.useState<string>("all");
  const [data, setData] = React.useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const hasDataRef = React.useRef(false);

  const fetchAnalytics = React.useCallback(
    async (nextDays: AnalyticsRangeDays, nextSource: string, hasExistingData: boolean) => {
      if (hasExistingData) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setFetchError(null);

      try {
        const params = new URLSearchParams({ days: String(nextDays) });
        if (nextSource !== "all") {
          params.set("sequenceId", nextSource);
        }
        const res = await fetch(`/api/analytics?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`Analytics request failed (${res.status})`);
        }
        const json = (await res.json()) as AnalyticsResponse;
        hasDataRef.current = true;
        setData(json);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to load analytics.";
        setFetchError(message);
        toast.error(message, { duration: 4000 });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  React.useEffect(() => {
    void fetchAnalytics(days, selectedSource, hasDataRef.current);
  }, [days, selectedSource, fetchAnalytics]);

  const handleExportCsv = React.useCallback(() => {
    if (!data || !data.configured) return;
    const csv = buildAnalyticsCsv(data);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const scopeSlug = data.sequenceId ? data.sequenceId.replace(/[^a-zA-Z0-9_-]+/g, "-") : "all";
    const filename = `mailshot-analytics-${scopeSlug}-${data.days}d-${data.period.endDate}.csv`;

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(`Exported ${filename}`, { duration: 4000 });
  }, [data]);

  const variantAnnotations = React.useMemo(
    () => annotateAbVariants(data?.funnel ?? []),
    [data?.funnel],
  );

  const totalTopClicks = React.useMemo(
    () => (data?.topLinks ?? []).reduce((sum, item) => sum + item.clicks, 0),
    [data?.topLinks],
  );

  if (loading && !data) {
    return <AnalyticsSkeleton />;
  }

  if (!data && fetchError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Analytics"
          description="Engagement metrics, template funnels, and SES deliverability."
        />
        <EmptyState
          title="Unable to load analytics"
          description={fetchError}
          action={
            <Button
              variant="primary"
              onClick={() => void fetchAnalytics(days, selectedSource, false)}
            >
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const analytics = data!;
  const stats = analytics.stats;
  const bounceRate = stats?.bounceRate ?? 0;
  const complaintRate = stats?.complaintRate ?? 0;

  const kpiItems: StatStripItem[] = [
    {
      label: "Deliveries",
      value: analytics.configured && stats ? formatNumber(stats.counts.delivery, true) : "—",
      detail: analytics.configured && stats ? `${analytics.days}d window` : "Awaiting AWS",
    },
    {
      label: "Open rate",
      value: analytics.configured && stats ? formatPercent(stats.openRate, { isRatio: true }) : "—",
      detail:
        analytics.configured && stats
          ? `${formatNumber(stats.counts.open, true)} opens`
          : undefined,
    },
    {
      label: "Click rate",
      value:
        analytics.configured && stats ? formatPercent(stats.clickRate, { isRatio: true }) : "—",
      detail:
        analytics.configured && stats
          ? `${formatNumber(stats.counts.click, true)} clicks`
          : undefined,
    },
    {
      label: "Bounce rate",
      value:
        analytics.configured && stats
          ? formatPercent(bounceRate, { isRatio: true, decimals: 2 })
          : "—",
      detail:
        analytics.configured && stats
          ? `${formatNumber(stats.counts.bounce, true)} bounces`
          : undefined,
      tone:
        !analytics.configured || !stats
          ? "default"
          : bounceRate >= 0.05
            ? "danger"
            : bounceRate >= 0.025
              ? "warning"
              : "success",
    },
    {
      label: "Complaint rate",
      value:
        analytics.configured && stats
          ? formatPercent(complaintRate, { isRatio: true, decimals: 2 })
          : "—",
      detail:
        analytics.configured && stats
          ? `${formatNumber(stats.counts.complaint, true)} complaints`
          : undefined,
      tone:
        !analytics.configured || !stats
          ? "default"
          : complaintRate >= 0.001
            ? "danger"
            : complaintRate >= 0.0005
              ? "warning"
              : "success",
    },
  ];

  const canExport =
    analytics.configured && (analytics.funnel.length > 0 || analytics.timeSeries.length > 0);

  const scopeDescription = analytics.configured
    ? analytics.sequenceId
      ? `Filtered to ${analytics.sequenceId} · ${analytics.period.startDate} to ${analytics.period.endDate}`
      : `All workflows and broadcasts · ${analytics.period.startDate} to ${analytics.period.endDate}`
    : "Connect your AWS stack to view delivery, engagement, and template funnel analytics.";

  return (
    <div
      className={cn(
        "flex flex-col gap-6",
        refreshing && "opacity-75 transition-opacity duration-150 ease-out",
      )}
    >
      <PageHeader
        title="Analytics"
        description={scopeDescription}
        action={
          <>
            <Tabs
              value={String(days)}
              onValueChange={(value) => setDays(Number(value) as AnalyticsRangeDays)}
            >
              <TabsList aria-label="Date range">
                {RANGE_OPTIONS.map((option) => (
                  <TabsTrigger key={option.value} value={String(option.value)}>
                    {option.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            <div className="w-52">
              <Select
                value={selectedSource}
                onValueChange={setSelectedSource}
                disabled={!analytics.configured}
              >
                <SelectTrigger aria-label="Filter by workflow or broadcast">
                  <SelectValue placeholder="All workflows & broadcasts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All workflows &amp; broadcasts</SelectItem>
                  {analytics.sequences.length > 0 && (
                    <>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Workflows</SelectLabel>
                        {analytics.sequences.map((seq) => (
                          <SelectItem key={seq.sequenceId} value={seq.sequenceId}>
                            {seq.sequenceId}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </>
                  )}
                  {analytics.broadcasts.length > 0 && (
                    <>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Broadcasts</SelectLabel>
                        {analytics.broadcasts.map((broadcast) => (
                          <SelectItem key={broadcast.broadcastId} value={broadcast.broadcastId}>
                            {broadcast.subject || broadcast.broadcastId}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <Button
              variant={analytics.configured ? "primary" : "secondary"}
              size="md"
              iconSide="left"
              disabled={!canExport}
              onClick={handleExportCsv}
            >
              <Download className="size-4 shrink-0" aria-hidden="true" />
              Export CSV
            </Button>
          </>
        }
      />

      {!analytics.configured ? (
        <EmptyState
          title="AWS stack not configured"
          description={
            analytics.error ??
            "Configure your AWS stack environment variables in settings to inspect engagement charts, template funnels, and deliverability thresholds."
          }
          action={
            <Button variant="primary" size="md" iconSide="left" asChild>
              <Link href="/settings">
                <Settings className="size-4 shrink-0" aria-hidden="true" />
                Configure AWS &amp; stack
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          {analytics.partialErrors.length > 0 && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-lg bg-warning-soft px-3.5 py-2.5 text-sm text-warning"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="font-medium">
                  Some analytics queries could not be loaded ({analytics.partialErrors.length})
                </p>
                <p className="text-xs text-content-secondary">
                  {analytics.partialErrors.map((e) => `${e.source}: ${e.message}`).join(" · ")}
                </p>
              </div>
            </div>
          )}

          {/* 5-item StatStrip adapting smoothly to 5 horizontal columns at @2xl */}
          <StatStrip
            items={kpiItems}
            className={[
              "@sm:[&>dl>div:nth-child(3)]:pb-4! @sm:[&>dl>div:nth-child(4)]:pb-4!",
              "@2xl:[&>dl]:grid-cols-5!",
              "@2xl:[&>dl>div]:border-t-0! @2xl:[&>dl>div]:py-0! @2xl:[&>dl>div]:px-6!",
              "@2xl:[&>dl>div:first-child]:pl-0! @2xl:[&>dl>div:first-child]:border-l-0!",
              "@2xl:[&>dl>div:last-child]:pr-0!",
              "@2xl:[&>dl>div:not(:first-child)]:border-l! @2xl:[&>dl>div:not(:first-child)]:border-border-subtle!",
            ].join(" ")}
          />

          <EngagementChart data={analytics.timeSeries} days={analytics.days} />

          {/* Per-template funnel & A/B comparison table */}
          <section
            aria-label="Per-template funnel and A/B comparison"
            className="flex flex-col gap-3 pb-6 hairline-b"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
                  Template funnel and A/B comparison
                </h2>
                <p className="text-sm text-content-secondary">
                  Per-template delivery, open, click, and bounce breakdown. Leading A/B variants are
                  highlighted automatically.
                </p>
              </div>
              <span className="text-xs font-medium text-content-tertiary tabular-nums">
                {formatNumber(analytics.funnel.length)}{" "}
                {analytics.funnel.length === 1 ? "template" : "templates"}
              </span>
            </div>

            {analytics.funnel.length === 0 ? (
              <EmptyState
                title="No template funnel data yet"
                description="Send a workflow or broadcast to populate per-template delivery, open, click, and A/B comparison metrics."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeaderCell>Template</TableHeaderCell>
                      <TableHeaderCell>Subject</TableHeaderCell>
                      <TableHeaderCell className="text-right">Delivered</TableHeaderCell>
                      <TableHeaderCell className="text-right">Opens</TableHeaderCell>
                      <TableHeaderCell className="text-right">Open rate</TableHeaderCell>
                      <TableHeaderCell className="text-right">Clicks</TableHeaderCell>
                      <TableHeaderCell className="text-right">Click rate</TableHeaderCell>
                      <TableHeaderCell className="text-right">Bounces</TableHeaderCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {analytics.funnel.map((row) => {
                      const variant = variantAnnotations.get(row.templateKey);
                      const isLeading = Boolean(variant?.isLeading);

                      return (
                        <TableRow
                          key={row.templateKey}
                          className={cn(isLeading && "bg-accent-soft/35")}
                        >
                          <TableCell className="font-mono text-xs text-content-primary">
                            <div className="flex items-center gap-2">
                              <span>{row.templateKey}</span>
                              {variant && (
                                <Badge tone={isLeading ? "accent" : "neutral"}>
                                  {isLeading
                                    ? `Leading · ${variant.variantLabel}`
                                    : `Variant ${variant.variantLabel}`}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-[280px] truncate text-content-secondary">
                            <span title={row.subject ?? undefined}>{row.subject || "—"}</span>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatNumber(row.deliveries)}
                          </TableCell>
                          <TableCell className="text-right text-content-secondary tabular-nums">
                            {formatNumber(row.opens)}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatPercent(row.openRate, { isRatio: true })}
                          </TableCell>
                          <TableCell className="text-right text-content-secondary tabular-nums">
                            {formatNumber(row.clicks)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-medium tabular-nums",
                              isLeading && "text-accent",
                            )}
                          >
                            {formatPercent(row.clickRate, { isRatio: true })}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right tabular-nums",
                              row.bounces > 0 ? "text-danger" : "text-content-tertiary",
                            )}
                          >
                            {formatNumber(row.bounces)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </section>

          {/* Bottom two-column layout: Top clicked links + SES reputation thresholds */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.4fr_1fr]">
            <section aria-label="Top clicked links" className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
                  Top clicked links
                </h2>
                <p className="text-sm text-content-secondary">
                  Most clicked destinations across tracked emails.
                </p>
              </div>

              {analytics.topLinks.length === 0 ? (
                <EmptyState
                  title="No link clicks recorded"
                  description="Tracked link clicks from your emails will appear here once subscribers interact with your campaigns."
                />
              ) : (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeaderCell>Destination URL</TableHeaderCell>
                        <TableHeaderCell className="text-right">Clicks</TableHeaderCell>
                        <TableHeaderCell className="text-right">Unique</TableHeaderCell>
                        <TableHeaderCell className="text-right">Share</TableHeaderCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {analytics.topLinks.map((link) => {
                        const share = totalTopClicks > 0 ? link.clicks / totalTopClicks : 0;

                        return (
                          <TableRow key={link.url}>
                            <TableCell className="max-w-[320px]">
                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={link.url}
                                className="inline-flex max-w-full items-center gap-1.5 text-sm text-content-primary hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                              >
                                <span className="truncate font-mono text-xs">{link.url}</span>
                                <ExternalLink
                                  className="size-3.5 shrink-0 text-content-tertiary"
                                  aria-hidden="true"
                                />
                              </a>
                            </TableCell>
                            <TableCell className="text-right font-medium tabular-nums">
                              {formatNumber(link.clicks)}
                            </TableCell>
                            <TableCell className="text-right text-content-secondary tabular-nums">
                              {formatNumber(link.uniqueSubscribers)}
                            </TableCell>
                            <TableCell className="text-right text-content-secondary tabular-nums">
                              {formatPercent(share, { isRatio: true })}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </section>

            <ReputationPanel
              stats={analytics.accountStats ?? analytics.stats}
              days={analytics.days}
              isFiltered={Boolean(analytics.sequenceId)}
            />
          </div>
        </>
      )}
    </div>
  );
}
