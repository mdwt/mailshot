"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, Check, Eye, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  BroadcastWithStats,
  SesIdentitySummary,
  TagSummary,
  TemplateListItem,
} from "@mailshot/sdk/admin";
import type { BroadcastStatus, StepFunnelMetric } from "@mailshot/shared";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  type BadgeTone,
} from "@/components/ui";
import { DataTable, type DataTableColumnDef } from "@/components/ui/data-table";
import { formatFriendlyError, studioFetch } from "@/lib/errors";
import { cn, formatDateTime, formatNumber, formatPercent } from "@/lib/utils";

type BroadcastStatusFilter = "all" | "sent" | "scheduled" | "cancelled";

interface BroadcastsApiPayload {
  configured: boolean;
  schedulerConfigured: boolean;
  missing?: string[];
  error?: string;
  warnings?: string[];
  broadcasts: BroadcastWithStats[];
  nextCursor?: string;
  pageSize: number;
  templates?: TemplateListItem[];
  tags?: TagSummary[];
  identities?: SesIdentitySummary[];
}

interface BroadcastMeta {
  templates: TemplateListItem[];
  tags: TagSummary[];
  identities: SesIdentitySummary[];
}

interface BroadcastDetailPayload {
  broadcast: BroadcastWithStats;
  funnel: StepFunnelMetric[];
}

interface AttributeFilterRow {
  id: string;
  key: string;
  value: string;
}

const STATUS_FILTER_OPTIONS: Array<{ value: BroadcastStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "sent", label: "Sent" },
  { value: "scheduled", label: "Scheduled" },
  { value: "cancelled", label: "Cancelled" },
];

function slugifyBroadcastId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function getBroadcastStatusMeta(status?: BroadcastStatus): {
  label: string;
  tone: BadgeTone;
} {
  switch (status) {
    case "scheduled":
      return { label: "Scheduled", tone: "accent" };
    case "cancelled":
      return { label: "Cancelled", tone: "neutral" };
    case "sending":
      return { label: "Sending", tone: "warning" };
    case "draft":
      return { label: "Draft", tone: "neutral" };
    case "sent":
    default:
      return { label: "Sent", tone: "success" };
  }
}

function getDefaultScheduleDateTime(): { date: string; time: string } {
  const target = new Date(Date.now() + 60 * 60 * 1000);
  target.setUTCMinutes(Math.ceil(target.getUTCMinutes() / 15) * 15, 0, 0);
  const iso = target.toISOString();
  return {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
  };
}

function parseFilterAttributeValue(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return trimmed;
}

export function BroadcastsClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const wantsCompose = searchParams.get("compose") === "1";

  // Server-driven list state
  const [configured, setConfigured] = React.useState<boolean | null>(null);
  const [configError, setConfigError] = React.useState<string | undefined>();
  const [schedulerConfigured, setSchedulerConfigured] = React.useState(false);
  const [warnings, setWarnings] = React.useState<string[]>([]);
  const [broadcasts, setBroadcasts] = React.useState<BroadcastWithStats[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | undefined>();
  const [cursorStack, setCursorStack] = React.useState<Array<string | undefined>>([undefined]);
  const [pageSize, setPageSize] = React.useState(20);
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<BroadcastStatusFilter>("all");
  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [isFetching, setIsFetching] = React.useState(false);
  const [fetchError, setFetchError] = React.useState<string | null>(null);

  // Composer metadata (fetched only on initial mount or composer open)
  const [meta, setMeta] = React.useState<BroadcastMeta>({
    templates: [],
    tags: [],
    identities: [],
  });
  const metaLoadedRef = React.useRef(false);
  const requestSeqRef = React.useRef(0);
  const autoOpenedComposeRef = React.useRef(false);

  // Composer state
  const [composerOpen, setComposerOpen] = React.useState(false);
  const [subject, setSubject] = React.useState("");
  const [broadcastId, setBroadcastId] = React.useState("");
  const [idEditedManually, setIdEditedManually] = React.useState(false);
  const [templateKey, setTemplateKey] = React.useState("");
  const [fromName, setFromName] = React.useState("");
  const [fromEmail, setFromEmail] = React.useState("");
  const [replyToEmail, setReplyToEmail] = React.useState("");
  const [selectedTags, setSelectedTags] = React.useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = React.useState("");
  const [attrRows, setAttrRows] = React.useState<AttributeFilterRow[]>([]);
  const [deliveryMode, setDeliveryMode] = React.useState<"now" | "schedule">("now");
  const [scheduleDate, setScheduleDate] = React.useState("");
  const [scheduleTime, setScheduleTime] = React.useState("");
  const [dryRunResult, setDryRunResult] = React.useState<{
    audienceSize: number;
    checkedAt: string;
  } | null>(null);
  const [dryRunLoading, setDryRunLoading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [composerError, setComposerError] = React.useState<string | null>(null);

  // Campaign detail dialog state
  const [selectedBroadcastId, setSelectedBroadcastId] = React.useState<string | null>(null);
  const [detailData, setDetailData] = React.useState<BroadcastDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);

  // Cancel schedule confirmation dialog state
  const [cancelTarget, setCancelTarget] = React.useState<BroadcastWithStats | null>(null);
  const [cancelling, setCancelling] = React.useState(false);

  const pageIndex = cursorStack.length - 1;
  const activeCursor = cursorStack[pageIndex];

  // Debounce server search
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery((prev) => {
        const next = searchInput.trim();
        if (prev !== next) {
          setCursorStack([undefined]);
        }
        return next;
      });
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchBroadcasts = React.useCallback(
    async (options?: { cursor?: string; includeMeta?: boolean; notifyRefresh?: boolean }) => {
      const seq = ++requestSeqRef.current;
      const shouldIncludeMeta = options?.includeMeta ?? !metaLoadedRef.current;
      const params = new URLSearchParams();
      params.set("limit", String(pageSize));
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (options?.cursor) params.set("cursor", options.cursor);
      if (shouldIncludeMeta) params.set("includeMeta", "1");

      setIsFetching(true);
      setFetchError(null);
      const toastId = options?.notifyRefresh ? toast.loading("Refreshing broadcasts…") : undefined;

      try {
        const json = await studioFetch<BroadcastsApiPayload>(
          `/api/broadcasts?${params.toString()}`,
          { cache: "no-store" },
          "load broadcasts",
        );

        if (seq !== requestSeqRef.current) return;

        setConfigured(json.configured);
        setConfigError(json.error);
        setSchedulerConfigured(json.schedulerConfigured);
        setBroadcasts(json.broadcasts ?? []);
        setNextCursor(json.nextCursor);
        setWarnings(json.warnings ?? []);

        if (shouldIncludeMeta && json.configured) {
          metaLoadedRef.current = true;
          setMeta({
            templates: json.templates ?? [],
            tags: json.tags ?? [],
            identities: json.identities ?? [],
          });
        }

        if (toastId !== undefined) {
          toast.success("Broadcasts refreshed", { id: toastId });
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        const msg = formatFriendlyError(err, "load broadcasts");
        setFetchError(msg);
        if (toastId !== undefined) {
          toast.error(msg, { id: toastId });
        } else {
          toast.error(msg);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsInitialLoading(false);
          setIsFetching(false);
        }
      }
    },
    [debouncedQuery, pageSize, statusFilter],
  );

  React.useEffect(() => {
    void fetchBroadcasts({ cursor: activeCursor });
  }, [fetchBroadcasts, activeCursor]);

  const invalidateDryRun = React.useCallback(() => {
    setDryRunResult(null);
    setComposerError(null);
  }, []);

  const openComposer = React.useCallback(
    (metaOverride?: BroadcastMeta) => {
      const sourceMeta = metaOverride ?? meta;
      const defaults = getDefaultScheduleDateTime();
      const verifiedEmails = sourceMeta.identities.filter(
        (i) => i.verificationStatus === "SUCCESS" && i.identityName.includes("@"),
      );
      setSubject("");
      setBroadcastId("");
      setIdEditedManually(false);
      setTemplateKey(sourceMeta.templates[0]?.templateKey ?? "");
      setFromName("");
      setFromEmail(verifiedEmails[0]?.identityName ?? "");
      setReplyToEmail("");
      setSelectedTags([]);
      setCustomTagInput("");
      setAttrRows([]);
      setDeliveryMode("now");
      setScheduleDate(defaults.date);
      setScheduleTime(defaults.time);
      setDryRunResult(null);
      setComposerError(null);
      setComposerOpen(true);

      if (!metaLoadedRef.current) {
        void fetchBroadcasts({ cursor: activeCursor, includeMeta: true });
      }
    },
    [activeCursor, fetchBroadcasts, meta],
  );

  // Auto-open composer when navigated with ?compose=1
  React.useEffect(() => {
    if (!wantsCompose || autoOpenedComposeRef.current) return;
    if (configured === true && !isInitialLoading) {
      autoOpenedComposeRef.current = true;
      openComposer(meta);
      router.replace("/broadcasts", { scroll: false });
    }
  }, [wantsCompose, configured, isInitialLoading, openComposer, meta, router]);

  // Fill defaults when metadata arrives while composer is already open
  React.useEffect(() => {
    if (!composerOpen) return;
    if (!templateKey && meta.templates[0]?.templateKey) {
      setTemplateKey(meta.templates[0].templateKey);
    }
    if (!fromEmail) {
      const firstVerified = meta.identities.find(
        (i) => i.verificationStatus === "SUCCESS" && i.identityName.includes("@"),
      );
      if (firstVerified) {
        setFromEmail(firstVerified.identityName);
      }
    }
  }, [composerOpen, meta, templateKey, fromEmail]);

  const handleStatusChange = (nextStatus: BroadcastStatusFilter) => {
    if (nextStatus === statusFilter) return;
    setStatusFilter(nextStatus);
    setCursorStack([undefined]);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setCursorStack([undefined]);
  };

  const handleNextPage = () => {
    if (!nextCursor) return;
    setCursorStack((prev) => [...prev, nextCursor]);
  };

  const handlePreviousPage = () => {
    setCursorStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const handleSubjectChange = (value: string) => {
    setSubject(value);
    if (!idEditedManually) {
      const slug = slugifyBroadcastId(value);
      const dateSuffix = new Date().toISOString().slice(0, 10);
      setBroadcastId(slug ? `${slug}-${dateSuffix}` : "");
    }
    setComposerError(null);
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
    invalidateDryRun();
  };

  const addCustomTag = () => {
    const trimmed = customTagInput.trim();
    if (!trimmed) return;
    if (!selectedTags.includes(trimmed)) {
      setSelectedTags((prev) => [...prev, trimmed]);
      invalidateDryRun();
    }
    setCustomTagInput("");
  };

  const addAttrRow = () => {
    setAttrRows((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, key: "", value: "" }]);
    invalidateDryRun();
  };

  const updateAttrRow = (id: string, field: "key" | "value", nextValue: string) => {
    setAttrRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: nextValue } : row)),
    );
    invalidateDryRun();
  };

  const removeAttrRow = (id: string) => {
    setAttrRows((prev) => prev.filter((row) => row.id !== id));
    invalidateDryRun();
  };

  const buildPayload = () => {
    const attributes: Record<string, unknown> = {};
    for (const row of attrRows) {
      const k = row.key.trim();
      if (!k) continue;
      attributes[k] = parseFilterAttributeValue(row.value);
    }

    const filters =
      selectedTags.length > 0 || Object.keys(attributes).length > 0
        ? {
            ...(selectedTags.length > 0 ? { tags: selectedTags } : {}),
            ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
          }
        : undefined;

    return {
      broadcastId: broadcastId.trim(),
      templateKey: templateKey.trim(),
      subject: subject.trim(),
      sender: {
        fromName: fromName.trim(),
        fromEmail: fromEmail.trim(),
        ...(replyToEmail.trim() ? { replyToEmail: replyToEmail.trim() } : {}),
      },
      ...(filters ? { filters } : {}),
    };
  };

  const handleDryRun = async () => {
    setComposerError(null);
    const payload = buildPayload();
    if (!payload.broadcastId || !payload.templateKey || !payload.subject) {
      setComposerError(
        "Fill in broadcast ID, template, and subject before previewing the audience.",
      );
      return;
    }
    if (!payload.sender.fromName || !payload.sender.fromEmail) {
      setComposerError("Fill in sender name and sender email address.");
      return;
    }

    setDryRunLoading(true);
    const toastId = toast.loading("Calculating matching audience…");
    try {
      const json = await studioFetch<{ result?: { audienceSize: number } }>(
        "/api/broadcasts",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "dry_run", ...payload }),
        },
        "preview the broadcast audience",
      );
      if (!json.result) {
        throw new Error("Audience count was not returned.");
      }
      setDryRunResult({
        audienceSize: json.result.audienceSize,
        checkedAt: new Date().toISOString(),
      });
      toast.success(
        `Matched ${formatNumber(json.result.audienceSize)} active ${json.result.audienceSize === 1 ? "subscriber" : "subscribers"}`,
        { id: toastId },
      );
    } catch (err) {
      const msg = formatFriendlyError(err, "preview the broadcast audience");
      setComposerError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setDryRunLoading(false);
    }
  };

  const scheduledIso = React.useMemo(() => {
    if (!scheduleDate || !scheduleTime) return null;
    const parsed = new Date(`${scheduleDate}T${scheduleTime}:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }, [scheduleDate, scheduleTime]);

  const handleSubmitBroadcast = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dryRunResult) return;

    const payload = buildPayload();
    if (deliveryMode === "schedule" && !scheduledIso) {
      setComposerError("Choose a valid UTC date and time for scheduling.");
      return;
    }

    setComposerError(null);
    setSubmitting(true);
    const isSchedule = deliveryMode === "schedule";
    const toastId = toast.loading(isSchedule ? "Scheduling broadcast…" : "Queueing broadcast…");

    try {
      await studioFetch(
        "/api/broadcasts",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: isSchedule ? "schedule" : "send",
            ...payload,
            ...(isSchedule && scheduledIso ? { scheduledAt: scheduledIso } : {}),
          }),
        },
        isSchedule ? "schedule the broadcast" : "send the broadcast",
      );

      toast.success(
        isSchedule
          ? `Broadcast scheduled for ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}`
          : `Broadcast queued for ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}`,
        { id: toastId },
      );
      setComposerOpen(false);
      setCursorStack([undefined]);
      await fetchBroadcasts({ cursor: undefined, includeMeta: false });
    } catch (err) {
      const msg = formatFriendlyError(
        err,
        isSchedule ? "schedule the broadcast" : "send the broadcast",
      );
      setComposerError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  const openCampaignDetail = React.useCallback(async (id: string) => {
    setSelectedBroadcastId(id);
    setDetailData(null);
    setDetailLoading(true);
    try {
      const json = await studioFetch<BroadcastDetailPayload>(
        `/api/broadcasts/${encodeURIComponent(id)}`,
        { cache: "no-store" },
        "load campaign details",
      );
      setDetailData(json);
    } catch (err) {
      toast.error(formatFriendlyError(err, "load campaign details"));
      setSelectedBroadcastId(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const confirmCancelSchedule = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    const toastId = toast.loading("Cancelling scheduled broadcast…");
    try {
      await studioFetch(
        `/api/broadcasts/${encodeURIComponent(cancelTarget.broadcastId)}`,
        { method: "DELETE" },
        "cancel the scheduled broadcast",
      );
      toast.success(`Cancelled schedule for ${cancelTarget.broadcastId}`, { id: toastId });
      setCancelTarget(null);
      if (selectedBroadcastId === cancelTarget.broadcastId) {
        setSelectedBroadcastId(null);
      }
      await fetchBroadcasts({ cursor: activeCursor, includeMeta: false });
    } catch (err) {
      toast.error(formatFriendlyError(err, "cancel the scheduled broadcast"), { id: toastId });
    } finally {
      setCancelling(false);
    }
  };

  // Page summary metrics
  const summaryStats = React.useMemo(() => {
    const shownCount = broadcasts.length;
    const scheduledCount = broadcasts.filter((b) => b.status === "scheduled").length;
    const totalDelivered = broadcasts.reduce((acc, b) => acc + (b.deliveryCount ?? 0), 0);
    const sentWithDeliveries = broadcasts.filter((b) => (b.deliveryCount ?? 0) > 0);
    const avgOpenRate =
      sentWithDeliveries.length > 0
        ? sentWithDeliveries.reduce((acc, b) => acc + b.openCount / b.deliveryCount, 0) /
          sentWithDeliveries.length
        : 0;
    return { shownCount, scheduledCount, totalDelivered, avgOpenRate };
  }, [broadcasts]);

  const verifiedIdentities = React.useMemo(
    () => meta.identities.filter((i) => i.verificationStatus === "SUCCESS"),
    [meta.identities],
  );

  const canConfirmSend =
    dryRunResult !== null &&
    dryRunResult.audienceSize > 0 &&
    !submitting &&
    (deliveryMode === "now" || (schedulerConfigured && Boolean(scheduledIso)));

  const hasActiveFilter = statusFilter !== "all" || Boolean(debouncedQuery);

  const columns = React.useMemo<DataTableColumnDef<BroadcastWithStats>[]>(
    () => [
      {
        id: "campaign",
        header: "Campaign",
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex max-w-xs flex-col gap-0.5 whitespace-normal">
              <span className="truncate font-medium text-content-primary">{item.subject}</span>
              <span className="truncate text-xs text-content-tertiary">{item.broadcastId}</span>
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const metaStatus = getBroadcastStatusMeta(row.original.status);
          return <Badge tone={metaStatus.tone}>{metaStatus.label}</Badge>;
        },
      },
      {
        id: "audience",
        header: "Audience",
        meta: { align: "right" as const },
        cell: ({ row }) => formatNumber(row.original.audienceSize),
      },
      {
        id: "delivered",
        header: "Delivered",
        meta: { align: "right" as const },
        cell: ({ row }) => formatNumber(row.original.deliveryCount),
      },
      {
        id: "openRate",
        header: "Open rate",
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const item = row.original;
          return item.deliveryCount > 0
            ? formatPercent(item.openCount / item.deliveryCount, { isRatio: true })
            : "—";
        },
      },
      {
        id: "clickRate",
        header: "Click rate",
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const item = row.original;
          return item.deliveryCount > 0
            ? formatPercent(item.clickCount / item.deliveryCount, { isRatio: true })
            : "—";
        },
      },
      {
        id: "timestamp",
        header: "Sent / scheduled",
        cell: ({ row }) => {
          const item = row.original;
          const timestamp =
            item.status === "scheduled" ? (item.scheduledAt ?? item.sentAt) : item.sentAt;
          return (
            <span className="whitespace-nowrap text-content-secondary tabular-nums">
              {formatDateTime(timestamp)}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const item = row.original;
          return item.status === "scheduled" ? (
            <Button variant="danger" size="sm" onClick={() => setCancelTarget(item)}>
              Cancel schedule
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void openCampaignDetail(item.broadcastId)}
            >
              Inspect
            </Button>
          );
        },
      },
    ],
    [openCampaignDetail],
  );

  const statusFilterPills = (
    <div
      role="group"
      aria-label="Filter by status"
      className="inline-flex items-center gap-0.5 rounded-lg bg-surface-sunken/70 p-0.5"
    >
      {STATUS_FILTER_OPTIONS.map((option) => {
        const active = statusFilter === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => handleStatusChange(option.value)}
            className={cn(
              "h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              active
                ? "bg-surface-raised text-content-primary shadow-raised"
                : "text-content-secondary hover:text-content-primary",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Broadcasts"
        info="Send one-time campaigns or schedule EventBridge deliveries to targeted subscriber segments."
        action={
          <>
            <Button
              variant="secondary"
              size="md"
              iconSide="left"
              loading={isFetching && !isInitialLoading}
              onClick={() =>
                void fetchBroadcasts({
                  cursor: activeCursor,
                  includeMeta: false,
                  notifyRefresh: true,
                })
              }
            >
              {!(isFetching && !isInitialLoading) && (
                <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
              )}
              Refresh
            </Button>
            <Button
              variant="primary"
              size="md"
              iconSide="left"
              disabled={!configured}
              onClick={() => openComposer()}
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              New broadcast
            </Button>
          </>
        }
      />

      {configured === false && !isInitialLoading ? (
        <EmptyState
          title="Connect your AWS stack to send broadcasts"
          description={
            configError ??
            "Configure your Mailshot stack environment variables in Settings before composing or scheduling broadcasts."
          }
          action={
            <Button variant="primary" asChild>
              <Link href="/settings">Open settings</Link>
            </Button>
          }
        />
      ) : (
        <>
          {/* Borderless recessed summary well */}
          <div className="rounded-xl bg-surface-sunken/70 p-5">
            {isInitialLoading ? (
              <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="flex flex-col gap-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-7 w-16" />
                  </div>
                ))}
              </div>
            ) : (
              <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <dt className="truncate text-xs font-medium text-content-secondary">
                    Shown on page
                  </dt>
                  <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
                    {formatNumber(summaryStats.shownCount)}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <dt className="truncate text-xs font-medium text-content-secondary">Scheduled</dt>
                  <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
                    {formatNumber(summaryStats.scheduledCount)}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <dt className="truncate text-xs font-medium text-content-secondary">
                    Delivered (page)
                  </dt>
                  <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
                    {formatNumber(summaryStats.totalDelivered, true)}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-col gap-1">
                  <dt className="truncate text-xs font-medium text-content-secondary">
                    Avg open rate
                  </dt>
                  <dd className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums">
                    {formatPercent(summaryStats.avgOpenRate, { isRatio: true })}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          {warnings.length > 0 && (
            <div
              role="status"
              className="rounded-xl bg-warning-soft/80 px-4 py-3 text-sm text-warning"
            >
              {warnings.join(" ")}
            </div>
          )}

          {fetchError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-soft/80 px-4 py-3 text-sm text-danger"
            >
              <span>{fetchError}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void fetchBroadcasts({ cursor: activeCursor, includeMeta: false })}
              >
                Try again
              </Button>
            </div>
          )}

          <DataTable
            columns={columns}
            data={broadcasts}
            getRowId={(row) => row.SK}
            isLoading={isInitialLoading}
            isFetching={isFetching}
            skeletonRows={6}
            searchValue={searchInput}
            onSearchChange={setSearchInput}
            searchPlaceholder="Search campaigns…"
            filters={statusFilterPills}
            onRowClick={(row) => void openCampaignDetail(row.broadcastId)}
            ariaLabel="Broadcast campaigns"
            pagination={{
              mode: "cursor",
              pageIndex,
              pageSize,
              hasNextPage: Boolean(nextCursor),
              hasPreviousPage: pageIndex > 0,
              onNextPage: handleNextPage,
              onPreviousPage: handlePreviousPage,
              onPageSizeChange: handlePageSizeChange,
              pageSizeOptions: [10, 20, 50],
              itemCount: broadcasts.length,
            }}
            emptyState={
              hasActiveFilter ? (
                <EmptyState
                  title="No matching broadcasts"
                  description="No campaigns matched your search or status filter."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setSearchInput("");
                        setDebouncedQuery("");
                        setStatusFilter("all");
                        setCursorStack([undefined]);
                      }}
                    >
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  title="No broadcasts sent yet"
                  description="Compose a broadcast to reach active subscribers with any published template."
                  action={
                    <Button variant="secondary" iconSide="left" onClick={() => openComposer()}>
                      <Plus className="size-4 shrink-0" aria-hidden="true" />
                      New broadcast
                    </Button>
                  }
                />
              )
            }
          />
        </>
      )}

      {/* Broadcast Composer Dialog */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New broadcast</DialogTitle>
            <DialogDescription>
              Run an audience preview before sending or scheduling.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitBroadcast} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="bc-subject" required hint="Supports LiquidJS e.g. {{ firstName }}">
                  Subject line
                </Label>
                <Input
                  id="bc-subject"
                  value={subject}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  placeholder="Product update for {{ firstName | default: 'there' }}"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bc-id" required hint="Lowercase kebab-case">
                  Broadcast ID
                </Label>
                <Input
                  id="bc-id"
                  value={broadcastId}
                  onChange={(e) => {
                    setIdEditedManually(true);
                    setBroadcastId(slugifyBroadcastId(e.target.value));
                    setComposerError(null);
                  }}
                  placeholder="spring-release-2026-04-01"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bc-template" required>
                  Template
                </Label>
                {meta.templates.length > 0 ? (
                  <Select
                    value={templateKey}
                    onValueChange={(val) => {
                      setTemplateKey(val);
                      invalidateDryRun();
                    }}
                  >
                    <SelectTrigger id="bc-template">
                      <SelectValue placeholder="Select a template" />
                    </SelectTrigger>
                    <SelectContent>
                      {meta.templates.map((tpl) => (
                        <SelectItem key={tpl.templateKey} value={tpl.templateKey}>
                          {tpl.templateKey}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="bc-template"
                    value={templateKey}
                    onChange={(e) => {
                      setTemplateKey(e.target.value);
                      invalidateDryRun();
                    }}
                    placeholder="broadcasts/announcement"
                    required
                  />
                )}
              </div>
            </div>

            {/* Sender details */}
            <div className="flex flex-col gap-3 pt-4 hairline-t">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-content-primary">Sender identity</p>
                {verifiedIdentities.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-content-tertiary">Verified:</span>
                    {verifiedIdentities.slice(0, 4).map((ident) => {
                      const isDomain = !ident.identityName.includes("@");
                      const suggested = isDomain
                        ? `hello@${ident.identityName}`
                        : ident.identityName;
                      return (
                        <button
                          key={ident.identityName}
                          type="button"
                          onClick={() => setFromEmail(suggested)}
                          className="cursor-pointer rounded-md bg-surface-sunken px-2 py-0.5 text-xs text-content-secondary hover:bg-surface-hover hover:text-content-primary"
                        >
                          {ident.identityName}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bc-from-name" required>
                    From name
                  </Label>
                  <Input
                    id="bc-from-name"
                    value={fromName}
                    onChange={(e) => setFromName(e.target.value)}
                    placeholder="Acme Team"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bc-from-email" required>
                    From email
                  </Label>
                  <Input
                    id="bc-from-email"
                    type="email"
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    placeholder="news@example.com"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bc-reply-to" hint="Optional">
                    Reply-to email
                  </Label>
                  <Input
                    id="bc-reply-to"
                    type="email"
                    value={replyToEmail}
                    onChange={(e) => setReplyToEmail(e.target.value)}
                    placeholder="support@example.com"
                  />
                </div>
              </div>
            </div>

            {/* Audience filters */}
            <div className="flex flex-col gap-3 pt-4 hairline-t">
              <p className="text-sm font-medium text-content-primary">Audience filters</p>

              {/* Multi-tag selector */}
              <div className="flex flex-col gap-2">
                <Label htmlFor="bc-custom-tag" hint="Matches subscribers with all selected tags">
                  Tags
                </Label>
                {meta.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {meta.tags.map((t) => {
                      const active = selectedTags.includes(t.tag);
                      return (
                        <button
                          key={t.tag}
                          type="button"
                          onClick={() => toggleTag(t.tag)}
                          aria-pressed={active}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors",
                            active
                              ? "bg-accent-soft text-accent"
                              : "bg-surface-sunken text-content-secondary hover:bg-surface-hover hover:text-content-primary",
                          )}
                        >
                          {active && <Check className="size-3 shrink-0" aria-hidden="true" />}
                          <span>{t.tag}</span>
                          <span className="text-content-tertiary">{formatNumber(t.count)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedTags.filter((tag) => !meta.tags.some((t) => t.tag === tag)).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTags
                      .filter((tag) => !meta.tags.some((t) => t.tag === tag))
                      .map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent"
                        >
                          <span>{tag}</span>
                          <span aria-hidden="true">×</span>
                        </button>
                      ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <div className="flex-1">
                    <Input
                      id="bc-custom-tag"
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomTag();
                        }
                      }}
                      placeholder="Add tag filter…"
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={addCustomTag}
                    disabled={!customTagInput.trim()}
                  >
                    Add tag
                  </Button>
                </div>
              </div>

              {/* Attribute key=value filters */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-content-primary">
                    Attribute filters
                  </span>
                  <Button variant="ghost" size="sm" iconSide="left" onClick={addAttrRow}>
                    <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                    Add attribute
                  </Button>
                </div>

                {attrRows.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {attrRows.map((row, idx) => (
                      <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        <div className="flex flex-col gap-1">
                          <Label htmlFor={`attr-key-${row.id}`}>Key {idx + 1}</Label>
                          <Input
                            id={`attr-key-${row.id}`}
                            value={row.key}
                            onChange={(e) => updateAttrRow(row.id, "key", e.target.value)}
                            placeholder="plan"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label htmlFor={`attr-val-${row.id}`}>Value</Label>
                          <Input
                            id={`attr-val-${row.id}`}
                            value={row.value}
                            onChange={(e) => updateAttrRow(row.id, "value", e.target.value)}
                            placeholder="pro"
                          />
                        </div>
                        <Button
                          variant="ghost"
                          size="md"
                          iconOnly
                          aria-label="Remove attribute filter"
                          onClick={() => removeAttrRow(row.id)}
                        >
                          <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Mandatory Dry Run in clean borderless recessed well */}
            <div className="flex flex-col gap-3 rounded-xl bg-surface-sunken/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-medium text-content-primary">Audience dry run</p>
                <Button
                  variant="secondary"
                  size="sm"
                  iconSide="left"
                  loading={dryRunLoading}
                  onClick={() => void handleDryRun()}
                >
                  {!dryRunLoading && <Eye className="size-3.5 shrink-0" aria-hidden="true" />}
                  Preview audience
                </Button>
              </div>

              {dryRunResult !== null && (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-raised px-3.5 py-2.5 shadow-raised">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-semibold text-content-primary tabular-nums">
                      {formatNumber(dryRunResult.audienceSize)}
                    </span>
                    <span className="text-sm text-content-secondary">
                      {dryRunResult.audienceSize === 1
                        ? "matching active subscriber"
                        : "matching active subscribers"}
                    </span>
                  </div>
                  <Badge tone={dryRunResult.audienceSize > 0 ? "success" : "warning"}>
                    {dryRunResult.audienceSize > 0 ? "Verified" : "Empty audience"}
                  </Badge>
                </div>
              )}
            </div>

            {/* Delivery timing */}
            <div className="flex flex-col gap-3 pt-4 hairline-t">
              <p className="text-sm font-medium text-content-primary">Delivery timing</p>
              <div
                role="radiogroup"
                aria-label="Delivery timing"
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={deliveryMode === "now"}
                  onClick={() => setDeliveryMode("now")}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl p-3.5 text-left transition-colors",
                    deliveryMode === "now"
                      ? "bg-accent-soft/60 ring-1 ring-inset ring-accent/40"
                      : "bg-surface-sunken/70 hover:bg-surface-hover/60",
                  )}
                >
                  <Send
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      deliveryMode === "now" ? "text-accent" : "text-content-tertiary",
                    )}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-content-primary">Send now</span>
                    <span className="text-xs text-content-secondary">
                      Start delivery immediately
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={deliveryMode === "schedule"}
                  onClick={() => setDeliveryMode("schedule")}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl p-3.5 text-left transition-colors",
                    deliveryMode === "schedule"
                      ? "bg-accent-soft/60 ring-1 ring-inset ring-accent/40"
                      : "bg-surface-sunken/70 hover:bg-surface-hover/60",
                  )}
                >
                  <CalendarClock
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      deliveryMode === "schedule" ? "text-accent" : "text-content-tertiary",
                    )}
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-content-primary">
                      Schedule for later
                    </span>
                    <span className="text-xs text-content-secondary">One-shot delivery in UTC</span>
                  </div>
                </button>
              </div>

              {deliveryMode === "schedule" && (
                <div className="flex flex-col gap-3 rounded-xl bg-surface-sunken/70 p-4">
                  {!schedulerConfigured && (
                    <div
                      role="alert"
                      className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning"
                    >
                      <span className="font-medium">Scheduling isn&apos;t enabled yet.</span> Deploy
                      the stack and save SCHEDULER_ROLE_ARN in{" "}
                      <Link href="/settings" className="underline underline-offset-2">
                        Settings
                      </Link>
                      .
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="bc-sched-date" required>
                        UTC date
                      </Label>
                      <Input
                        id="bc-sched-date"
                        type="date"
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="bc-sched-time" required>
                        UTC time (24h)
                      </Label>
                      <Input
                        id="bc-sched-time"
                        type="time"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                      />
                    </div>
                  </div>
                  {scheduledIso && (
                    <p className="text-xs text-content-tertiary tabular-nums">
                      Scheduled UTC time: {formatDateTime(scheduledIso)}
                    </p>
                  )}
                </div>
              )}
            </div>

            {composerError && (
              <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {composerError}
              </p>
            )}

            <DialogFooter>
              <Button
                variant="secondary"
                onClick={() => setComposerOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submitting}
                disabled={!canConfirmSend}
              >
                {dryRunResult
                  ? deliveryMode === "schedule"
                    ? `Schedule for ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}`
                    : `Send to ${formatNumber(dryRunResult.audienceSize)} ${dryRunResult.audienceSize === 1 ? "subscriber" : "subscribers"}`
                  : "Run preview first"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Campaign Detail Dialog */}
      <Dialog
        open={selectedBroadcastId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedBroadcastId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {detailData?.broadcast.subject ?? selectedBroadcastId ?? "Campaign"}
            </DialogTitle>
            <DialogDescription className="text-xs">{selectedBroadcastId}</DialogDescription>
          </DialogHeader>

          {detailLoading || !detailData ? (
            <div className="flex flex-col gap-3 py-2">
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={getBroadcastStatusMeta(detailData.broadcast.status).tone}>
                  {getBroadcastStatusMeta(detailData.broadcast.status).label}
                </Badge>
                <span className="text-xs text-content-secondary tabular-nums">
                  {detailData.broadcast.status === "scheduled"
                    ? `Scheduled for ${formatDateTime(detailData.broadcast.scheduledAt ?? detailData.broadcast.sentAt)}`
                    : `Sent ${formatDateTime(detailData.broadcast.sentAt)}`}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-4 rounded-xl bg-surface-sunken/70 p-4 sm:grid-cols-4">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs font-medium text-content-secondary">Audience</dt>
                  <dd className="text-xl font-semibold text-content-primary tabular-nums">
                    {formatNumber(detailData.broadcast.audienceSize)}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs font-medium text-content-secondary">Delivered</dt>
                  <dd className="text-xl font-semibold text-content-primary tabular-nums">
                    {formatNumber(detailData.broadcast.deliveryCount)}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs font-medium text-content-secondary">Opens</dt>
                  <dd className="flex items-baseline gap-1.5 text-xl font-semibold text-content-primary tabular-nums">
                    <span>{formatNumber(detailData.broadcast.openCount)}</span>
                    {detailData.broadcast.deliveryCount > 0 && (
                      <span className="text-xs font-medium text-content-tertiary">
                        {formatPercent(
                          detailData.broadcast.openCount / detailData.broadcast.deliveryCount,
                          { isRatio: true },
                        )}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs font-medium text-content-secondary">Clicks</dt>
                  <dd className="flex items-baseline gap-1.5 text-xl font-semibold text-content-primary tabular-nums">
                    <span>{formatNumber(detailData.broadcast.clickCount)}</span>
                    {detailData.broadcast.deliveryCount > 0 && (
                      <span className="text-xs font-medium text-content-tertiary">
                        {formatPercent(
                          detailData.broadcast.clickCount / detailData.broadcast.deliveryCount,
                          { isRatio: true },
                        )}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Metadata */}
              <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface-sunken/70 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Template</dt>
                  <dd className="mt-0.5 text-xs text-content-primary">
                    {detailData.broadcast.templateKey}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Sender</dt>
                  <dd className="mt-0.5 text-xs text-content-primary">
                    {detailData.broadcast.sender.fromName} &lt;
                    {detailData.broadcast.sender.fromEmail}&gt;
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Tag filters</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {detailData.broadcast.filters?.tags?.length ? (
                      detailData.broadcast.filters.tags.map((tag) => (
                        <Badge key={tag} tone="neutral">
                          {tag}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-content-tertiary">All active subscribers</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-content-tertiary">Attribute filters</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {detailData.broadcast.filters?.attributes &&
                    Object.keys(detailData.broadcast.filters.attributes).length > 0 ? (
                      Object.entries(detailData.broadcast.filters.attributes).map(([k, v]) => (
                        <Badge key={k} tone="neutral">
                          {k}={String(v)}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-content-tertiary">None</span>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Engagement Funnel */}
              <div className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-content-primary">Engagement funnel</h3>
                {detailData.funnel.length === 0 ? (
                  <p className="text-sm text-content-tertiary">
                    No engagement events recorded yet for this broadcast.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableHeaderCell>Template</TableHeaderCell>
                          <TableHeaderCell className="text-right">Delivered</TableHeaderCell>
                          <TableHeaderCell className="text-right">Opens</TableHeaderCell>
                          <TableHeaderCell className="text-right">Clicks</TableHeaderCell>
                          <TableHeaderCell className="text-right">Bounces</TableHeaderCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {detailData.funnel.map((step) => (
                          <TableRow key={step.templateKey}>
                            <TableCell className="text-xs">{step.templateKey}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(step.deliveries)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(step.opens)} (
                              {formatPercent(step.openRate, { isRatio: true })})
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(step.clicks)} (
                              {formatPercent(step.clickRate, { isRatio: true })})
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(step.bounces)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>

              {detailData.broadcast.status === "scheduled" && (
                <div className="flex items-center justify-between gap-4 pt-4 hairline-t">
                  <p className="text-xs text-content-secondary">
                    Cancelling removes the scheduled delivery before it triggers.
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setCancelTarget(detailData.broadcast)}
                  >
                    Cancel schedule
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Cancel Schedule Confirmation Dialog */}
      <Dialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open && !cancelling) setCancelTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel scheduled broadcast</DialogTitle>
            <DialogDescription>
              This deletes the scheduled delivery for{" "}
              <span className="font-medium text-content-primary">{cancelTarget?.broadcastId}</span>{" "}
              and marks it cancelled. Subscribers will not receive this email.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              Keep schedule
            </Button>
            <Button
              variant="danger-solid"
              loading={cancelling}
              onClick={() => void confirmCancelSchedule()}
            >
              Cancel schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
