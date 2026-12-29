"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ChevronRight,
  Mail,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { BroadcastStatus } from "@mailshot/shared";
import { DeliverySparkline } from "./delivery-sparkline";
import type { DashboardResponse } from "./types";
import {
  Badge,
  type BadgeTone,
  Button,
  EmptyState,
  PageHeader,
  Skeleton,
  StatStrip,
  type StatStripItem,
} from "@/components/ui";
import { cn, formatNumber, formatPercent, formatRelativeTime } from "@/lib/utils";

const BOUNCE_WARN_RATIO = 0.05;
const BOUNCE_ELEVATED_RATIO = 0.025;
const COMPLAINT_WARN_RATIO = 0.001;
const COMPLAINT_ELEVATED_RATIO = 0.0005;

function getStackBadgeTone(status: string | undefined): BadgeTone {
  if (!status) return "neutral";
  if (status.endsWith("_COMPLETE") && !status.includes("ROLLBACK")) {
    return "success";
  }
  if (status.endsWith("_IN_PROGRESS")) return "accent";
  if (status.includes("FAILED") || status.includes("ROLLBACK")) {
    return "danger";
  }
  return "neutral";
}

function formatStackStatusLabel(status: string | undefined): string {
  if (!status) return "Unavailable";
  return status
    .toLowerCase()
    .split("_")
    .map((word, idx) => (idx === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(" ");
}

function getBroadcastStatusMeta(status: BroadcastStatus | undefined): {
  label: string;
  tone: BadgeTone;
} {
  switch (status) {
    case "scheduled":
      return { label: "Scheduled", tone: "accent" };
    case "sending":
      return { label: "Sending", tone: "warning" };
    case "cancelled":
      return { label: "Cancelled", tone: "neutral" };
    case "draft":
      return { label: "Draft", tone: "neutral" };
    case "sent":
    default:
      return { label: "Sent", tone: "success" };
  }
}

function getRateTone(
  ratio: number,
  elevatedThreshold: number,
  criticalThreshold: number,
): BadgeTone {
  if (ratio >= criticalThreshold) return "danger";
  if (ratio >= elevatedThreshold) return "warning";
  return "success";
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-col gap-4 pb-6 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 pb-6 hairline-b sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-8 w-24" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 pb-6 hairline-b sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-5 w-36" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.45fr_1fr]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
          <div className="flex flex-col gap-3">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    </div>
  );
}

const WORKSPACE_LINKS = [
  {
    href: "/studio",
    title: "Email studio",
    description: "Design templates with Liquid previews and AI assistance.",
    icon: Mail,
  },
  {
    href: "/broadcasts",
    title: "Broadcasts",
    description: "Send or schedule one-off campaigns to tagged segments.",
    icon: Send,
  },
  {
    href: "/subscribers",
    title: "Subscribers",
    description: "Inspect profiles, tags, engagement events, and suppressions.",
    icon: Users,
  },
  {
    href: "/analytics",
    title: "Analytics",
    description: "Compare template funnels, A/B variants, and top clicked links.",
    icon: BarChart3,
  },
] as const;

export function DashboardClient() {
  const [data, setData] = React.useState<DashboardResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setFetchError(null);

    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Dashboard request failed (${res.status})`);
      }
      const json = (await res.json()) as DashboardResponse;
      setData(json);
      if (isRefresh) {
        toast.success("Dashboard refreshed", { duration: 4000 });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load dashboard data.";
      setFetchError(message);
      toast.error(message, { duration: 4000 });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (!data && fetchError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Overview"
          description="Monitor workflows, broadcasts, and deliverability."
          action={
            <Button variant="primary" iconSide="left" onClick={() => void loadDashboard(true)}>
              <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
              Retry
            </Button>
          }
        />
        <EmptyState
          title="Unable to load overview"
          description={fetchError}
          action={
            <Button variant="secondary" onClick={() => void loadDashboard(true)}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const dashboard = data!;
  const modeLabel = dashboard.mode === "local" ? "Local mode" : "Cloud mode";
  const headerSubtitle = dashboard.configured
    ? `${dashboard.stackName ?? "AWS stack"} · ${dashboard.region} · ${modeLabel}`
    : `${modeLabel} · AWS stack not configured yet`;

  const totalActiveExecutions = dashboard.sequences.reduce(
    (sum, seq) => sum + (seq.activeExecutionCount ?? 0),
    0,
  );

  const stats = dashboard.stats;
  const kpiItems: StatStripItem[] = [
    {
      label: "Delivered (30d)",
      value: dashboard.configured && stats ? formatNumber(stats.counts.delivery, true) : "—",
      detail:
        dashboard.configured && stats
          ? `${formatNumber(stats.total, true)} events`
          : "Awaiting AWS",
    },
    {
      label: "Open rate",
      value: dashboard.configured && stats ? formatPercent(stats.openRate, { isRatio: true }) : "—",
      detail:
        dashboard.configured && stats
          ? `${formatNumber(stats.counts.open, true)} opens`
          : undefined,
    },
    {
      label: "Click rate",
      value:
        dashboard.configured && stats ? formatPercent(stats.clickRate, { isRatio: true }) : "—",
      detail:
        dashboard.configured && stats
          ? `${formatNumber(stats.counts.click, true)} clicks`
          : undefined,
    },
    {
      label: "Active in workflows",
      value: dashboard.configured ? formatNumber(totalActiveExecutions) : "—",
      detail: dashboard.configured
        ? `${dashboard.sequences.length} deployed`
        : `${dashboard.localSequences.length} local`,
    },
  ];

  const ses = dashboard.ses;
  const quotaPct =
    ses && ses.max24HourSend > 0
      ? Math.min(100, (ses.sentLast24Hours / ses.max24HourSend) * 100)
      : 0;
  const quotaBarClass = quotaPct >= 90 ? "bg-danger" : quotaPct >= 75 ? "bg-warning" : "bg-accent";

  const bounceRate = stats?.bounceRate ?? 0;
  const complaintRate = stats?.complaintRate ?? 0;
  const bounceTone = getRateTone(bounceRate, BOUNCE_ELEVATED_RATIO, BOUNCE_WARN_RATIO);
  const complaintTone = getRateTone(complaintRate, COMPLAINT_ELEVATED_RATIO, COMPLAINT_WARN_RATIO);

  const deployedIds = new Set(dashboard.sequences.map((s) => s.sequenceId));
  const localOnlySequences = dashboard.localSequences.filter((local) => !deployedIds.has(local.id));
  const localById = new Map(dashboard.localSequences.map((s) => [s.id, s]));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Overview"
        description={headerSubtitle}
        action={
          <>
            <Button
              variant="secondary"
              size="md"
              iconSide="left"
              loading={refreshing}
              onClick={() => void loadDashboard(true)}
            >
              {!refreshing && <RefreshCw className="size-4 shrink-0" aria-hidden="true" />}
              Refresh
            </Button>
            <Button
              variant={dashboard.configured ? "primary" : "secondary"}
              size="md"
              iconSide="left"
              asChild
            >
              <Link href="/studio">
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                New email
              </Link>
            </Button>
          </>
        }
      />

      {!dashboard.configured && (
        <section
          aria-label="AWS stack setup required"
          className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-surface-sunken px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-2">
              <Badge tone="warning">Setup required</Badge>
              <h2 className="text-sm font-semibold text-content-primary">
                Connect your AWS stack to unlock live metrics
              </h2>
            </div>
            <p className="max-w-prose text-sm text-pretty text-content-secondary">
              {dashboard.error ??
                "Configure your Mailshot stack environment variables to inspect SES quotas, workflows, broadcasts, and engagement analytics."}
            </p>
            {dashboard.missing.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {dashboard.missing.map((envVar) => (
                  <code
                    key={envVar}
                    className="rounded-md bg-surface-page px-2 py-0.5 text-xs text-content-secondary ring-1 ring-inset ring-border-subtle"
                  >
                    {envVar}
                  </code>
                ))}
              </div>
            )}
          </div>
          <div className="shrink-0">
            <Button variant="primary" size="md" iconSide="left" asChild>
              <Link href="/settings">
                <Settings className="size-4 shrink-0" aria-hidden="true" />
                Configure AWS &amp; stack
              </Link>
            </Button>
          </div>
        </section>
      )}

      {dashboard.configured && dashboard.partialErrors.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg bg-warning-soft px-3.5 py-2.5 text-sm text-warning"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-medium">
              Some AWS sources could not be loaded ({dashboard.partialErrors.length})
            </p>
            <p className="text-xs text-content-secondary">
              {dashboard.partialErrors.map((e) => `${e.source}: ${e.message}`).join(" · ")}
            </p>
          </div>
        </div>
      )}

      <StatStrip items={kpiItems} />

      {dashboard.configured && (
        <section
          aria-label="Deliverability and infrastructure health"
          className="grid grid-cols-1 gap-5 pb-6 hairline-b sm:grid-cols-2 lg:grid-cols-4"
        >
          {/* SES Access */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-xs font-medium text-content-tertiary">SES access</p>
            <div className="flex flex-wrap items-center gap-2">
              {ses ? (
                <>
                  <Badge tone={ses.productionAccessEnabled ? "success" : "warning"}>
                    {ses.productionAccessEnabled ? "Production" : "Sandbox"}
                  </Badge>
                  {!ses.sendingEnabled && <Badge tone="danger">Sending paused</Badge>}
                </>
              ) : (
                <Badge tone="neutral">Unavailable</Badge>
              )}
            </div>
            <p className="text-xs text-content-tertiary tabular-nums">
              {ses
                ? `${formatNumber(ses.identities.length)} verified ${ses.identities.length === 1 ? "identity" : "identities"}`
                : "Check SES permissions"}
            </p>
          </div>

          {/* 24h Send Quota */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-medium text-content-tertiary">24h send quota</p>
              <p className="text-xs text-content-tertiary tabular-nums">
                {ses ? `${ses.maxSendRate}/sec` : "—"}
              </p>
            </div>
            <p className="text-sm font-medium text-content-primary tabular-nums">
              {ses
                ? `${formatNumber(ses.sentLast24Hours)} / ${formatNumber(ses.max24HourSend)}`
                : "—"}
            </p>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken"
              role="progressbar"
              aria-label="24-hour SES send quota utilization"
              aria-valuenow={Math.round(quotaPct)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-200 ease-out",
                  quotaBarClass,
                )}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>

          {/* Bounce & Complaint Rates */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-xs font-medium text-content-tertiary">Deliverability health</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={stats ? bounceTone : "neutral"}>
                Bounce {stats ? formatPercent(bounceRate, { isRatio: true, decimals: 2 }) : "—"}
              </Badge>
              <Badge tone={stats ? complaintTone : "neutral"}>
                Complaint{" "}
                {stats ? formatPercent(complaintRate, { isRatio: true, decimals: 2 }) : "—"}
              </Badge>
            </div>
            <p className="text-xs text-content-tertiary">
              AWS pause limits: 5.0% bounce · 0.1% complaint
            </p>
          </div>

          {/* CloudFormation Stack */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-xs font-medium text-content-tertiary">CloudFormation stack</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={getStackBadgeTone(dashboard.stack?.status)}>
                {formatStackStatusLabel(dashboard.stack?.status)}
              </Badge>
            </div>
            <p
              title={dashboard.stack?.stackName ?? dashboard.stackName ?? undefined}
              className="truncate font-mono text-xs text-content-tertiary"
            >
              {dashboard.stack?.stackName ?? dashboard.stackName ?? "—"}
              {dashboard.stack?.lastUpdatedTime
                ? ` · ${formatRelativeTime(dashboard.stack.lastUpdatedTime)}`
                : ""}
            </p>
          </div>
        </section>
      )}

      {/* Asymmetric two-column content area */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.45fr_1fr]">
        {/* Left column: Sparkline + Active workflows */}
        <div className="flex min-w-0 flex-col gap-8">
          {dashboard.configured && <DeliverySparkline data={dashboard.timeSeries} />}

          <section aria-label="Active workflows" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
                  {dashboard.configured ? "Active workflows" : "Local workflows"}
                </h2>
                <span className="text-xs font-medium text-content-tertiary tabular-nums">
                  {dashboard.configured
                    ? dashboard.sequences.length + localOnlySequences.length
                    : dashboard.localSequences.length}
                </span>
              </div>
              <Button variant="ghost" size="sm" iconSide="right" asChild>
                <Link href="/sequences">
                  View all
                  <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {dashboard.sequences.length === 0 && dashboard.localSequences.length === 0 ? (
              <EmptyState
                title="No workflows yet"
                description={
                  dashboard.configured
                    ? "Deploy your first sequence to start automating lifecycle emails."
                    : "No sequence definitions were found in this workspace yet. Create one in workflows or connect your AWS stack."
                }
                action={
                  <Button variant="secondary" size="sm" asChild>
                    <Link href="/sequences">Open workflows</Link>
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {dashboard.sequences.map((seq) => {
                  const delivered = seq.counters.deliveryCount;
                  const openRate = delivered > 0 ? seq.counters.openCount / delivered : 0;
                  const clickRate = delivered > 0 ? seq.counters.clickCount / delivered : 0;
                  const localMatch = localById.get(seq.sequenceId);

                  return (
                    <Link
                      key={seq.sequenceId}
                      href={`/sequences/${encodeURIComponent(seq.sequenceId)}`}
                      className="group flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-raised p-4 transition-[border-color,background-color] duration-150 ease-out hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="truncate font-mono text-sm font-medium text-content-primary">
                            {seq.sequenceId}
                          </span>
                          <Badge tone={seq.activeExecutionCount > 0 ? "accent" : "neutral"}>
                            {formatNumber(seq.activeExecutionCount)} active
                          </Badge>
                          {localMatch && <Badge tone="neutral">Synced locally</Badge>}
                        </div>
                        <ChevronRight
                          className="mt-0.5 size-4 shrink-0 text-content-tertiary transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-content-primary"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-4 pt-1 hairline-t sm:grid-cols-4">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs text-content-tertiary">Delivered</span>
                          <span className="text-sm font-medium text-content-primary tabular-nums">
                            {formatNumber(delivered, true)}
                          </span>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs text-content-tertiary">Open rate</span>
                          <span className="text-sm font-medium text-content-primary tabular-nums">
                            {formatPercent(openRate, { isRatio: true })}
                          </span>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs text-content-tertiary">Click rate</span>
                          <span className="text-sm font-medium text-content-primary tabular-nums">
                            {formatPercent(clickRate, { isRatio: true })}
                          </span>
                        </div>
                        <div className="hidden flex-col gap-0.5 sm:flex">
                          <span className="text-xs text-content-tertiary">Templates</span>
                          <span className="text-sm font-medium text-content-primary tabular-nums">
                            {formatNumber(seq.templateKeys.length)}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}

                {localOnlySequences.map((local) => (
                  <Link
                    key={`local-${local.id}`}
                    href={`/sequences/${encodeURIComponent(local.id)}`}
                    className="group flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface-raised p-4 transition-[border-color] duration-150 ease-out hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="truncate font-mono text-sm font-medium text-content-primary">
                          {local.id}
                        </span>
                        <Badge tone={local.error ? "danger" : "neutral"}>
                          {local.error ? "Config error" : "Local only"}
                        </Badge>
                        {local.transactional && <Badge tone="neutral">Transactional</Badge>}
                      </div>
                      <ChevronRight
                        className="mt-0.5 size-4 shrink-0 text-content-tertiary transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-content-primary"
                        aria-hidden="true"
                      />
                    </div>
                    {local.error ? (
                      <p className="text-xs text-danger">{local.error}</p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-secondary tabular-nums">
                        <span>
                          {local.stepCount} {local.stepCount === 1 ? "step" : "steps"}
                        </span>
                        <span>
                          {local.templateCount}{" "}
                          {local.templateCount === 1 ? "template" : "templates"}
                        </span>
                        {local.triggerDetailType && (
                          <span className="truncate font-mono text-content-tertiary">
                            {local.triggerDetailType}
                          </span>
                        )}
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column: Recent broadcasts + Quick links */}
        <div className="flex min-w-0 flex-col gap-8">
          <section aria-label="Recent broadcasts" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
                Recent broadcasts
              </h2>
              <Button variant="ghost" size="sm" iconSide="right" asChild>
                <Link href="/broadcasts">
                  View all
                  <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </Button>
            </div>

            {dashboard.broadcasts.length === 0 ? (
              <EmptyState
                title="No broadcasts sent yet"
                description={
                  dashboard.configured
                    ? "Compose a broadcast to reach tagged subscriber segments on demand or on a schedule."
                    : "Connect your AWS stack to view sent and scheduled broadcasts."
                }
                action={
                  <Button variant="secondary" size="sm" asChild>
                    <Link href="/broadcasts">Open broadcasts</Link>
                  </Button>
                }
              />
            ) : (
              <ul role="list" className="divide-y divide-border-subtle hairline-t hairline-b">
                {dashboard.broadcasts.slice(0, 6).map((broadcast) => {
                  const statusMeta = getBroadcastStatusMeta(broadcast.status);
                  const delivered = broadcast.deliveryCount;
                  const openRate = delivered > 0 ? broadcast.openCount / delivered : 0;
                  const clickRate = delivered > 0 ? broadcast.clickCount / delivered : 0;

                  return (
                    <li key={broadcast.broadcastId}>
                      <Link
                        href="/broadcasts"
                        className="group flex flex-col gap-1.5 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 truncate text-sm font-medium text-content-primary group-hover:text-accent">
                            {broadcast.subject || broadcast.broadcastId}
                          </p>
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-content-secondary tabular-nums">
                          <div className="flex items-center gap-3">
                            <span>{formatNumber(broadcast.audienceSize, true)} recipients</span>
                            {delivered > 0 && (
                              <>
                                <span>{formatPercent(openRate, { isRatio: true })} open</span>
                                <span>{formatPercent(clickRate, { isRatio: true })} click</span>
                              </>
                            )}
                          </div>
                          <span className="text-content-tertiary">
                            {formatRelativeTime(broadcast.scheduledAt ?? broadcast.sentAt)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-label="Workspace shortcuts" className="flex flex-col gap-3 pt-2">
            <h2 className="text-sm font-semibold text-content-primary">Jump to</h2>
            <ul role="list" className="divide-y divide-border-subtle hairline-t hairline-b">
              {WORKSPACE_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="group flex items-center justify-between gap-3 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <Icon
                          className="mt-0.5 size-4 shrink-0 text-content-tertiary group-hover:text-accent"
                          aria-hidden="true"
                        />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <p className="text-sm font-medium text-content-primary">{item.title}</p>
                          <p className="text-xs text-pretty text-content-secondary">
                            {item.description}
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        className="size-4 shrink-0 text-content-tertiary transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-content-primary"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
