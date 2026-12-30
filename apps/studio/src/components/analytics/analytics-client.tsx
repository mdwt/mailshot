"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Download, ExternalLink, RefreshCw, Settings } from "lucide-react";
import { toast } from "sonner";
import type { LinkClickStat } from "@mailshot/sdk/admin";
import { EngagementChart } from "./engagement-chart";
import { ReputationPanel } from "./reputation-panel";
import type {
  AnalyticsFunnelRow,
  AnalyticsRangeDays,
  AnalyticsResponse,
  FunnelSortField,
  LinksSortField,
  SortDirection,
} from "./types";
import {
  Badge,
  Button,
  EmptyState,
  InfoTooltip,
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
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import {
  DataTable,
  type DataTableColumnDef,
  type OnChangeFn,
  type SortingState,
} from "@/components/ui/data-table";
import { formatFriendlyError, studioFetch } from "@/lib/errors";
import { cn, formatNumber, formatPercent } from "@/lib/utils";

const RANGE_OPTIONS: Array<{ value: AnalyticsRangeDays; label: string }> = [
  { value: 7, label: "7d" },
  { value: 30, label: "30d" },
  { value: 90, label: "90d" },
];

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
      "unsubscribes",
    ].join(","),
  );

  for (const row of data.funnelPage.items) {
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
        row.unsubscribes ?? 0,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  lines.push("");
  lines.push("# Daily engagement time series");
  lines.push(
    [
      "date",
      "delivered",
      "opens",
      "clicks",
      "bounces",
      "complaints",
      "replies",
      "unsubscribes",
    ].join(","),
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
        point.unsubscribe ?? 0,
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
      <div className="flex flex-col gap-3 pb-4 hairline-b sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-7 w-32" />
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8.5 w-32 rounded-lg" />
          <Skeleton className="h-8.5 w-48 rounded-lg" />
          <Skeleton className="h-8.5 w-28 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 pb-6 hairline-b sm:grid-cols-2 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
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

  // Server-driven funnel table state
  const [funnelPage, setFunnelPage] = React.useState(1);
  const [funnelPageSize, setFunnelPageSize] = React.useState(10);
  const [funnelSearchInput, setFunnelSearchInput] = React.useState("");
  const [funnelQuery, setFunnelQuery] = React.useState("");
  const [funnelSorting, setFunnelSorting] = React.useState<SortingState>([
    { id: "deliveries", desc: true },
  ]);

  // Server-driven links table state
  const [linksPage, setLinksPage] = React.useState(1);
  const [linksPageSize, setLinksPageSize] = React.useState(10);
  const [linksSearchInput, setLinksSearchInput] = React.useState("");
  const [linksQuery, setLinksQuery] = React.useState("");
  const [linksSorting, setLinksSorting] = React.useState<SortingState>([
    { id: "clicks", desc: true },
  ]);

  const [data, setData] = React.useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [isFetching, setIsFetching] = React.useState(false);
  const [manualRefreshing, setManualRefreshing] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const hasDataRef = React.useRef(false);
  const abortRef = React.useRef<AbortController | null>(null);

  // Debounce funnel search
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setFunnelQuery((prev) => {
        if (prev !== funnelSearchInput) {
          setFunnelPage(1);
        }
        return funnelSearchInput;
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [funnelSearchInput]);

  // Debounce links search
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setLinksQuery((prev) => {
        if (prev !== linksSearchInput) {
          setLinksPage(1);
        }
        return linksSearchInput;
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [linksSearchInput]);

  const funnelSortBy: FunnelSortField =
    (funnelSorting[0]?.id as FunnelSortField | undefined) ?? "deliveries";
  const funnelSortDir: SortDirection = funnelSorting[0]?.desc === false ? "asc" : "desc";

  const linksSortBy: LinksSortField =
    (linksSorting[0]?.id as LinksSortField | undefined) ?? "clicks";
  const linksSortDir: SortDirection = linksSorting[0]?.desc === false ? "asc" : "desc";

  const fetchAnalytics = React.useCallback(
    async (options?: { manual?: boolean }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const isManual = Boolean(options?.manual);
      const toastId = isManual ? toast.loading("Refreshing analytics…") : undefined;

      if (hasDataRef.current) {
        setIsFetching(true);
      } else {
        setLoading(true);
      }
      if (isManual) setManualRefreshing(true);
      setFetchError(null);

      try {
        const params = new URLSearchParams({
          days: String(days),
          funnelPage: String(funnelPage),
          funnelPageSize: String(funnelPageSize),
          funnelSortBy,
          funnelSortDir,
          linksPage: String(linksPage),
          linksPageSize: String(linksPageSize),
          linksSortBy,
          linksSortDir,
        });
        if (selectedSource !== "all") {
          params.set("sequenceId", selectedSource);
        }
        if (funnelQuery.trim()) {
          params.set("funnelQuery", funnelQuery.trim());
        }
        if (linksQuery.trim()) {
          params.set("linksQuery", linksQuery.trim());
        }

        const json = await studioFetch<AnalyticsResponse>(
          `/api/analytics?${params.toString()}`,
          { cache: "no-store", signal: controller.signal },
          "load analytics",
        );

        hasDataRef.current = true;
        setData(json);
        if (toastId !== undefined) {
          toast.success("Analytics refreshed", { id: toastId });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          if (toastId !== undefined) toast.dismiss(toastId);
          return;
        }
        const message = formatFriendlyError(err, "load analytics");
        setFetchError(message);
        if (toastId !== undefined) {
          toast.error(message, { id: toastId });
        } else {
          toast.error(message);
        }
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
          setIsFetching(false);
          setManualRefreshing(false);
        }
      }
    },
    [
      days,
      selectedSource,
      funnelPage,
      funnelPageSize,
      funnelQuery,
      funnelSortBy,
      funnelSortDir,
      linksPage,
      linksPageSize,
      linksQuery,
      linksSortBy,
      linksSortDir,
    ],
  );

  React.useEffect(() => {
    void fetchAnalytics();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchAnalytics]);

  const handleDaysChange = (nextDays: AnalyticsRangeDays) => {
    setDays(nextDays);
    setFunnelPage(1);
    setLinksPage(1);
  };

  const handleSourceChange = (nextSource: string) => {
    setSelectedSource(nextSource);
    setFunnelPage(1);
    setLinksPage(1);
  };

  const handleFunnelSortingChange: OnChangeFn<SortingState> = React.useCallback((updater) => {
    setFunnelSorting((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return next.length > 0 ? next : [{ id: "deliveries", desc: true }];
    });
    setFunnelPage(1);
  }, []);

  const handleLinksSortingChange: OnChangeFn<SortingState> = React.useCallback((updater) => {
    setLinksSorting((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return next.length > 0 ? next : [{ id: "clicks", desc: true }];
    });
    setLinksPage(1);
  }, []);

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

    toast.success(`Exported ${filename}`);
  }, [data]);

  const totalLinkClicks = data?.totalLinkClicks ?? 0;

  const funnelColumns = React.useMemo<DataTableColumnDef<AnalyticsFunnelRow>[]>(
    () => [
      {
        id: "templateKey",
        accessorKey: "templateKey",
        header: "Template",
        enableSorting: true,
        cell: ({ row }) => {
          const item = row.original;
          const isLeading = Boolean(item.isLeadingVariant);
          return (
            <div className="flex items-center gap-2 font-medium text-content-primary">
              <span>{item.templateKey}</span>
              {item.variantLabel && (
                <Badge tone={isLeading ? "accent" : "neutral"}>
                  {isLeading ? `Leading (${item.variantLabel})` : `Variant ${item.variantLabel}`}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: "subject",
        accessorKey: "subject",
        header: "Subject",
        enableSorting: false,
        cell: ({ row }) => (
          <span
            title={row.original.subject ?? undefined}
            className="block max-w-[260px] truncate text-content-secondary"
          >
            {row.original.subject || "—"}
          </span>
        ),
      },
      {
        id: "deliveries",
        accessorKey: "deliveries",
        header: "Delivered",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">{formatNumber(row.original.deliveries)}</span>
        ),
      },
      {
        id: "opens",
        accessorKey: "opens",
        header: "Opens",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="text-content-secondary tabular-nums">
            {formatNumber(row.original.opens)}
          </span>
        ),
      },
      {
        id: "openRate",
        accessorKey: "openRate",
        header: "Open rate",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">
            {formatPercent(row.original.openRate, { isRatio: true })}
          </span>
        ),
      },
      {
        id: "clicks",
        accessorKey: "clicks",
        header: "Clicks",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="text-content-secondary tabular-nums">
            {formatNumber(row.original.clicks)}
          </span>
        ),
      },
      {
        id: "clickRate",
        accessorKey: "clickRate",
        header: "Click rate",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span
            className={cn(
              "font-medium tabular-nums",
              row.original.isLeadingVariant && "text-accent",
            )}
          >
            {formatPercent(row.original.clickRate, { isRatio: true })}
          </span>
        ),
      },
      {
        id: "bounces",
        accessorKey: "bounces",
        header: "Bounces",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span
            className={cn(
              "tabular-nums",
              row.original.bounces > 0 ? "text-danger" : "text-content-tertiary",
            )}
          >
            {formatNumber(row.original.bounces)}
          </span>
        ),
      },
      {
        id: "unsubscribes",
        accessorFn: (row) => row.unsubscribes ?? 0,
        header: "Unsubs",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => {
          const count = row.original.unsubscribes ?? 0;
          return (
            <span
              className={cn("tabular-nums", count > 0 ? "text-warning" : "text-content-tertiary")}
            >
              {formatNumber(count)}
            </span>
          );
        },
      },
    ],
    [],
  );

  const linksColumns = React.useMemo<DataTableColumnDef<LinkClickStat>[]>(
    () => [
      {
        id: "url",
        accessorKey: "url",
        header: "Destination URL",
        enableSorting: true,
        cell: ({ row }) => {
          const url = row.original.url;
          return (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              title={url}
              className="inline-flex max-w-[300px] items-center gap-1.5 text-content-primary transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="truncate">{url}</span>
              <ExternalLink
                className="size-3.5 shrink-0 text-content-tertiary"
                aria-hidden="true"
              />
            </a>
          );
        },
      },
      {
        id: "clicks",
        accessorKey: "clicks",
        header: "Clicks",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">{formatNumber(row.original.clicks)}</span>
        ),
      },
      {
        id: "uniqueSubscribers",
        accessorKey: "uniqueSubscribers",
        header: "Unique",
        enableSorting: true,
        meta: { align: "right" },
        cell: ({ row }) => (
          <span className="text-content-secondary tabular-nums">
            {formatNumber(row.original.uniqueSubscribers)}
          </span>
        ),
      },
      {
        id: "share",
        header: "Share",
        enableSorting: false,
        meta: { align: "right" },
        cell: ({ row }) => {
          const share = totalLinkClicks > 0 ? row.original.clicks / totalLinkClicks : 0;
          return (
            <span className="text-content-secondary tabular-nums">
              {formatPercent(share, { isRatio: true })}
            </span>
          );
        },
      },
    ],
    [totalLinkClicks],
  );

  if (loading && !data) {
    return <AnalyticsSkeleton />;
  }

  if (!data && fetchError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Analytics"
          info="Engagement metrics, template funnels, top clicked links, and SES deliverability."
          action={
            <Button
              variant="primary"
              iconSide="left"
              loading={manualRefreshing}
              onClick={() => void fetchAnalytics({ manual: true })}
            >
              {!manualRefreshing && <RefreshCw className="size-4 shrink-0" aria-hidden="true" />}
              Retry
            </Button>
          }
        />
        <EmptyState
          title="Unable to load analytics"
          description={fetchError}
          action={
            <Button
              variant="primary"
              loading={manualRefreshing}
              onClick={() => void fetchAnalytics({ manual: true })}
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
  const unsubscribeRate = stats?.unsubscribeRate ?? 0;
  const unsubscribesCount = stats?.unsubscribes ?? stats?.counts.unsubscribe ?? 0;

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
          ? `${formatNumber(stats.counts.bounce, true)} ${stats.counts.bounce === 1 ? "bounce" : "bounces"}`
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
          ? `${formatNumber(stats.counts.complaint, true)} ${stats.counts.complaint === 1 ? "report" : "reports"}`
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
    {
      label: "Unsubscribe rate",
      value:
        analytics.configured && stats
          ? formatPercent(unsubscribeRate, { isRatio: true, decimals: 2 })
          : "—",
      detail:
        analytics.configured && stats
          ? `${formatNumber(unsubscribesCount, true)} ${unsubscribesCount === 1 ? "unsub" : "unsubs"}`
          : undefined,
      tone:
        !analytics.configured || !stats
          ? "default"
          : unsubscribeRate >= 0.02
            ? "warning"
            : "default",
    },
  ];

  const canExport =
    analytics.configured &&
    (analytics.funnelPage.items.length > 0 || analytics.timeSeries.length > 0);

  const headerInfo = analytics.configured
    ? analytics.sequenceId
      ? `Filtered to ${analytics.sequenceId} from ${analytics.period.startDate} to ${analytics.period.endDate}.`
      : `All workflows and broadcasts from ${analytics.period.startDate} to ${analytics.period.endDate}.`
    : "Connect your AWS stack in Settings to view delivery, engagement, and template funnel analytics.";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Analytics"
        info={headerInfo}
        badge={
          analytics.configured ? (
            <Badge tone="neutral">
              {analytics.period.startDate} – {analytics.period.endDate}
            </Badge>
          ) : undefined
        }
        action={
          <>
            <Tabs
              value={String(days)}
              onValueChange={(value) => handleDaysChange(Number(value) as AnalyticsRangeDays)}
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
                onValueChange={handleSourceChange}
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
              variant="secondary"
              size="md"
              iconSide="left"
              loading={manualRefreshing}
              disabled={!analytics.configured}
              onClick={() => void fetchAnalytics({ manual: true })}
            >
              {!manualRefreshing && <RefreshCw className="size-4 shrink-0" aria-hidden="true" />}
              Refresh
            </Button>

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
            "Configure your AWS stack environment variables in Settings to inspect engagement charts, template funnels, and deliverability thresholds."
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
              className="flex items-start gap-2.5 rounded-xl bg-warning-soft/80 px-4 py-3 text-sm text-warning"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="font-medium">
                  Some analytics queries could not be loaded ({analytics.partialErrors.length})
                </p>
                <p className="text-xs text-content-secondary">
                  {analytics.partialErrors.map((e) => `${e.source}: ${e.message}`).join("; ")}
                </p>
              </div>
            </div>
          )}

          {/* 6-item StatStrip adapting smoothly to 6 horizontal columns at @2xl */}
          <StatStrip
            items={kpiItems}
            className={[
              "@sm:[&>dl>div:nth-child(3)]:pb-4! @sm:[&>dl>div:nth-child(4)]:pb-4!",
              "@sm:[&>dl>div:nth-child(5)]:pb-0! @sm:[&>dl>div:nth-child(6)]:pb-0!",
              "@2xl:[&>dl]:grid-cols-6!",
              "@2xl:[&>dl>div]:border-t-0! @2xl:[&>dl>div]:py-0! @2xl:[&>dl>div]:px-5!",
              "@2xl:[&>dl>div:first-child]:pl-0! @2xl:[&>dl>div:first-child]:border-l-0!",
              "@2xl:[&>dl>div:last-child]:pr-0!",
              "@2xl:[&>dl>div:not(:first-child)]:border-l! @2xl:[&>dl>div:not(:first-child)]:border-border-subtle!",
            ].join(" ")}
          />

          <EngagementChart data={analytics.timeSeries} days={analytics.days} />

          {/* Per-template funnel & A/B comparison DataTable */}
          <section
            aria-label="Template funnel and A/B comparison"
            className="flex flex-col gap-3 pb-6 hairline-b"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
                  Template funnel and A/B comparison
                </h2>
                <InfoTooltip
                  content="Per-template delivery, open, click, bounce, and unsubscribe breakdown across all sequences, broadcasts, and one-off sends. Leading A/B variants are highlighted automatically."
                  label="About template funnel"
                />
              </div>
              <span className="text-xs font-medium text-content-tertiary tabular-nums">
                {formatNumber(analytics.funnelPage.total)}{" "}
                {analytics.funnelPage.total === 1 ? "template" : "templates"}
              </span>
            </div>

            <DataTable
              columns={funnelColumns}
              data={analytics.funnelPage.items}
              isLoading={loading}
              isFetching={isFetching}
              skeletonRows={6}
              searchValue={funnelSearchInput}
              onSearchChange={setFunnelSearchInput}
              searchPlaceholder="Search templates or subjects…"
              enableSearchShortcut={true}
              sorting={funnelSorting}
              onSortingChange={handleFunnelSortingChange}
              getRowId={(row) => row.templateKey}
              ariaLabel="Template funnel and A/B comparison"
              pagination={{
                mode: "offset",
                page: analytics.funnelPage.page,
                pageSize: analytics.funnelPage.pageSize,
                total: analytics.funnelPage.total,
                onPageChange: setFunnelPage,
                onPageSizeChange: (size) => {
                  setFunnelPageSize(size);
                  setFunnelPage(1);
                },
                pageSizeOptions: [10, 25, 50],
              }}
              emptyState={
                <EmptyState
                  title={
                    funnelQuery.trim() ? "No matching templates" : "No template funnel data yet"
                  }
                  description={
                    funnelQuery.trim()
                      ? "Try adjusting your search or date range filter."
                      : "Send a workflow or broadcast to populate per-template delivery, open, click, and A/B metrics."
                  }
                  action={
                    funnelQuery.trim() ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setFunnelSearchInput("");
                          setFunnelQuery("");
                          setFunnelPage(1);
                        }}
                      >
                        Clear search
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          </section>

          {/* Bottom two-column layout: Top clicked links DataTable + SES reputation thresholds */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.4fr_1fr]">
            <section aria-label="Top clicked links" className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
                    Top clicked links
                  </h2>
                  <InfoTooltip
                    content="Most clicked destinations across tracked emails during the selected window."
                    label="About top clicked links"
                  />
                </div>
                <span className="text-xs font-medium text-content-tertiary tabular-nums">
                  {formatNumber(analytics.linksPage.total)}{" "}
                  {analytics.linksPage.total === 1 ? "link" : "links"}
                </span>
              </div>

              <DataTable
                columns={linksColumns}
                data={analytics.linksPage.items}
                isLoading={loading}
                isFetching={isFetching}
                skeletonRows={5}
                searchValue={linksSearchInput}
                onSearchChange={setLinksSearchInput}
                searchPlaceholder="Filter URLs…"
                enableSearchShortcut={false}
                sorting={linksSorting}
                onSortingChange={handleLinksSortingChange}
                getRowId={(row) => row.url}
                ariaLabel="Top clicked links"
                pagination={{
                  mode: "offset",
                  page: analytics.linksPage.page,
                  pageSize: analytics.linksPage.pageSize,
                  total: analytics.linksPage.total,
                  onPageChange: setLinksPage,
                  onPageSizeChange: (size) => {
                    setLinksPageSize(size);
                    setLinksPage(1);
                  },
                  pageSizeOptions: [10, 25, 50],
                }}
                emptyState={
                  <EmptyState
                    title={linksQuery.trim() ? "No matching links" : "No link clicks recorded"}
                    description={
                      linksQuery.trim()
                        ? "Try a different URL filter."
                        : "Tracked link clicks from your emails will appear here once subscribers interact with your campaigns."
                    }
                    action={
                      linksQuery.trim() ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setLinksSearchInput("");
                            setLinksQuery("");
                            setLinksPage(1);
                          }}
                        >
                          Clear filter
                        </Button>
                      ) : undefined
                    }
                  />
                }
              />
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
